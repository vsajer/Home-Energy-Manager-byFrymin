"""Read Home Assistant entities and serialize changes across all actuators."""

import asyncio
from collections import deque
from dataclasses import replace
from datetime import timedelta
from math import isclose, isfinite
from time import monotonic
from types import SimpleNamespace

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.sun import get_astral_event_date
from homeassistant.util import dt as dt_util

from .agenda import appliance_event, battery_charge
from .allocation import allocate
from .alarms import active_warning, alarm_status, code_and_text, code_name
from .charge_plan import advance as advance_plan, holds as plan_holds, new_plan, worth_saving
from .costs import clean as clean_prices, flows, period_for, price_history, unit_price
from .const import CONTROL_DEFAULTS, ENTITY_DOMAINS, SOURCE_ROLES, SPEAKERS, notify_targets
from .departure import plan_departure
from . import learning, water_rules
from .device_rules import decide
from .zone_ac import ZoneClimates
from .zone_dryer import ZoneDryers
from .history import CHARGING_MIN_W, source_category, counts_hours, run_limits
from .entity_roles import quantity_value, vehicle_climate_active
from .indicator import Indicator
from .manual import manual_service
from .outlets import Outlet, OutletPlan, START_MARGIN_W, ranked_outlets, shed_choice
from .appliance_rules import ApplianceRun, DOMAINS, conditions_hold, finite, matches, references
from .thermostats import (boosted, command_calls, overload_hold, rule_command, target_call, thermostat_of,
                          window_of, window_open)
from .notify_out import amount, length, send_notice, sign
from .tariff import intervals as tariff_intervals, level as tariff_level, plan as tariff_plan
from .sentences import SentenceMemory, sentence_references
from .priority import PriorityScores, ranking_key
from .wallbox_notifications import WallboxNotifications
from .policy import (
    EVInput, EVPlan, GRID_VOLTAGE_V, IDLE_STATUSES, KNOWN_STATUSES, MIN_A, NIGHT_TARIFF_DELAY,
    NO_BATTERY_RULES, SOURCE_IDLE_SECONDS, SOURCE_SETTLE_SECONDS, battery_empty, battery_eta, grid_charge, plan_ev,
    plan_solar, appliances_off_inverter, resting_source, snap_limit,
)

RAMP_DELAYS = {"solar": "ev_solar_step_s", "night": "ev_night_step_s",
               "departure": "ev_preheat_step_s", "manual": "ev_manual_step_s"}
CURRENT_ACK_SECONDS = 20
CURRENT_ATTEMPTS = 3
# Bursts of state changes are coalesced into one evaluation per this many seconds.
EVALUATION_GAP_SECONDS = 1.0
# The house load that a grid estimate remembers: how often and how far back.
HOUSE_SAMPLE_S = 10
HOUSE_WINDOW_S = 600
# Grid current per ampere of battery charging current, measured on a 51 V battery.
BATTERY_GRID_A_PER_A = 0.38
BATTERY_GRID_A_UNKNOWN = 8
# A charge stopped for lack of room on the grid waits this long before the next try.
BATTERY_HOLD_S = 600
BOILER_GRID_HOLD_S = 600  # the changeover stays put between two heating cycles
PREHEAT_GRID_DELAY_S = 60  # a passing cloud does not move the house for a preheat
CAR_LIMIT_ACK_SECONDS = 900  # a car that never takes a sent charge limit keeps its own

class EnergyController:
    def __init__(self, hass, entry, audit, statistics=None, history=None, costs=None):
        self.hass = hass
        self.entry = entry
        self.audit = audit
        self._why = {}  # what the regulator was reacting to, per command, for the log
        self.statistics = statistics
        self.history = history
        self.costs = costs
        self.heating = None  # the HeatingMonitor, set by the integration once it is loaded
        self.entities = {role: entry.data.get(role) for role in ENTITY_DOMAINS}
        self.config = {**CONTROL_DEFAULTS, **entry.options, "control_outlets": True}
        self.outlet_settings = self._allowed_outlets(entry.options.get("outlets", []))
        self.listeners = []
        self.diagnostics = {"ev": {}, "boiler": {}, "outlets": {}, "heating": {}}
        self.dryers = ZoneDryers(hass, self)
        self.climates = ZoneClimates(hass, self)
        self._unsubscribe_states = None
        self._unsubscribe_tick = None
        self._unsubscribe_indicator = None
        self._unsubscribe_notifications = None
        self._notifications = WallboxNotifications(self)
        self.water = None  # what the rules of the water say; None until they are read
        self._device_memory = {"ev": SentenceMemory(), "boiler": SentenceMemory(), "battery": SentenceMemory()}
        self._device_index = {}
        self._tariff_warned = None
        self._thermostat_holds = {}
        self._regulator_sent = {}  # last rule command per appliance, so a manual change stays
        self._regulator_context = None  # measurements of this round for _follow_regulators
        self._ev_forced = None
        self._charge_plan = entry.options.get("charge_plan")
        self._ev_stop = False
        self._outlet_generation = 0
        self._appliance_runs = {}
        self._task = None
        self._background = set()
        self._last_evaluation = float("-inf")
        self._pending = False
        self._running = False
        self._attempts = {}
        self._errors = {}
        self._indicators = {}
        self._priorities = PriorityScores()
        self._scores = {}
        self._eps_tripped = False
        self._eps_safe_since = None
        self._idle_since = None
        self._source_pending_until = 0
        self._house_samples = deque()
        # The load remembered when the house was moved to the grid outlives a restart. A house put there
        # by hand has the last one seen on the inverter, or nothing could be estimated until it returns.
        kept = entry.options.get("ats_to_grid")
        if kept is None and costs is not None:
            kept = costs.house_base()
        if kept is not None:
            self._house_samples.append((monotonic(), kept))
        self._house_base = self._house_w = None
        self._known_w = 0
        # How much of what the inverter delivers it takes from the grid just now, 0 to 1.
        self._grid_share = 0
        self._solar_ready_since = None
        self._increase_since = None
        self._restore_mode = None
        self._restore_cause = None
        self._boiler_pending = None
        self._boiler_recovery_since = None
        self._outlet_ready = None
        self._outlet_ready_since = 0
        self._outlet_last_command = float("-inf")
        self._last_power_command = float("-inf")
        self._last_wallbox_readings = {}
        self._current_request = None
        self._reset_current = False
        self._ev_previous = None
        self._thermal_state = "normal"
        self._thermal_recovery_since = None
        self._preheat_climate_on = None
        self._auto_preheat_reason = ""
        self._preheat_short_since = None
        self._limit_seen = None  # charge limit entity, its value and ours when last compared
        self._limit_sent = None
        self._charge_samples = deque()
        self.battery_eta_min = None
        self.battery_empty_min = None
        self._battery_charging = False
        self._battery_charge_reason = ""
        self._battery_hold_until = 0
        self._battery_forced = False  # the ON position of the battery charging selector
        self._boiler_grid_until = 0
        self._relay_press_until = 0
        self._battery_wanted = False  # charging really asked for, not just being switched off
        self._ev_ending = False  # a session left over from ON that nobody else would end
        self.action_lock = asyncio.Lock()

    @callback
    def start(self, _hass):
        self._running = True
        self._retain_statistics()
        self._watch_states()
        self._unsubscribe_notifications = self.hass.bus.async_listen(
            "mobile_app_notification_action", self._notifications.handle_action,
        )
        self._unsubscribe_tick = async_track_time_interval(self.hass, self._request, timedelta(seconds=5))
        if self.heating is not None:
            self.heating.start()
        self._request()

    def _retain_statistics(self):
        """Drop statistics of removed outlets once, not on every evaluation."""
        if self.statistics is not None:
            self.statistics.retain({"ev", "pv", "grid", "house", "other", "boiler", *(item["entity"] for item in self.outlet_settings)})

    def _allowed_outlets(self, outlets):
        reserved = {self.entities["source"], self.entities["wallbox_source"], self.entities["session"]}
        return [item for item in outlets if item["entity"].partition(".")[0] in DOMAINS
                and item["entity"] not in reserved]

    @property
    def active(self):
        return self.entry.options.get("interventions_active", False)

    @property
    def departure(self):
        return self.entry.options.get("departure_window")

    def source_solar(self):
        if not self.entities["source"]:
            return self.config["fixed_source_solar"]
        key = "ats_feedback" if self.entities["ats_feedback"] else "source"
        state = self._flag(key)
        expected = "ats_feedback_on_is_solar" if key == "ats_feedback" else "ats_on_is_solar"
        return self._resting_source() if state is None else state == self.config[expected]

    def _resting_source(self):
        """The changeover is silent: a dead inverter output still tells that the house is on the grid."""
        state = self._state("eps_voltage")
        volts = quantity_value(state, "voltage")
        if volts is None:
            return None
        reported = getattr(state, "last_reported", state.last_updated)
        return resting_source(volts, (dt_util.utcnow() - reported).total_seconds())

    def source_ready(self):
        return (self.source_solar() is not None
                and (not self.entities["source"] or (
                    self._age("source") >= SOURCE_SETTLE_SECONDS
                    and (not self.entities["ats_feedback"] or self._age("ats_feedback") >= SOURCE_SETTLE_SECONDS)
                    and (not self.entities["ats_feedback"] or (
                        self._flag("source") is not None
                        and (self._flag("source") == self.config["ats_on_is_solar"]) == self.source_solar()
                    ))
                ))
                and monotonic() >= self._source_pending_until)

    def position_trusted(self):
        """A position sensor, or a changeover whose own state the owner declared reliable."""
        return bool(self.entities["ats_feedback"] or self.entities["source"] and self.config["ats_switch_confirms"])

    def house_source_confirmed(self):
        """A relay command alone does not prove where the house takes its power from."""
        return (not self.entities["source"] or self.position_trusted()) and self.source_ready()

    def wallbox_source_solar(self):
        """A wallbox with its own source switch does not follow the house."""
        if not self.entities["wallbox_source"]:
            return self.source_solar()
        state = self._flag("wallbox_source")
        return None if state is None else state == self.config["wallbox_source_on_is_solar"]

    def wallbox_source_ready(self):
        if not self.entities["wallbox_source"]:
            return self.house_source_confirmed()
        return (self.wallbox_source_solar() is not None
                and self._age("wallbox_source") >= SOURCE_SETTLE_SECONDS
                and monotonic() >= self._source_pending_until)

    def _eps_feeds_house(self, eps_w):
        """Without a position feedback, a loaded inverter output is what feeds the house."""
        if not self.entities["source"] or self.position_trusted():
            return False
        eps_v = self._measurement("eps_voltage", "voltage", fresh=True)
        return eps_v is not None and eps_v >= 100 and eps_w is not None and eps_w > 50

    def _known_load_w(self, outlets, heating):
        """What the boiler and the listed appliances take, wherever the house takes its power."""
        boiler_w = 0
        if self.config["has_boiler"]:
            measured = self._power("boiler_power")
            boiler_w = measured if measured is not None else self.config["boiler_w"] if heating else 0
        heater_w = 0
        if self.heating is not None and self.heating.settings["source"] in ("pump", "electric"):
            heater_w = self.heating.values.get("power") or 0
        return boiler_w + heater_w + sum(item.measured_w or 0 for item in outlets if item.entity != self.entities["boiler"])

    def _watch_house(self, data, outlets, heating):
        """Remember what the house takes on its own while the inverter still shows it."""
        known = self._known_load_w(outlets, heating)
        house_solar = self.source_solar()
        apart = self.entities["wallbox_source"] and data.source_solar is not None and data.source_solar != house_solar
        car = (0 if apart or not self.config["has_wallbox"] else data.ev_w if data.ev_w is not None
               else 0 if data.status != "charging" else None)
        clock, samples = monotonic(), self._house_samples
        # Right after a changeover the output meter may still show the empty output of before.
        if (car is not None and data.eps_w is not None and data.eps_w > car + 50
                and house_solar is True and self.house_source_confirmed()
                and (not samples or clock - samples[-1][0] >= HOUSE_SAMPLE_S)):
            # Pruned only here, so the last minutes on the inverter outlive hours on the grid.
            samples.append((clock, max(0, data.eps_w - car - known)))
            while clock - samples[0][0] > HOUSE_WINDOW_S:
                samples.popleft()
        base = sum(watts for _, watts in samples) / len(samples) if samples else None
        if house_solar is True and base is not None and self.costs is not None:
            self.costs.house_base(base)
        bypass = self._watts(self._state("house_bypass_power")) if house_solar is False else None
        if bypass is not None and car is not None:
            base = max(0, bypass - car - known)
        self._house_base = base
        self._house_w = None if base is None else base + known
        self._known_w = known

    def _returning_house_w(self, eps_w):
        """Load the inverter gets back when a house standing on the grid is switched over."""
        if self.entities["wallbox_source"] or not self.position_trusted() or self.source_solar() is not False:
            return 0
        house = self._house_w if self._house_w is not None else self._known_w + self.config["grid_reserve_w"]
        return max(0, house - (eps_w or 0))

    def _estimated_grid_a(self):
        """Current already taken from the grid, told without a main meter. None while it cannot be told."""
        house_w = 0
        if not self.entities["wallbox_source"] or self.source_solar() is False:
            if self._house_w is None:
                return None
            house_w = self._house_w
        # The meter on the inverter input sees what the house estimate does not: the battery charging.
        inverter_a = self._measurement("grid_current", "current") if self.entities["grid_current"] else None
        if inverter_a is None:
            if self._flag("grid_relay") is not False:
                return None
            inverter_a = 0
        return inverter_a + (house_w + self.config["grid_reserve_w"]) / GRID_VOLTAGE_V

    def grid_capacity(self, requested, session, observed=None):
        if self.config["grid_estimate"] and self.config["phases"] == 1:
            used = self._estimated_grid_a()
            return used is not None and used + requested <= self.config["grid_limit_a"]
        phases = ("grid_current",) if self.config["phases"] == 1 else ("grid_current", "grid_current_l2", "grid_current_l3")
        if len({self.entities.get(phase) for phase in phases}) != len(phases):
            return False
        # The total power confirms already-used current on a single phase only.
        ev_w = self._power("ev_power") if session and len(phases) == 1 else None
        running_a = min(observed or requested, ev_w / GRID_VOLTAGE_V) if ev_w is not None else 0
        # During an existing multiphase session a lower command adds no new load.
        if len(phases) > 1 and session and observed is not None and requested <= observed:
            running_a = requested
        for phase in phases:
            amps = self._measurement(phase, "current", fresh=True)
            if amps is None or amps + max(0, requested - running_a) > self.config["grid_limit_a"]:
                return False
        return True

    def _grid_available_amps(self, maximum, data):
        using_grid = data.session is True and data.source_solar is False
        observed = self._numeric("current")
        for requested in range(maximum, MIN_A - 1, -1):
            amps = self._supported_current(requested)
            if amps is not None and self.grid_capacity(amps, using_grid, observed):
                return amps
        return 0

    def _night_grid_plan(self, plan, data):
        if plan.mode != "night" or not plan.amps:
            return plan
        amps = self._grid_available_amps(plan.amps, data)
        if not amps:
            return replace(plan, source_solar=None, amps=0, reason="Síť nemá potvrzenou proudovou rezervu ani pro 6 A")
        return plan if amps == plan.amps else replace(plan, amps=amps, reason="Omezuji proud podle rezervy sítě")

    def save_charge_plan(self, plan):
        options = dict(self.entry.options)
        if plan is None:
            options.pop("charge_plan", None)
        else:
            options["charge_plan"] = plan
        self.hass.config_entries.async_update_entry(self.entry, options=options)

    def set_charge_plan(self, delay_s, stop_s, stop_kwh):
        """Start later and stop by itself; zeros for everything cancel the plan."""
        if delay_s or stop_s or stop_kwh:
            if not self._running or not self.active:
                raise ValueError("Plán nabíjení vyžaduje aktivní řízení HEM.")
            self._charge_plan = new_plan(dt_util.utcnow().timestamp(), delay_s, stop_s, stop_kwh)
        else:
            self._charge_plan = None
        self.save_charge_plan(self._charge_plan)
        self.audit.record("settings", "mode_change",
                          details={"charge_plan": bool(self._charge_plan)})
        self._request()

    def drop_finished_plan(self):
        """A new press of a mode button asks to charge again."""
        if self._charge_plan and self._charge_plan["done"]:
            self._charge_plan = None
            self.save_charge_plan(None)

    def _charge_hold(self, now, data):
        if self._charge_plan is None:
            return None
        before = self._charge_plan
        self._charge_plan = advance_plan(before, now, data.ev_w, data.connected)
        if worth_saving(before, self._charge_plan):
            self.save_charge_plan(self._charge_plan)
        return plan_holds(self._charge_plan, now)

    def save_departure(self, window):
        options = dict(self.entry.options)
        if window is None:
            options.pop("departure_window", None)
        else:
            options["departure_window"] = window
        self.hass.config_entries.async_update_entry(self.entry, options=options)

    def set_departure(self, minutes, start=None, *, automatic=False):
        if not self._running or not self.active:
            raise ValueError("Příprava vozidla vyžaduje aktivní režim.")
        if minutes == 0:
            if self.departure and self.departure["until"]:
                self.save_departure({**self.departure, "until": 0})
                self.audit.record("settings", "departure_cancel")
        else:
            if self.departure:
                raise ValueError("Okno přípravy už existuje.")
            if self._flag("connected") is not True:
                raise ValueError("Připoj vozidlo k wallboxu.")
            if self._flag("session") is not False or self._value("ev_status") not in IDLE_STATUSES:
                raise ValueError("Wallbox musí být dostupný a bez aktivní relace.")
            if not self.wallbox_source_ready():
                raise ValueError("Počkej na ustálenou a dostupnou polohu zdroje.")
            solar = self.wallbox_source_solar()
            if solar is False and start is None and not self.grid_capacity(MIN_A, False):
                raise ValueError("Síť nemá potvrzenou proudovou rezervu pro 6 A.")
            if self._supported_current(MIN_A) != MIN_A or self._numeric("current") is None:
                raise ValueError("Wallbox musí podporovat nastavení 6 A.")
            now = dt_util.utcnow().timestamp()
            if start is not None and not now - 30 <= start <= now + 86400:
                raise ValueError("Začátek zvol v následujících 24 hodinách.")
            start = max(start or now, now)
            self.save_departure({"start": start, "until": start + minutes * 60, "started": False,
                                 "solar": solar, "session": self.entities["session"], "owns_session": False,
                                 "automatic": automatic})
            self._solar_ready_since = self._increase_since = None
            self.audit.record("automatic" if automatic else "settings", "departure_start", self.entities["session"],
                              details={"minutes": minutes, "grid": not solar})
        self._request()

    def _auto_preheat(self, data, climate):
        # Some car integrations expose the selected climate mode before the HVAC action.
        state = self._value("vehicle_climate")
        climate_on = True if state in {"heat", "cool", "heat_cool", "dry", "fan_only"} else climate
        if climate_on is None:
            return
        starting = self._preheat_climate_on is False and climate_on
        self._preheat_climate_on = climate_on
        if not climate_on:
            self._auto_preheat_reason = ""
        if not (starting and self.active and self.config["control_ev"]
                and self.config["ev_auto_preheat"] and not self.departure):
            return
        # A charger at rest may call itself asleep; a car plugged into it can be prepared all the same.
        if data.connected is not True or data.status not in IDLE_STATUSES or data.session is not False:
            self._auto_preheat_reason = "Automatický předehřev se nespustil. Vyžaduje připojené auto a volný wallbox."
            return
        try:
            self.set_departure(self.config["ev_auto_preheat_minutes"], automatic=True)
        except ValueError as err:
            self._auto_preheat_reason = str(err)

    def _preheat_grid_fits(self):
        """The house and 6 A for the car stay under the grid limit once both stand on the grid."""
        if self._house_w is None:
            return False
        if not (self.config["grid_estimate"] and self.config["phases"] == 1):
            return self.grid_capacity(self._house_w / GRID_VOLTAGE_V + MIN_A, False)
        inverter_a = self._measurement("grid_current", "current") if self.entities["grid_current"] else None
        house_a = (self._house_w + self.config["grid_reserve_w"]) / GRID_VOLTAGE_V
        return (inverter_a or 0) + house_a + MIN_A <= self.config["grid_limit_a"]

    def _preheat_on_grid(self, data, window, plan):
        """Without enough sun a trip is prepared from the grid: the whole house moves there for the window."""
        moving = window.get("to_grid")
        if moving and not self.wallbox_source_ready():
            return window, EVPlan("departure", "Čekám na ustálení zdroje po přepnutí", amps=0)
        short = (window["solar"] and not plan.amps and data.source_solar is True
                 and not self.entities["wallbox_source"] and self._can_switch_wallbox_source()
                 and self.source_ready() and self._preheat_grid_fits())
        if not short:
            self._preheat_short_since = None
            if moving and window["solar"]:
                window = {key: value for key, value in window.items() if key != "to_grid"}
                self.save_departure(window)
            return window, plan
        self._preheat_short_since = self._preheat_short_since or monotonic()
        if not moving:
            if monotonic() - self._preheat_short_since < PREHEAT_GRID_DELAY_S:
                return window, plan
            window = {**window, "to_grid": True}
            self.save_departure(window)
        return window, EVPlan("departure", "Přepínám dům na síť kvůli předehřevu", False, 0)

    def _can_switch_wallbox_source(self):
        """HEM may move the charger, or the whole house with it, between the inverter and the grid."""
        if self.entities["wallbox_source"]:
            return self.config["control_wallbox_source"]
        return bool(not self.entry.options.get("ats_override") and self.config["control_source"]
                    and self.config["ats_switching_verified"] and self.position_trusted()
                    # A silent changeover is not sent commands.
                    and self._flag("source") is not None)

    def _ats_target(self):
        """True to hold the house on the inverter, False on the grid, None when the rules decide."""
        return {"grid": False, "inverter": True}.get(self.entry.options.get("ats_override"))

    def _on_wallbox_plan(self, data, supply_ready):
        """The ON button: charge at once, from the grid in any tariff when the sun is not enough."""
        if not supply_ready:
            return EVPlan("manual", "Poloha zdroje wallboxu není potvrzená", amps=0)
        if data.connected is not True or data.status not in KNOWN_STATUSES - {"fault", "charged"} or data.session is None:
            return EVPlan("manual", "Připojení nebo provozní stav wallboxu není potvrzený", amps=0)
        maximum = self.config["ev_manual_max_a"]
        no_room = "Síť nemá potvrzenou proudovou rezervu"
        if data.source_solar is False:
            amps = self._grid_available_amps(maximum, data)
            return EVPlan("manual", "ON: nabíjím ze sítě" if amps else no_room, False if amps else None, amps)
        plan = plan_solar(data, {**self.config, **NO_BATTERY_RULES, "solar_max_a": maximum})
        if not plan.amps and data.source_solar is True and self._can_switch_wallbox_source():
            amps = self._grid_available_amps(maximum, data)
            if not amps:
                return EVPlan("manual", no_room, amps=0)
            return EVPlan("manual", "ON: bez slunce nabíjím ze sítě", False, amps)
        return replace(plan, mode="manual")

    @callback
    def _watch_states(self):
        if self._unsubscribe_states is not None:
            self._unsubscribe_states()
        watched = {entity for entity in self.entities.values() if entity}
        for saved in self.entry.options.get("device_rules", {}).values():
            watched.update(sentence_references(saved.get("sentences", [])))
        watched.update(item["entity"] for item in self.outlet_settings)
        watched.update(item["power_sensor"] for item in self.outlet_settings if item.get("power_sensor"))
        watched.update(filter(None, (part(item.get("automation")) for item in self.outlet_settings
                                     for part in (thermostat_of, window_of))))
        for item in self.outlet_settings:
            watched.update(references(item.get("automation") or {}))
        self._unsubscribe_states = async_track_state_change_event(self.hass, watched, self._request)

    @callback
    def apply_device_rules(self):
        if self._running:
            self._watch_states()
        self._request()

    @callback
    def apply_outlets(self, outlets):
        """Apply panel changes without restarting EV or boiler control."""
        previous = {item["entity"]: item for item in self.outlet_settings}
        self.outlet_settings = self._allowed_outlets(outlets)
        self._appliance_runs = {item["entity"]: self._appliance_runs[item["entity"]]
                                for item in self.outlet_settings if item == previous.get(item["entity"])
                                and item["entity"] in self._appliance_runs}
        # Forget removed outlets so a later re-add starts from the actual state.
        retained = {"ev", "boiler", *(item["entity"] for item in self.outlet_settings)}
        self._indicators = {key: value for key, value in self._indicators.items() if key in retained}
        self._outlet_generation += 1
        self._outlet_ready = None
        if self._running:
            self._retain_statistics()
            self._watch_states()
        self._request()

    @callback
    def apply_entities(self, data, role):
        """Rebind state listeners while holding the actuator lock."""
        for key in ("ev_soc", "ev_power", "current"):
            if self.entities[key] != data.get(key):
                self._last_wallbox_readings.pop(key, None)
        if self.entities["vehicle_climate"] != data.get("vehicle_climate"):
            self._preheat_climate_on = None
            self._auto_preheat_reason = ""
        if self.entities["session"] != data.get("session"):
            self._ev_ending = False
        if role in {"current", "session", "source", "wallbox_source", "ats_feedback", "connected", "ev_status"}:
            self._current_request = None
            self._reset_current = self.config["control_ev"] or self._ev_ending
            self._ev_previous = None
        if role in {"source", "grid_relay"}:
            self._save_option("ats_override" if role == "source" else "grid_override", None)
        self.entities = {key: data.get(key) for key in ENTITY_DOMAINS}
        self._outlet_ready = None
        if role != "boiler":
            self._idle_since = None
            self._solar_ready_since = None
            self._increase_since = None
        if role in ("source", "wallbox_source", "ats_feedback", "session", "ev_power", "ev_status"):
            self._priorities.reset()
            self._source_pending_until = max(self._source_pending_until, monotonic() + SOURCE_SETTLE_SECONDS)
        if role == "boiler":
            self._restore_mode = None
            self._restore_cause = None
            self._boiler_pending = None
            self._boiler_recovery_since = None
        self._attempts = {attempt: now for attempt, now in self._attempts.items() if attempt[0] != role}
        self._errors.pop(role, None)
        self.apply_outlets(self.entry.options.get("outlets", []))

    @callback
    def apply_controls(self, settings):
        previous = self.config
        self.config = {**previous, **settings, "control_outlets": True}
        self._priorities.reset()
        self._solar_ready_since = None
        self._increase_since = None
        self._outlet_ready = None
        if self.config["control_ev"] or not self.active:
            self._ev_ending = False
        if previous["control_boiler"] != settings["control_boiler"]:
            self._restore_mode = None
            self._boiler_pending = None
            self._boiler_recovery_since = None
        self._request()

    async def stop(self):
        self._running = False
        if self.heating is not None:
            self.heating.stop()
            await self.heating.release()
        if self._unsubscribe_states is not None:
            self._unsubscribe_states()
            self._unsubscribe_states = None
        if self._unsubscribe_tick is not None:
            self._unsubscribe_tick()
            self._unsubscribe_tick = None
        if self._unsubscribe_indicator is not None:
            self._unsubscribe_indicator()
            self._unsubscribe_indicator = None
        if self._unsubscribe_notifications is not None:
            self._unsubscribe_notifications()
            self._unsubscribe_notifications = None
        if self._task is not None:
            # Drain the in-flight service before Home Assistant reloads the entry.
            await asyncio.gather(self._task, return_exceptions=True)
        if self._background:
            await asyncio.gather(*self._background, return_exceptions=True)
        async with self.action_lock:
            pass

    @callback
    def _request(self, _event_or_time=None):
        if not self._running:
            return
        power = self._power("ev_power")
        if power is None or power >= 50 or self._flag("session") is not False:
            self._idle_since = None
        self._pending = True
        if self._task is None or self._task.done():
            self._task = self.entry.async_create_background_task(
                self.hass, self._drain(), "HEM energy regulation"
            )

    async def _drain(self):
        while self._running and self._pending:
            wait = self._last_evaluation + EVALUATION_GAP_SECONDS - monotonic()
            if wait > 0:
                await asyncio.sleep(wait)
            self._pending = False
            async with self.action_lock:
                if self._running:
                    self._last_evaluation = monotonic()
                    await self._evaluate()

    def _state(self, key):
        entity = self.entities.get(key)
        state = self.hass.states.get(entity) if entity else None
        if key == "boiler" and state is not None and entity.startswith("switch."):
            return self._relay_as_thermostat(state)
        return state

    def _relay_as_thermostat(self, state):
        """A bare heating element relay behaves like a thermostat with only heat and off."""
        mode = {"on": "heat", "off": "off"}.get(state.state, state.state)
        power = self._power("boiler_power") if self.entities.get("boiler_power") else None
        heating = mode == "heat" and (power is None or power >= 50)
        return SimpleNamespace(
            entity_id=state.entity_id, state=mode, last_changed=state.last_changed,
            last_updated=state.last_updated, last_reported=getattr(state, "last_reported", state.last_updated),
            attributes={"hvac_modes": ["off", "heat"], "hvac_action": "heating" if heating else "idle"},
        )

    def _value(self, key):
        state = self._state(key)
        if state and state.state not in {"unknown", "unavailable"}:
            return state.state
        return None

    def _flag(self, key):
        # An expired schedule makes the low tariff signal unknown: HEM does not buy on a guess.
        if key == "tariff" and self._tariff_level()[1] == "expired":
            return None
        return {"on": True, "off": False}.get(self._value(key))

    def _tariff_level(self):
        """The schedule's plan and whether its data can still be trusted."""
        state = self._state("tariff_schedule")
        now = dt_util.utcnow().timestamp()
        found = tariff_plan(tariff_intervals(state.attributes.get("schedule")), now) if state else None
        valid = {"on": True, "off": False}.get(self._value("tariff_valid"))
        return found, tariff_level(found, valid, now)

    def _warn_tariff(self, level):
        """Tell once when the schedule runs out soon, and once when it has."""
        if level and level != self._tariff_warned and self._tariff_warned != "expired":
            message = ("Rozvrh nízkého tarifu neplatí. HEM se na NT nespoléhá." if level == "expired"
                       else "Rozvrh nízkého tarifu vyprší do dvou dnů.")
            for output in notify_targets(self.config["ev_notify_service"]):
                task = self.entry.async_create_background_task(
                    self.hass, self._send_tariff_notice(message, output), "HEM tariff notification")
                self._background.add(task)
                task.add_done_callback(self._background.discard)
        self._tariff_warned = level

    async def _send_tariff_notice(self, message, target):
        if not target.startswith(SPEAKERS):
            message = f"{message}\n{dt_util.as_local(dt_util.utcnow()).strftime('%H:%M')}"
        try:
            async with asyncio.timeout(8):
                await send_notice(self.hass, target, "⏱️ Tarif HDO", message,
                                  {"url": "/smart-energy", "clickAction": "/smart-energy"})
        except (HomeAssistantError, TimeoutError):
            self.audit.record("automatic", "appliance_notification", None,
                              error="Oznámení se nepodařilo odeslat.")

    def _age(self, key):
        state = self._state(key)
        return (dt_util.utcnow() - state.last_changed).total_seconds() if state else 0

    def _numeric(self, key, *, fresh=False):
        state = self._state(key)
        if fresh and (state is None or not self._fresh(state)):
            return None
        if key == "current":
            return quantity_value(state, "setpoint")
        try:
            value = float(self._value(key))
        except (ValueError, TypeError):
            return None
        return value if isfinite(value) else None

    def _power(self, key):
        return self._watts(self._state(key))

    def _fresh(self, state):
        reported = getattr(state, "last_reported", state.last_updated)
        return (dt_util.utcnow() - reported).total_seconds() <= self.config["power_max_age_s"]

    def _measurement(self, key, kind, *, fresh=False):
        state = self._state(key)
        if fresh and (state is None or not self._fresh(state)):
            return None
        return quantity_value(state, kind)

    def _read_wallbox_measurement(self, key, kind, *, fresh=False):
        state = self._state(key)
        value = quantity_value(state, kind)
        if value is not None:
            self._last_wallbox_readings[key] = value
            if not fresh or self._fresh(state):
                return value
        return None

    def _wallbox_thermal_limit(self, temperature, now):
        if not self.config["ev_thermal_enabled"]:
            self._thermal_state = "normal"
            self._thermal_recovery_since = None
            return None, ""
        if temperature is None or temperature >= self.config["ev_thermal_stop_c"]:
            self._thermal_state = "stopped"
            self._thermal_recovery_since = None
            return 0, "Chybí čerstvá teplota měniče" if temperature is None else "Teplota měniče dosáhla hranice STOP"
        if temperature >= self.config["ev_thermal_limit_c"]:
            if self._thermal_state != "stopped":
                self._thermal_state = "limited"
            self._thermal_recovery_since = None
        elif self._thermal_state != "normal":
            if temperature <= self.config["ev_thermal_resume_c"]:
                if self._thermal_recovery_since is None:
                    self._thermal_recovery_since = now
                if now - self._thermal_recovery_since >= self.config["ev_thermal_resume_s"]:
                    self._thermal_state = "normal"
            else:
                self._thermal_recovery_since = None
        if self._thermal_state == "stopped":
            return 0, "Čekám na stabilní vychladnutí měniče"
        if self._thermal_state == "limited":
            return self.config["ev_thermal_max_a"], "Omezuji proud kvůli teplotě měniče"
        return None, ""

    def _observe_wallbox(self, data, source_ready):
        old = self._ev_previous
        state = (data.connected, data.status, data.session, data.source_solar, source_ready)
        self._ev_previous = state
        unsafe = (data.connected is not True or not source_ready or data.session is None
                  or data.status not in KNOWN_STATUSES - {"fault", "charged"})
        session_ended = old is not None and old[2] is True and data.session is not True
        source_changed = old is not None and old[3:] != state[3:]
        if (old != state and unsafe) or session_ended or source_changed:
            # A wallbox HEM does not charge with keeps the current somebody else has set.
            if self.config["control_ev"] or self._ev_ending or self.departure or self._ev_forced:
                self._reset_current = True
            self._increase_since = None
        pending = self._current_request
        observed = self._numeric("current")
        if pending and observed is not None and (isclose(observed, pending[0]) or (
            self._reset_current and isclose(observed, MIN_A) and monotonic() - pending[1] >= CURRENT_ACK_SECONDS
        )):
            self._current_request = None
            self._errors.pop("current", None)
        if self._reset_current and observed is not None and isclose(observed, MIN_A) and self._current_request is None:
            self._reset_current = False

    def _watts(self, state):
        return quantity_value(state, "power") if state is not None and self._fresh(state) else None

    def _energy_today(self, key):
        state = self._state(key)
        if state is None or dt_util.as_local(state.last_updated).date() != dt_util.now().date():
            return None
        return quantity_value(state, "energy")

    def price(self, low=None):
        """Kč per kWh now, or in the given tariff. None without a price list."""
        prices = clean_prices(self.entry.options.get("prices"))
        period = period_for(prices["periods"], dt_util.now().date().isoformat())
        if period is None:
            return None
        return unit_price(period, self._flag("tariff") is True if low is None else low)

    def supply_price(self):
        """Kč per kWh the house pays just now; from the inverter only for what it takes from the grid itself."""
        price = self.price()
        return None if price is None else price * (self._grid_share if self.source_solar() else 1)

    @property
    def water_sentences(self):
        """The rules of the hot water; the ones of an older version are not used."""
        saved = self.entry.options.get("device_rules", {}).get("boiler") or {}
        return saved.get("sentences", []) if saved.get("v") == water_rules.VERSION else []

    def night_waits(self):
        """True when NT heats only while the coil is the cheaper source."""
        return water_rules.night_waits(self.water_sentences)

    def main_lit(self):
        """True while a rule may let the boiler or the heat pump heat the water."""
        return water_rules.lit(self.water_sentences, "main")

    def coil_facts(self):
        """What the rules of the tank need to know about the coil."""
        mode = self._value("boiler")
        attributes = self._state("boiler").attributes if mode is not None else {}
        temperature = attributes.get("current_temperature")
        return {"heating": mode not in (None, "off") and attributes.get("hvac_action") == "heating",
                "temperature": temperature if isinstance(temperature, (int, float)) else None}

    def _record_costs(self, eps_w, house_on_inverter, house_solar, car_grid_w, grid_w, pv_w):
        """Count what was taken from the grid and what the own supply saved, by tariff."""
        # What the inverter itself takes from the grid, to charge the home battery or to feed the house.
        if self._flag("grid_relay") is False:
            input_w = 0
        else:
            amps = self._measurement("grid_current", "current") if self.entities["grid_current"] else None
            input_w = amps * GRID_VOLTAGE_V if amps is not None else grid_w
        # The grid charges the battery only with what the sun does not; the rest goes on to the house.
        charging_w = max(0, (self._signed_power("battery_power") or 0) - (pv_w or 0))
        self._grid_share = min(1, max(0, (input_w or 0) - charging_w) / eps_w) if eps_w else 0
        if self.costs is None:
            return
        inverter_on_house = True if house_on_inverter else False if house_solar is False else None
        found = flows(inverter_on_house, eps_w, self.costs.house(self._house_w), input_w, car_grid_w)
        low = self._flag("tariff") is True
        self.costs.record(dt_util.now(), found, low, self.price(low))

    def _device_cost(self, key, statistics, source_solar):
        """The Kč behind a device's kWh of today; None without a price list."""
        price_now = self.price()
        if self.costs is None or price_now is None:
            return None
        # From the inverter, only what it takes from the grid itself just then is paid for.
        share = self._grid_share if source_solar else 1
        statistics = statistics or {}
        return self.costs.device(key, dt_util.now(), statistics.get("today_kwh"),
                                 None if source_solar is None else price_now * share, price_now,
                                 statistics.get("estimated", True))

    def _device_saved(self, key):
        """The Kč the sun and the battery have saved a device today."""
        if self.costs is None or self.price() is None:
            return None
        return self.costs.device_today(key, dt_util.now().date().isoformat(), "saved")

    def _statistics(self, key, watts, drawing, meter=None):
        if self.statistics is None:
            return {}
        now = dt_util.now()
        return self.statistics.record(key, now, watts, drawing,
                                      daily_meter=self._meter_today(
                                          key, self.entities[meter], self._state(meter), now) if meter else None)

    def _appliance_statistics(self, key, watts, drawing, entity):
        """As _statistics, for an appliance that may name its own energy meter."""
        if self.statistics is None:
            return {}
        now = dt_util.now()
        meter = self.hass.states.get(entity) if entity else None
        return self.statistics.record(key, now, watts, drawing,
                                      daily_meter=self._meter_today(key, entity, meter, now) if meter else None)

    def _meter_today(self, key, entity, state, now):
        value = None if state is None else quantity_value(state, "energy")
        if value is None:
            return None
        name = f"{entity} {state.attributes.get('friendly_name', '')}".lower()
        daily = bool(state.attributes.get("last_reset") and str(state.attributes["last_reset"])[:10] == now.date().isoformat()) \
            or any(word in name for word in ("today", "daily", "dnes", "denn", "den_"))
        return self.statistics.meter_today(key, now, entity, value,
                                           dt_util.as_local(state.last_updated).date() == now.date(), daily)

    def _energy_category(self, source_solar):
        return source_category(source_solar, self._flag("tariff"), bool(self.entities["tariff"]))

    def _bought(self):
        """(tariff, share) of what the inverter takes from the grid and passes on, or None."""
        tariff = self._energy_category(False) if self._grid_share else None
        return None if tariff is None else (tariff, self._grid_share)

    def _record_car(self, data, climate):
        """Store where the charging energy came from and what the car battery did."""
        if self.history is None:
            return {}
        now = dt_util.now()
        self.history.record("ev", now, data.ev_w, self._energy_category(data.source_solar), self._bought(), self.price())
        charging = data.status == "charging" or (data.ev_w or 0) >= CHARGING_MIN_W
        self.history.observe_car(now, self._measurement("ev_soc", "percent"), charging, data.connected, climate,
                                 self.config["vehicle_battery_capacity_kwh"],
                                 self.config["vehicle_charging_efficiency"] / 100)
        self.history.save_later(now)
        return self._priced_history("ev")

    def _priced_history(self, device):
        return price_history(clean_prices(self.entry.options.get("prices"))["periods"], self.history.summary(device))

    def _record_boiler(self, power, heating):
        if self.history is None:
            return {}
        now = dt_util.now()
        if not self.entities["boiler_power"]:
            # Without a meter the nominal heater power is the best available estimate.
            power = None if heating is None else self.config["boiler_w"] if heating else 0
        self.history.record("boiler", now, power, self._energy_category(self.source_solar()), self._bought(), self.price())
        self.history.save_later(now)
        return self._priced_history("boiler")

    def alarm_state(self):
        return alarm_status(
            self.entities["inverter_alarm"], self._flag("inverter_alarm"),
            self.entities["inverter_alarm_code"], self._value("inverter_alarm_code"),
            self.entities["inverter_status"], self._value("inverter_status"),
            (self._value("inverter_warning_code"), self._value("inverter_warning_text")), self.config,
            self.entities["inverter_warning_code"] or self.entities["inverter_warning_text"],
            self._value("inverter_warning_code" if self.entities["inverter_warning_code"] else "inverter_warning_text"),
        )

    def _inverter_signals(self):
        """What the inverter says right now, each code with its own or the inverter's text."""
        signals = []
        for title, code_role, text_role, names in (
                ("Stav", "inverter_status", "inverter_status_text", "alarm_names_status"),
                ("Varování", "inverter_warning_code", "inverter_warning_text", "alarm_names_warn"),
                ("Alarm", "inverter_alarm_code", "inverter_alarm_text", "alarm_names_code")):
            code = self._value(code_role)
            # The user's own text for a code wins over the inverter's text.
            text = code_name(self.config[names], code) or self._value(text_role)
            signals.append(f"{title}: " + (" – ".join(code_and_text(code, text)) or "—"))
        return signals

    def _check_eps_recovery(self, eps, alarm, now):
        limit = self.config["inverter_limit_w"]
        if alarm == "fault" or eps is not None and eps > limit:
            self._eps_tripped = True
            self._eps_safe_since = None
        elif self._eps_tripped:
            if alarm == "unknown" or eps is None or eps > limit - self.config["eps_reserve_w"]:
                self._eps_safe_since = None
            else:
                self._eps_safe_since = self._eps_safe_since if self._eps_safe_since is not None else now
                if now - self._eps_safe_since >= self.config["eps_recovery_s"]:
                    self._eps_tripped = False
        return self._eps_tripped

    def _eps(self):
        powers = (self._power("eps"), self._power("overload"))
        return max((power for power in powers if power is not None), default=None)

    def _publish(self, key, values):
        if self.diagnostics[key] != values:
            self.diagnostics[key] = values
            for listener in tuple(self.listeners):
                listener()

    def _indicator(self, key, watts, running, threshold, hold):
        if key not in self._indicators:
            self._indicators[key] = Indicator()
        return self._indicators[key].update(monotonic(), watts, running, threshold, hold)

    @callback
    def _indicator_expired(self, _now):
        self._unsubscribe_indicator = None
        self._request()

    def _schedule_indicator_expiry(self):
        if self._unsubscribe_indicator is not None:
            self._unsubscribe_indicator()
            self._unsubscribe_indicator = None
        deadline = min((item.deadline for item in self._indicators.values() if item.deadline is not None), default=None)
        if deadline is not None and self._running:
            self._unsubscribe_indicator = async_call_later(
                self.hass, max(0, deadline - monotonic()), self._indicator_expired
            )

    async def _call(self, key, service, *, cooldown=8, entity=None, context=None, **data):
        if not self._running or not self.active:
            return False
        entity_id = entity or self.entities[key]
        if not entity_id:
            return False
        attempt = (key, service, tuple(data.items()))
        now = monotonic()
        if key == "current" and service == "set_value":
            target = data["value"]
            observed = self._numeric("current")
            if observed is None or isclose(observed, target):
                return observed is not None
            pending = self._current_request
            if pending and isclose(target, pending[0]):
                if now - pending[1] < CURRENT_ACK_SECONDS:
                    return False
                if pending[2] >= CURRENT_ATTEMPTS:
                    self._errors.setdefault("current", "Wallbox nepotvrdil požadovaný proud.")
                    return False
                self._current_request = (target, now, pending[2] + 1)
            else:
                self._current_request = (target, now, 1)
        if now - self._attempts.get(attempt, float("-inf")) < cooldown:
            return False
        self._attempts[attempt] = now
        self._last_power_command = now
        if key == "boiler" and service == "set_hvac_mode" and entity_id.startswith("switch."):
            service, data = ("turn_off" if data["hvac_mode"] == "off" else "turn_on"), {}
        try:
            async with asyncio.timeout(8):
                await self.hass.services.async_call(
                    entity_id.partition(".")[0], service,
                    {"entity_id": entity_id, **data}, blocking=True, context=context,
                )
        except (HomeAssistantError, TimeoutError) as err:
            self._errors[key] = f"{service}: {err or type(err).__name__}"
            self.audit.record("manual" if context else "automatic", service, entity_id,
                              details=data, error=str(err) or type(err).__name__)
            return False
        self._errors.pop(key, None)
        reason = None if context else self._why.get(key)
        self.audit.record("manual" if context else "automatic", service, entity_id,
                          details={**data, "reason": reason} if reason else data)
        return True

    async def run_manual(self, command, value, context, *, mapping=None, notification_plug=None):
        """Validate and dispatch one user action using the same service path."""
        async with self.action_lock:
            if not self._running:
                raise ValueError("Regulátor se ještě nenačetl.")
            if not self.active:
                raise ValueError("Nejprve zapni řízení HEM v nastavení.")
            if mapping is not None and mapping != self.entities:
                raise ValueError("Přiřazení entit se změnilo. Zkontroluj aktuální zařízení a povel zopakuj.")
            if self.departure and (command.startswith("charge_profile_")
                                   or command in {"solar_mode", "night_mode", "ats_mode"}):
                raise ValueError("Povely wallboxu jsou během přípravy vozidla vyhrazené časovému oknu.")
            if command in {"charge_profile_solar", "charge_profile_night"}:
                if notification_plug is not None:
                    plug = self._state("connected")
                    if not plug or plug.state != "on" or notification_plug != (plug.entity_id, plug.last_changed):
                        raise ValueError("Oznámení patří k dřívějšímu připojení auta.")
                await self._set_charge_profile(command, context, enable_only=notification_plug is not None)
                return
            if command in {"solar_mode", "night_mode"}:
                if type(value) is not bool:
                    raise ValueError("Přepínač režimu není dostupný.")
                key = "ev_solar" if command == "solar_mode" else "ev_night"
                if self.hass.config_entries.async_update_entry(self.entry, options={**self.entry.options, key: value}):
                    self.audit.record("settings", "mode_change", details={key: value})
                self._request()
                return
            if command in {"ats_mode", "grid_mode", "battery_mode"}:
                self._set_position(command, value)
                return
            key, service, data = manual_service(self, command, value)
            if key == "boiler":
                self._release_boiler()
            if not await self._call(key, service, context=context, **data):
                raise ValueError(self._errors.get(key, "Povel už byl odeslán. Zkontroluj stav zařízení."))

    def _release_boiler(self):
        """Whoever sets the thermostat by hand takes it from the automation and from ON and OFF."""
        saved = self.entry.options.get("device_rules", {}).get("boiler") or {}
        if not self.config["control_boiler"] and not saved.get("override"):
            return
        options = {**self.entry.options, "control_boiler": False}
        if saved.get("override"):
            options["device_rules"] = {**options["device_rules"], "boiler": {**saved, "override": None}}
        if self.hass.config_entries.async_update_entry(self.entry, options=options):
            self.water = None
            self.apply_controls({**self.config, "control_boiler": False})
            self.apply_device_rules()
            self.audit.record("settings", "mode_change", details={"control_boiler": False})

    def _set_position(self, command, value):
        """A press on a three-position selector: a position set by hand, or back to the rules."""
        positions = {"grid", "auto", "inverter"} if command == "ats_mode" else {"on", "auto", "off"}
        if value not in positions:
            raise ValueError("Neznámá poloha přepínače.")
        options = dict(self.entry.options)
        automatic = False
        if command == "ats_mode":
            if not (self.entities["source"] and self.config["ats_switching_verified"] and self.position_trusted()):
                raise ValueError("Pro přepnutí potvrď polohu ATS a ověř hardwarové blokování v nastavení.")
            if value == "auto":
                # A house held on the grid by hand goes back to the inverter once nothing needs the grid.
                if options.pop("ats_override", None) == "grid" and not self.entities["wallbox_source"]:
                    options["ats_to_grid"] = round(self._house_base or 0)
                automatic = self.config["control_ev"] and not self.config["control_source"]
            else:
                options["ats_override"] = value
                options.pop("ats_to_grid", None)
                options.pop("ats_for_boiler", None)
        elif command == "grid_mode":
            if not self.entities["grid_relay"]:
                raise ValueError("Přiřaď relé sítě na měniči.")
            previous = options.pop("grid_override", None)
            options.pop("relay_by_hem", None)
            if value != "auto":
                options["grid_override"] = value
            elif previous == "on" and self._flag("grid_relay") is True:
                # Back to the rules: a relay closed by hand opens unless a charge needs it.
                options["relay_by_hem"] = True
            self._relay_press_until = monotonic() + SOURCE_SETTLE_SECONDS if value == "on" else 0
        else:
            if not any(self.entities[role] for role in ("battery_charge_mode", "battery_charge_current",
                                                        "battery_charge_switch")):
                raise ValueError("Přiřaď entity pro nabíjení baterie.")
            rules = dict(options.get("device_rules", {}))
            rules["battery"] = {**rules.get("battery", {}), "override": None if value == "auto" else value}
            options["device_rules"] = rules
            self._battery_hold_until = 0
        if automatic:
            options["control_source"] = True
        self.hass.config_entries.async_update_entry(self.entry, options=options)
        self.audit.record("settings", "mode_change", details={command: value})
        if automatic:
            self.apply_controls({**self.config, "control_source": True})
        self._request()

    async def _hold_grid_relay(self):
        """The ON and OFF positions of the grid relay selector."""
        wanted = self.entry.options.get("grid_override")
        closed = self._flag("grid_relay")
        if wanted is None or closed is None:
            return
        if wanted == "off":
            if closed:
                await self._call("grid_relay", "turn_off")
        elif closed:
            self._relay_press_until = 0
        elif monotonic() < self._relay_press_until:
            await self._call("grid_relay", "turn_on")
        else:
            # It opened by itself, such as on an overload. HEM does not close it again.
            self._save_option("grid_override", None)
            self.audit.record("automatic", "grid_relay_released", self.entities["grid_relay"])

    async def _set_charge_profile(self, command, context, *, enable_only=False):
        key = "ev_solar" if command == "charge_profile_solar" else "ev_night"
        previous = self.ev_mode(key.removeprefix("ev_"))
        enabled = enable_only or not self.config["control_ev"] or not previous
        changes = {"control_ev": True, key: enabled}
        # Choosing a mode ends a manual ON or OFF, the same as the buttons in the panel.
        rules = dict(self.entry.options.get("device_rules", {}))
        rules["ev"] = {**rules.get("ev", {}), "override": None}
        changes["device_rules"] = rules
        other = "night" if key == "ev_solar" else "solar"
        self._ev_stop = not enabled and not self.ev_mode(other)
        options = {**self.entry.options, **changes}
        if self.hass.config_entries.async_update_entry(self.entry, options=options):
            changes.pop("device_rules", None)
            self.apply_controls({**self.config, **changes})
            self.audit.record("settings", "mode_change", details=changes)

    def _update_battery_eta(self, soc):
        """Own estimate from a ten minute average of the charging power."""
        clock, power = monotonic(), self._signed_power("battery_power")
        samples = self._charge_samples
        if power is None:
            samples.clear()
        else:
            samples.append((clock, power))
        while samples and clock - samples[0][0] > 600:
            samples.popleft()
        average = sum(value for _, value in samples) / len(samples) if samples else None
        capacity = self.config["home_battery_capacity_kwh"] if self.config["has_battery"] else 0
        # Without a capacity an assigned ETA sensor still serves.
        self.battery_eta_min = (battery_eta(soc, average, capacity) if capacity
                                else self._measurement("eta", "duration"))
        self.battery_empty_min = battery_empty(soc, average, capacity)
        return self.battery_eta_min

    def _agenda(self, outlets, soc):
        """Starts and ends to come that the stored rules and the clock already decide."""
        if not self.active:
            return []
        local = dt_util.as_local(dt_util.utcnow())
        facts = {"sunrise": self._sun_minute("sunrise", local), "sunset": self._sun_minute("sunset", local)}
        found = []
        saved = self.entry.options.get("device_rules", {}).get("battery") or {}
        if self.config["has_battery"] and self.config["control_battery"] and not saved.get("override"):
            state = self._state("tariff_schedule")
            rows = tariff_intervals(state.attributes.get("schedule")) if state else []
            start = battery_charge(saved.get("sentences", []), soc, facts, local,
                                   [(begin, end) for begin, end, low in rows if low], NIGHT_TARIFF_DELAY)
            if start:
                found.append({"at": start[0].timestamp(), "kind": "battery_charge", "soc": start[1]})
        if self.config["control_outlets"]:
            for item in outlets:
                settings = item.automation or {}
                # Switched ON or OFF by hand, its rules do not run and nothing is to be promised.
                if not item.enabled or item.priority == 3 or settings.get("mode") != "rules" or settings.get("override"):
                    continue
                event = appliance_event(settings.get("sentences", []), item.on, facts, local)
                if event:
                    found.append({"at": event[1].timestamp(), "kind": "appliance_" + event[0],
                                  "entity": item.entity, "name": settings.get("name")})
        return found

    def _jobs(self, outlets, plugged):
        """The runs of the appliances with a meter: how the last one went and what is left of a programme."""
        found = {}
        if not self.history:
            return found
        stamp = dt_util.utcnow()
        for item in outlets:
            if not item.power_sensor or item.entity == self.entities["boiler"]:
                continue
            # A meter that says nothing new still shows what it last said, a steady load may never report.
            watts = item.measured_w
            if watts is None and item.meter_status == "stale":
                watts = item.last_measured_w
            total = None if self.statistics is None else self.statistics.total_kwh(item.entity)
            found[item.entity] = self.history.job(
                item.entity, stamp, 0 if plugged[item.entity] is False else watts,
                run_limits(item.automation or {}, item.entity), total,
                None if self.costs is None else self.costs.device_total(item.entity))
        return found

    def _ev_battery_w(self):
        """Grid charging of the battery must not look like a surplus for the car."""
        power = self._signed_power("battery_power")
        return min(power, 0) if power is not None and self._battery_charging else power

    async def _evaluate_battery_charge(self, data, soc, fault, decision):
        """While the battery rules are in charge, HEM owns the assigned charging entities."""
        roles = [role for role in ("battery_charge_mode", "battery_charge_current", "battery_charge_switch")
                 if self.entities[role]]
        override = self.entry.options.get("grid_override")
        forced = None if decision is None else decision.forced
        self._battery_forced = forced == "on"
        if override:
            # A relay set by hand is left to its selector.
            self._save_option("relay_by_hem", None)
        closed_by_hem = bool(self.entry.options.get("relay_by_hem"))
        # The relay comes last, so it closes after the charger is set up and opens first.
        if not override and self.entities["grid_relay"] and (
            self.config["battery_close_relay"] or self._battery_forced or closed_by_hem
        ):
            roles.append("grid_relay")
        if not roles or decision is None and not (self._battery_charging or closed_by_hem):
            self._battery_charge_reason = ""
            return
        rules = self.entry.options.get("device_rules", {}).get("battery", {}).get("sentences", [])
        index = None if decision is None else decision.index
        low = index is not None and not decision.forced and rules[index].get("source") == "low"
        wanted, reason = grid_charge(bool(decision and decision.run), low, data.tariff_age, soc, fault)
        problem = self._battery_charge_problem(roles) if wanted else None
        if wanted and override == "off":
            problem = "Relé sítě je ručně vypnuté"
        if self._battery_forced and soc is not None and soc >= 100:
            # A full battery ends the ON position, or it would top up again and again.
            rules = dict(self.entry.options.get("device_rules", {}))
            rules["battery"] = {**rules.get("battery", {}), "override": None}
            self._save_option("device_rules", rules)
        if wanted and not problem:
            waiting = monotonic() < self._battery_hold_until
            full = None if waiting else self._battery_grid_block(data)
            if waiting or full:
                problem = full or "Po zastavení kvůli sítě čekám s dalším pokusem"
                if self._battery_wanted and full:
                    self._battery_hold_until = monotonic() + BATTERY_HOLD_S
        if problem:
            wanted, reason = False, problem
        if override == "on" and not forced and not wanted and not self._battery_charging:
            # The relay was closed by hand: the charger settings are left to whoever did it.
            self._battery_wanted = False
            self._battery_charge_reason = "Relé sítě je ručně sepnuté"
            return
        confirmed = True
        # The switch goes on last and off first.
        for role in roles if wanted else reversed(roles):
            confirmed = await self._set_battery_charge(role, wanted) and confirmed
        self._battery_wanted = wanted
        self._battery_charging = wanted or not confirmed
        if (wanted and not (self.config["battery_close_relay"] or self._battery_forced)
                and self._flag("grid_relay") is False):
            reason = "Relé sítě je rozepnuté, ze sítě se nenabíjí"
        self._battery_charge_reason = reason

    def _battery_grid_block(self, data):
        """The car goes first: the battery gets only what the grid connection has left."""
        limit = self.config["grid_limit_a"]
        if not limit or self.config["phases"] != 1:
            return None
        car_soc = self._read_wallbox_measurement("ev_soc", "percent", fresh=True)
        car_wants = (data.connected is True and data.status not in {None, "fault", "charged"}
                     and (data.night is True and data.tariff is True or self._ev_forced == "on")
                     and not (car_soc is not None and car_soc >= self.target_soc()))
        battery_a = (self.config["battery_grid_a"] * BATTERY_GRID_A_PER_A
                     if self.config["battery_grid_a"] else BATTERY_GRID_A_UNKNOWN)
        meter = self._measurement("grid_current", "current") if self.entities["grid_current"] else None
        full = "Čekám na volnou rezervu sítě" + (", auto má přednost" if car_wants else "")
        if self.config["grid_estimate"]:
            house_a = 0
            # A car that wants the grid takes the whole house there with it.
            if not self.entities["wallbox_source"] and (car_wants or self.source_solar() is False):
                if self._house_w is None:
                    return "Čekám na odhad spotřeby domu"
                house_a = self._house_w / GRID_VOLTAGE_V
            car_a = (data.ev_w or 0) / GRID_VOLTAGE_V if data.session is True and data.source_solar is False else 0
            if car_wants:
                car_a = max(car_a, MIN_A)
            if self._battery_wanted and meter is not None and meter >= 1:
                battery_a = meter
            return full if house_a + self.config["grid_reserve_w"] / GRID_VOLTAGE_V + car_a + battery_a > limit else None
        if meter is None:
            return None
        # A main meter already shows everything that draws now.
        car_a = MIN_A if car_wants and data.session is not True else 0
        return full if meter + (0 if self._battery_wanted else battery_a) + car_a > limit else None

    def _battery_charge_problem(self, roles):
        if "battery_charge_current" in roles:
            state = self._state("battery_charge_current")
            if not self.config["battery_grid_a"]:
                return "Nastav proud nabíjení baterie"
            if roles == ["battery_charge_current"] and (finite(state.attributes.get("min")) if state else None) != 0:
                return "Proud nabíjení nejde nastavit na 0 A, přiřaď i přepínač"
        if "battery_charge_mode" in roles:
            state = self._state("battery_charge_mode")
            options = state.attributes.get("options", []) if state else []
            if any(self.config[key] not in options for key in ("battery_mode_charge", "battery_mode_idle")):
                return "Vyplň názvy režimů měniče"
        return None

    async def _set_battery_charge(self, role, charging):
        """Send one charging command when needed; True once the entity shows the wanted state."""
        value = self._value(role)
        if value is None:
            return False
        if role == "grid_relay":
            ours = bool(self.entry.options.get("relay_by_hem"))
            if charging:
                if not (self.config["battery_close_relay"] or self._battery_forced) or value == "on":
                    return True
                self._save_option("relay_by_hem", True)
            else:
                # A relay somebody else closed is left alone.
                if not ours:
                    return True
                if value == "off":
                    self._save_option("relay_by_hem", None)
                    return True
            await self._call(role, "turn_on" if charging else "turn_off")
            return False
        if role == "battery_charge_switch":
            service, data, done = "turn_on" if charging else "turn_off", {}, value == ("on" if charging else "off")
        elif role == "battery_charge_mode":
            option = self.config["battery_mode_charge" if charging else "battery_mode_idle"]
            if not option:
                return True
            service, data, done = "select_option", {"option": option}, value == option
        else:
            amps = self.config["battery_grid_a"] if charging else 0
            limits = self._state(role).attributes
            low, high = finite(limits.get("min")), finite(limits.get("max"))
            if not charging and low:
                return True  # it cannot go to zero; the switch or the mode stops the charging
            amps = min(amps, high) if high is not None else amps
            current = finite(value)
            service, data, done = "set_value", {"value": amps}, current is not None and isclose(current, amps)
        if not done:
            await self._call(role, service, **data)
        return done

    async def _evaluate(self):
        outlet_generation = self._outlet_generation
        self._sync_car_limit()
        battery_soc = self._measurement("soc", "percent", fresh=True)
        data = EVInput(
            solar=self.ev_mode("solar") if self.config["control_ev"] else False,
            night=self.ev_mode("night") if self.config["control_ev"] else False,
            tariff=self._flag("tariff"), tariff_age=self._age("tariff"),
            connected=self._flag("connected"), status=self._value("ev_status"),
            session=self._flag("session"),
            source_solar=self.wallbox_source_solar(),
            pv_w=self._power("pv"), eps_w=self._eps(),
            ev_w=self._read_wallbox_measurement("ev_power", "power", fresh=True),
            soc=battery_soc if self.config["has_battery"] else 100,
            battery_w=self._ev_battery_w(),
            eta_min=self._update_battery_eta(battery_soc),
            current_a=self._read_wallbox_measurement("current", "setpoint"),
            settled_s=monotonic() - self._last_power_command,
        )
        ev_rule = self._device_decision("ev", data)
        if ev_rule is not None and not ev_rule.forced:
            data = replace(data, solar=ev_rule.run and ev_rule.solar, night=ev_rule.run and ev_rule.grid)
        outlets = self._outlets()
        thermostat = self._state("boiler")
        boiler_mode = self._value("boiler")
        heating = (boiler_mode not in {None, "off"} and thermostat.attributes.get("hvac_action") == "heating")
        boiler_block = self._linked_boiler_block(outlets, heating)
        boiler_rule = self._device_decision("boiler", data)
        if boiler_rule is not None and boiler_block is None:
            if not boiler_rule.run:
                boiler_block = {"effect": "resume", "name": "Ručně vypnuto" if boiler_rule.forced
                                else "Vodu levněji ohřívá topení" if data.tariff is True and self.night_waits() and self.heating.main_wins()
                                else "Pravidla neohřívají"}
            elif boiler_mode == "off" and self._restore_mode is None and self._boiler_pending is None:
                # Hand the start to the normal recovery, which waits for a confirmed reserve.
                modes = [mode for mode in thermostat.attributes.get("hvac_modes", []) if mode != "off"]
                if modes:
                    wanted = boiler_rule.mode if boiler_rule.mode in modes else None
                    self._restore_mode = wanted or ("heat" if "heat" in modes else modes[0])
                    self._restore_cause = "rule_resume"
        boiler_grid = bool(boiler_rule and boiler_rule.run and boiler_rule.grid
                           and (boiler_rule.forced or data.tariff is True))
        boiler_demand = heating or self._restore_mode is not None or self._boiler_pending is not None
        self._watch_house(data, outlets, heating)
        data = replace(data, returning_w=self._returning_house_w(data.eps_w))
        now = dt_util.utcnow().timestamp()
        clock = monotonic()
        # In the low tariff a heating boiler takes the house to the grid, and holds it there for a while.
        cheap = bool(boiler_grid and boiler_block is None and data.tariff is True
                     and (self.config["control_boiler"] or boiler_rule.forced))
        if not cheap:
            self._boiler_grid_until = 0
        elif heating:
            self._boiler_grid_until = clock + BOILER_GRID_HOLD_S
        boiler_on_grid = clock < self._boiler_grid_until and self._boiler_grid_fits()
        alarm = self.alarm_state()
        inverter_alarm = alarm == "fault"
        await self._hold_grid_relay()
        await self._evaluate_battery_charge(data, battery_soc, inverter_alarm, self._device_decision("battery", data))
        hard_overload = inverter_alarm or (data.eps_w is not None and data.eps_w > self.config["inverter_limit_w"])
        recovering = self._check_eps_recovery(data.eps_w, alarm, clock)
        eps_hold = alarm == "unknown" or data.eps_w is None or recovering
        spared = bool(self.entities["source"]) and appliances_off_inverter(
            self.source_solar(), self.house_source_confirmed(), self._eps_feeds_house(data.eps_w),
            data.eps_w, self.config["inverter_limit_w"])
        appliance_hold = not spared and (eps_hold or hard_overload)
        appliance = await self._appliance_actions(outlets, data, appliance_hold)
        await self.dryers.run(outlets, data, appliance_hold)
        await self.climates.run(appliance_hold)
        vehicle_soc = self._read_wallbox_measurement("ev_soc", "percent", fresh=True)
        current_a = self._read_wallbox_measurement("current", "setpoint")
        temp = self._measurement("inverter_temperature", "temperature", fresh=True)
        thermal_limit, thermal_reason = self._wallbox_thermal_limit(temp, clock)
        supply_ready = self.wallbox_source_ready()
        self._observe_wallbox(data, supply_ready)
        target_reached = (self.config["control_ev"] and data.status in IDLE_STATUSES | {"charging"}
                          and vehicle_soc is not None and vehicle_soc >= self.target_soc())
        climate = vehicle_climate_active(self._state("vehicle_climate"), self.entities["vehicle_climate"] or "")
        self._auto_preheat(data, climate)
        ev_history = self._record_car(data, climate)
        window = self.departure
        if window and not window["started"]:
            if not window["until"] or now >= window["until"] or data.connected is False:
                self.save_departure(None)
                window = None
            elif now < window["start"]:
                window = None
            elif data.session is False and data.status in IDLE_STATUSES:
                window = {**window, "started": True}
                self.save_departure(window)
            else:
                # An existing charging session is not owned by this permission.
                self.save_departure(None)
                self.audit.record("automatic", "departure_skipped", self.entities["session"])
                window = None
        # A house moved for the trip is prepared from the grid from then on.
        if window and window.get("to_grid") and data.source_solar is False:
            if window["solar"]:
                window = {**window, "solar": False}
                self.save_departure(window)
            elif self.wallbox_source_ready():
                window = {key: value for key, value in window.items() if key != "to_grid"}
                self.save_departure(window)
        # Preparing the car for a trip goes ahead of the one-time plan.
        hold = None if window else self._charge_hold(now, data)
        if hold:
            data = replace(data, solar=False, night=False)
        if window:
            budget_data = replace(data, solar=window["solar"], night=False,
                                  status="plugged_in" if data.status == "charged" and window["solar"] else data.status)
        else:
            budget_data = replace(data, status="charged") if target_reached and not window else data
        night_ready = data.night is True and data.tariff is True and data.tariff_age >= NIGHT_TARIFF_DELAY
        can_switch_source = self._can_switch_wallbox_source()
        if not window and night_ready and data.source_solar is False and (
            hard_overload or eps_hold or thermal_limit == 0 or not can_switch_source
        ):
            budget_data = replace(budget_data, solar=False)
        budget_config = {**self.config, "ev_priority": -1, "boiler_priority": -1}
        if window and window["solar"]:
            # Preheating before a trip does not wait for the home battery.
            budget_config.update(NO_BATTERY_RULES, control_ev=True, solar_max_a=self.config["ev_preheat_max_a"])
        headroom = (min(data.pv_w - data.eps_w - self.config["pv_reserve_w"],
                        self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - data.eps_w)
                    if None not in (data.pv_w, data.eps_w) else None)
        ev_nominal = MIN_A * GRID_VOLTAGE_V * self.config["phases"]
        ev_running = data.session is True and data.status == "charging"
        loads = {
            "ev": (-1, ev_nominal, ev_running, (data.ev_w or 0) if ev_running else 0,
                   data.connected is True and not target_reached and not hold
                   and (budget_data.solar is True or data.night is True or window is not None)),
            "boiler": (-1, self.config["boiler_w"], heating,
                       (self._power("boiler_power") or 0) if heating else 0, boiler_demand),
        }
        loads.update({item.entity: (item.priority, item.watts, item.on, item.measured_w or 0,
                                    item.enabled and not item.protection_only and item.priority != 3 and item.on is not None and not item.restart_blocked)
                      for item in outlets})
        self._scores = self._priorities.evaluate(
            {**self.config, "priority_fixed_order": True}, loads,
            headroom=headroom, eps=data.eps_w,
            source_ready=self.wallbox_source_ready() if self.entities["wallbox_source"] else self.source_ready(),
            solar_source=data.source_solar, solar_requested=budget_data.solar is True,
            tariff=night_ready,
            departure=window is not None, boiler_heating=heating,
            now=clock,
        )
        # A rule request for a new EPS load competes in the same budget as the EV and boiler.
        # ON and rules that allow any source only need room on the inverter, not a solar surplus.
        # The house and its appliances stay where the house is, wherever the wallbox takes its power.
        house_solar = self.source_solar()
        appliance_budget = (appliance and house_solar is True and not appliance[0].on
                            and appliance[1][0] in {"on", "timer"}
                            and (appliance[0].automation or {}).get("solar_only", True))
        allocation_outlets = outlets
        if appliance_budget:
            allocation_outlets = [replace(item, automation=None) if item.entity == appliance[0].entity else item
                                  for item in outlets]
        allocation_args = (budget_config, allocation_outlets, boiler_demand and (not boiler_block or heating),
                           heating, boiler_mode not in {None, "off"})
        boiler_power = self._power("boiler_power")
        plan, boiler_allowed, outlet_plan = allocate(
            budget_data, *allocation_args, scores=self._scores, boiler_measured_w=boiler_power,
        )
        if not window and ev_rule is not None and not ev_rule.forced and not ev_rule.run:
            plan = EVPlan("waiting", "Pravidla teď nenabíjejí", amps=0)
        if not window:
            solar_start = plan.mode == "solar" and plan.amps and not (data.source_solar is True and data.session)
            if solar_start and self.wallbox_source_ready() and not (hard_overload or eps_hold):
                if self._solar_ready_since is None:
                    self._solar_ready_since = clock
            else:
                self._solar_ready_since = None
            solar_wait = solar_start and (self._solar_ready_since is None
                         or clock - self._solar_ready_since < self.config["priority_solar_delay_s"])
            if plan.mode == "solar" and night_ready and (
                not plan.amps or solar_wait and data.source_solar is False and data.session is True
            ):
                plan, boiler_allowed, outlet_plan = allocate(
                    replace(budget_data, solar=False), *allocation_args, scores=self._scores,
                    boiler_measured_w=boiler_power,
                )
            elif solar_wait:
                reason = "Poloha zdroje wallboxu není potvrzená" if not self.wallbox_source_ready() else (
                    f"Ověřuji FV přebytek po dobu {self.config['priority_solar_delay_s']} s")
                plan = EVPlan("solar", reason, amps=0,
                              available_w=plan.available_w)
        if window:
            plan, finishing = plan_departure(
                budget_data, plan, self.config, window, now,
                self._grid_available_amps(self.config["ev_preheat_max_a"], data) if not window["solar"] else 0,
            )
            target = window["session"]
            owns_session = window.get("owns_session", window["started"])
            climate_stopped = window.get("automatic") and self._preheat_climate_on is False
            # A source HEM is just changing for the trip may be unconfirmed for a moment.
            unsure = not self.wallbox_source_ready() and not window.get("to_grid")
            if target != self.entities["session"] or unsure or climate_stopped:
                finishing = True
            if not owns_session and (data.session is True or data.status == "charging"):
                finishing = True
            if finishing:
                if window["until"]:
                    self.save_departure({**window, "until": 0})
                session = self.hass.states.get(target)
                if not owns_session or session is not None and session.state == "off" and (
                    target != self.entities["session"] or data.status != "charging"
                ):
                    self.save_departure(None)
                    self.audit.record("automatic", "departure_finished", target)
                    self._request()
                else:
                    await self._call("session", "turn_off", entity=target)
                plan = EVPlan("departure", "Ukončuji povolení odběru před jízdou.", amps=0)
                action, reason = None, plan.reason
            else:
                window, plan = self._preheat_on_grid(data, window, plan)
                action, reason = None, plan.reason
        else:
            plan = self._night_grid_plan(plan, data)
            if self.config["control_ev"] and (data.session is True or data.status == "charging") and not self.wallbox_source_ready():
                plan = EVPlan(plan.mode, "Poloha zdroje wallboxu není potvrzená", amps=0)
            action, reason = None, plan.reason
        if self._ev_stop and (data.session is not True or self.ev_mode("solar") or self.ev_mode("night")):
            self._ev_stop = False
        if self._ev_stop and not window:
            plan = EVPlan("manual", "Pravidla nabíjení jsou vypnutá", amps=0)
        ev_forced = None if window or ev_rule is None else ev_rule.forced
        if self._ev_forced == "on" and not ev_forced and not self.config["control_ev"] and data.session is True:
            # Nobody would regulate a session left over from ON, so AUTO ends it.
            self._ev_ending = True
        self._ev_forced = ev_forced
        # A charger at rest may stop reporting the charge; the last reading still counts for ON.
        car_soc = vehicle_soc if vehicle_soc is not None else self._last_wallbox_readings.get("ev_soc")
        full = car_soc is not None and car_soc >= self.target_soc()
        if ev_forced:
            if ev_forced == "off" or full:
                plan = EVPlan("manual", "Ručně vypnuto" if ev_forced == "off" else "Auto má cílové nabití", amps=0)
            else:
                plan = self._on_wallbox_plan(data, supply_ready)
        if ev_forced or self.config["control_ev"] or data.session is False and data.status != "charging":
            self._ev_ending = False
        ending = self._ev_ending and not window
        if ending:
            plan = EVPlan("manual", "Ukončuji nabíjení spuštěné tlačítkem ON", amps=0)
        if hold:
            plan = EVPlan("manual", hold, amps=0)
        if (window and not finishing or not window) and (thermal_limit is not None and
                (data.source_solar is True or plan.source_solar is True)):
            if thermal_limit == 0 or plan.amps and plan.amps > thermal_limit:
                plan = replace(plan, amps=thermal_limit, source_solar=None if thermal_limit == 0 else plan.source_solar,
                               reason=thermal_reason)
        # ON keeps the house on the grid only while there is a car left to charge.
        charging_now = ev_forced == "on" and not (full or data.connected is False or data.status == "charged")
        if self._house_goes_home(data, plan, window, ending, ev_forced, target_reached,
                                 charging_now or boiler_on_grid):
            plan = replace(plan, source_solar=True, amps=0)
        ats = None if window else self._ats_target()
        if ats is not None and not self.entities["wallbox_source"]:
            place = "měniči" if ats else "síti"
            if self.source_solar() is not None and self.source_solar() != ats:
                plan = EVPlan("manual", f"Dům ručně přepínám, má být na {place}", ats, 0)
            elif plan.source_solar not in (None, ats):
                plan = EVPlan(plan.mode, f"Dům je ručně na {place}", None, 0)
        # The changeover for the boiler goes through the same checks as the one for the car.
        boiler_move = bool(
            boiler_on_grid and heating and not window and not (hard_overload or eps_hold)
            and not self.entities["wallbox_source"] and self._can_switch_wallbox_source()
            and self.source_solar() is True and self.source_ready()
            and plan.source_solar is None and not plan.amps
            and data.session is not True and data.status != "charging"
            and not self._sun_covers_boiler(data, boiler_rule) and self._boiler_grid_fits(before_move=True))
        if boiler_move:
            plan = EVPlan("night", "Přepínám dům na síť kvůli bojleru", False, 0)
        if not window or not finishing:
            action, reason = self._ev_action(data, plan)
            # Without a charger there is no session to wait for.
            if (boiler_move and not action and not self.entities["session"]
                    and monotonic() >= self._source_pending_until):
                action = ("source", "turn_off" if self.config["ats_on_is_solar"] else "turn_on", {})
            # A house without its charger in the way is switched straight.
            if (ats is not None and not action and (self.entities["wallbox_source"] or not self.entities["session"])
                    and self.source_solar() not in (None, ats) and self.source_ready()
                    and self._flag("source") is not None
                    and self.config["ats_switching_verified"] and self.position_trusted()
                    and monotonic() >= self._source_pending_until):
                action = ("source", "turn_on" if ats == self.config["ats_on_is_solar"] else "turn_off", {})
            if window and plan.amps == 0 and data.session is None:
                action = ("session", "turn_off", {})
        if boiler_grid:
            boiler_allowed = True
        if hard_overload or eps_hold:
            # Protection-only outlets are on the house supply. A relay command alone
            # cannot establish that the house is powered by EPS, the loaded output can.
            house_on_eps = self._eps_feeds_house(data.eps_w) or (
                house_solar is True and self.house_source_confirmed())
            protected_outlets = sorted(
                (item for item in ranked_outlets(outlets, include_protection=house_on_eps, emergency=True) if item.on),
                key=lambda item: ranking_key(self._scores, item.entity, item.priority, True),
            )
            shed = shed_choice(protected_outlets) if hard_overload else None
            hold_reason = ("Alarm měniče" if inverter_alarm else "Překročený limit EPS" if hard_overload else
                           "Alarm měniče není potvrzen" if alarm == "unknown" else
                           "Čekám na platné měření EPS" if data.eps_w is None else "Čekám na stabilní návrat EPS")
            if not spared:
                outlet_plan = OutletPlan(frozenset(item.entity for item in protected_outlets if item.entity != shed),
                                         turn_off=shed, reason=hold_reason)
            if hard_overload or not heating:
                boiler_allowed = False
            if data.source_solar is not False and (window or self.config["control_ev"] or ending or ev_forced):
                if hard_overload:
                    plan = EVPlan(plan.mode, hold_reason, amps=0)
                    action, reason = self._ev_action(data, plan)
                elif action and (self._adds_ev_load(action) or action[0] in SOURCE_ROLES):
                    action, reason = None, hold_reason
        if action and action[0] in SOURCE_ROLES and plan.source_solar is True and eps_hold:
            action, reason = None, hold_reason
        if action and plan.mode in {"solar", "departure", "manual"} and data.source_solar is True and self._adds_ev_load(action):
            observed = (self._on_wallbox_plan(data, supply_ready) if ev_forced == "on"
                        else plan_ev(budget_data, budget_config))
            requested = action[2].get("value", self._numeric("current") or MIN_A)
            if (not observed.amps or observed.amps < requested
                    or monotonic() - self._last_power_command < 10):
                action, reason = None, "Čekám na potvrzení rezervy po změně odběru"
        reset_action = False
        if self._reset_current and (data.session is False and data.status != "charging"):
            if current_a is not None and not isclose(current_a, MIN_A) and self._supported_current(MIN_A) == MIN_A:
                if not action or action[0] not in SOURCE_ROLES:
                    action, reason = ("current", "set_value", {"value": MIN_A}), "Vracím nastavení wallboxu na 6 A"
                    reset_action = True
            elif action and self._adds_ev_load(action):
                action, reason = None, "Čekám na potvrzení startovacích 6 A"
        if action and self.active and (window or self.config["control_ev"] or ending or ev_forced or self._ev_stop or ats is not None
                                       or hold or reset_action or action[0] == "source" and (
                                           boiler_move or self.entry.options.get("ats_for_boiler"))):
            key, service, fields = action
            if key not in SOURCE_ROLES or self.config["control_" + key] or key == "source" and ats is not None:
                if key == "source" and plan.source_solar is False and ats is None:
                    self._save_option("ats_to_grid", round(self._house_base or 0))
                    self._save_option("ats_for_boiler", True if boiler_move else None)
                if key in SOURCE_ROLES:
                    self._source_pending_until = monotonic() + SOURCE_SETTLE_SECONDS
                    self._idle_since = None
                    self._reset_current = True
                if window and key == "session" and service == "turn_on" and not owns_session:
                    self.save_departure({**window, "owns_session": True})
                if key == "session" and service == "turn_off":
                    self._reset_current = True
                self._why[key] = reason or plan.reason
                await self._call(key, service, **fields)
        grid_w = self._signed_power("grid_power")
        house_on_inverter = self._eps_feeds_house(data.eps_w) or house_solar is True
        house_w = (data.eps_w if house_on_inverter else
                   self._watts(self._state("house_bypass_power")) if house_solar is False else None)
        # What the house takes beyond the wallbox, the boiler and the listed appliances. Counted from power,
        # so it holds even on a day when the house total was measured only partly.
        # A meter resting at zero stops reporting, yet an idle wallbox or boiler takes nothing.
        car_w = data.ev_w if data.ev_w is not None else 0 if data.status not in (None, "charging") else None
        boiler_used = boiler_power if boiler_power is not None else 0 if heating is False else None
        # A car fed past the house supply is no part of what the house takes.
        car_apart = (self.entities["wallbox_source"] and data.source_solar is not None
                     and data.source_solar != house_on_inverter)
        parts = (car_w if self.config["has_wallbox"] and not car_apart else 0,
                 boiler_used if self.config["has_boiler"] else 0)
        other_w = None if house_w is None or None in parts else max(0, house_w - sum(parts) - sum(
            item.measured_w or 0 for item in outlets if item.entity != self.entities["boiler"]))
        if self.entities["ats_feedback"]:
            position = self._flag("ats_feedback")
            ats_house_solar = None if position is None else position == self.config["ats_feedback_on_is_solar"]
        else:
            ats_house_solar = self.source_solar() if self.position_trusted() else None
        # A changeover is not the relay that connects the inverter to the grid.
        relay_key = "grid_relay" if self.entities["grid_relay"] else None if self.config["ats_switch_confirms"] else "source"
        estimating = self.config["grid_estimate"] and self.config["phases"] == 1
        on_grid = estimating and self.source_solar() is False and self._house_w is not None
        # What the estimate says flows now: the house and, when it stands on the grid too, the car.
        car_on_grid_w = (data.ev_w or 0) if data.source_solar is False else 0
        used_a = self._estimated_grid_a() if on_grid else None
        if used_a is not None:
            used_a += car_on_grid_w / GRID_VOLTAGE_V - self.config["grid_reserve_w"] / GRID_VOLTAGE_V
        tariff_found, tariff_warning = self._tariff_level()
        self._warn_tariff(tariff_warning)
        self._record_costs(data.eps_w, house_on_inverter, house_solar, car_on_grid_w, grid_w, data.pv_w)
        price_now = self.price()
        ev_statistics = self._statistics("ev", data.ev_w, True if ev_running else (
            None if data.status is None or data.session is None else False), "ev_energy_today")
        house_statistics = self._statistics("house", house_w, None)
        other_statistics = self._statistics("other", other_w, None)
        self._publish("ev", {
            "price_kwh": price_now,
            # Money is shown only with a price list; without one nothing has been priced.
            "grid_today": None if price_now is None or self.costs is None
            else self.costs.today(dt_util.now().date().isoformat()),
            "tariff_plan": None if tariff_found is None else {**tariff_found, "state": tariff_warning},
            "tariff_low": self._flag("tariff"),
            "vehicle_night_w": self.config["night_a"] * GRID_VOLTAGE_V * self.config["phases"],
            "charge_plan": None if self._charge_plan is None else {
                key: self._charge_plan[key] for key in ("start", "stop_s", "stop_kwh", "done")
            } | {"kwh": round(self._charge_plan["kwh"], 1)},
            "state": plan.mode,
            "reason": reason,
            "rule_index": None if ev_rule is None else ev_rule.index,
            "interventions_active": self.active,
            "departure_until": self.departure["until"] if self.departure else None,
            "departure_start": self.departure["start"] if self.departure else None,
            "departure_session": data.session if window else None,
            "departure_automatic": bool(self.departure and self.departure.get("automatic")),
            "auto_preheat_reason": self._auto_preheat_reason,
            "wallbox_source_confirmed": self.wallbox_source_ready(),
            "vehicle_connected": data.connected,
            "vehicle_charging": (data.status == "charging") if data.status is not None else None,
            "vehicle_fault": data.status == "fault",
            "vehicle_soc": vehicle_soc,
            "vehicle_soc_last": self._last_wallbox_readings.get("ev_soc"),
            "inverter_temperature_c": temp,
            "wallbox_thermal_reason": thermal_reason if data.source_solar is True else "",
            "vehicle_target_soc": self.target_soc(),
            # A limit HEM writes is the target itself; only a read only one caps the buttons.
            "vehicle_car_limit": None if self._car_limit_writable() else self._car_limit(),
            "vehicle_target_range": self._car_limit_range(),
            "vehicle_updated": self._vehicle_updated(),
            "vehicle_range_km": self._measurement("ev_range", "distance"),
            "vehicle_charging_efficiency": self.config["vehicle_charging_efficiency"],
            "solar_enabled": self.ev_mode("solar"),
            "night_enabled": self.ev_mode("night"),
            "boiler_solar": self.boiler_mode("solar"),
            "boiler_night": self.boiler_mode("night"),
            "boiler_rules": any(water_rules.is_coil(rule) and not rule.get("paused") for rule in self.water_sentences),
            **self.boiler_main(),
            "ev_override": self.entry.options.get("device_rules", {}).get("ev", {}).get("override"),
            "boiler_override": self.entry.options.get("device_rules", {}).get("boiler", {}).get("override"),
            "vehicle_battery_capacity_kwh": self.vehicle_capacity(),
            "inverter_alarm": inverter_alarm,
            "inverter_alarm_status": alarm,
            "inverter_alarm_code": self._value("inverter_alarm_code"),
            "inverter_alarm_text": code_name(self.config["alarm_names_code"], self._value("inverter_alarm_code"))
                or self._value("inverter_alarm_text"),
            "inverter_signals": self._inverter_signals(),
            "inverter_warning": " · ".join(code_and_text(*(
                value if active_warning(value) else None
                for value in (self._value("inverter_warning_code"), self._value("inverter_warning_text"))))),
            "ats_manual_available": bool(self.config["ats_switching_verified"] and self.position_trusted()
                                         and self.entities["source"] and self.source_ready()),
            "ats_has_relay": bool(self.entities["source"]),
            "ats_mode": self.entry.options.get("ats_override") or "auto",
            "grid_mode": self.entry.options.get("grid_override") or "auto",
            "battery_mode": self.entry.options.get("device_rules", {}).get("battery", {}).get("override") or "auto",
            "grid_relay_assigned": bool(self.entities["grid_relay"]),
            "battery_mode_available": any(self.entities[role] for role in (
                "battery_charge_mode", "battery_charge_current", "battery_charge_switch")),
            "ats_relay_online": self._flag("source") is not None,
            "grid_relay_on": self._flag(relay_key) if relay_key else None,
            "grid_relay_shown": bool(relay_key and self.entities[relay_key]),
            "grid_estimate_a": None if used_a is None else round(used_a, 1),
            "house_estimate_w": round(self._house_w + car_on_grid_w) if on_grid else None,
            "power_sensor": self.entities["ev_power"],
            "ats_confirmed": bool(self.position_trusted() and self.source_ready()),
            "ats_house_source": {True: "FVE", False: "síť"}.get(ats_house_solar),
            "house_bypass_w": self._watts(self._state("house_bypass_power")),
            "eps_voltage_v": self._measurement("eps_voltage", "voltage", fresh=True),
            "battery_charge_today_kwh": self._energy_today("battery_charge_today"),
            "battery_discharge_today_kwh": self._energy_today("battery_discharge_today"),
            "inverter_status": self._value("inverter_status"),
            "ats_command_solar": (self._flag("source") == self.config["ats_on_is_solar"]
                                  if self._flag("source") is not None else None),
            "vehicle_climate": climate,
            "history": ev_history,
            "cost_today": self._device_cost("ev", ev_statistics, data.source_solar),
            "house_cost_today": self._device_cost("house", house_statistics, data.source_solar),
            "other_cost_today": self._device_cost("other", other_statistics, data.source_solar),
            # After the costs above, which do the counting.
            "saved_today": self._device_saved("ev"),
            "house_saved_today": self._device_saved("house"),
            "other_saved_today": self._device_saved("other"),
            "battery_capacity_measured_kwh": self.history.capacity() if self.history else None,
            "home_battery_capacity_kwh": self.config["home_battery_capacity_kwh"] if self.config["has_battery"] else 0,
            "battery_eta_min": self.battery_eta_min,
            "battery_empty_min": self.battery_empty_min,
            "agenda": self._agenda(outlets, battery_soc if self.config["has_battery"] else None),
            "battery_charge": {"charging": self._battery_charging, "reason": self._battery_charge_reason,
                               "rule_index": self._device_index.get("battery")},
            "statistics": ev_statistics,
            "pv_statistics": self._statistics("pv", data.pv_w, None, "pv_energy_today"),
            "grid_statistics": self._statistics("grid", None if grid_w is None else max(0, grid_w), None),
            "house_statistics": house_statistics,
            "other_statistics": other_statistics,
            "pv_forecast_today_kwh": quantity_value(self._state("pv_forecast_today"), "energy"),
            "grid_power_w": self._signed_power("grid_power"),
            "control_enabled": self.active and self.config["control_ev"],
            "source_control_enabled": self.active and self.config["control_source"],
            "modes": {key: self.config[key] for key in ("control_ev", "control_source",
                                                       "control_boiler", "control_outlets")},
            "actual_source": {True: "FVE", False: "síť"}.get(house_solar),
            "wallbox_source_switch": bool(self.entities["wallbox_source"]),
            "wallbox_actual_source": {True: "FVE", False: "síť"}.get(data.source_solar),
            "target_source": {True: "FVE", False: "síť"}.get(plan.source_solar),
            "target_current_a": plan.amps,
            "current_setpoint_a": current_a,
            "current_setpoint_a_last": self._last_wallbox_readings.get("current"),
            "pv_w": data.pv_w,
            "pv_capacity_w": self.config["pv_capacity_w"],
            "grid_capacity_w": self.config["grid_capacity_w"],
            "eps_w": data.eps_w,
            "eps_limit_w": self.config["inverter_limit_w"],
            "eps_reserve_w": self.config["eps_reserve_w"],
            "ev_w": data.ev_w,
            "ev_w_last": self._last_wallbox_readings.get("ev_power"),
            "indicator": self._indicator("ev", data.ev_w, True if data.status == "charging" else None,
                                         self.config["ev_indicator_w"], self.config["ev_indicator_hold_s"]),
            "battery_soc": battery_soc if self.config["has_battery"] else None,
            "devices": {key: self.config[key] for key in ("has_battery", "has_ats", "has_wallbox", "has_boiler")},
            "battery_power_w": self._signed_power("battery_power"),
            "grid_current_a": self._measurement("grid_current", "current", fresh=True),
            "available_w": round(plan.available_w) if plan.available_w is not None else None,
            "last_error": next((self._errors[k] for k in ("session", "current", "source")
                                if k in self._errors), None),
        })
        if outlet_generation != self._outlet_generation:
            boiler_block = None
        await self._evaluate_boiler(boiler_demand, boiler_allowed, inverter_alarm, eps_hold and not hard_overload,
                                    rule_block=boiler_block, grid=boiler_grid,
                                    forced=bool(boiler_rule and boiler_rule.forced), wanted=boiler_rule)
        if outlet_generation == self._outlet_generation:
            await self._evaluate_outlets(outlets, outlet_plan, appliance, appliance_budget)
        self._schedule_indicator_expiry()
        protection = ""
        if data.source_solar is True and (self.config["control_ev"] or ending or ev_forced or window):
            protection = hold_reason if hard_overload else thermal_reason
        await self._notifications.update(
            connected=data.connected, charging=None if data.status is None else ev_running,
            preparing=bool(self.departure and self.departure.get("started") and self.departure["until"]),
            protection=protection, mode=plan.mode,
        )

    def target_soc(self):
        """One value with a car limit HEM can write; a limit that can only be read caps HEM's own."""
        own, car = self.config["vehicle_target_soc"], self._car_limit()
        return own if car is None or self._car_limit_writable() else min(own, car)

    def _car_limit_writable(self):
        return (self.entities["ev_target_soc"] or "").startswith("number.")

    def _car_limit_range(self):
        """What the car accepts as a charge limit, or None when HEM does not write it."""
        state = self._state("ev_target_soc") if self._car_limit_writable() else None
        if state is None or self._car_limit() is None:
            return None
        return [state.attributes.get("min", 1), state.attributes.get("max", 100)]

    def _sync_car_limit(self):
        """One charge limit for the car and HEM: the side that changed carries it to the other."""
        entity = self.entities["ev_target_soc"]
        car = self._car_limit() if self._car_limit_writable() else None
        if car is None:
            return
        car, own = round(car), self.config["vehicle_target_soc"]
        seen_entity, seen_car, seen_own = self._limit_seen or (None, None, None)
        late = self._limit_sent is not None and monotonic() - self._limit_sent > CAR_LIMIT_ACK_SECONDS
        if entity != seen_entity or car != seen_car or late:
            own, self._limit_sent = car, None  # set in the car, or the car never took ours
        elif own != seen_own:
            limits = self._state("ev_target_soc").attributes
            own = snap_limit(own, car, limits.get("min", 1), limits.get("max", 100), limits.get("step") or 1)
            self._limit_sent = None if own == car else monotonic()
            if own != car:
                task = self.entry.async_create_background_task(
                    self.hass, self._send_car_limit(entity, own), "HEM car charge limit")
                self._background.add(task)
                task.add_done_callback(self._background.discard)
        self._limit_seen = (entity, car, own)
        if own != self.config["vehicle_target_soc"]:
            self.config = {**self.config, "vehicle_target_soc": own}
            self._save_option("vehicle_target_soc", own)

    async def _send_car_limit(self, entity, value):
        error = None
        try:
            async with asyncio.timeout(30):
                await self.hass.services.async_call(
                    "number", "set_value", {"entity_id": entity, "value": value}, blocking=True)
        except (HomeAssistantError, TimeoutError) as err:
            error = str(err) or type(err).__name__
        self.audit.record("settings", "set_value", entity, details={"value": value}, error=error)

    def _vehicle_updated(self):
        """When the car itself last sent a new value, or None."""
        states = [self._state(role) for role in ("ev_soc", "ev_range", "ev_target_soc")]
        times = [state.last_updated.timestamp() for state in states
                 if state is not None and state.state not in ("unknown", "unavailable")]
        return max(times, default=None)

    def _car_limit(self):
        car = self._measurement("ev_target_soc", "percent")
        return car if car is not None and 0 < car <= 100 else None

    def vehicle_capacity(self):
        measured = self.history.capacity() if self.history and self.config["vehicle_capacity_auto"] else None
        return measured or self.config["vehicle_battery_capacity_kwh"]

    async def async_set_target_soc(self, value):
        async with self.action_lock:
            value = max(1, min(100, round(value)))
            options = {**self.entry.options, "vehicle_target_soc": value}
            if self.hass.config_entries.async_update_entry(self.entry, options=options):
                self.apply_controls({**self.config, "vehicle_target_soc": value})
                self.audit.record("settings", "mode_change", details={"vehicle_target_soc": value})
            self._request()

    def ev_mode(self, name):
        """Whether the SOLAR or the low tariff (night) rule is switched on."""
        key = f"ev_{name}"
        if key in self.entry.options:
            return self.entry.options[key]
        # Take over the state of the helper used before HEM had its own switches.
        helper = self.entry.data.get(f"{name}_enabled")
        if not helper:
            return False
        state = self.hass.states.get(helper)
        value = {"on": True, "off": False}.get(state.state if state else None)
        if value is not None:
            self.hass.config_entries.async_update_entry(self.entry, options={**self.entry.options, key: value})
        return value

    def boiler_mode(self, name):
        """True while a SOLAR or NT rule of the boiler may heat, None when no rule speaks about the coil."""
        rules = self.water_sentences
        return water_rules.lit(rules, name) if any(water_rules.is_coil(rule) for rule in rules) else None

    def tell_heating(self):
        """The rules of the tank say at once what the pressed button does."""
        if self.heating is not None:
            self.heating.refresh()

    def boiler_main(self):
        """The button of the boiler or the heat pump, when one heats the same water as the coil."""
        settings = self.heating.settings if self.heating is not None else None
        if not settings or not settings["enabled"] or settings["water"] != "tank" or settings["source"] == "none":
            return {"boiler_main": None, "boiler_main_name": None}
        return {"boiler_main": self.main_lit(),
                "boiler_main_name": "TČ" if settings["source"] == "pump" else "KOTEL"}

    def save_water_rules(self, saved, automatic=False):
        """Store the rules of the water and what follows from them; returns True when something has changed.

        automatic says that a rule which may heat also switches the automation of the boiler on.
        """
        rules = saved.get("sentences", [])
        options = dict(self.entry.options)
        options["device_rules"] = {**options.get("device_rules", {}), "boiler": {**saved, "v": water_rules.VERSION}}
        heats = any(water_rules.is_coil(rule) and not rule.get("paused") for rule in rules)
        automatic = automatic and heats and self.config["has_boiler"] and not self.config["control_boiler"]
        if automatic:
            options["control_boiler"] = True
        heating = options.get("heating")
        if heating:
            tank = heating.get("tank") or {}
            before = tank.get("enabled", False)
            options["heating"] = {**heating, "tank": {**tank, "enabled": heating.get("water") == "tank"
                                                      and water_rules.managed(rules, before)}}
        if not self.hass.config_entries.async_update_entry(self.entry, options=options):
            return False
        self.water = None
        if automatic:
            self.apply_controls({**self.config, "control_boiler": True})
        if heating and options["heating"]["tank"]["enabled"] != before:
            self.heating.apply()
        self.apply_device_rules()
        return True

    def _press_water(self, override, **pressed):
        saved = self.entry.options.get("device_rules", {}).get("boiler") or {}
        rules = self.water_sentences
        for button, on in pressed.items():
            if on is not None:
                rules = water_rules.press(rules, button, on)
        if self.save_water_rules({**saved, "sentences": rules, "override": override}, automatic="main" not in pressed):
            self.audit.record("settings", "mode_change", details={f"boiler_{button}": on for button, on in pressed.items() if on is not None})

    def set_boiler_main(self, on):
        """Let the main source heat the water by its rules, or leave the water to the coil."""
        if self.boiler_main()["boiler_main"] is None:
            if on:
                raise ValueError("V Sestavě vyber, že kotel ohřívá bojler.")
            return
        override = (self.entry.options.get("device_rules", {}).get("boiler") or {}).get("override")
        # ON means the coil alone, so the boiler ends it. OFF of the coil may stay.
        self._press_water(None if on and override == "on" else override, main=on)

    async def async_set_boiler_modes(self, *, solar=None, night=None):
        """A press of SOLAR or NT: switch the rules and hand heating back to the automation."""
        async with self.action_lock:
            if not self.config["has_boiler"]:
                raise ValueError("Bojler je v nastavení systému vypnutý.")
            # Without the automation the buttons are dark, so the first press lights them.
            self._press_water(None, solar=solar, night=night)

    async def async_set_ev_modes(self, *, solar=None, night=None):
        """A press of SOLAR or NT: switch the rule and hand charging back to the automation."""
        async with self.action_lock:
            if self.departure:
                raise ValueError("Během přípravy vozidla nelze měnit pravidla nabíjení.")
            self.drop_finished_plan()
            options = {**self.entry.options, "control_ev": True}
            for key, value in (("ev_solar", solar), ("ev_night", night)):
                if value is not None:
                    options[key] = value
            rules = dict(options.get("device_rules", {}))
            rules["ev"] = {**rules.get("ev", {}), "override": None}
            options["device_rules"] = rules
            if self.hass.config_entries.async_update_entry(self.entry, options=options):
                self.apply_controls({**self.config, "control_ev": True})
                self.audit.record("settings", "mode_change",
                                  details={"ev_solar": options.get("ev_solar"), "ev_night": options.get("ev_night")})
            # Switching the last rule off also ends what it was charging.
            self._ev_stop = not options.get("ev_solar") and not options.get("ev_night")
            self._request()

    def _device_decision(self, device, data):
        """Read the rules of the charger, the boiler or the battery and send their notices."""
        saved = self.entry.options.get("device_rules", {}).get(device) or {}
        if device == "boiler":
            before, self.water = self.water, None
            if saved.get("v") != water_rules.VERSION:
                saved = {"override": saved["override"]} if saved.get("override") else {}
        if device == "ev":
            # The car has fixed rules (SOLAR, NT, ON); only the ON/OFF press is stored here.
            saved = {"override": saved["override"]} if saved.get("override") else {}
        memory = self._device_memory[device]
        enabled = self.active and self.config[f"control_{device}"]
        if not saved or not self.active:
            self._device_memory[device] = SentenceMemory()
            self._device_index[device] = None
            return None
        if device == "ev":
            power = data.ev_w
            running = data.session is True
        elif device == "battery":
            power = self._signed_power("battery_power")
            running = self._battery_charging
        else:
            thermostat = self._state("boiler")
            running = bool(thermostat and thermostat.attributes.get("hvac_action") == "heating")
            power = self._power("boiler_power")
            if power is None:
                power = self.config["boiler_w"] if running else 0
        surplus = None
        if data.pv_w is not None and data.eps_w is not None:
            surplus = min(data.pv_w - data.eps_w - self.config["pv_reserve_w"],
                          self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - data.eps_w)
        # Its own draw is part of the EPS load only while the device is fed from the inverter.
        fed_by_inverter = data.source_solar if device == "ev" else self.source_solar()
        if surplus is not None and running and fed_by_inverter is True and power is not None:
            surplus += power
        item = SimpleNamespace(entity=device, on=False, age=0, watts=0, measured_w=power, last_measured_w=power,
                               automation={"name": {"ev": "Auto", "boiler": "Bojler", "battery": "Domácí baterie"}[device]})
        facts = self._sentence_facts(item, data, dt_util.as_local(dt_util.utcnow()), surplus)
        facts.pop("running", None)
        facts["device"] = "on" if running else "off"
        if device == "boiler":
            return self._water_decision(item, saved, memory, facts, enabled, before)
        decision = decide(saved, memory, facts, self.hass.states, dt_util.as_local(dt_util.utcnow()), monotonic())
        for index in memory.notices:
            rule = saved["sentences"][index]
            self._notify_in_background(item, rule["text"], rule.get("to"))
        if decision is None or not (enabled or decision.forced):
            self._device_index[device] = None
            return None
        self._device_index[device] = decision.index
        return decision

    def _water_decision(self, item, saved, memory, facts, enabled, before):
        """The rules of the coil and of the boiler; what is for the boiler waits in self.water for the heating."""
        rules = saved.get("sentences", [])
        if self.heating is not None:
            if facts["temp"] is None:
                facts["temp"] = self.heating.values.get("water_temperature")
            available = self.config["has_boiler"] and self._value("boiler") is not None and saved.get("override") != "off"
            facts["cheaper"] = "coil" if available and not self.heating.main_wins() else "main"
        self.water = water_rules.read(rules, memory, facts, self.hass.states, dt_util.as_local(dt_util.utcnow()), monotonic(),
                                      saved.get("override"))
        for index in memory.notices:
            self._notify_in_background(item, rules[index]["text"], rules[index].get("to"))
        if before is None or (before.main_index, before.main_target) != (self.water.main_index, self.water.main_target):
            self.tell_heating()
        decision = self.water.coil
        self._device_index["boiler"] = self.water.coil_index
        if decision is None or not (enabled or saved.get("override")):
            self._device_index["boiler"] = None
            return None
        return decision

    def _signed_power(self, key):
        state = self._state(key)
        return quantity_value(state, "power", signed=True) if state is not None and self._fresh(state) else None

    def _adds_ev_load(self, action):
        key, service, fields = action
        return ((key == "session" and service == "turn_on")
                or (key == "current" and fields["value"] > (self._numeric("current") or 0)))

    def _outlets(self):
        now = dt_util.utcnow()
        local_now = dt_util.as_local(now)
        restart_blocked = set(self.entry.options.get("outlet_restart_blocked", []))
        dried = {**self.dryers.headed(), **self.dryers.taken()}
        outlets = []
        for item in self.outlet_settings:
            state = self.hass.states.get(item["entity"])
            on = None if state is None or state.state in {"unknown", "unavailable"} else state.state != "off"
            plug_on = on  # what draws power, also when HEM steers a thermostat
            thermostat = thermostat_of(item.get("automation"))
            if thermostat:
                # For HEM such an appliance is "on" while its thermostat aims at the surplus value.
                state = self.hass.states.get(thermostat)
                on = boosted(thermostat, state, item["automation"])
            if item["entity"] == self.entities["boiler"]:
                item = {**item, "power_sensor": item.get("power_sensor") or self.entities["boiler_power"],
                        "enabled": False}
            # Keep the legacy +3 opt-out while ignoring every former numeric preference.
            if item.get("priority") != 3:
                item = {**item, "priority": -1}
            run = self._appliance_runs.get(item["entity"])
            automation = item.get("automation") or {}
            if (automation.get("override") and item.get("priority") != 3 and automation.get("mode") != "monitor"
                    and item["entity"] != self.entities["boiler"]):
                # ON/OFF from the list: the budget plan must not switch it, protections still do.
                automation = {**automation, "mode": "rules"}
                item = {**item, "enabled": True, "protection_only": False, "automation": automation}
            if item["entity"] in dried and item.get("priority") != 3:
                # A TH zone switches it; of the appliance only the overload protection and ON or OFF stay.
                automation = {**{key: automation[key] for key in ("name", "icon", "overload", "estimate_w", "override", "energy")
                                 if key in automation}, "mode": "zone", "solar_only": False,
                              # Its notices go on: that the tank seems full is one of them.
                              "sentences": [rule for rule in automation.get("sentences", []) if rule["action"] == "notify"
                                            and not (learning.below(rule) is not None and self.dryers.tells_tank(item["entity"]))]}
                item = {**item, "enabled": True, "protection_only": True, "automation": automation}
                # The zone switches the plug, so the plug says whether it is on; its regulator stays as it is.
                on, state = plug_on, self.hass.states.get(item["entity"])
            blocked = bool(automation.get("blocks") and self._appliance_blocks(automation, local_now)
                           or self._window_open(automation))
            age = (now - state.last_changed).total_seconds() if state else 0
            meter = item.get("power_sensor")
            meter_state = self.hass.states.get(meter) if meter else None
            last_w = quantity_value(meter_state, "power")
            reported = getattr(meter_state, "last_reported", meter_state.last_updated) if meter_state else None
            power_age = max(0, (now - reported).total_seconds()) if reported is not None else None
            meter_status = "unavailable" if meter else "unassigned"
            measured = None
            if last_w is not None and reported is not None:
                if power_age > self.config["power_max_age_s"]:
                    meter_status = "stale"
                elif on and reported < state.last_changed:
                    meter_status = "waiting"
                else:
                    meter_status = "fresh"
                    measured = last_w
            # A switch without a meter: the entered power counts for as long as it is on.
            estimate = 0 if meter else automation.get("estimate_w", 0)
            if estimate and plug_on is not None:
                measured = last_w = estimate if plug_on else 0
                power_age, meter_status = 0, "fresh"
            outlets.append(Outlet(**item, on=on, age=age, measured_w=measured,
                                  last_measured_w=last_w, power_age_s=power_age, meter_status=meter_status,
                                  start_blocked=blocked,
                                  restart_blocked=(item["entity"] in restart_blocked
                                                   or bool(run and run.limit_hit and (item.get("automation") or {}).get("mode") == "solar"))))
        return sorted(outlets, key=lambda item: item.entity)

    def _appliance_remaining(self, entity, now):
        run = self._appliance_runs.get(entity)
        return max(0, round(run.expires - now)) if run and run.expires is not None else None

    def _save_appliance_deadline(self, entity, expires):
        deadlines = dict(self.entry.options.get("appliance_deadlines", {}))
        if expires is None:
            if entity not in deadlines:
                return
            deadlines.pop(entity)
        else:
            deadlines[entity] = dt_util.utcnow().timestamp() + expires - monotonic()
        self.hass.config_entries.async_update_entry(self.entry, options={**self.entry.options, "appliance_deadlines": deadlines})

    def _appliance_start_allowed(self, item, source_solar, pv_w, eps_w, protection_hold):
        # Appliances sit on the house supply, which a grid relay of the inverter does not switch.
        on_inverter = self._eps_feeds_house(eps_w)
        if (protection_hold and (on_inverter or source_solar is not False) or source_solar is None
                or not (on_inverter or self.house_source_confirmed()) or monotonic() - self._last_power_command < 15):
            return False
        solar_only = (item.automation or {}).get("solar_only", True)
        if source_solar is False:
            if solar_only:
                return False
            if not on_inverter:
                return True
        if eps_w is None:
            return False
        available = self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - eps_w
        if solar_only:
            if pv_w is None:
                return False
            available = min(available, pv_w - eps_w - self.config["pv_reserve_w"])
        return available >= (0 if item.on else item.watts + START_MARGIN_W)

    async def _appliance_actions(self, outlets, data, protection_hold):
        self._regulator_context = (data, protection_hold)
        if not any(item.automation for item in outlets):
            return None
        clock = monotonic()
        local = dt_util.as_local(dt_util.utcnow())
        surplus = None if data.pv_w is None or data.eps_w is None else min(
            data.pv_w - data.eps_w - self.config["pv_reserve_w"],
            self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - data.eps_w,
        )
        candidates = []
        for item in outlets:
            config = item.automation
            if not config:
                continue
            if config["mode"] == "zone":
                # The zone switches it; only its notices are looked at here.
                if config.get("sentences"):
                    run = self._appliance_runs.setdefault(item.entity, ApplianceRun())
                    run.sentence_rule = run.pending = None
                    self._apply_sentences(item, run, data, local, clock, surplus)
                continue
            mode = config["mode"]
            run = self._appliance_runs.get(item.entity)
            if run is None:
                run = self._appliance_runs[item.entity] = ApplianceRun()
                expires = self.entry.options.get("appliance_deadlines", {}).get(item.entity)
                if type(expires) in {int, float}:
                    run.expires = clock + expires - local.timestamp()
            linked_boiler = item.entity == self.entities["boiler"]
            independent = self.active and self.config["control_outlets"] and item.priority != 3
            interacting = independent and mode != "monitor" and not linked_boiler
            schedule = independent and mode == "rules"
            override = None if linked_boiler or mode == "monitor" else config.get("override")
            if override != run.override:
                # Back to AUTO after ON: the rules decide again, and with none active it goes off.
                run.sentence_rule = -1 if run.override == "on" and not override else None
                run.override, run.limit_hit, run.pending, run.pending_rule = override, False, None, None
            selected = run.select(config, self.hass.states, local, clock, surplus,
                                  controlling=schedule and not override)
            if not schedule:
                run.pending = None
                run.pending_rule = None
                run.resume_at = None
                run.sentence_rule = None
            # Notifications work in every mode; switching rules only in the rules mode.
            notices = any(rule["action"] == "notify" for rule in config.get("sentences", []))
            if override or not (schedule or notices):
                run.sentences = SentenceMemory()
                run.winner = None
            if (schedule or notices) and config.get("sentences") and not linked_boiler and not override:
                item = self._apply_sentences(item, run, data, local, clock, surplus)
            if override and independent:
                wanted = item.on is (override == "off") and not (override == "on" and run.limit_hit)
                run.pending = (override, {}, "replace", clock + 300) if wanted else None
                run.pending_rule, run.sentence_rule = None, None
                run.reason = "Ručně zapnuto" if override == "on" else "Ručně vypnuto"
                if override == "on":
                    item = replace(item, automation={**item.automation, "solar_only": False})
            if not interacting:
                run.held_action = None
            if item.on is False and run.expires is not None and (run.was_on or clock >= run.expires):
                run.expires = None
                self._save_appliance_deadline(item.entity, None)
            if item.on is not None:
                run.was_on = item.on
            hours_state = self.hass.states.get(config["hours"]) if config.get("hours") else None
            hours = quantity_value(hours_state, "duration") if hours_state else None
            if not config.get("hours") and self.history:
                # Minutes, the same unit an assigned duration sensor is converted to.
                hours = max(0, self.history.data.get("runtime", {}).get(item.entity, 0)
                            - config.get("hours_offset", 0)) / 60
            limit_hours = config.get("service_hours", 0)
            if hours is not None and limit_hours:
                due = hours >= 60 * limit_hours
                if due and not run.service_due:
                    self._notify_in_background(item, "Dosažen nastavený limit motohodin.")
                run.service_due = due
            if selected:
                rule, action = selected
                kind = action["kind"]
                if kind == "notify":
                    self._notify_in_background(item, action["value"])
                elif not linked_boiler or kind == "preset":
                    run.pending = (kind, action, rule.get("running", "keep"), clock + max(300, self.config["priority_solar_delay_s"] + 120))
                    run.pending_rule = rule
                    run.reason = rule.get("name") or "Aktivní pravidlo"
            if not interacting and not (linked_boiler and schedule):
                continue
            blocks = self._appliance_blocks(config, local)
            timer = self.hass.states.get(config["timer"]) if config.get("timer") else None
            stop_action = "finish" if timer and timer.state in {"active", "paused"} else "off"
            if blocks:
                run.reason = blocks[0].get("name") or "Spotřebič je blokovaný"
                stopping = next((block for block in blocks if block["effect"] != "hold"), None)
                if stopping and item.on and not linked_boiler:
                    if stopping["effect"] == "resume" and run.held_action is None:
                        operation = "timer" if config.get("timer") else "on"
                        remaining = max(1, round(run.expires - clock)) if run.expires is not None else 0
                        run.held_action = (operation, {"seconds": remaining}, "replace")
                    candidates.append((item, (stop_action, {}, "replace", clock + 300)))
                if not (run.pending and run.pending[0] in {"off", "finish"}):
                    continue
            elif run.held_action is not None and not item.on:
                if run.pending is None:
                    run.pending = (*run.held_action, clock + 300)
                    run.pending_rule = None
                run.held_action = None
            max_on = config.get("max_on_s", 0)
            if item.on and not linked_boiler and (max_on and item.age >= max_on or
                                                    run.expires is not None and clock >= run.expires):
                run.reason = "Vypršela doba běhu"
                run.sentences.finish()
                candidates.append((item, (stop_action, {"limit": True}, "replace", clock + 300)))
                continue
            if run.resume_at is not None and clock >= run.resume_at:
                run.resume_at = None
                run.pending = ("on", {}, "replace", clock + 300)
                run.pending_rule = None
            if not run.pending:
                continue
            kind, action, running, deadline = run.pending
            if run.pending_rule and not conditions_hold(run.pending_rule, self.hass.states, local):
                run.pending = None
                run.pending_rule = None
                run.reason = "Podmínka pravidla už neplatí"
                continue
            if clock >= deadline:
                run.pending = None
                run.pending_rule = None
                run.reason = "Požadavek vypršel"
                continue
            if kind == "follow":
                source = self.hass.states.get(action["entity"])
                if source is None or source.state not in {"on", "off"}:
                    continue
                kind = source.state
            if item.on is None:
                continue
            # A time on the axis is a time: it does not wait for the sun.
            if run.pending_rule and run.pending_rule.get("axis"):
                item = replace(item, automation={**item.automation, "solar_only": False})
            if kind in {"on", "timer", "preset"} and (
                item.restart_blocked or item.start_blocked
                or not self._appliance_start_allowed(item, self.source_solar(), data.pv_w, data.eps_w, protection_hold)
                or (not item.on and item.age < item.min_off_s)
            ):
                run.reason = "Čeká na potvrzený zdroj a výkonovou rezervu"
                continue
            if kind == "preset":
                state = self.hass.states.get(item.entity)
                if action["value"] not in state.attributes.get("preset_modes", []):
                    run.pending = None
                    run.reason = "Preset není dostupný"
                    continue
            if kind in {"off", "restart"} and item.on and item.age < item.min_on_s:
                continue
            candidates.append((item, (kind, action, running, deadline)))
        return min(candidates, default=None, key=lambda pair: (
            pair[1][0] not in {"off", "finish", "restart"}, not pair[0].on, -pair[0].age, pair[0].entity,
        ))

    async def _learn_from_history(self, entity, sensor, rules, learned):
        """The first lesson of an appliance: what the recorder kept of its last ten days."""
        try:
            from homeassistant.components.recorder import get_instance, history

            end = dt_util.utcnow()
            start = end - timedelta(days=10)
            found = await get_instance(self.hass).async_add_executor_job(
                lambda: history.get_significant_states(self.hass, start, end, [sensor, entity],
                                                       significant_changes_only=False))
        except Exception:  # without a recorder it learns only from now on
            return
        state = self.hass.states.get(sensor)
        scale = 1000 if state and state.attributes.get("unit_of_measurement") == "kW" else 1

        def watts(value):
            try:
                return float(value) * scale
            except ValueError:
                return None

        past = await self.hass.async_add_executor_job(
            learning.replay, rules,
            [(item.last_changed.timestamp(), watts(item.state)) for item in found.get(sensor, [])],
            [(item.last_changed.timestamp(), None if item.state in ("unknown", "unavailable") else item.state != "off")
             for item in found.get(entity, [])],
            start.timestamp(), end.timestamp())
        if past.get("seen", 0) > learned.get("seen", 0):
            learned.update(past)
            self.history.save_later(dt_util.utcnow())

    def _apply_sentences(self, item, run, data, local, clock, surplus):
        """Turn the first active sentence rule into a pending request for the normal safety checks."""
        rules = item.automation["sentences"]
        facts = self._sentence_facts(item, data, local, surplus)
        learned = None
        if self.history is not None and any(rule.get("learn") for rule in rules):
            learned = self.history.data.setdefault("learned", {}).setdefault(item.entity, {})
            if not learned.get("replayed") and item.power_sensor:
                learned["replayed"] = True
                self.entry.async_create_background_task(
                    self.hass, self._learn_from_history(item.entity, item.power_sensor, rules, learned), "HEM learning")
            run.low = learning.observe(learned, run.low, rules, item.on, item.measured_w, clock)
        winner = run.sentences.evaluate(rules, facts, self.hass.states, local, clock,
                                        tune=(lambda rule: learning.tuned(rule, learned)) if learned is not None else None)
        for index in run.sentences.notices:
            self._notify_in_background(item, rules[index]["text"], rules[index].get("to"))
        run.winner = winner
        rule = None if winner is None else rules[winner]
        if thermostat_of(item.automation):
            # A regulator is set to the value of the rule, see _follow_regulators.
            run.sentence_rule, run.pending, run.pending_rule = None, None, None
            run.reason = "Žádné pravidlo" if winner is None else f"Pravidlo {winner + 1}"
            solar_only = bool(rule) and rule.get("source") == "solar"
            return replace(item, automation={**item.automation, "solar_only": solar_only})
        if rule and rule["action"] == "on":
            # One request per activation, so a manual switch-off stays off.
            if run.sentence_rule != winner:
                run.sentence_rule, run.sentence_wanted = winner, True
            if item.on:
                run.sentence_wanted = False
            elif run.sentence_wanted:
                run.pending, run.pending_rule = ("on", {}, "replace", clock + 300), None
            run.reason = f"Pravidlo {winner + 1}"
            solar_only = rule["source"] == "solar" or rule["source"] == "solar_low" and self.source_solar() is True
            return replace(item, automation={**item.automation, "solar_only": solar_only})
        if rule:
            run.sentence_rule, run.sentence_wanted = None, False
            run.pending, run.pending_rule = (("off", {}, "replace", clock + 300) if item.on else None), None
            run.reason = f"Pravidlo {winner + 1}"
        elif run.sentence_rule is not None:
            # The rule that switched the appliance on has ended.
            run.pending, run.pending_rule = (("off", {}, "replace", clock + 300) if item.on else None), None
            if not item.on:
                run.sentence_rule = None
        return item

    def _sentence_facts(self, item, data, local, surplus):
        thermostat = self._state("boiler")
        climate = vehicle_climate_active(self._state("vehicle_climate"), self.entities["vehicle_climate"] or "")
        connected = self._flag("connected")
        tariff = self._flag("tariff")
        alarm = self.alarm_state()
        home = self.hass.states.get("zone.home")
        persons = finite(home.state) if home else None
        # The appliance's own draw must not cancel the surplus that switched it on.
        if surplus is not None and item.on:
            surplus += item.measured_w if item.measured_w is not None else item.watts
        action = thermostat.attributes.get("hvac_action") if thermostat else None
        return {
            "surplus": surplus, "pv": data.pv_w, "eps": data.eps_w,
            "grid": self._signed_power("grid_power"),
            "forecast": quantity_value(self._state("pv_forecast_today"), "energy"),
            "soc": self._measurement("soc", "percent", fresh=True),
            "invtemp": self._measurement("inverter_temperature", "temperature", fresh=True),
            "eta": self.battery_eta_min,
            "car": self._read_wallbox_measurement("ev_soc", "percent", fresh=True),
            "temp": finite(thermostat.attributes.get("current_temperature")) if thermostat else None,
            "running": item.age / 60 if item.on else 0 if item.on is False else None,
            # A plug that stays at a steady low draw may stop reporting; keep its last value.
            "power": item.measured_w if item.measured_w is not None else item.last_measured_w,
            "tariff": {True: "low", False: "high"}.get(tariff),
            "inverter": alarm if alarm != "unknown" else None,
            "ats": {True: "solar", False: "grid"}.get(self.source_solar()),
            "charger": {True: "connected", False: "disconnected"}.get(connected),
            "climate": {True: "on", False: "off"}.get(climate),
            "boiler": None if action is None else "heating" if action == "heating" else "idle",
            "device": {True: "on", False: "off"}.get(item.on),
            "days": "weekend" if local.weekday() >= 5 else "work",
            "season": "summer" if 4 <= local.month <= 9 else "winter",
            "home": None if persons is None else "yes" if persons > 0 else "no",
            "sunrise": self._sun_minute("sunrise", local),
            "sunset": self._sun_minute("sunset", local),
            "rooms": {room["id"]: room for room in self.heating.thermostat.rooms()} if self.heating is not None else {},
        }

    def _sun_minute(self, event, local):
        """Minutes after local midnight of today's sunrise or sunset; None where the sun does not do it."""
        moment = get_astral_event_date(self.hass, event, local.date())
        if moment is None:
            return None
        moment = dt_util.as_local(moment)
        return moment.hour * 60 + moment.minute

    def _appliance_blocks(self, config, local):
        active = []
        for block in config.get("blocks", []):
            spec = block["when"]
            state = self.hass.states.get(spec["entity"]) if spec["kind"] == "state" else None
            if matches(spec, self.hass.states, local):
                active.append(block)
            elif spec["kind"] == "state" and (state is None or state.state in {"unknown", "unavailable"}):
                active.append({**block, "effect": "hold", "name": "Čeká na snímač blokace"})
        return active

    def _linked_boiler_block(self, outlets, heating):
        if not self.config["control_boiler"] or not self.config["control_outlets"]:
            return None
        item = next((outlet for outlet in outlets if outlet.entity == self.entities["boiler"]), None)
        if not item or item.priority == 3 or (item.automation or {}).get("mode") != "rules":
            return None
        blocks = self._appliance_blocks(item.automation, dt_util.as_local(dt_util.utcnow()))
        return next((block for block in blocks if block["effect"] != "hold" or not heating), None)

    async def run_appliance_manual(self, request, context):
        async with self.action_lock:
            item = next((outlet for outlet in self._outlets() if outlet.entity == request["entity"]), None)
            config = item.automation if item else None
            if not self._running or not self.active or not item or not config or item.priority == 3:
                raise ValueError("Ruční ovládání spotřebiče není povolené.")
            kind = request["action"]
            if config["mode"] not in {"manual", "rules"} or (config["mode"] == "rules" and kind not in {"timer", "finish"}):
                raise ValueError("Pro tento povel zvol ruční režim spotřebiče.")
            if item.on is None:
                raise ValueError("Spotřebič je nedostupný.")
            if kind in {"timer", "finish"} and not config.get("timer"):
                raise ValueError("Přiřaď časovač spotřebiče.")
            linked_boiler = item.entity == self.entities["boiler"]
            if linked_boiler and (self.config["control_boiler"] or kind not in {"on", "off", "preset"}):
                raise ValueError("Ruční povel vyžaduje vypnutou automatiku bojleru.")
            if kind == "preset" and (not item.entity.startswith("climate.") or
                                     request.get("value") not in self.hass.states.get(item.entity).attributes.get("preset_modes", [])):
                raise ValueError("Vyber dostupný preset termostatu.")
            if kind in {"on", "timer", "preset"}:
                if self._appliance_blocks(config, dt_util.as_local(dt_util.utcnow())):
                    raise ValueError("Spotřebič blokuje nastavená podmínka.")
                source_solar, eps_w = self.source_solar(), self._eps()
                if eps_w is not None and eps_w > self.config["inverter_limit_w"]:
                    raise ValueError("EPS je nad nastaveným limitem.")
                # A mere warning, such as a disconnected grid, must not block the buttons.
                hold = self.alarm_state() in {"fault", "unknown"} or self._eps_tripped
                if not self._appliance_start_allowed(item, source_solar, self._power("pv"), eps_w, hold):
                    raise ValueError("Čekám na potvrzený zdroj a výkonovou rezervu.")
            if not await self._apply_appliance_action(item, (kind, request, "replace", 0), context=context):
                raise ValueError(self._errors.get(item.entity, "Povel se nepodařilo potvrdit."))
            self._request()

    def _notify_in_background(self, item, message, target=None):
        """Send a notification without holding the actuator lock for a slow service."""
        task = self.entry.async_create_background_task(
            self.hass, self._appliance_notice(item, message, target), "HEM appliance notification"
        )
        self._background.add(task)
        task.add_done_callback(self._background.discard)

    async def _appliance_notice(self, item, message, target=None):
        for output in notify_targets(target or self.config["ev_notify_service"]):
            await self._send_appliance_notice(item, message, output)

    def _notice_title(self, item):
        name = (item.automation or {}).get("name") or item.entity
        picture = {"ev": "🚗", "boiler": "♨️", "battery": "🔋"}.get(item.entity)
        if picture is None:
            state = self.hass.states.get(item.entity)
            icon = (item.automation or {}).get("icon") or (state.attributes.get("icon") if state else None)
            picture = sign(name, icon)
        return f"{picture} {name}"

    def _notice_details(self, item):
        """The time, and what the appliance took and how long it ran today."""
        now = dt_util.as_local(dt_util.utcnow())
        parts = [now.strftime("%H:%M")]
        kwh, seconds = self.statistics.today(item.entity, now.date().isoformat()) if self.statistics else (None, None)
        if kwh is not None and kwh >= 0.01:
            parts.append(f"dnes {amount(kwh)} kWh")
        if seconds is not None and seconds >= 60:
            parts.append(f"běželo {length(seconds)}")
        return " · ".join(parts)

    async def _send_appliance_notice(self, item, message, target):
        if not target.startswith(SPEAKERS):
            # A speaker reads the sentence only; figures belong on a screen.
            message = f"{message}\n{self._notice_details(item)}"
        try:
            async with asyncio.timeout(8):
                await send_notice(self.hass, target, self._notice_title(item), message,
                                  {"url": "/smart-energy", "clickAction": "/smart-energy"})
        except (HomeAssistantError, TimeoutError):
            self.audit.record("automatic", "appliance_notification", item.entity,
                              error="Oznámení se nepodařilo odeslat.")
    def _plug_on(self, item):
        if not thermostat_of(item.automation):
            return item.on
        state = self.hass.states.get(item.entity)
        return None if state is None or state.state in {"unknown", "unavailable"} else state.state != "off"

    def _steered(self, item):
        """True while the rules, not ON/OFF, decide what a regulator is set to."""
        config = item.automation or {}
        return bool(thermostat_of(config) and config.get("mode") == "rules" and not config.get("override")
                    and item.priority != 3 and item.entity != self.entities["boiler"])

    def _regulator_command(self, item):
        rules = item.automation.get("sentences", [])
        run = self._appliance_runs.get(item.entity)
        winner = None if run is None else run.winner
        rule = None if winner is None or winner >= len(rules) else rules[winner]
        if self._appliance_blocks(item.automation, dt_util.as_local(dt_util.utcnow())):
            rule = None
        command = rule_command(rule, item.automation)
        # A rule that switches on asks for its own value; only the usual one goes down in Away.
        if (rule is None or rule.get("action") != "on") and command["value"] is not None:
            shift = self._away_shift(thermostat_of(item.automation), item.automation)
            if shift:
                command = {**command, "value": round(command["value"] + shift, 1)}
        return rule, command

    def _away_shift(self, thermostat, automation):
        """The step of a regulator of its own while nobody is home: a heater goes down with the heating, a humidity
        regulator only by what its appliance says."""
        if self.heating is None or not self.heating.thermostat.nobody_home():
            return 0
        usual = self.heating.thermostat.control["away_offset"] if thermostat.startswith("climate.") else 0
        return automation.get("away_offset", usual)

    async def _follow_regulators(self, outlets, data, protection_hold):
        """Set each regulator to what its winning rule says, once per change."""
        for item in outlets:
            if not self._steered(item):
                self._regulator_sent.pop(item.entity, None)
                continue
            thermostat = thermostat_of(item.automation)
            state = self.hass.states.get(thermostat)
            if state is None or state.state in {"unknown", "unavailable"}:
                continue
            rule, command = self._regulator_command(item)
            # An overload and an open window come first; the rule is applied again afterwards.
            if (self._thermostat_holds.get(item.entity, (False, None))[0]
                    or not command["off"] and self._window_open(item.automation)):
                self._regulator_sent.pop(item.entity, None)
                continue
            signature = (thermostat, command["off"], command["value"], command["mode"])
            if self._regulator_sent.get(item.entity) == signature:
                continue
            run = self._appliance_runs[item.entity]
            if (rule and rule["action"] == "on" and not command["off"]
                    and not self._appliance_start_allowed(item, self.source_solar(), data.pv_w, data.eps_w,
                                                          protection_hold)):
                run.reason = "Čeká na potvrzený zdroj a výkonovou rezervu"
                continue
            self._why[item.entity] = run.reason
            if command["off"]:
                calls = [] if state.state == "off" else [("turn_off", {})]
            else:
                calls = command_calls(thermostat, state, command)
                # Only what HEM switched off is switched on again.
                if state.state == "off" and thermostat in self.entry.options.get("paused_thermostats", []):
                    calls.insert(0, ("turn_on", {}))
            done = True
            for service, fields in calls:
                if not await self._call(item.entity, service, entity=thermostat, **fields):
                    done = False
                    break
                if service in {"turn_on", "turn_off"}:
                    paused = set(self.entry.options.get("paused_thermostats", []))
                    paused = paused | {thermostat} if service == "turn_off" else paused - {thermostat}
                    self.hass.config_entries.async_update_entry(
                        self.entry, options={**self.entry.options, "paused_thermostats": sorted(paused)})
            if done:
                self._regulator_sent[item.entity] = signature

    def _window_open(self, automation):
        window = window_of(automation)
        if window and self.heating is not None:
            return self.heating.thermostat.aired(window)  # with the delays the user has set for all windows
        return bool(window) and window_open(self.hass.states.get(window))

    async def _switch_appliance(self, item, desired, *, context=None):
        """Switch the plug, or set the thermostat of an appliance that has one."""
        thermostat = thermostat_of(item.automation)
        if not thermostat:
            return await self._call(item.entity, "turn_on" if desired else "turn_off",
                                    entity=item.entity, context=context)
        if desired and self._window_open(item.automation):
            return False
        service, data = target_call(thermostat, item.automation, desired)
        shift = 0 if desired else self._away_shift(thermostat, item.automation)
        if shift:
            data = {key: round(value + shift, 1) for key, value in data.items()}
        return await self._call(item.entity, service, entity=thermostat, context=context, **data)

    async def _guard_thermostats(self, outlets, eps_w):
        """OFF and an overload switch the thermostat off; it comes back once neither holds."""
        paused = set(self.entry.options.get("paused_thermostats", []))
        changed = set(paused)
        clock = monotonic()
        for item in outlets:
            thermostat = thermostat_of(item.automation)
            state = self.hass.states.get(thermostat) if thermostat else None
            if item.priority == 3 or (item.automation or {}).get("mode") == "monitor":
                continue
            if state is None or state.state in {"unknown", "unavailable"}:
                continue
            held, clear_since = self._thermostat_holds.get(item.entity, (False, None))
            drawing = item.measured_w is not None and item.measured_w > max(10, item.indicator_w)
            held, clear_since = overload_hold(
                held, drawing and item.automation.get("overload") != "never", eps_w,
                self.config["inverter_limit_w"], item.watts, clear_since, clock, self.config["eps_recovery_s"])
            self._thermostat_holds[item.entity] = (held, clear_since)
            if held or item.automation.get("override") == "off":
                if state.state != "off" and await self._call(item.entity, "turn_off", entity=thermostat):
                    changed.add(thermostat)
            elif self._window_open(item.automation):
                # An open window takes the surplus value back and switches nothing on.
                if boosted(thermostat, state, item.automation):
                    await self._switch_appliance(item, False)
            elif thermostat in changed and not (self._steered(item) and self._regulator_command(item)[1]["off"]):
                # Only what HEM switched off is switched on again.
                if state.state != "off" or await self._call(item.entity, "turn_on", entity=thermostat):
                    changed.discard(thermostat)
        if changed != paused:
            self.hass.config_entries.async_update_entry(
                self.entry, options={**self.entry.options, "paused_thermostats": sorted(changed)})

    async def _apply_appliance_action(self, item, operation, *, context=None):
        kind, action, running, _deadline = operation
        run = self._appliance_runs.setdefault(item.entity, ApplianceRun())
        key = item.entity
        clock = monotonic()
        seconds = action.get("seconds", 0)
        config = item.automation or {}
        if kind in {"timer", "finish"}:
            timer = config.get("timer")
            state = self.hass.states.get(timer) if timer else None
            if state is None or state.state not in {"active", "idle", "paused"}:
                run.reason = "Časovač není dostupný"
                return False
            if kind == "timer" and state.state == "active" and running == "keep":
                applied = True
            elif kind == "timer":
                if state.state == "active" and running == "extend" and seconds:
                    end = dt_util.parse_datetime(state.attributes.get("finishes_at") or "")
                    if end is None or end.tzinfo is None:
                        run.reason = "Zbývající čas nelze ověřit"
                        return False
                    seconds += max(0, round((end - dt_util.utcnow()).total_seconds()))
                applied = await self._call(timer, "start", entity=timer, context=context,
                                           **({"duration": str(timedelta(seconds=seconds))} if seconds else {}))
            else:
                applied = state.state == "idle" or await self._call(timer, "finish", entity=timer, context=context)
        elif kind == "preset":
            state = self.hass.states.get(key)
            if state is None:
                run.reason = "Spotřebič není dostupný"
                return False
            applied = state.attributes.get("preset_mode") == action["value"] or await self._call(
                key, "set_preset_mode", entity=key, context=context, preset_mode=action["value"],
            )
        elif kind in {"on", "off", "restart"}:
            desired = kind == "on"
            if kind == "restart" and item.on is not True:
                run.pending = None
                return True
            applied = item.on == desired or await self._switch_appliance(item, desired, context=context)
            if applied and desired and seconds:
                if run.expires is None or not item.on or running == "replace":
                    run.expires = clock + seconds
                elif running == "extend":
                    run.expires = max(clock, run.expires) + seconds
                self._save_appliance_deadline(key, run.expires)
            elif applied and not desired:
                run.expires = None
                self._save_appliance_deadline(key, None)
            if applied and kind == "restart":
                run.resume_at = clock + max(seconds, item.min_off_s)
        else:
            return False
        if applied:
            if action.get("limit"):
                run.limit_hit = True
                run.expires = None
                self._save_appliance_deadline(key, None)
            run.pending = None
            run.pending_rule = None
        return applied

    async def _evaluate_outlets(self, outlets, plan, candidate, budgeted):
        now = monotonic()
        reason = plan.reason
        if plan.turn_on != self._outlet_ready:
            self._outlet_ready = plan.turn_on
            self._outlet_ready_since = now
        if plan.turn_on and (now - self._outlet_ready_since < self.config["priority_solar_delay_s"]
                            or now - self._last_power_command < 15):
            reason = "Čekám na stabilní přebytek pro zapnutí zásuvky"
            entity, service = None, None
        elif plan.turn_off:
            entity, service = plan.turn_off, "turn_off"
        else:
            entity, service = plan.turn_on, "turn_on"
        control = self.active and self.config["control_outlets"]
        if control:
            await self._guard_thermostats(outlets, self._eps())
            if self._regulator_context:
                await self._follow_regulators(outlets, *self._regulator_context)
        if candidate and not plan.turn_off:
            item, operation = candidate
            legacy = next((outlet for outlet in outlets if outlet.entity == entity), None)
            stops = operation[0] in {"off", "finish", "restart"}
            chosen = entity == item.entity if budgeted else stops or legacy is None
            if chosen:
                if now - self._outlet_last_command >= 8 and (stops or now - self._last_power_command >= 15):
                    self._outlet_last_command = now
                    self._why[item.entity] = self._appliance_runs[item.entity].reason
                    await self._apply_appliance_action(item, operation)
                entity = None
            elif budgeted:
                self._appliance_runs[item.entity].reason = reason
        if control and entity and now - self._outlet_last_command >= 8:
            self._outlet_last_command = now
            item = next((outlet for outlet in outlets if outlet.entity == entity), None)
            self._why[entity] = reason
            if item and service == "turn_on" and self._steered(item):
                applied = False  # its rules decide the value, not the surplus plan
            else:
                applied = (await self._switch_appliance(item, service == "turn_on") if item
                           else await self._call(entity, service, entity=entity))
            if applied and service == "turn_off":
                # Shed by the plan: the winning rule applies again once there is room.
                self._regulator_sent.pop(entity, None)
            if (applied and service == "turn_off" and plan.reason in {"Překročený limit EPS", "Alarm měniče"}
                    and item and (item.protection_only or not item.restart_after_overload)
                    and not thermostat_of(item.automation)
                    and any(option["entity"] == entity and option["enabled"] for option in self.outlet_settings)):
                blocked = {*self.entry.options.get("outlet_restart_blocked", []), entity}
                self.hass.config_entries.async_update_entry(
                    self.entry, options={**self.entry.options, "outlet_restart_blocked": sorted(blocked)}
                )
                self.audit.record("automatic", "outlet_restart_blocked", entity, details={"reason": plan.reason})

        # What is shown and counted is the plug itself, also when HEM steers its thermostat.
        plugged = {item.entity: self._plug_on(item) for item in outlets}
        runtimes, cycles = {}, {}
        if self.history:
            stamp = dt_util.utcnow()
            for item in outlets:
                config = item.automation or {}
                if config.get("cycles"):
                    cycles[item.entity] = self.history.cycle(
                        item.entity, stamp, 0 if plugged[item.entity] is False else item.measured_w,
                        config.get("cycle_w", 10), config.get("cycle_pause_min", 5) * 60)
                if not counts_hours(config):
                    continue
                watts = item.measured_w if item.measured_w is not None else item.last_measured_w
                active = (watts is not None and watts > config.get("hours_w", 10)
                          if config.get("hours_source") == "power" else plugged[item.entity] is True)
                runtimes[item.entity] = round(self.history.runtime(item.entity, stamp, active))
            self.history.save_later(stamp)
        # A boiler's socket on the appliance list is counted as the boiler.
        used = {item.entity: None if item.entity == self.entities["boiler"] else self._appliance_statistics(
            item.entity, item.measured_w, False if plugged[item.entity] is False else
            item.measured_w >= max(1, item.indicator_w) if item.measured_w is not None else None,
            (item.automation or {}).get("energy"))
            for item in outlets}
        jobs = self._jobs(outlets, plugged)
        self._publish("outlets", {
            "state": sum(value is True for value in plugged.values()),
            "control_enabled": control,
            "reason": reason if outlets else "V nastavení přidej první zásuvku",
            "outlets": [{
                "entity": item.entity, "watts": item.watts,
                "power_sensor": item.power_sensor, "measured_w": item.measured_w,
                "estimated": bool(not item.power_sensor and (item.automation or {}).get("estimate_w")),
                "automation": ({key: value for key, value in item.automation.items() if key != "rules"}
                               if item.automation else None),
                "linked_boiler": item.entity == self.entities["boiler"],
                "learned": self.history.data.get("learned", {}).get(item.entity) if self.history else None,
                "rule_reason": self._appliance_runs[item.entity].reason if item.entity in self._appliance_runs else "",
                "runtime_s": runtimes.get(item.entity),
                "cycles": cycles.get(item.entity),
                "job": jobs.get(item.entity),
                "rule_index": self._appliance_runs[item.entity].winner if item.entity in self._appliance_runs else None,
                "remaining_s": self._appliance_remaining(item.entity, now),
                "last_measured_w": item.last_measured_w, "power_age_s": round(item.power_age_s) if item.power_age_s is not None else None,
                "meter_status": item.meter_status,
                "enabled": item.enabled and item.priority != 3, "on": plugged[item.entity], "target_on": item.entity in plan.targets,
                "always_on": item.priority == 3,
                "protection_only": item.enabled and item.priority != 3 and item.protection_only,
                "zone": dried[item.entity]["id"] if item.entity in (dried := {**self.dryers.headed(), **self.dryers.taken()}) else None,
                "decision": reason if item.entity in (plan.turn_off, plan.turn_on) else None,
                "statistics": used[item.entity],
                "restart_blocked": item.restart_blocked,
                "cost_today": None if used[item.entity] is None else self._device_cost(
                    item.entity, used[item.entity], self.source_solar()),
                "saved_today": None if used[item.entity] is None else self._device_saved(item.entity),
                "indicator": self._indicator(item.entity, item.measured_w, plugged[item.entity], item.indicator_w, item.indicator_hold_s),
                "error": self._errors.get(item.entity),
            } for item in outlets],
        })

    def _save_option(self, key, value):
        """What HEM switched survives a restart, so it can be switched back."""
        if self.entry.options.get(key) != value:
            options = dict(self.entry.options)
            if value is None:
                options.pop(key, None)
            else:
                options[key] = value
            self.hass.config_entries.async_update_entry(self.entry, options=options)

    def _boiler_grid_fits(self, before_move=False):
        """House and boiler together stay under the grid limit; the reserve is left to car and battery."""
        if self._house_w is None:
            return False
        measured = self._power("boiler_power")
        missing = self.config["boiler_w"] if measured is not None and measured < 50 else 0
        total_a = (self._house_w + missing) / GRID_VOLTAGE_V
        if not (self.config["grid_estimate"] and self.config["phases"] == 1):
            return self.grid_capacity(total_a if before_move else 0, False)
        limit = self.config["grid_limit_a"]
        # The meter on the inverter input sees the battery charging; it gives way by itself once moved.
        inverter_a = self._measurement("grid_current", "current") if before_move and self.entities["grid_current"] else 0
        return not limit or total_a + (inverter_a or 0) <= limit

    def _sun_covers_boiler(self, data, rule):
        """With SOLAR or ON and enough sun the boiler stays on the inverter."""
        if not (rule.solar or self.boiler_mode("solar")) or None in (data.pv_w, self._house_base):
            return False
        return data.pv_w - self._house_base - self.config["pv_reserve_w"] >= self.config["boiler_w"]

    def _house_goes_home(self, data, plan, window, ending, ev_forced, target_reached, charging_now):
        """HEM moved the whole house to the grid to charge; return it once that charging is over."""
        if self.entry.options.get("ats_to_grid") is None or self.entry.options.get("ats_override"):
            return False
        if self.source_solar() is True and self.source_ready():
            self._save_option("ats_to_grid", None)
            self._save_option("ats_for_boiler", None)
            return False
        if window or ending or charging_now or plan.source_solar is not None:
            return False
        if self.entities["wallbox_source"] or data.source_solar is not False:
            return False
        for_boiler = self.entry.options.get("ats_for_boiler")
        # A session HEM does not run is not cut off to bring the house back.
        if for_boiler and not self.config["control_ev"] and (data.session is True or data.status == "charging"):
            return False
        # Moved for the boiler, the house waits on the grid only for a car that is really there.
        night = data.night is True and data.tariff is True and not target_reached and ev_forced != "off"
        return not (night and (not for_boiler or data.connected is True))

    def _ev_action(self, data, plan):
        now = monotonic()
        idle = (data.session is False and data.status in IDLE_STATUSES
                and data.ev_w is not None and data.ev_w < 50)
        self._idle_since = (self._idle_since or now) if idle else None

        if plan.amps is None:
            self._increase_since = None
            return None, plan.reason

        switching = plan.source_solar is not None and data.source_solar != plan.source_solar
        if plan.amps == 0 or switching:
            self._increase_since = None
            if data.session is True or data.status == "charging":
                return ("session", "turn_off", {}), (
                    "Ukončuji relaci před změnou zdroje" if switching else plan.reason
                )
        if switching and self.entities["wallbox_source"]:
            if data.source_solar is None:
                return None, "Poloha přepínače zdroje wallboxu není dostupná"
            if not self.config["control_wallbox_source"]:
                return None, "Čekám na přepnutí zdroje wallboxu"
            if not self.wallbox_source_ready():
                return None, "Čekám na ustálení přepínače zdroje wallboxu"
            # The relay is only switched with the charger at rest, never under load.
            if (self._idle_since is None or now - self._idle_since < SOURCE_IDLE_SECONDS
                    or self._age("session") < SOURCE_IDLE_SECONDS
                    or self._age("ev_status") < SOURCE_IDLE_SECONDS):
                return None, "Čekám na ukončenou relaci a odběr pod 50 W"
            service = "turn_on" if plan.source_solar == self.config["wallbox_source_on_is_solar"] else "turn_off"
            return ("wallbox_source", service, {}), "Přepínám zdroj wallboxu"
        if switching:
            if data.source_solar is None or self._flag("source") is None:
                return None, "Poloha ATS přepínače není dostupná"
            if not (self.config["control_source"] or self._ats_target() is not None) or not self.entities["source"]:
                return None, "Čekám na změnu zdroje ATS přepínačem"
            if not self.config["ats_switching_verified"] or not self.position_trusted():
                return None, "Přepnutí ATS vyžaduje ověřené blokování a potvrzenou polohu"
            if not self.source_ready():
                return None, "Čekám na shodu povelu a potvrzené polohy ATS"
            if (self._idle_since is None or now - self._idle_since < SOURCE_IDLE_SECONDS
                    or self._age("session") < SOURCE_IDLE_SECONDS
                    or self._age("ev_status") < SOURCE_IDLE_SECONDS
                    or now < self._source_pending_until):
                return None, "Čekám na ukončenou relaci a odběr pod 50 W"
            service = "turn_on" if plan.source_solar == self.config["ats_on_is_solar"] else "turn_off"
            return ("source", service, {}), "Přepínám zdroj nabíječky"
        if plan.amps == 0:
            return None, plan.reason

        if data.session is None or not self.wallbox_source_ready():
            return None, "Čekám na potvrzení a ustálení zdroje"
        if data.session is False and data.status == "charging":
            return ("session", "turn_off", {}), "Stav nabíječky a relace si odporují"

        current = self._numeric("current")
        target = self._supported_current(plan.amps)
        if current is None or target is None:
            if data.session or data.status == "charging":
                return ("session", "turn_off", {}), "Nabíječka nemá platný setpoint proudu"
            return None, "Nabíječka nemá platný setpoint proudu"
        if not data.session:
            self._increase_since = None
            target = self._supported_current(MIN_A)
            if target != MIN_A:
                return None, "Start při 6 A není podporován"
            if not isclose(current, target):
                return ("current", "set_value", {"value": target}), "Nastavuji startovací proud"
            if self._current_request is not None:
                return None, "Čekám na potvrzení proudu wallboxu"
            return ("session", "turn_on", {}), plan.reason
        pending = self._current_request
        if current > target and pending and isclose(target, pending[0]) and (
            pending[2] >= CURRENT_ATTEMPTS and now - pending[1] >= CURRENT_ACK_SECONDS
        ):
            return ("session", "turn_off", {}), "Wallbox nepotvrdil snížení proudu"
        if current < target:
            if self._increase_since is None:
                self._increase_since = now
            if now - self._increase_since < self.config[RAMP_DELAYS[plan.mode]]:
                return None, "Čekám na další krok zvýšení proudu"
            step = current + 1
            if step > target and not isclose(step, target):
                return None, "Rezerva zatím nestačí na další 1 A"
            target = self._supported_current(step)
            if target is None or not isclose(target, step) or target <= current:
                return None, "Další krok proudu není podporován"
        if not isclose(current, target):
            self._increase_since = None
            return ("current", "set_value", {"value": target}), plan.reason
        self._increase_since = None
        return None, plan.reason

    def _supported_current(self, requested):
        state = self._state("current")
        if state is None:
            return None
        try:
            low, high, step = (float(state.attributes[key]) for key in ("min", "max", "step"))
        except (KeyError, ValueError, TypeError):
            return None
        if not all(isfinite(value) for value in (low, high, step)) or step <= 0:
            return None
        value = min(requested, high)
        if value < max(MIN_A, low):
            return None
        steps = int((value - low) / step + 1e-8)
        value = round(low + steps * step, 6)
        return value if value >= MIN_A else None

    async def _set_thermostat(self, wanted):
        """Put a running thermostat into the mode, preset and temperature of the winning rule."""
        index = self._device_index.get("boiler")
        self._why["boiler"] = "Pravidlo ohřevu" if index is None else f"Pravidlo {index + 1}"
        state = self._state("boiler")
        attributes = state.attributes
        if wanted.mode and wanted.mode != state.state and wanted.mode in attributes.get("hvac_modes", []):
            await self._call("boiler", "set_hvac_mode", hvac_mode=wanted.mode)
        if (wanted.preset and wanted.preset != attributes.get("preset_mode")
                and wanted.preset in attributes.get("preset_modes", [])):
            await self._call("boiler", "set_preset_mode", preset_mode=wanted.preset)
        tank = self.heating.tank if self.heating is not None else None
        if attributes.get("temperature") is None:
            return
        target = wanted.target if wanted.target is not None else tank and tank.own_coil()
        if target is not None:
            goal = max(attributes.get("min_temp", target), min(target, attributes.get("max_temp", target)))
            if goal != attributes["temperature"]:
                if wanted.target is not None and tank is not None:
                    tank.replaced(attributes["temperature"])
                await self._call("boiler", "set_temperature", temperature=goal)

    async def _evaluate_boiler(self, demand, allowed, alarm=False, eps_hold=False, *, rule_block=None,
                               grid=False, forced=False, wanted=None):
        mode = self._value("boiler")
        overload_w = self._eps()
        pv = self._power("pv")
        limit = min(self.config["boiler_limit_w"], self.config["inverter_limit_w"])
        overload = alarm or (overload_w is not None and overload_w > limit)
        blocked = overload or rule_block is not None or demand and not allowed and not eps_hold
        actual_headroom = (min(pv - overload_w - self.config["pv_reserve_w"],
                               self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - overload_w)
                           if None not in (pv, overload_w) else None)
        reason = "Ohřev řídí termostat"
        now = monotonic()
        if self._boiler_pending:
            previous_mode, cause, expiry = self._boiler_pending
            if mode == "off" and now <= expiry:
                self._restore_mode = previous_mode if cause != "rule_stop" else None
                self._restore_cause = cause if self._restore_mode else None
                self._boiler_pending = None
            elif now > expiry:
                self._boiler_pending = None
        if mode is not None and mode != "off":
            self._restore_mode = None
            self._restore_cause = None
        elif mode == "off" and rule_block and rule_block["effect"] == "stop":
            self._restore_mode = None
            self._restore_cause = None
        # A press of ON starts at once; only a stop for overload still waits for a calm load.
        delay = 0 if forced and self._restore_cause != "overload" else self.config["boiler_resume_s"]
        ready_to_recover = (overload_w is not None and not overload
                            and overload_w + self.config["boiler_w"] <= limit
                            and (self._restore_cause != "overload" or overload_w <= self.config["boiler_resume_w"])
                            and (not demand or grid or (actual_headroom is not None
                                                and actual_headroom >= self.config["boiler_w"])))
        if blocked or eps_hold or not ready_to_recover or not self._restore_mode:
            self._boiler_recovery_since = None
        else:
            self._boiler_recovery_since = self._boiler_recovery_since or now

        thermostat = self._state("boiler")
        heating_now = mode is not None and thermostat.attributes.get("hvac_action") == "heating"
        control = self.active and (self.config["control_boiler"] or forced) and self._running
        if mode is None:
            reason = "Termostat je nedostupný"
        elif not (self.config["control_boiler"] or forced or overload):
            reason = "Automatika bojleru je vypnutá"
        elif blocked:
            reason = ("Přetížení EPS" if overload else (rule_block.get("name") or "Bojler je blokovaný")
                      if rule_block else "Čekám na volný výkon")
            if control and mode != "off" and self._boiler_pending is None:
                self._why["boiler"] = reason
                if await self._call("boiler", "set_hvac_mode", hvac_mode="off"):
                    cause = ("overload" if overload else "rule_stop" if rule_block and rule_block["effect"] == "stop"
                             else "rule_resume" if rule_block else "priority")
                    self._boiler_pending = (mode, cause, now + 30)
        elif eps_hold and not heating_now:
            reason = "Čekám na potvrzenou rezervu EPS pro bojler"
        elif mode == "off":
            reason = "Termostat zůstává vypnutý"
            if self._boiler_recovery_since is not None:
                reason = f"Čekám na stabilní odběr po dobu {self.config['boiler_resume_s']} s"
                if (control and now - self._boiler_recovery_since >= delay
                        and now - self._last_power_command >= 15):
                    state = self._state("boiler")
                    if self._restore_mode in state.attributes.get("hvac_modes", []):
                        self._why["boiler"] = "Odběr je stabilní, obnovuji ohřev"
                        await self._call("boiler", "set_hvac_mode", hvac_mode=self._restore_mode)
        elif control and wanted is not None and wanted.run:
            await self._set_thermostat(wanted)
        thermostat = self._state("boiler")
        mode = self._value("boiler")
        action = thermostat.attributes.get("hvac_action") if mode is not None else None
        power = self._power("boiler_power")
        heating = False if mode == "off" else action == "heating" if action is not None else None
        statistics = self._statistics("boiler", power, heating, "boiler_energy_today")
        self._publish("boiler", {
            "state": "blocked" if blocked else mode or "unknown",
            "rule_index": self._device_index.get("boiler"),
            "rules_active": list(self.water.active) if self.water else [],
            "reason": reason,
            "control_enabled": control,
            "eps_active_w": overload_w,
            "hvac_mode": mode,
            "hvac_action": action,
            "preset_mode": thermostat.attributes.get("preset_mode") if mode is not None else None,
            "boiler_w": power,
            "power_sensor": self.entities["boiler_power"],
            "heating": heating,
            "statistics": statistics,
            "history": self._record_boiler(power, heating),
            "cost_today": self._device_cost("boiler", statistics, self.source_solar()),
            "saved_today": self._device_saved("boiler"),
            "indicator": self._indicator("boiler", power, False if mode == "off" else True if heating else None,
                                         self.config["boiler_indicator_w"], self.config["boiler_indicator_hold_s"]),
            "last_error": self._errors.get("boiler"),
        })
