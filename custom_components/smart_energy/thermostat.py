"""HEM's own heating thermostat: it reads the rooms and the weather and tells the boiler how warm the water should be.

Off until the user turns it on. It writes one thing only, the requested water temperature. Whenever it stops, it takes
its request back (0), so nothing HEM asked for is left behind in the boiler.
"""

import asyncio
from datetime import timedelta
import logging

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .drying import SHORT_SECONDS, absolute, advice, airing_minutes
from .heating import CONDITIONS, Pace, clean_thermostat, early_start, holiday, lowered, program_at, reading, wanted
from .programs import away_allowed, away_offset, resting, value_at
from .heating_control import Pulse, Regulation, ahead, share
from .room_heads import RoomHeads

_LOGGER = logging.getLogger(__name__)
SAT = "sat"
REPEAT_SECONDS = 60  # a boiler forgets a request that is not repeated
HOLD_SECONDS = 600  # a sensor that drops out is replaced by its last value for this long
STALE_SECONDS = 6 * 3600
FORECAST_SECONDS, FORECAST_LASTS = 1800, 3 * 3600
MILD = 0  # °C assumed outside once the weather has been unknown for hours
CLIMATE = f"climate.{DOMAIN}_heating"
NO_PULSE = {"pwm": False, "demand": 0}


class HeatingThermostat:
    def __init__(self, hass, entry, controller, monitor):
        self.hass = hass
        self.entry = entry
        self.controller = controller
        self.monitor = monitor
        self.regulation = Regulation()
        self.pulse = Pulse()
        self.pace = Pace()
        self.heads = RoomHeads(hass, entry, self)
        self.airings, self._opened = {}, {}  # past airings of the zones and the windows open now
        self._forecast, self._forecast_at, self._forecast_asked = [], None, None
        self.published = {"enabled": False}
        self.warnings = []
        self._aired = set()  # windows that count as open
        self._seen = {}  # the last good reading of each entity and when it was
        self._started = None
        self._sent = None  # what the boiler was last asked for; None while HEM asks for nothing
        self._entity = None
        self._sent_at = 0
        self._sending = None
        self._lock = asyncio.Lock()
        self._failures = self._overruled = 0
        self._told = set()
        self._demand = False
        self._closed = False

    def load(self, data, heads=None, pace=None, airings=None):
        self.airings = airings or {}
        self.regulation = Regulation(data)
        self.pace = Pace(pace)
        self.heads.load(heads)

    async def async_set_room(self, key, **changes):
        """A change by hand on the thermostat of one room; it lasts until the program of the room moves on."""
        self.heads.set(key, **changes)
        self.controller.audit.record("settings", "heating_target", CLIMATE, details={
            "room": key, **{name: value for name, value in changes.items() if value is not None}})
        self.monitor.save_soon()
        self.monitor.refresh()

    @property
    def control(self):
        control = self.monitor.settings["control"]
        # No water to regulate without a source of heat; the choice waits for its return.
        idle = self.monitor.settings["source"] == "none" and control["output"] == "water"
        return {**control, "enabled": False} if idle else control

    @property
    def stored(self):
        try:
            return clean_thermostat(self.entry.options.get("heating_thermostat"))
        except ValueError:
            return clean_thermostat(None)

    @property
    def programmed(self):
        program = self.control["program"]
        return program["enabled"] and bool(program["rows"])

    def mode(self):
        """off, home, away, or hand for a temperature turned until the program moves on. At home the program decides when there is one."""
        aim, stored = self.aim(), self.stored
        if not stored["on"]:
            return "off"
        if stored["hold"]:
            return "away"
        # An axis that never changes: what was turned by hand back to its value is home again.
        steady = not aim["until"] and aim["target"] == program_at(self.control["program"], self.control["home"], dt_util.now())[0]
        return "home" if aim["following"] or steady else "hand"

    async def async_set_mode(self, mode):
        """home or away. Whoever leaves does not want the program to heat the empty house."""
        if mode == "away":
            await self.async_set(target=lowered(self.control["home"], self.control), on=True, hold=True)
        elif self.programmed or holiday(self.control, dt_util.now()):
            await self.async_set(on=True, program=True)
        else:
            await self.async_set(target=self.control["home"], on=True)

    def sat_entry(self):
        """Smart Autotune Thermostat, unless the user has disabled it. Two regulators would fight over the boiler."""
        return next((entry for entry in self.hass.config_entries.async_entries(SAT)
                     if entry.disabled_by is None and entry.source != "ignore"), None)

    def aim(self):
        return wanted(self.stored, self.control, dt_util.now())

    async def async_set(self, *, target=None, on=None, hold=False, program=False):
        """A new target lasts until the program moves on, with hold until the user changes it; program gives the word back to it."""
        async with self.controller.action_lock:
            stored = self.stored
            changes = {key: value for key, value in (("target", target), ("on", on)) if value is not None}
            if target is not None:
                changes.update(at=round(dt_util.utcnow().timestamp()), hold=hold)
            if program:
                changes.update(at=0, hold=False)
            settings = clean_thermostat({**stored, **changes})
            if self.hass.config_entries.async_update_entry(
                    self.entry, options={**self.entry.options, "heating_thermostat": settings}):
                self.controller.audit.record("settings", "heating_target", CLIMATE, details=settings)
        self.monitor.refresh()

    # Reading

    def _temperature(self, entity):
        """(temperature, target) of a sensor, a thermostat or the weather; None for what is missing or too old."""
        state = self.hass.states.get(entity) if entity else None
        if state is None or state.state in ("unavailable", "unknown"):
            return None, None
        if (dt_util.utcnow() - state.last_reported).total_seconds() > STALE_SECONDS:
            return None, None
        domain, attributes = entity.partition(".")[0], state.attributes
        if domain == "sensor":
            return reading(state.state, attributes.get("unit_of_measurement"), "°C"), None
        unit = attributes.get("temperature_unit") or self.hass.config.units.temperature_unit
        if domain == "weather":
            return reading(attributes.get("temperature"), unit, "°C"), None
        target = None if state.state == "off" else reading(attributes.get("temperature"), unit, "°C")
        return reading(attributes.get("current_temperature"), unit, "°C"), target

    def _held(self, entity, now, seconds):
        value, _target = self._temperature(entity)
        if value is not None:
            self._seen[entity] = (now, value)
            return value
        at, value = self._seen.get(entity, (None, None))
        return value if at is not None and now - at < seconds else None

    def held(self, entity, now):
        return self._held(entity, now, HOLD_SECONDS)

    def _home(self, now):
        """The temperature at home: the average of the zones that drive the boiler, else the thermostat chosen before there were zones."""
        zones = self.zones("sensor")
        # A room that is being aired says nothing about the house; with all of them aired the last word is theirs.
        zones = [zone for zone in zones if not self._open(zone["window"])] or ([] if self.control["room"] else zones)
        found = [self._held(entity, now, HOLD_SECONDS)
                 for entity in dict.fromkeys(zone["temperature"] for zone in zones) or [self.control["room"]]]
        found = [value for value in found if value is not None]
        return round(sum(found) / len(found), 2) if found else None

    def _humidity(self):
        """The humidity at home: the average of the zones."""
        found = [self._percent(entity) for entity in dict.fromkeys(zone["humidity"] for zone in self.monitor.settings["control"]["zones"])]
        found = [value for value in found if value is not None]
        return round(sum(found) / len(found)) if found else None

    def _percent(self, entity):
        state = self.hass.states.get(entity) if entity else None
        return reading(state.state, state.attributes.get("unit_of_measurement"), "%") if state is not None else None

    def _outside(self, now):
        """The temperature outside: a sensor of the house, else the weather."""
        control = self.control
        found = self._held(control["outside"], now, STALE_SECONDS)
        return self._held(control["weather"], now, STALE_SECONDS) if found is None else found

    def _outside_humidity(self):
        control = self.monitor.settings["control"]
        found = self._percent(control["outside_humidity"])
        state = self.hass.states.get(control["weather"]) if found is None and control["weather"] else None
        found = reading(state.attributes.get("humidity"), "%", "%") if state is not None else found
        return None if found is None else round(found)

    def _weather(self, outside, now, emitter):
        """The outdoor temperature to heat for, with the reasons; None without a forecast."""
        entity = self.control["weather"]
        if not entity or outside is None:
            return None
        if self._forecast_asked is None or self._forecast_asked[0] != entity or now - self._forecast_asked[1] >= (
                120 if self._forecast_at is None else FORECAST_SECONDS):
            if self._forecast_asked is None or self._forecast_asked[0] != entity:
                self._forecast, self._forecast_at = [], None
            self._forecast_asked = (entity, now)
            self.entry.async_create_background_task(self.hass, self._ask_weather(entity), "HEM weather forecast")
        if self._forecast_at is None or now - self._forecast_at > FORECAST_LASTS:
            return None
        moment = dt_util.utcnow()
        coming = [temperature for at, temperature in self._forecast if at > moment - timedelta(hours=1)]
        return ahead(outside, coming, emitter) if coming else None

    def _sky(self):
        """What the weather outside adds to the wanted temperature by the user's table."""
        state = self.hass.states.get(self.control["weather"]) if self.control["weather"] else None
        kind = CONDITIONS.get(state.state) if state is not None else None
        return {"kind": kind, "add": self.control["sky"][kind]} if kind else None

    async def _ask_weather(self, entity):
        try:
            async with asyncio.timeout(20):
                answer = await self.hass.services.async_call("weather", "get_forecasts", {"entity_id": entity, "type": "hourly"},
                                                             blocking=True, return_response=True)
            state = self.hass.states.get(entity)
            attributes = state.attributes if state is not None else {}
            unit = attributes.get("temperature_unit") or self.hass.config.units.temperature_unit
            hours = []
            for item in answer[entity]["forecast"][:48]:
                at, temperature = dt_util.parse_datetime(str(item.get("datetime"))), reading(item.get("temperature"), unit, "°C")
                if at is not None and temperature is not None:
                    hours.append((dt_util.as_utc(at), temperature))
        except (HomeAssistantError, TimeoutError, ValueError, KeyError, TypeError):
            return  # the last forecast lasts for a while, then the thermometer alone decides
        if hours and entity == self.control["weather"]:
            self._forecast, self._forecast_at = hours, dt_util.utcnow().timestamp()

    def zones(self, domain):
        """The rooms that drive the boiler: by a sensor in the common average, by a thermostat with a target of their own."""
        found = [zone for zone in self.control["zones"] if zone["drives"] and zone["temperature"].startswith(domain + ".")]
        # A room with heads has a target of its own too, unless there is nothing else to tell how warm it is at home.
        shared = [zone for zone in found if not self.heads.works(zone)]
        return shared if shared or self.control["room"] else found

    def _open(self, entity):
        """The name of a window that counts as open: it is open for a while, or closed only since a while."""
        state = self.hass.states.get(entity) if entity else None
        if state is None:
            self._aired.discard(entity)
            return None
        control, opened = self.monitor.settings["control"], state.state == "on"
        if (dt_util.utcnow() - state.last_changed).total_seconds() >= control["window_open" if opened else "window_closed"] * 60:
            (self._aired.add if opened else self._aired.discard)(entity)
        return (state.attributes.get("friendly_name") or entity) if entity in self._aired else None

    def _name(self, entity):
        state = self.hass.states.get(entity) if entity else None
        return state.attributes.get("friendly_name") if state is not None else None

    def windows(self):
        """HEM's own state of all the windows: {open: names, blocking: names}, or None without a window that answers."""
        zones = self.monitor.settings["control"]["zones"]
        states = {zone["window"]: self.hass.states.get(zone["window"]) for zone in zones if zone["window"]}
        if not any(state is not None and state.state in ("on", "off") for state in states.values()):
            return None
        names = {entity: self._open(entity) for entity in states}
        return {"open": [name for name in names.values() if name],
                "blocking": list(dict.fromkeys(names[zone["window"]] for zone in zones if zone["window_boiler"] and names.get(zone["window"])))}

    def ahead(self, aim):
        if not self.control["preheat"]:
            return None
        return early_start(aim, dt_util.now(), *self.pace.of(self.monitor.settings["emitter"]))

    def away_now(self, program):
        """Whether the record of the axis in force lets the empty house or room go down."""
        return away_allowed(program.get("rows", []), dt_util.now())

    def nobody_home(self):
        """Away by hand, or by day nothing moves anywhere in the house."""
        return bool(self.stored["hold"] or self.house_empty() is True and not self.night())

    def zone_away(self, zone, rows, now):
        """Whether Away holds for a device of a zone: nobody there, and the record of its axis allows it."""
        return away_allowed(rows, now) and (self.nobody_home() or self.absent(zone) and not self.night())

    def humidity_target(self, zone, now):
        """What the humidity axis of a zone says, moved by the step of its record in Away."""
        rows = zone["dry_program"]["rows"]
        target = value_at(rows, now, zone["dry_target"])
        if target is None or not self.zone_away(zone, rows, now):
            return target
        return min(80, max(35, target + away_offset(rows, now, 0)))

    def absent(self, zone):
        """Whether nothing has moved in the room for the set time. A silent sensor means somebody may be there."""
        state = self.hass.states.get(zone["motion"]) if zone.get("motion") else None
        return state is not None and state.state == "off" and (
            dt_util.utcnow() - state.last_changed).total_seconds() >= zone["motion_delay"] * 60

    def motion_sensors(self):
        """The sensor of the whole house, or else those of the zones."""
        control = self.control
        return [control["house_motion"]] if control["house_motion"] else [
            zone["motion"] for zone in control["zones"] if zone["motion"]]

    def came_home(self):
        """End being away once something starts to move; True when it did."""
        stored, control = self.stored, self.control
        if not (control["enabled"] and stored["on"] and stored["hold"]):
            return False
        after = stored["at"] + control["away_return_after"] * 60
        if not any((state := self.hass.states.get(entity)) is not None and state.state == "on"
                   and state.last_changed.timestamp() >= after for entity in self.motion_sensors()):
            return False
        back = ({"at": 0} if self.programmed or holiday(control, dt_util.now())
                else {"at": round(dt_util.utcnow().timestamp()), "target": control["home"]})
        settings = clean_thermostat({**stored, **back, "hold": False})
        if self.hass.config_entries.async_update_entry(
                self.entry, options={**self.entry.options, "heating_thermostat": settings}):
            self.controller.audit.record("automatic", "heating_target", CLIMATE, details=settings)
        return True

    def house_empty(self):
        """True when nothing moves anywhere, False when something does, None without a sensor that answers."""
        control = self.control
        known = [entity for entity in self.motion_sensors()
                 if (state := self.hass.states.get(entity)) is not None and state.state in ("on", "off")]
        if not known:
            return None
        return all(self.absent({"motion": entity, "motion_delay": control["house_motion_delay"]}) for entity in known)

    def night(self):
        """Whether the program of the house asks for the basic temperature now. Sleeping people do not move."""
        control = self.control
        program = control["program"]
        now = dt_util.now()
        return bool(program["enabled"]) and resting(program["rows"], now, program_at(program, control["sleep"], now)[0])

    def house_lowered(self):
        # Where the axis forbids Away, its record says so; see away_now.
        return self.control["enabled"] and self.house_empty() is True and not self.night()

    def aired(self, entity):
        return self._open(entity) is not None

    def _air(self, zone, temperature, humidity):
        """Water in the air of a room, what to do with its window and the last airings."""
        now = dt_util.utcnow()
        state = self.hass.states.get(zone["window"]) if zone["window"] else None
        history = self.airings.get(zone["id"], [])
        opened = self._opened.get(zone["id"])
        window_open = state is not None and state.state == "on"
        outdoor = self._outside(now.timestamp())
        inside, outside = absolute(temperature, humidity), absolute(outdoor, self._outside_humidity())
        wind = self.monitor._wind()
        if window_open and not opened:
            planned = airing_minutes(inside, outside, temperature, outdoor, wind) if inside is not None and outside is not None else None
            self._opened[zone["id"]] = (state.last_changed, humidity, planned)
        elif state is not None and state.state == "off" and opened:
            del self._opened[zone["id"]]
            seconds = round((state.last_changed - opened[0]).total_seconds())
            if seconds >= 30:
                history = self.airings[zone["id"]] = [
                    {"at": round(opened[0].timestamp()), "seconds": seconds, "before": opened[1], "after": humidity,
                     **({"planned": opened[2]} if opened[2] else {})}, *history][:5]
                self.monitor.save_soon()
        # The sensor is slow, so what the airing has done shows only some minutes after the window is shut.
        if history and state is not None and state.state == "off" and now.timestamp() - history[0]["at"] - history[0]["seconds"] < 600 \
                and history[0]["after"] != humidity:
            history[0]["after"] = humidity
            self.monitor.save_soon()
        last = next((found for found in history if found["seconds"] >= SHORT_SECONDS), None)
        found = advice(
            temperature=temperature, wind=wind, planned=self._opened.get(zone["id"], (None, None, None))[2],
            inside=inside, outside=outside, humidity=humidity, window_open=window_open,
            opened_for=(now - state.last_changed).total_seconds() if window_open else 0,
            since_aired=now.timestamp() - last["at"] - last["seconds"] if last else None, outdoor_temperature=outdoor,
        ) if state is not None else None
        dryers = getattr(self.controller, "dryers", None)
        dryer = dryers.published.get(zone["id"]) if dryers else None
        climates = getattr(self.controller, "climates", None)
        ac = climates.published.get(zone["id"]) if climates else None
        return {**({"absolute": inside, "outside_absolute": outside} if inside is not None else {}),
                **({"air": found} if found else {}), **({"airings": history} if history else {}),
                **({"dryer": dryer} if dryer else {}), **({"ac": ac} if ac else {})}

    def rooms(self):
        """What the rooms measure, for the rules of the appliances; "*" stands for every window of the house."""
        control, result = self.monitor.settings["control"], []

        def window(entity):
            state = self.hass.states.get(entity) if entity else None
            return None if state is None or state.state not in ("on", "off") else "open" if self.aired(entity) else "closed"
        def seen(entity):
            """What the sensor says this moment; the heating itself waits before it believes it."""
            state = self.hass.states.get(entity) if entity else None
            return {"on": "open", "off": "closed"}.get(state.state) if state is not None else None
        for index, zone in enumerate(control["zones"]):
            state = self.hass.states.get(zone["humidity"]) if zone["humidity"] else None
            measured = self.hass.states.get(zone["temperature"]) if zone["temperature"] else None
            humidity = reading(state.state, state.attributes.get("unit_of_measurement"), "%") if state is not None else None
            temperature = self._temperature(zone["temperature"])[0] if zone["temperature"] else None
            result.append({
                **self._air(zone, temperature, humidity),
                "id": zone["id"], "name": zone["name"] or measured and measured.attributes.get("friendly_name") or self._name(zone["window"]) or f"TH zóna {index + 1}",
                "temperature": temperature,
                "humidity": humidity,
                "window": window(zone["window"]),
                "window_now": seen(zone["window"]),
                **({"motion": "away" if self.absent(zone) else "here"} if zone["motion"] else {}),
                **({"heating": self.heads.published[zone["id"]]} if zone["id"] in self.heads.published else {})})
        windows = [found for found in map(window, dict.fromkeys(zone["window"] for zone in control["zones"])) if found]
        if windows:
            result.append({"id": "*", "name": "celý dům", "temperature": None, "humidity": None,
                           "window": "open" if "open" in windows else "closed"})
        return result

    def _window(self):
        """The window that stops the heating: one chosen to block the boiler, or those of all the averaged rooms when nothing else tells the temperature."""
        found = next((name for name in (self._open(zone["window"]) for zone in self.control["zones"] if zone["window_boiler"]) if name), None)
        rooms = [self._open(zone["window"]) for zone in self.zones("sensor")]
        return found or (rooms[0] if rooms and all(rooms) and not self.control["room"] else None)

    def _blocked(self, values):
        """(why HEM must not regulate, whether to take its request back)."""
        alone = self.control["output"] == "pwm"
        if not alone and self.sat_entry() is not None:
            return "Kotel řídí SAT. V Nastavení → Zařízení a služby ho zakaž, pak převezme řízení HEM.", False
        if not self.controller.active:
            return "Řízení HEM je vypnuté.", True
        if alone:
            return None, False
        entity = self.monitor.entities.get("target", "")
        if not entity.startswith("number."):
            return "Kotel nemá entitu number pro požadovanou teplotu vody.", True
        state = self.hass.states.get(entity)
        if state is None or state.state == "unavailable" or values["supply"] is None:
            return "Kotel neodpovídá.", False
        if values["heating_enabled"] is False:
            return "Vytápění je vypnuté přímo v kotli.", True
        return None, False

    # Regulation

    @callback
    def look(self, values, found):
        """Once per tick. A mistake here must not leave the boiler with an old request."""
        try:
            self._look(values, found)
        except Exception:
            _LOGGER.exception("The heating thermostat failed")
            self.failed()
        try:
            self.heads.look(found, values is not None and self.controller.active)
            self.warnings += self.heads.warnings
        except Exception:
            _LOGGER.exception("The heads of the rooms failed")

    @callback
    def failed(self):
        self._withdraw()
        self.pulse.stop()
        if self.published.get("enabled"):
            self.published = {**self.published, **NO_PULSE, "state": "blocked", "text": "Regulace selhala, podrobnosti jsou v logu.", "setpoint": None}

    def _look(self, values, found):
        now = dt_util.utcnow().timestamp()
        self.warnings = []
        control = self.control
        if values is None or not control["enabled"]:
            self._withdraw()
            self.pulse.stop()
            self._started = None
            # The card shows how warm it is at home even while HEM does not regulate.
            self.published = {"enabled": False, "room": self._home(now) if values is not None else None, "humidity": self._humidity(),
                              "outside_humidity": self._outside_humidity()}
            return
        self._started = self._started or now
        self.came_home()
        stored, aim = self.stored, self.aim()
        alone = control["output"] == "pwm"
        shown = {"enabled": True, "entity": CLIMATE, "output": control["output"], **NO_PULSE, "on": stored["on"], "target": aim["target"],
                 "program": {**aim, "enabled": self.programmed}, "windows": (self.windows() or {}).get("open", []), "presets": {"home": control["home"], "away": control["away_offset"]}, "mode": self.mode(),
                 "max_flow": control["max_flow"], "design": control["design"]}
        room = self._home(now)
        outside = self._outside(now)
        weather = self._weather(outside, now, self.monitor.settings["emitter"])
        sky = self._sky()
        shown.update(room=room, humidity=self._humidity(), outside=outside, outside_humidity=self._outside_humidity(), sky=sky)
        if weather:
            cold = aim["target"] - outside
            shown["weather"] = {**{key: round(value, 1) for key, value in weather.items()},
                                # How much more or less heat than the thermometer alone would ask for.
                                "factor": round(max(0, aim["target"] - weather["outside"]) / cold, 2) if cold >= 2 else None}
        reason, withdraw = self._blocked(values)
        waiting = now - self._started < HOLD_SECONDS
        if reason is None and (room is None or outside is None) and waiting and self._sent is None:
            self.published = {**shown, "state": "waiting", "text": "Čekám na teploty."}
            return
        lost = room is None and outside is None
        self._trouble("sensors", lost, "Chybí teplota doma i venku, HEM přestal topit.")
        self._trouble("room", room is None and not lost, "Chybí teplota doma, HEM topí jen podle počasí.")
        self._trouble("outside", outside is None and not lost, "Chybí venkovní teplota, HEM počítá s 0 °C.")
        if reason is None and lost:
            reason, withdraw = "Chybí teplota doma i venku.", True
        if reason is not None:
            self.regulation.rest(now, room)
            self.pulse.stop()
            if withdraw:
                self._withdraw()
            else:
                self._sent = None
            self._demand = False
            self.published = {**shown, "state": "blocked", "text": reason, "setpoint": None}
            return
        # Added to the target, not to the reading: the frost guard needs the real temperature.
        main = control["room"] or "home"
        # Empty rooms of the common average pull it down by their share; a temperature turned by hand stays as it is.
        shared = self.zones("sensor")
        empty, anybody = 0, self.house_empty()
        shown["house"] = None if anybody is None else "empty" if anybody else "here"
        if shown["mode"] == "home":
            # An empty house goes down whole; else only by the share of the empty rooms that count for the boiler.
            if not self.away_now(self.control["program"] if self.programmed else {}):
                empty = 0
            elif self.house_lowered():
                empty = 1
            elif shared and not self.night():
                empty = sum(zone["motion_boiler"] and self.away_now(zone.get("program", {})) and self.absent(zone)
                            for zone in shared) / len(shared)
        rows = control["program"]["rows"] if self.programmed else []
        shown["motion"] = round(away_offset(rows, dt_util.now(), control["away_offset"]) * empty, 2)
        # Ahead of a change of the program the house is steered towards it, so it is there about on time.
        early = self.ahead(aim) if shown["mode"] == "home" else None
        shown["ahead"] = early and {"target": early["goal"], "at": early["at"]}
        rooms = {main: (room, (early["target"] if early else aim["target"]) + shown["motion"] + (sky["add"] if sky else 0))}
        names = {}
        for zone in self.zones("climate"):
            entity = zone["temperature"]
            names[entity] = zone["name"]
            temperature, target = (None, None) if self._open(zone["window"]) else self._temperature(entity)
            if temperature is not None and target is not None:
                rooms.setdefault(entity, (temperature, target))
        for key, (temperature, target, name) in self.heads.demands().items():
            names[key] = name
            rooms[key] = (temperature, target)
        window = self._window()
        # An open window does not stop the heating for good: the house is kept at the temperature for it.
        if window:
            rooms = {key: (temperature, min(target, control["window_target"])) for key, (temperature, target) in rooms.items()}
        water = found == "water" and not alone
        sun = self.hass.states.get("sun.sun")
        settings = self.monitor.settings
        answer = self.regulation.step(
            now, control, settings["source"], settings["emitter"], rooms, MILD if outside is None else weather["outside"] if weather else outside,
            None if alone else values["supply"], None if alone else values["burner"], water, allowed=stored["on"],
            day=dt_util.now().date().isoformat(), dark=sun is not None and sun.state == "below_horizon")
        self._trouble("too_hot", answer["state"] == "too_hot", "Voda v topení je teplejší, než smí být. HEM topení na 10 minut zastavil.")
        if alone:
            self._withdraw()
        else:
            self._check(values, answer, now, water)
            self._ask(answer["setpoint"], now)
        lead_target = rooms[answer["lead"]][1]
        heating = answer["state"] == "heating"
        self.pace.look(now, room, None if window or water or not stored["on"] else
                       "up" if heating and room is not None and room < rooms[main][1] - .5 else None if heating else "down")
        shown["pace"] = dict(zip(("up", "down"), self.pace.of(settings["emitter"])))
        heat = share(answer["request"], lead_target, control["max_flow"], settings["emitter"]) if answer["state"] != "too_hot" else 0
        pwm = self.pulse.update(now, heat, control["period"] * 60)
        demand = answer["state"] in ("heating", "frost")
        if demand != self._demand:
            self._demand = demand
            self.controller.audit.record("automatic", "heating_start" if demand else "heating_stop", CLIMATE if alone else self._entity, details={
                "value": round(answer["request"]) if demand else 0})
        lead = self.hass.states.get(answer["lead"])
        self.published = {
            **shown, "state": answer["state"], "text": self._text(answer, window, stored["on"], control["window_target"]), "cycling": answer["cycling"], "window": window,
            "setpoint": self._sent, "pwm": pwm, "demand": round(heat * 100), "duty": None if answer["duty"] is None else round(answer["duty"] * 100),
            "lead": None if len(rooms) == 1 else "průměr doma" if answer["lead"] == main and self.zones("sensor")
                else names.get(answer["lead"]) or (lead.attributes.get("friendly_name") if lead else None) or None,
            **{key: None if answer[key] is None else round(answer[key], 1) for key in ("request", "curve", "error", "p", "i", "d")}}

    @staticmethod
    def _text(answer, window, on, aired):
        if answer["state"] == "frost":
            return "Chrání dům před mrazem."
        if answer["state"] == "too_hot":
            return "Voda je moc horká, topení chvíli stojí."
        if not on:
            return "Topení je vypnuté, hlídá se jen mráz."
        if window:
            degrees = f"{aired:g}".replace(".", ",")
            return f"Otevřené okno: {window}. Dům se drží jen na {degrees} °C."
        if answer["state"] == "idle":
            return "Doma je tepleji než cíl, kotel stojí, dokud teplota neklesne." if answer["warm"] else "Teplo teď není potřeba."
        if answer["cycling"] and not answer["setpoint"]:
            return "Malá potřeba tepla, kotel mezi zátopy odpočívá."
        return "Malá potřeba tepla, kotel topí v delších zátopech." if answer["cycling"] else "Topí podle počasí a teploty doma."

    def _check(self, values, answer, now, water):
        limit = values["supply_limit"]
        if limit and answer["request"] and answer["request"] > limit + 1:
            self.warnings.append(f"Kotel dovolí vodu jen do {limit:.0f} °C, HEM chce {answer['request']:.0f} °C")
        # Compared just before the next repeat, when the boiler has had time to report the last one.
        if self._sent is not None and values["target"] is not None and now - self._sent_at >= REPEAT_SECONDS - 5 and not water:
            self._overruled = self._overruled + 1 if abs(values["target"] - self._sent) > 1 else 0
        self._trouble("overruled", self._overruled >= 5, "Teplotu vody v kotli mění i něco jiného, třeba termostat na zdi.")
        self._trouble("refused", self._failures >= 5, "Kotel nepřijímá požadovanou teplotu vody.")

    def _trouble(self, key, holds, text):
        if holds:
            self.warnings.append(text.rstrip("."))
            if key not in self._told:
                self._told.add(key)
                self.monitor.record("control", text, notify="notify_fault")
        else:
            self._told.discard(key)

    # Commands

    def _ask(self, setpoint, now):
        self._entity = self.monitor.entities["target"]
        attributes = self.hass.states.get(self._entity).attributes
        step = attributes.get("step") or 1
        value = round(setpoint / step) * step
        if value:
            value = max(attributes.get("min", 0), min(attributes.get("max", 100), value))
        sent = self._sent
        # A request on the edge between two degrees does not jump there and back.
        if sent and value and abs(setpoint - sent) < .7 * step:
            value = sent
        if value != sent or now - self._sent_at >= REPEAT_SECONDS:
            self._sent, self._sent_at = value, now
            self._send(value)

    def _withdraw(self):
        """Take the request back, once."""
        if self._sent is None:
            return
        self._sent, self._demand, self._overruled = None, False, 0
        self.controller.audit.record("automatic", "heating_release", self._entity)
        self._send(0)

    def _send(self, value):
        if self._closed:
            return
        self._sending = self.entry.async_create_background_task(self.hass, self._write(self._entity, value), "HEM heating request")

    async def _write(self, entity, value):
        async with self._lock:
            try:
                async with asyncio.timeout(8):
                    await self.hass.services.async_call("number", "set_value", {"entity_id": entity, "value": value}, blocking=True)
                self._failures = 0
            except (HomeAssistantError, TimeoutError, ValueError) as err:
                self._failures += 1
                if self._failures in (1, 5):
                    self.controller.audit.record("automatic", "set_value", entity, details={"value": value},
                                                 error=str(err) or type(err).__name__)

    async def close(self):
        """HEM or Home Assistant is going down: nobody would look after the request any more."""
        if self._closed:
            return
        self._closed = True
        await self.heads.close()
        if self._sent is not None:
            self._sent = None
            await self._write(self._entity, 0)
