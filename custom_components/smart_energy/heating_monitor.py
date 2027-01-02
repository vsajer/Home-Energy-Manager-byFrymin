"""Watch the boiler or the heat pump: publish its state, count what it takes and tell when something is wrong."""

import asyncio
import logging
from datetime import datetime, timedelta

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import gemini, watch, wording
from .airing_notices import AiringNotices, default_rules
from .const import DOMAIN, SPEAKERS, notify_targets
from .costs import period_for
from .heating import (FIELDS, METERS, MODE_FIELDS, HeatingCounters, clean, error_code, find_entities, gas_factor, gas_price, heat_price,
                      imported, main_source_wins, mode, reading, service_plan, water_cold)
from .notify_out import send_notice
from .review import Review, sentences, sentences_question
from .tank_rules import TankRules
from .tariff import day as tariff_day, intervals as tariff_intervals
from .thermostat import HeatingThermostat

_LOGGER = logging.getLogger(__name__)
TICK_SECONDS = 30
# A gateway that restarts is not worth a notice, nor a change of what heats the water.
STEADY_SECONDS = 600
KEPT_MESSAGES = 200
# The meters catch up after a crash by themselves, so the disk is spared.
SAVE_SECONDS = 600
# The hours at which the sentences about the house are asked anew, and the hour the house goes quiet.
SPOKEN_HOURS, QUIET_HOUR = (7, 10, 13, 16, 19), 22
SETTLE_SECONDS = 300
# One notice sent to the phone and to a speaker is said in the same words.
SAME_WORDS_SECONDS = 300
PULSE_SAVE_SECONDS = 60  # a lost pulse is lost for good
OLD_DOMAIN = "ems_esp_boiler_monitor"
EVENT = f"{DOMAIN}_heating_message"
SHOWN = ("burner", "modulation", "heating", "hot_water", "pump", "supply", "target", "return", "outdoor", "pressure",
         "water_temperature", "water_target", "water_flow", "water_energy", "water_starts", "water_runtime", "water_recharging", "water_valve",
         "water_circulation", "water_disinfecting", "exhaust", "starts", "runtime", "service_code",
         "service_number", "last_error", "power")


def _lasting(seconds):
    minutes = max(1, round(seconds / 60))
    return f"{minutes} min" if minutes < 60 else f"{minutes // 60} h {minutes % 60} min"


class HeatingMonitor:
    """Reads the heating. The controller asks it one question: whether the coil may leave the water to the main source.

    The thermostat beside it is the only part that writes, and only once the user has turned it on.
    """

    def __init__(self, hass, entry, controller):
        self._windows, self._unsubscribe_windows = (), None
        self._worded, self._gone, self.silent = {}, {}, {}
        self.hass = hass
        self.entry = entry
        self.controller = controller
        self.store = Store(hass, 1, f"{DOMAIN}.heating.{entry.entry_id}", private=True)
        self.counters = HeatingCounters()
        self.messages = []
        self.memory = {}  # what must not be announced twice, even after a restart
        self.ai_key = ""  # the person's own key to Gemini, kept here and never shown again
        self.ai_key_ok = False  # Google has taken it
        self.settings = self._stored()
        self.entities = {}
        self.values = {}
        self._cold = False
        self._usable = None
        self._usable_since = None
        self._previous = {}
        self._ran = None
        self._unsubscribe_states = None
        self._unsubscribe_tick = None
        self._next_save = 0
        self._energy = None
        self.thermostat = HeatingThermostat(hass, entry, controller, self)
        self.air = AiringNotices(hass, entry, self)
        self._unsubscribe_actions = None
        self.tank = TankRules(hass, entry, controller, self)
        self.review = Review()
        self._asking = self._saying = False

    def _stored(self):
        try:
            settings = clean(self.entry.options.get("heating"))
        except ValueError:
            _LOGGER.warning("The stored heating settings are not valid, heating is off")
            settings = clean(None)
        if not settings["notice_rules"]:
            settings["notice_rules"] = default_rules(settings, self.controller.config.get("ev_notify_service", ""))
        # A key typed in turns the advice on until the person says otherwise.
        if self.ai_key and "review_ai" not in (self.entry.options.get("heating") or {}):
            settings["review_ai"] = True
        return settings

    async def load(self):
        data = await self.store.async_load() or {}
        self.counters = HeatingCounters(data.get("counters"))
        self.review = Review(data.get("review"))
        self.ai_key = data.get("ai_key") or ""
        self.ai_key_ok = bool(data.get("ai_key_ok"))
        self.settings = self._stored()
        self.messages = data.get("messages") or []
        self.memory = data.get("memory") or {}
        self.thermostat.load(data.get("control"), data.get("heads"), data.get("pace"), data.get("airings"))
        try:
            from homeassistant.components.energy.data import async_get_manager
            self._energy = await async_get_manager(self.hass)
        except Exception:  # only a fallback for a missing price list
            _LOGGER.debug("The energy dashboard is not available", exc_info=True)

    def _snapshot(self):
        return {"ai_key": self.ai_key, "ai_key_ok": self.ai_key_ok, "review": self.review.snapshot(), "counters": self.counters.data, "messages": self.messages, "memory": self.memory,
                "control": self.thermostat.regulation.snapshot(), "heads": self.thermostat.heads.snapshot(),
                "pace": self.thermostat.pace.rates, "airings": self.thermostat.airings}

    def _rooms(self):
        rooms = self.thermostat.rooms()
        self.air.look(rooms)
        return rooms

    def _power_day(self):
        """Today's high and low tariff for the strip above the time axis."""
        entity = getattr(self.controller, "entities", {}).get("tariff_schedule")
        state = self.hass.states.get(entity) if entity else None
        if state is None:
            return []
        midnight = dt_util.as_local(dt_util.utcnow()).replace(hour=0, minute=0, second=0, microsecond=0)
        return tariff_day(tariff_intervals(state.attributes.get("schedule")), midnight.timestamp())

    def save_soon(self):
        self.store.async_delay_save(self._snapshot, 1)

    async def flush(self):
        await self.store.async_save(self._snapshot())

    @callback
    def start(self):
        self._unsubscribe_actions = self.hass.bus.async_listen("mobile_app_notification_action", self.air.handle_action)
        self._unsubscribe_tick = async_track_time_interval(self.hass, self._tick, timedelta(seconds=TICK_SECONDS))
        self._up = dt_util.utcnow()
        self._tick()

    @callback
    def stop(self):
        for unsubscribe in (self._unsubscribe_states, self._unsubscribe_tick, self._unsubscribe_windows):
            if unsubscribe:
                unsubscribe()
        self._unsubscribe_states = self._unsubscribe_tick = self._unsubscribe_windows = None
        self._windows = ()
        if self._unsubscribe_actions:
            self._unsubscribe_actions()
            self._unsubscribe_actions = None

    async def release(self):
        """Before HEM or Home Assistant stops."""
        await self.thermostat.close()
        await self.tank.close()

    @callback
    def refresh(self):
        """The user has changed something and does not want to wait for the next look."""
        if self._unsubscribe_tick is not None:
            self._tick()

    @callback
    def apply(self):
        """Take over settings saved in the panel."""
        style = self.settings.get("ai_style")
        self.settings = self._stored()
        if self.settings["ai_style"] != style:
            # The new character speaks at once.
            self.memory.pop("said", None)
            self._worded = {}
        self._ran = None
        self._tick()
        # The devices of the zones follow the new settings now.
        request = getattr(self.controller, "_request", None)
        if request:
            request()

    @callback
    def _tick(self, _now=None):
        if self.settings["enabled"] and self.settings["source"] != "none":
            found = {**find_entities(er.async_get(self.hass).entities.values(), self.settings["mqtt_base"]),
                     **self.settings["entities"]}
        else:
            found = {}
        if found != self.entities:
            self.entities = found
            if self._unsubscribe_states:
                self._unsubscribe_states()
                self._unsubscribe_states = None
            if found:
                self._unsubscribe_states = async_track_state_change_event(
                    self.hass, sorted(set(found.values())), self._changed)
        self._watch_windows()
        self._listen()
        self._changed(regulate=True)

    def _name(self, entity):
        state = self.hass.states.get(entity)
        if state is not None and isinstance(name := state.attributes.get("friendly_name"), str) and name:
            return name
        registry = er.async_get(self.hass)
        found = registry.async_get(entity) if hasattr(registry, "async_get") else None
        name = found and (found.name or found.original_name)
        return name if isinstance(name, str) and name else entity

    def _listen(self):
        """What HEM relies on and has fallen silent: shown, and told once until it is back."""
        try:
            control = self.settings["control"]
            others = [getattr(self.controller, "entities", {}), self.entities,
                      {key: control.get(key) for key in ("room", "outside", "outside_humidity", "weather")}]
            wanted = watch.relied_on(control["zones"], self.entry.options.get("outlets", []), others, self._name)
            # A gateway of the boiler that is silent as a whole has its own notice.
            readings = set(self.entities.values())
            if readings and all((state := self.hass.states.get(entity)) is None or state.state == "unavailable" for entity in readings):
                wanted = {entity: label for entity, label in wanted.items() if entity not in readings}
            told = self.memory.get("silent") or {}
            self.silent = watch.silent(wanted, self.hass.states.get, dt_util.utcnow().timestamp(), self._gone, told)
            new = [self.silent[entity] for entity in self.silent if entity not in told]
            back = [label for entity, label in told.items()
                    if entity in wanted and entity not in self.silent and entity not in self._gone]
            if new:
                parts = []
                for why, start, then in (("gone", "Neodpovídá", "Zkontroluj baterii, napájení nebo spojení."),
                                         ("stuck", "Přes 12 hodin nehlásí nic nového", "Zkontroluj baterii čidla.")):
                    if labels := [label for label, found in new if found == why]:
                        parts.append(f"{start}: {', '.join(watch.listed(labels))}. {then}")
                self.record("sensor", " ".join(parts), notify="notify_entities", title="🔌 Čidla a zařízení")
            if back:
                self.record("sensor", f"Zase odpovídá: {', '.join(watch.listed(back))}.")
            if new or back or told.keys() != self.silent.keys():
                self.memory["silent"] = {entity: label for entity, (label, _) in self.silent.items()}
                self.save_soon()
        except Exception:  # a look at the sensors must never stop the heating
            _LOGGER.exception("The entities could not be checked")

    def _silent_labels(self):
        return watch.listed(label for label, _ in self.silent.values())

    def rewording(self):
        return bool(self.settings["review_ai"] and self.settings["ai_notices"])

    async def reword(self, text, about=""):
        """The same notice in other words and in the chosen character; the text itself when that cannot be had."""
        if not self.rewording():
            return text
        now = dt_util.utcnow().timestamp()
        self._worded = {key: found for key, found in self._worded.items() if now - found[0] < SAME_WORDS_SECONDS}
        found = self._worded.get(text)
        if found is None:
            found = self._worded[text] = (now, asyncio.ensure_future(self._reword(text, about)))
        return await asyncio.shield(found[1])

    async def _reword(self, text, about):
        before = self.memory.get("worded", [])
        try:
            async with asyncio.timeout(20):
                answer = await self._model(wording.reword_question(text, about, self.settings["ai_style"], before),
                                           gemini.SPOKEN, "HEM upozornění", {"text": {"selector": {"text": {}}}})
            names = [zone.get("name") for zone in self.settings["control"]["zones"]]
            names += [self._appliance_name(item) for item in self.entry.options.get("outlets", []) if item.get("enabled")]
            new = wording.reworded(text, answer.get("text"), [name for name in names if name])
        except Exception as err:  # the notice goes out as it was
            _LOGGER.debug("The notice could not be reworded: %s", type(err).__name__)
            return text
        if new is None:
            return text
        self.memory["worded"] = [*before, new][-3:]
        return new

    def _watch_windows(self):
        """A window opened or shut shows at once, not with the next look."""
        windows = tuple(sorted({zone["window"] for zone in self.settings["control"]["zones"] if zone["window"]}))
        if windows == self._windows:
            return
        self._windows = windows
        if self._unsubscribe_windows:
            self._unsubscribe_windows()
        self._unsubscribe_windows = async_track_state_change_event(self.hass, windows, self._changed) if windows else None

    @callback
    def _changed(self, _event=None, regulate=False):
        # The heating is an addition; a mistake in it must never stop the control of the car and the boiler.
        try:
            self._update(regulate)
        except Exception:
            self._usable = None
            self.thermostat.failed()
            self.tank.failed()
            _LOGGER.exception("Reading of the heating failed")

    def _read(self, field):
        entity = self.entities.get(field)
        state = self.hass.states.get(entity) if entity else None
        if state is None:
            return None
        return reading(state.state, state.attributes.get("unit_of_measurement"), FIELDS[field][1])

    def service(self):
        """The maintenance planned in the boiler itself."""
        entity = self.entities.get("service_mode")
        state = self.hass.states.get(entity) if entity else None
        options = list(state.attributes.get("options") or ()) if state is not None else ()
        return service_plan(self._read("service_mode"), options, self._read("service_date"), self._read("service_hours"))

    def gas_period(self):
        return period_for(self.settings["gas"]["periods"], dt_util.now().date().isoformat())

    def gas_kwh_price(self):
        period = self.gas_period()
        return self.energy_gas_price() if period is None else gas_price(period)

    def gas_m3_price(self):
        """Kč per m³ by HEM's own price list. Never the energy dashboard's price, which may itself be this one."""
        period = self.gas_period()
        return None if period is None else round(gas_price(period) * self.settings["gas"]["kwh_per_m3"], 4)

    def energy_gas_price(self):
        """Kč per kWh from the energy dashboard of Home Assistant, for a house without a price list of gas."""
        sources = [row for row in ((self._energy and self._energy.data) or {}).get("energy_sources", []) if row.get("type") == "gas"]
        entity = self.settings["entities"].get("gas_meter")
        row = next((row for row in sources if row.get("stat_energy_from") == entity), sources[0] if len(sources) == 1 else None)
        if row is None:
            return None
        price = row.get("number_energy_price")
        if price is None and row.get("entity_energy_price"):
            state = self.hass.states.get(row["entity_energy_price"])
            price = reading(state.state, None, "") if state else None
        meter = self.hass.states.get(row.get("stat_energy_from") or "")
        factor = gas_factor(meter.attributes.get("unit_of_measurement") if meter else "m³", self.settings["gas"]["kwh_per_m3"])
        return round(price / factor, 4) if price and factor else None

    def gas_meter(self, values):
        """(entity, state, unit) of the gas meter: the one the house has, else the pulses HEM counts itself."""
        entity = self.entities.get("gas_meter")
        if entity:
            state = self.hass.states.get(entity)
            return entity, values["gas_meter"], state.attributes.get("unit_of_measurement") if state else None
        if "gas_pulse" in self.entities:
            return "pulse", self.counters.data["pulse"].get("m3", 0), "m³"
        return None, None, None

    def read_meter(self, value):
        """The user tells what the gas meter shows."""
        self.counters.set_meter(dt_util.now(), value)
        self.store.async_delay_save(self._snapshot, 1)
        self._tick()

    def _pulse(self, now, on):
        counters = self.counters
        if "gas_pulse" not in self.entities or "gas_meter" in self.entities:
            # The house has its own meter; should it go one day, HEM goes on from what it showed last.
            counters.data["pulse"].clear()
            return
        if "m3" not in counters.data["pulse"]:
            counters.data["pulse"]["m3"] = counters.data["meters"].get("gas_meter", {}).get("value", 0)
        if counters.pulse(now, on, self.settings["gas"]["pulse_m3"]):
            self._next_save = min(self._next_save, now.timestamp() + PULSE_SAVE_SECONDS)

    def heat_price(self, low=None):
        """Kč per kWh of heat from the main source, now or in the given tariff."""
        return heat_price(self.settings, self.gas_kwh_price(), self.controller.price(low))

    def main_wins(self, low=None):
        """True when the main source works and heats the water cheaper than the coil would, now or in the given tariff."""
        return main_source_wins(self.settings, self.values, self._usable, self._cold, self.heat_price(low), self.controller.price(low))

    def _update(self, regulate=False):
        now = dt_util.now()
        if not self.settings["enabled"]:
            self.values, self._usable = {}, None
            self.thermostat.look(None, None)
            self.tank.look(None)
            # The daily review is of the whole house: it goes on without the heating.
            review = self._review(now, {"burner": None, "outdoor": None}, None, {}, {"enabled": False})
            self.store.async_delay_save(self._snapshot, 2)
            self.controller._publish("heating", {"state": "off", "enabled": False, "review": review, "rooms": self._rooms(), "power_day": self._power_day(), "windows": self.thermostat.windows(),
                                                 "sentences": self.memory.get("sentences"), "silent": self._silent_labels()})
            return
        values = self.values = {field: self._read(field) for field in FIELDS}
        found = mode(values)
        self._run(now, found, values)
        self._pulse(now, values["gas_pulse"])
        self._count(now, values, found)
        self._steady(now, found is not None)
        self._cold = water_cold(values, self._cold)
        if regulate:
            self.thermostat.look(values, found)
            self.tank.look(values)
        control = self.thermostat.published
        warnings = [*self._watch(now, values, found), *self.thermostat.warnings, *self.tank.warnings]
        if self.silent:
            warnings.append(f"Neodpovídá: {', '.join(self._silent_labels())}")
        if control["enabled"]:
            found_outside = values["outdoor"] if values["outdoor"] is not None else control["outside"]
            values = {**values, "outdoor": found_outside}
        today = self.counters.today(now)
        meter, meter_value, meter_unit = self.gas_meter(values) if self.settings["source"] == "gas" else (None, None, None)
        review = self._review(now, values, found, today, control)
        self.controller._publish("heating", {
            "review": review,
            "state": "idle" if self.settings["source"] == "none" else found or "unavailable",
            "enabled": True,
            "mode": found,
            **{key: self.settings[key] for key in ("source", "water", "emitter", "coil", "model")},
            "coil_waits": self.controller.night_waits() and self.main_wins(True),
            "warnings": warnings,
            **{field: values[field] for field in SHOWN if values[field] is not None},
            "today": today,
            "gas_unit": meter_unit,
            "gas_total": meter_value,
            "gas_counted": meter == "pulse",
            "service_plan": self.service(),
            "show_unit": self.settings["show_unit"],
            "heat_price": self.heat_price(),
            "heat_price_nt": self.heat_price(True),
            "coil_price_nt": self.controller.price(True),
            "entities": self._shown_entities(control),
            "control": control,
            "rooms": self._rooms(),
            "power_day": self._power_day(),
            "windows": self.thermostat.windows(),
            "sentences": self.memory.get("sentences"),
            "silent": self._silent_labels(),
            "tank": self.tank.published,
        })
        if now.timestamp() >= self._next_save:
            self._next_save = now.timestamp() + SAVE_SECONDS
            self.store.async_delay_save(self._snapshot, 2)

    def _own_control(self):
        return self.settings.get("control", {}) if self.thermostat.published["enabled"] else {}

    def _appliance_name(self, item, state=None):
        state = state or self.hass.states.get(item["entity"])
        return (item.get("automation") or {}).get("name") or (state and state.attributes.get("friendly_name")) or item["entity"]

    def knobs(self):
        """What a proposal may change outside the heating: priorities and the times of controlled appliances."""
        config = self.controller.config
        found = {}
        for key, has, on, name in (("ev_priority", "has_wallbox", "control_ev", "prioritu nabíjení auta"),
                                   ("boiler_priority", "has_boiler", "control_boiler", "prioritu bojleru")):
            if config.get(has) and config.get(on):
                found[key] = {"name": name, "unit": "", "now": config[key], "low": -3, "high": 3, "reach": 1,
                              "whole": True}
        boiler = getattr(self.entry, "data", {}).get("boiler")
        for item in self.entry.options.get("outlets", []):
            # An appliance that is only guarded for the inverter is left as it is.
            if not item.get("enabled") or item.get("protection_only") or item["entity"] == boiler:
                continue
            entity, label = item["entity"], self._appliance_name(item)
            found[f"priority:{entity}"] = {"name": f"prioritu ({label})", "unit": "", "now": item.get("priority", -1),
                                           "low": -3, "high": 2, "reach": 1, "whole": True}
            for field, words in (("min_on_s", "nejkratší chod"), ("min_off_s", "nejkratší pauzu")):
                value = item.get(field, 0)
                found[f"{field}:{entity}"] = {"name": f"{words} ({label})", "unit": "s", "now": value, "low": 0,
                                              "high": 3600, "reach": max(300, value), "whole": True}
        return found

    def _wind(self):
        """The wind outside in km/h as the weather tells it, or None."""
        entity = self.settings.get("control", {}).get("weather")
        state = self.hass.states.get(entity) if entity else None
        speed = None if state is None else state.attributes.get("wind_speed")
        if type(speed) not in (int, float):
            return None
        return speed * {"m/s": 3.6, "mph": 1.609, "kn": 1.852, "ft/s": 1.097}.get(state.attributes.get("wind_speed_unit"), 1)

    def review_report(self, now):
        return self.review.report(now.date().isoformat(), self._own_control(), self.knobs())

    def _review(self, now, values, found, today, control):
        """Collect the day and say how yesterday went; a proposal is told once, in the morning."""
        diagnostics = getattr(self.controller, "diagnostics", {})
        midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
        since = (now - midnight).total_seconds()
        # Right after midnight the published figures may still be those of yesterday.
        fresh = since >= 600
        appliances = []
        for item in (diagnostics.get("outlets") or {}).get("outlets", []):
            state = self.hass.states.get(item["entity"])
            on = None if state is None or state.state in ("unavailable", "unknown") else state.state != "off"
            kwh = (item.get("statistics") or {}).get("today_kwh") if fresh else None
            appliances.append((item["entity"], self._appliance_name(item, state), kwh, on))
        figures = diagnostics.get("ev") or {}
        grid = figures.get("grid_today") or {}
        energy = {"house_kwh": (figures.get("house_statistics") or {}).get("today_kwh"),
                  "solar_kwh": (figures.get("pv_statistics") or {}).get("today_kwh"),
                  "grid_kwh": grid.get("kwh", (figures.get("grid_statistics") or {}).get("today_kwh")),
                  "grid_kc": grid.get("kc")} if fresh else None
        room, target = (control.get("room"), control.get("target")) if control["enabled"] else (None, None)
        day = now.date().isoformat()
        zones = self.settings.get("control", {}).get("zones", [])
        names = {zone["id"]: zone["name"] or f"zóna {index + 1}" for index, zone in enumerate(zones)}
        aired = [(names[zone], item) for zone, items in self.thermostat.airings.items() if zone in names
                 for item in items if datetime.fromtimestamp(item["at"], now.tzinfo).date().isoformat() == day]
        self.review.look(day, since, airings=aired, burner=values["burner"], water=found == "water",
                         now=now.timestamp(), gas=today.get("gas"), outside=values["outdoor"],
                         over=None if room is None or target is None else room - target, appliances=appliances,
                         energy=energy, wind=self._wind())
        if self.settings["review_ai"] and now.hour >= 5 and self.memory.get("review_ai") != day:
            if question := self.review.question(day, self._own_control(), self.knobs(), self.settings["ai_style"]):
                self.memory["review_ai"] = day
                self._asking = True
                self.entry.async_create_background_task(self.hass, self._ask(day, question), "HEM daily review")
        report = self.review_report(now)
        proposal = report["proposal"]
        if proposal and now.hour >= 8 and not self._asking and self.memory.get("review") != day:
            self.memory["review"] = day
            worse = " ".join(item["text"] for item in report["findings"] if item["kind"] == "worse")
            self.record("review", " ".join(part for part in (
                "Denní vyhodnocení:", worse, proposal["why"], "Návrh:", proposal["text"],
                "Potvrdíš ho v HEM v Nastavení → Vyhodnocení.") if part), notify="notify_task")
        self._talk(now, report, energy, values, control, today)
        return report

    def _talk(self, now, report, energy, values, control, today=None):
        """A few sentences about the house for the card, asked anew every few hours of the day."""
        slot = max((hour for hour in SPOKEN_HOURS if hour <= now.hour), default=None)
        key = f"{now.date().isoformat()}:{slot}:4"
        # Nothing is asked until the house has something to tell; right after a start its sensors are still silent.
        if not self.settings["review_ai"] or slot is None or now.hour >= QUIET_HOUR or self.memory.get("said") == key \
                or self._saying or not energy or (dt_util.utcnow() - self._up).total_seconds() < SETTLE_SECONDS:
            return
        diagnostics = getattr(self.controller, "diagnostics", {})
        figures = diagnostics.get("ev") or {}
        appliances = []
        for item in (diagnostics.get("outlets") or {}).get("outlets", []):
            if not item.get("enabled") or item.get("protection_only"):
                continue
            watts = item.get("measured_w")
            appliances.append({"nazev": self._appliance_name(item, self.hass.states.get(item["entity"])),
                               "bezi": item.get("on") if watts is None else watts > 5,
                               "prikon_W": None if watts is None else round(watts),
                               "dnes_kWh": (item.get("statistics") or {}).get("today_kwh")})
        tariff = figures.get("tariff_plan") or {}
        at = lambda stamp: f"{datetime.fromtimestamp(stamp, now.tzinfo):%H:%M}" if stamp else None  # noqa: E731
        rooms = [{"mistnost": room["name"], "teplota": room["temperature"], "vlhkost": room["humidity"],
                  "okno": {"open": "otevřené", "closed": "zavřené"}.get(room.get("window_now")),
                  "rada": (room.get("air") or {}).get("text")} for room in self.thermostat.rooms() if room["id"] != "*"]
        # As on the card: on the grid the inverter carries nothing of the house.
        source = figures.get("actual_source")
        load = figures.get("eps_w")
        if source == "síť":
            load = figures.get("house_bypass_w")
            load = figures.get("house_estimate_w") if load is None else load
        # Of the car only whether it charges: its battery is not for the dashboard.
        state = {"cas": f"{now:%H:%M}", "solar_W": figures.get("pv_w"),
                 "predpoved_solaru_dnes_kWh": figures.get("pv_forecast_today_kwh"),
                 "baterie_domu_procent": figures.get("battery_soc"), "baterie_domu_plna_za_min": figures.get("battery_eta_min"),
                 "baterie_domu_vydrzi_min": figures.get("battery_empty_min"),
                 "dum_napaji": {"síť": "síť", "FVE": "měnič"}.get(source), "odber_domu_W": load, "auto_nabiji": figures.get("vehicle_charging"),
                 "nizky_tarif_ted": tariff.get("low"), "tarif_plati_do": at(tariff.get("until")),
                 "dalsi_nizky_tarif_od": at(tariff.get("next_low_start")), "cena_elektriny_kc_kWh": figures.get("price_kwh"),
                 "dnes": energy, "plyn_dnes_m3": (today or {}).get("gas"), "venku_C": values.get("outdoor"),
                 "tepla_voda_C": values.get("water_temperature"),
                 "topeni": control.get("text") if control.get("enabled") else None, "mistnosti": rooms,
                 "spotrebice": appliances, "upozorneni": list(self.thermostat.warnings), "neodpovida": self._silent_labels()}
        past = {"vcera": [item["text"] for item in report["findings"]], "rada_AI": report["advice"],
                "navrh": (report["proposal"] or {}).get("text"), "prijata_zmena": self.review.applied,
                "odmitnute_navrhy": self.review.refused}
        self.memory["said"] = key
        self._saying = True
        question = sentences_question(state, past, self.settings["ai_style"],
                                      [line for line in (self.memory.get("sentences") or {}).get("lines", [])
                                       if not wording.CAR_BATTERY.search(line)])
        self.entry.async_create_background_task(self.hass, self._say(question), "HEM house sentences")

    async def _say(self, question):
        try:
            answer = await self._model(question, gemini.SPOKEN, "HEM věty o domě", {"text": {"selector": {"text": {}}}})
            if lines := sentences(answer.get("text")):
                self.memory["sentences"] = {"at": round(dt_util.utcnow().timestamp()), "lines": lines}
        except Exception as err:  # the card keeps the last sentences
            _LOGGER.warning("The sentences about the house could not be asked: %s",
                            err if isinstance(err, gemini.GeminiError) else type(err).__name__)
        finally:
            self._saying = False
            self.save_soon()
            self.refresh()

    def set_ai_key(self, key):
        self.ai_key, self.ai_key_ok = key, False
        self.settings = self._stored()
        # Asked again today, now that it can be.
        self.memory.pop("review_ai", None)
        self.memory.pop("said", None)
        self.save_soon()

    async def test_ai_key(self):
        """A short question with nothing about the house, to see that Gemini takes the key."""
        from homeassistant.helpers.aiohttp_client import async_get_clientsession
        try:
            async with asyncio.timeout(60):
                await gemini.ask(async_get_clientsession(self.hass), self.ai_key,
                                 "Odpověz v poli advice jedním slovem: ano.", gemini.PING)
        except gemini.GeminiError as err:
            self.ai_key_ok = False
            self.save_soon()
            _LOGGER.warning("Gemini did not take the test question: %s", err)
            return False, f"Google klíč nebo dotaz nepřijal: {err}"
        except Exception as err:  # no connection, no answer, another shape of it
            _LOGGER.warning("Gemini could not be tested: %s", type(err).__name__)
            return False, f"Gemini se nepodařilo zeptat ({type(err).__name__})."
        self.ai_key_ok = True
        self.save_soon()
        return True, "Klíč funguje, Gemini odpověděl."

    async def _model(self, question, schema, task, structure):
        """Gemini with the person's key, else the model Home Assistant has chosen for its AI tasks."""
        async with asyncio.timeout(90):
            if self.ai_key:
                from homeassistant.helpers.aiohttp_client import async_get_clientsession
                answer = await gemini.ask(async_get_clientsession(self.hass), self.ai_key, question, schema)
                self.ai_key_ok = True
                return answer
            response = await self.hass.services.async_call("ai_task", "generate_data", {
                "task_name": task, "instructions": question, "structure": structure,
            }, blocking=True, return_response=True)
        return response["data"]

    async def _ask(self, day, question):
        """The daily review of the model; when it fails, the card says where to look."""
        field = lambda kind, **extra: {"selector": {kind: extra}}  # noqa: E731
        try:
            self.review.answer(day, await self._model(question, gemini.SCHEMA, "HEM denní vyhodnocení", {
                "advice": field("text"), "setting": field("text"), "value": field("number", mode="box", step="any"),
                "why": field("text")}))
        except Exception as err:  # whatever the model does, the rules go on
            # Only the kind of the failure: the request carries the key.
            _LOGGER.warning("The daily review could not ask the model: %s",
                            err if isinstance(err, gemini.GeminiError) else type(err).__name__)
            where = "klíč od Googlu v nastavení topení" if self.ai_key else "v HA Nastavení → AI"
            self.review.answer(day, {"advice": f"Dnes se nepodařilo zeptat. Zkontroluj {where}."})
        finally:
            self._asking = False
            self.save_soon()
            self.refresh()

    def _shown_entities(self, control):
        """Where the detail finds the history of each figure."""
        if not control["enabled"]:
            return dict(self.entities)
        # An average of several has no history of its own.
        rooms = {zone["temperature"] for zone in self.thermostat.zones("sensor")}
        own = {"outdoor": self.settings["control"]["outside"], "room": rooms.pop() if len(rooms) == 1 else ""}
        return {**{field: entity for field, entity in own.items() if entity.startswith("sensor.")}, **self.entities}

    def _count(self, now, values, found):
        for field, name in (("heat_energy", "heat"), ("water_energy", "water")):
            self.counters.meter(now, field, self.entities.get(field), values[field], lambda gained, name=name: {name: gained})
        if (field := METERS.get(self.settings["source"])) is None:
            return
        entity, value, unit = self.gas_meter(values) if field == "gas_meter" else (self.entities.get(field), values[field], None)
        if value is None:
            return
        if field == "gas_meter":
            factor = gas_factor(unit, self.settings["gas"]["kwh_per_m3"])
            price = self.gas_kwh_price()
            if factor is None:
                return

            def amounts(gained):
                kwh = gained * factor
                return {"gas": gained, "gas_kwh": kwh, **({} if price is None else {"kc": kwh * price})}
        else:
            price = self.controller.supply_price()

            def amounts(gained):
                return {"kwh": gained, **({} if price is None else {"kc": gained * price})}

        def split(gained):
            share = self.counters.water_share(found)
            whole = amounts(gained)
            return {**whole, **({f"{key}_water": value * share for key, value in whole.items()} if share else {})}
        self.counters.meter(now, field, entity, value, split)

    def _run(self, now, found, values):
        """Add the time since the last look to what was running then."""
        stamp = now.timestamp()
        if self._ran is not None:
            then, was, strength = self._ran
            seconds = stamp - then
            if was in ("heating", "water") and 0 < seconds <= TICK_SECONDS * 4:
                self.counters.run(now, was, seconds, strength)
        # A burner that only waits takes no gas.
        power = values["modulation"] / 100 if values["modulation"] is not None else 1
        self._ran = (stamp, found, 0 if values["burner"] is False else max(0, power))

    def _steady(self, now, available):
        """Follow the availability only once it has lasted; the first good reading counts at once."""
        stamp = now.timestamp()
        if self._usable is None and available:
            self._usable = True
            self.memory.pop("offline", None)
        if self.settings["source"] == "none":
            self._usable = None
        if available == self._usable or not any(field in self.entities for field in MODE_FIELDS):
            self._usable_since = None
            return
        self._usable_since = self._usable_since or stamp
        if stamp - self._usable_since >= STEADY_SECONDS:
            self._usable, self._usable_since = available, None
            if available:
                self.memory.pop("offline", None)
                self.record("online", "Údaje o topení jsou znovu dostupné.")
            elif not self.memory.get("offline"):
                self.memory["offline"] = True
                self.record("offline", "Topení už 10 minut neposílá údaje.", notify="notify_offline")

    def _watch(self, now, values, found):
        """Record what has changed and return what is wrong just now."""
        warnings = []
        previous, self._previous = self._previous, {"mode": found}
        # What runs and since when, kept over a restart and a short silence so that the end can tell how long it took.
        began, stamp = self.memory.get("began"), now.timestamp()
        if found is not None and found != (began[0] if began else None):
            known = previous.get("mode") is not None
            if began and known:
                self.record(began[0] + "_end", {"heating": "Topení skončilo", "water": "Ohřev teplé vody skončil"}[began[0]]
                            + (f" po {_lasting(stamp - began[1])}." if began[1] else "."))
            text = {"heating": "Začalo topení.", "water": "Začal ohřev teplé vody."}.get(found)
            self.memory["began"] = [found, stamp if known else None] if text else None
            if text and known:
                self.record(found, text)
        if self._usable is False:
            warnings.append("Topení neposílá údaje")
        code, fault = error_code(values["last_error"])
        if code is not None and code != self.memory.get("code"):
            # The code found at the very first look is an old one.
            if "code" in self.memory:
                self.record("fault" if fault else "note", f"Topení hlásí {'poruchu' if fault else 'kód'} {code}.",
                            notify="notify_fault" if fault else None)
            self.memory["code"] = code
        pressure, low, high = values["pressure"], self.settings["low_pressure"], self.settings["high_pressure"]
        before = self.memory.get("pressure")
        # A reading around the limit does not repeat the notice.
        margin = {"low": .1 if before == "low" else 0, "high": .1 if before == "high" else 0}
        if pressure is not None:
            status = ("low" if low and pressure < low + margin["low"]
                      else "high" if high and pressure > high - margin["high"] else None)
            text = f"{pressure:.1f}".replace(".", ",") + " bar"
            if status and status != before:
                self.record("pressure", f"Tlak topné vody je {'nízký' if status == 'low' else 'vysoký'}: {text}.",
                            notify="notify_pressure")
            self.memory["pressure"] = status
            if status:
                warnings.append(f"Tlak vody je {'nízký' if status == 'low' else 'vysoký'} ({text})")
        today = now.date().isoformat()
        planned = (self.service() or {}).get("due")
        due = [task for task in [*self.settings["tasks"], *([{"label": "servis podle kotle", "due": planned}] if planned else [])]
               if task["due"] <= today]
        told = self.memory.get("tasks", [])
        for task in due:
            warnings.append(f"Údržba topení: {task['label']}")
            if [task["label"], task["due"]] not in told:
                self.record("task", f"Je čas na údržbu: {task['label']}.", notify="notify_task")
        self.memory["tasks"] = [[task["label"], task["due"]] for task in due]
        return warnings

    @callback
    def record(self, kind, text, *, notify=None, title="🔥 Topení"):
        message = {"time": dt_util.utcnow().isoformat(), "kind": kind, "text": text}
        self.messages = [message, *self.messages[:KEPT_MESSAGES - 1]]
        self.store.async_delay_save(self._snapshot, 5)
        self.hass.bus.async_fire(EVENT, message)
        # Automations written for the older integration keep working once it is gone.
        if OLD_DOMAIN not in self.hass.config.components:
            self.hass.bus.async_fire(f"{OLD_DOMAIN}_message", message)
        if notify and self.settings[notify]:
            for target in notify_targets(self.settings["notify"] or self.controller.config["ev_notify_service"]):
                # A fault and the water pressure do not wait for other notices.
                job = self._send(target, text, notify in ("notify_fault", "notify_pressure"), title)
                self.entry.async_create_background_task(self.hass, job, "HEM heating notification")

    async def _send(self, target, text, urgent=False, title="🔥 Topení"):
        if not target.startswith(SPEAKERS):
            text = f"{text}\n{dt_util.now().strftime('%H:%M')}"
        try:
            async with asyncio.timeout(8):
                await send_notice(self.hass, target, title, text,
                                  {"url": "/smart-energy", "clickAction": "/smart-energy"}, now=urgent)
        except (HomeAssistantError, TimeoutError):
            self.controller.audit.record("automatic", "appliance_notification", None, error="Oznámení se nepodařilo odeslat.")

    async def suggestion(self):
        """Settings to start with: from the older integration, else from what Home Assistant already knows."""
        old = next(iter(self.hass.config_entries.async_entries(OLD_DOMAIN)), None)
        settings, layout = {}, None
        if old is not None:
            settings = {**old.data, **old.options}
            saved = await Store(self.hass, 1, f"{OLD_DOMAIN}.{old.entry_id}.layout").async_load()
            layout = saved.get("layout") if isinstance(saved, dict) else None
        result = imported(settings, layout)
        found = find_entities(er.async_get(self.hass).entities.values(), result["mqtt_base"])
        if layout is None and "water_temperature" in found:
            result["water"] = "tank" if "water_energy" in found and self.controller.config["has_boiler"] else "flow"
        if "gas_meter" not in result["entities"]:
            meters = [state.entity_id for state in self.hass.states.async_all("sensor")
                      if state.attributes.get("device_class") == "gas"
                      and gas_factor(state.attributes.get("unit_of_measurement"), 1)]
            if len(meters) == 1:
                result["entities"]["gas_meter"] = meters[0]
        return {"settings": clean(result), "found": found, "imported": old is not None}
