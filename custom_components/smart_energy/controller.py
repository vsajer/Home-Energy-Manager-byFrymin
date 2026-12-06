"""Read Home Assistant entities and serialize changes across all actuators."""

import asyncio
from dataclasses import replace
from datetime import timedelta
from math import isclose, isfinite
from time import monotonic

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_time_interval
from homeassistant.util import dt as dt_util

from .allocation import allocate
from .battery import battery_protection
from .const import CONTROL_DEFAULTS, ENTITY_DOMAINS
from .departure import plan_departure
from .indicator import Indicator
from .manual import manual_service
from .outlets import POWER_UNITS, START_STABLE_SECONDS, Outlet, OutletPlan, plan_outlets, ranked_outlets
from .policy import (
    EVInput, EVPlan, IDLE_STATUSES, MIN_A, SOLAR_INCREASE_SECONDS,
    SOURCE_IDLE_SECONDS, SOURCE_SETTLE_SECONDS, boiler_preset, plan_ev,
)


class EnergyController:
    def __init__(self, hass, entry, audit):
        self.hass = hass
        self.entry = entry
        self.audit = audit
        self.entities = {role: entry.data.get(role) for role in ENTITY_DOMAINS}
        self.config = {**CONTROL_DEFAULTS, **entry.options}
        self.outlet_settings = self._allowed_outlets(entry.options.get("outlets", []))
        self.listeners = []
        self.diagnostics = {"ev": {}, "boiler": {}, "outlets": {}}
        self._unsubscribe_states = None
        self._unsubscribe_tick = None
        self._unsubscribe_indicator = None
        self._outlet_generation = 0
        self._task = None
        self._pending = False
        self._running = False
        self._attempts = {}
        self._errors = {}
        self._indicators = {}
        self._battery_guard = False
        self._idle_since = None
        self._source_pending_until = 0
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
        self.action_lock = asyncio.Lock()

    @callback
    def start(self, _hass):
        self._running = True
        self._watch_states()
        self._unsubscribe_tick = async_track_time_interval(self.hass, self._request, timedelta(seconds=5))
        self._request()

    def _allowed_outlets(self, outlets):
        reserved = {self.entities["source"], self.entities["session"]}
        return [item for item in outlets if item["entity"].startswith("switch.") and item["entity"] not in reserved]

    @property
    def active(self):
        return self.entry.options.get("interventions_active", False)

    @property
    def departure(self):
        return self.entry.options.get("departure_window")

    def source_solar(self):
        if not self.entities["source"]:
            return self.config["fixed_source_solar"]
        source = self._flag("source")
        return None if source is None else source == self.config["ats_on_is_solar"]

    def source_ready(self):
        return (self.source_solar() is not None
                and (not self.entities["source"] or self._age("source") >= SOURCE_SETTLE_SECONDS)
                and monotonic() >= self._source_pending_until)

    def grid_capacity(self, requested, session, observed=None):
        state = self._state("grid_current")
        amps = self._numeric("grid_current", fresh=True)
        if state is None or state.attributes.get("unit_of_measurement") != "A" or amps is None or amps < 0:
            return False
        # Reserve the increase using the measured EV draw, not the requested setpoint.
        ev_w = self._power("ev_power") if session else None
        running_a = min(observed or requested, ev_w / 230) if ev_w is not None and self.config["phases"] == 1 else 0
        return amps + max(0, requested - running_a) <= self.config["grid_limit_a"]

    def save_departure(self, window):
        options = dict(self.entry.options)
        if window is None:
            options.pop("departure_window", None)
        else:
            options["departure_window"] = window
        self.hass.config_entries.async_update_entry(self.entry, options=options)

    def set_departure(self, minutes, allow_grid, start=None):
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
            if not self.source_ready():
                raise ValueError("Počkej na ustálenou a dostupnou polohu zdroje.")
            solar = self.source_solar()
            if solar is False and not (allow_grid and self.grid_capacity(MIN_A, False)):
                raise ValueError("Pro síť povol odběr a nastav platné měření proudu a rezervu alespoň 6 A.")
            if self._supported_current(MIN_A) != MIN_A or self._numeric("current") is None:
                raise ValueError("Wallbox musí podporovat nastavení 6 A.")
            now = dt_util.utcnow().timestamp()
            if start is not None and not now - 30 <= start <= now + 86400:
                raise ValueError("Začátek zvol v následujících 24 hodinách.")
            start = max(start or now, now)
            self.save_departure({"start": start, "until": start + minutes * 60, "started": False,
                                 "solar": solar, "session": self.entities["session"]})
            self._solar_ready_since = self._increase_since = None
            self.audit.record("settings", "departure_start", self.entities["session"],
                              details={"minutes": minutes, "grid": not solar})
        self._request()

    @callback
    def _watch_states(self):
        if self._unsubscribe_states is not None:
            self._unsubscribe_states()
        watched = {entity for entity in self.entities.values() if entity}
        watched.update(item["entity"] for item in self.outlet_settings)
        watched.update(item["power_sensor"] for item in self.outlet_settings if item.get("power_sensor"))
        self._unsubscribe_states = async_track_state_change_event(self.hass, watched, self._request)

    @callback
    def apply_outlets(self, outlets):
        """Apply panel changes without restarting EV or boiler control."""
        self.outlet_settings = self._allowed_outlets(outlets)
        # Forget removed outlets so a later re-add starts from the actual state.
        retained = {"ev", "boiler", *(item["entity"] for item in self.outlet_settings)}
        self._indicators = {key: value for key, value in self._indicators.items() if key in retained}
        self._outlet_generation += 1
        self._outlet_ready = None
        if self._running:
            self._watch_states()
        self._request()

    @callback
    def apply_entities(self, data, role):
        """Rebind state listeners while holding the actuator lock."""
        self.entities = {key: data.get(key) for key in ENTITY_DOMAINS}
        self._outlet_ready = None
        if role != "boiler":
            self._idle_since = None
            self._solar_ready_since = None
            self._increase_since = None
        if role in ("source", "session", "ev_power", "ev_status"):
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
        self.config = {**previous, **settings}
        self._solar_ready_since = None
        self._increase_since = None
        self._outlet_ready = None
        if previous["control_boiler"] != settings["control_boiler"]:
            self._restore_mode = None
            self._boiler_pending = None
            self._boiler_recovery_since = None
        self._request()

    async def stop(self):
        self._running = False
        if self._unsubscribe_states is not None:
            self._unsubscribe_states()
            self._unsubscribe_states = None
        if self._unsubscribe_tick is not None:
            self._unsubscribe_tick()
            self._unsubscribe_tick = None
        if self._unsubscribe_indicator is not None:
            self._unsubscribe_indicator()
            self._unsubscribe_indicator = None
        if self._task is not None:
            # Drain the in-flight service before Home Assistant reloads the entry.
            await asyncio.gather(self._task, return_exceptions=True)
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
            self._pending = False
            async with self.action_lock:
                if self._running:
                    await self._evaluate()

    def _state(self, key):
        entity = self.entities.get(key)
        return self.hass.states.get(entity) if entity else None

    def _value(self, key):
        state = self._state(key)
        if state and state.state not in {"unknown", "unavailable"}:
            return state.state
        return None

    def _flag(self, key):
        return {"on": True, "off": False}.get(self._value(key))

    def _age(self, key):
        state = self._state(key)
        return (dt_util.utcnow() - state.last_changed).total_seconds() if state else 0

    def _numeric(self, key, *, fresh=False):
        state = self._state(key)
        if fresh and (state is None or not self._fresh(state)):
            return None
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

    def _watts(self, state):
        if state is None:
            return None
        try:
            value = float(state.state)
        except (ValueError, TypeError):
            return None
        if not isfinite(value) or value < 0:
            return None
        if not self._fresh(state):
            return None
        factor = POWER_UNITS.get(state.attributes.get("unit_of_measurement"))
        return value * factor if factor is not None else None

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
        if now - self._attempts.get(attempt, float("-inf")) < cooldown:
            return False
        self._attempts[attempt] = now
        self._last_power_command = now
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
        self.audit.record("manual" if context else "automatic", service, entity_id, details=data)
        return True

    async def run_manual(self, command, value, context, *, mapping=None):
        """Validate and dispatch one user action using the same service path."""
        async with self.action_lock:
            if not self._running:
                raise ValueError("Regulátor se ještě nenačetl.")
            if not self.active:
                raise ValueError("Pasivní režim pouze sleduje. Pro povely zapni aktivní režim.")
            if mapping is not None and mapping != self.entities:
                raise ValueError("Přiřazení entit se změnilo. Zkontroluj aktuální zařízení a povel zopakuj.")
            if self.departure and (command.startswith("ev_") or command in {"solar_mode", "night_mode"}):
                raise ValueError("Povely wallboxu jsou během přípravy vozidla vyhrazené časovému oknu.")
            key, service, data = manual_service(self, command, value)
            if not await self._call(key, service, context=context, **data):
                raise ValueError(self._errors.get(key, "Povel už byl odeslán. Zkontroluj stav zařízení."))

    async def _evaluate(self):
        outlet_generation = self._outlet_generation
        battery_soc = self._numeric("soc", fresh=True)
        data = EVInput(
            solar=self._flag("solar_enabled") if self.config["control_vehicle"] else False,
            night=self._flag("night_enabled") if self.config["control_vehicle"] else False,
            tariff=self._flag("tariff"), tariff_age=self._age("tariff"),
            connected=self._flag("connected"), status=self._value("ev_status"),
            session=self._flag("session"),
            source_solar=self.source_solar(),
            pv_w=self._power("pv"), eps_w=self._eps(),
            ev_w=self._power("ev_power"),
            soc=battery_soc if self.config["has_battery"] else 100,
        )
        outlets = self._outlets()
        thermostat = self._state("boiler")
        preset = boiler_preset(dt_util.now().hour, self._numeric("eta"))
        heating = bool(thermostat and self._value("boiler") not in {None, "off"}
                       and thermostat.attributes.get("hvac_action") == "heating")
        if preset is None and thermostat:
            requested_preset = thermostat.attributes.get("preset_mode")
        else:
            requested_preset = preset
        boiler_demand = (requested_preset in {"activity", "eco"}
                         and (self._value("boiler") not in {None, "off"}
                              or self._restore_mode is not None or self._boiler_pending is not None))
        now = dt_util.utcnow().timestamp()
        vehicle_soc = self._numeric("ev_soc", fresh=True)
        target_reached = (self.config["control_vehicle"] and data.status in IDLE_STATUSES | {"charging"}
                          and vehicle_soc is not None and vehicle_soc >= self.config["vehicle_target_soc"])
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
        if window and window["solar"]:
            budget_data = replace(data, solar=True, night=False,
                                  status="plugged_in" if data.status == "charged" else data.status)
        else:
            budget_data = replace(data, status="charged") if target_reached and not window else data
        budget_config = {**self.config, "control_ev": True, "solar_max_a": MIN_A} if window and window["solar"] else self.config
        plan, boiler_allowed, outlet_plan = allocate(
            budget_data, budget_config, outlets, boiler_demand, heating and boiler_demand,
            self._value("boiler") not in {None, "off"},
        )
        if window:
            plan, finishing = plan_departure(
                budget_data, plan, self.config, window, now,
                self.grid_capacity(MIN_A, data.session, self._numeric("current")),
            )
            target = window["session"]
            if target != self.entities["session"]:
                finishing = True
            if finishing:
                if window["until"]:
                    self.save_departure({**window, "until": 0})
                session = self.hass.states.get(target)
                if session is not None and session.state == "off" and (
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
                action, reason = self._ev_action(data, plan)
                if plan.amps == 0 and data.session is None:
                    action = ("session", "turn_off", {})
        else:
            amps = plan.amps or 0
            if plan.mode == "night" and amps and not self.grid_capacity(amps, data.session and data.source_solar is False, self._numeric("current")):
                plan = replace(plan, source_solar=None, amps=0, reason="Síť nemá potvrzenou proudovou rezervu.")
            action, reason = self._ev_action(data, plan)
        self._battery_guard, battery_sensor_missing = battery_protection(self._battery_guard, battery_soc, self.config)
        if self._battery_guard or battery_sensor_missing:
            battery_reason = ("Čekám na platné měření domácí baterie." if battery_sensor_missing else
                              "Chrání se minimální nabití domácí baterie.")
            can_shed = self._battery_guard and not battery_sensor_missing and self.config["battery_guard_shed"]
            running = [item for item in ranked_outlets(outlets) if item.on]
            shed = next((item.entity for item in reversed(running)
                         if can_shed and item.priority < 0 and item.age >= item.min_on_s), None)
            outlet_plan = OutletPlan(frozenset(item.entity for item in running if item.entity != shed),
                                     turn_off=shed, reason=battery_reason)
            boiler_allowed = boiler_allowed and heating and not (can_shed and self.config["boiler_priority"] < 0)
            if data.source_solar is True and (window or self.config["control_ev"]):
                if can_shed and self.config["ev_priority"] < 0 and data.session is True:
                    plan = replace(plan, amps=0, source_solar=None, reason=battery_reason)
                    action, reason = ("session", "turn_off", {}), battery_reason
                elif action and self._adds_ev_load(action):
                    action, reason = None, battery_reason
        inverter_alarm = self._flag("inverter_alarm")
        protected = inverter_alarm is True or (self.entities["inverter_alarm"] and inverter_alarm is None)
        if data.eps_w is not None and data.eps_w > self.config["inverter_limit_w"]:
            outlet_plan = plan_outlets(outlets, None, data.eps_w, 0, self.config["inverter_limit_w"])
        if protected:
            if data.source_solar is not False and (window or self.config["control_ev"]):
                plan = EVPlan(plan.mode, "Alarm měniče nebo nedostupná ochrana EPS.", amps=0)
                action, reason = self._ev_action(data, plan)
            outlet_plan = plan_outlets(outlets, None,
                                       self.config["inverter_limit_w"] + 1 if inverter_alarm else None,
                                       0, self.config["inverter_limit_w"])
            boiler_allowed = False
        if action and plan.mode == "solar" and self._adds_ev_load(action):
            observed = plan_ev(budget_data, self.config)
            requested = action[2].get("value", self._numeric("current") or MIN_A)
            if (not observed.amps or observed.amps < requested
                    or monotonic() - self._last_power_command < 10):
                action, reason = None, "Čekám na potvrzení rezervy po změně odběru"
        if action and (window or self.config["control_ev"]):
            key, service, fields = action
            if key != "source" or self.config["control_source"]:
                if key == "source":
                    self._source_pending_until = monotonic() + SOURCE_SETTLE_SECONDS
                    self._idle_since = None
                await self._call(key, service, **fields)
        self._publish("ev", {
            "state": plan.mode,
            "reason": reason,
            "interventions_active": self.active,
            "departure_until": self.departure["until"] if self.departure else None,
            "departure_start": self.departure["start"] if self.departure else None,
            "departure_session": data.session if window else None,
            "vehicle_connected": data.connected,
            "vehicle_soc": vehicle_soc,
            "inverter_alarm": inverter_alarm,
            "control_enabled": self.active and self.config["control_ev"],
            "source_control_enabled": self.active and self.config["control_source"],
            "modes": {key: self.config[key] for key in ("control_vehicle", "control_ev", "control_source",
                                                       "control_boiler", "control_outlets")},
            "actual_source": {True: "FVE", False: "síť"}.get(data.source_solar),
            "target_source": {True: "FVE", False: "síť"}.get(plan.source_solar),
            "target_current_a": plan.amps,
            "current_setpoint_a": self._numeric("current"),
            "pv_w": data.pv_w,
            "eps_w": data.eps_w,
            "eps_limit_w": self.config["inverter_limit_w"],
            "eps_reserve_w": self.config["eps_reserve_w"],
            "ev_w": data.ev_w,
            "indicator": self._indicator("ev", data.ev_w, True if data.status == "charging" else None,
                                         self.config["ev_indicator_w"], self.config["ev_indicator_hold_s"]),
            "battery_soc": battery_soc if self.config["has_battery"] else None,
            "battery_power_w": self._battery_power(),
            "battery_guard_active": self._battery_guard,
            "battery_guard_missing": battery_sensor_missing,
            "grid_current_a": self._numeric("grid_current", fresh=True),
            "available_w": round(plan.available_w) if plan.available_w is not None else None,
            "last_error": next((self._errors[k] for k in ("session", "current", "source")
                                if k in self._errors), None),
        })
        await self._evaluate_boiler(boiler_demand, boiler_allowed, preset, inverter_alarm is True)
        if outlet_generation == self._outlet_generation:
            await self._evaluate_outlets(outlets, outlet_plan)
        self._schedule_indicator_expiry()

    def _battery_power(self):
        state = self._state("battery_power")
        power = self._numeric("battery_power", fresh=True)
        unit = state.attributes.get("unit_of_measurement") if state else None
        return power * POWER_UNITS[unit] if power is not None and unit in POWER_UNITS else None

    def _adds_ev_load(self, action):
        key, service, fields = action
        return ((key == "session" and service == "turn_on")
                or (key == "current" and fields["value"] > (self._numeric("current") or 0)))

    def _outlets(self):
        now = dt_util.utcnow()
        outlets = []
        for item in self.outlet_settings:
            state = self.hass.states.get(item["entity"])
            on = {"on": True, "off": False}.get(state.state) if state else None
            age = (now - state.last_changed).total_seconds() if state else 0
            meter = item.get("power_sensor")
            meter_state = self.hass.states.get(meter) if meter else None
            measured = self._watts(meter_state)
            if on and measured is not None and getattr(meter_state, "last_reported", meter_state.last_updated) < state.last_changed:
                measured = None
            outlets.append(Outlet(**item, on=on, age=age, measured_w=measured,
                                  restart_blocked=item["entity"] in self.entry.options.get("outlet_restart_blocked", [])))
        return sorted(outlets, key=lambda item: (-item.priority, item.entity))

    async def _evaluate_outlets(self, outlets, plan):
        now = monotonic()
        reason = plan.reason
        if plan.turn_on != self._outlet_ready:
            self._outlet_ready = plan.turn_on
            self._outlet_ready_since = now
        if plan.turn_on and (now - self._outlet_ready_since < START_STABLE_SECONDS
                            or now - self._last_power_command < 15):
            reason = "Čekám na stabilní přebytek pro zapnutí zásuvky"
            entity, service = None, None
        elif plan.turn_off:
            entity, service = plan.turn_off, "turn_off"
        else:
            entity, service = plan.turn_on, "turn_on"
        control = self.active and self.config["control_outlets"]
        if control and entity and now - self._outlet_last_command >= 8:
            self._outlet_last_command = now
            applied = await self._call(entity, service, entity=entity)
            item = next((outlet for outlet in outlets if outlet.entity == entity), None)
            if (applied and service == "turn_off" and plan.reason == "Překročený limit EPS"
                    and item and not item.restart_after_overload
                    and any(option["entity"] == entity and option["enabled"] for option in self.outlet_settings)):
                blocked = {*self.entry.options.get("outlet_restart_blocked", []), entity}
                self.hass.config_entries.async_update_entry(
                    self.entry, options={**self.entry.options, "outlet_restart_blocked": sorted(blocked)}
                )
                self.audit.record("automatic", "outlet_restart_blocked", entity)

        self._publish("outlets", {
            "state": sum(item.on is True for item in outlets),
            "control_enabled": control,
            "reason": reason if outlets else "V nastavení přidej první zásuvku",
            "ev_priority": self.config["ev_priority"],
            "boiler_priority": self.config["boiler_priority"],
            "outlets": [{
                "entity": item.entity, "priority": item.priority, "watts": item.watts,
                "power_sensor": item.power_sensor, "measured_w": item.measured_w,
                "enabled": item.enabled, "on": item.on, "target_on": item.entity in plan.targets,
                "restart_blocked": item.restart_blocked,
                "indicator": self._indicator(item.entity, item.measured_w, item.on, item.indicator_w, item.indicator_hold_s),
                "error": self._errors.get(item.entity),
            } for item in outlets],
        })

    def _ev_action(self, data, plan):
        now = monotonic()
        idle = (data.session is False and data.status in IDLE_STATUSES
                and data.ev_w is not None and data.ev_w < 50)
        self._idle_since = (self._idle_since or now) if idle else None
        if plan.mode == "solar" and plan.amps and not data.session:
            self._solar_ready_since = self._solar_ready_since or now
        else:
            self._solar_ready_since = None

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
        if switching:
            if data.source_solar is None:
                return None, "Poloha ATS přepínače není dostupná"
            if not self.config["control_source"] or not self.entities["source"]:
                return None, "Čekám na změnu zdroje ATS přepínačem"
            if (self._idle_since is None or now - self._idle_since < SOURCE_IDLE_SECONDS
                    or self._age("session") < SOURCE_IDLE_SECONDS
                    or self._age("ev_status") < SOURCE_IDLE_SECONDS
                    or now < self._source_pending_until):
                return None, "Čekám na ukončenou relaci a odběr pod 50 W"
            service = "turn_on" if plan.source_solar == self.config["ats_on_is_solar"] else "turn_off"
            return ("source", service, {}), "Přepínám zdroj nabíječky"
        if plan.amps == 0:
            return None, plan.reason

        if data.session is None or not self.source_ready():
            return None, "Čekám na potvrzení a ustálení zdroje"
        if data.session is False and data.status == "charging":
            return ("session", "turn_off", {}), "Stav nabíječky a relace si odporují"

        current = self._numeric("current")
        target = self._supported_current(plan.amps)
        if current is None or target is None:
            if data.session or data.status == "charging":
                return ("session", "turn_off", {}), "Nabíječka nemá platný setpoint proudu"
            return None, "Nabíječka nemá platný setpoint proudu"
        if self._solar_ready_since is not None and now - self._solar_ready_since < 30:
            return None, "Ověřuji FV přebytek po dobu 30 sekund"
        if not data.session:
            self._increase_since = None
            target = self._supported_current(MIN_A) if plan.mode == "solar" else target
            if target is None:
                return None, "Solární start při 6 A není podporován"
            if not isclose(current, target):
                return ("current", "set_value", {"value": target}), "Nastavuji startovací proud"
            return ("session", "turn_on", {}), plan.reason
        if current < target and plan.mode == "solar":
            self._increase_since = self._increase_since or now
            if now - self._increase_since < SOLAR_INCREASE_SECONDS:
                return None, "Čekám na stabilní přebytek před zvýšením proudu"
            target = self._supported_current(min(target, current + 1))
            if target is None or target <= current:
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

    async def _evaluate_boiler(self, demand, allowed, preset, alarm=False):
        mode = self._value("boiler")
        overload_w = self._eps()
        pv = self._power("pv")
        overload = alarm or (overload_w is not None and overload_w > min(self.config["boiler_limit_w"], self.config["inverter_limit_w"]))
        blocked = overload or demand and not allowed
        actual_headroom = (min(pv - overload_w - self.config["pv_reserve_w"],
                               self.config["inverter_limit_w"] - self.config["eps_reserve_w"] - overload_w)
                           if None not in (pv, overload_w) else None)
        reason = "Časový režim podle ETA baterie"
        now = monotonic()
        if self._boiler_pending:
            previous_mode, cause, expiry = self._boiler_pending
            if mode == "off" and now <= expiry:
                self._restore_mode = previous_mode
                self._restore_cause = cause
                self._boiler_pending = None
            elif now > expiry:
                self._boiler_pending = None
        if mode is not None and mode != "off":
            self._restore_mode = None
            self._restore_cause = None
        ready_to_recover = (overload_w is not None and not overload
                            and (self._restore_cause != "overload" or overload_w <= self.config["boiler_resume_w"])
                            and (not demand or (actual_headroom is not None
                                                and actual_headroom >= self.config["boiler_w"])))
        if blocked or not ready_to_recover or not self._restore_mode:
            self._boiler_recovery_since = None
        else:
            self._boiler_recovery_since = self._boiler_recovery_since or now

        control = self.active and self.config["control_boiler"] and self._running
        if mode is None:
            reason = "Termostat je nedostupný"
        elif blocked:
            reason = "Přetížení EPS" if overload else "Výkon je vyhrazen vyšší prioritě"
            if control and mode != "off" and self._boiler_pending is None:
                if await self._call("boiler", "turn_off"):
                    self._boiler_pending = (mode, "overload" if overload else "priority", now + 30)
        elif mode == "off":
            reason = "Termostat zůstává vypnutý"
            if self._boiler_recovery_since is not None:
                reason = f"Čekám na stabilní odběr po dobu {self.config['boiler_resume_s']} s"
                if (control and now - self._boiler_recovery_since >= self.config["boiler_resume_s"]
                        and now - self._last_power_command >= 15):
                    state = self._state("boiler")
                    if self._restore_mode in state.attributes.get("hvac_modes", []):
                        await self._call("boiler", "set_hvac_mode", hvac_mode=self._restore_mode)
        elif preset:
            state = self._state("boiler")
            if preset not in state.attributes.get("preset_modes", []):
                reason = "Termostat nenabízí požadovaný preset"
            elif (preset in {"activity", "eco"} and preset != state.attributes.get("preset_mode")
                  and state.attributes.get("hvac_action") != "heating"
                  and (actual_headroom is None or actual_headroom < self.config["boiler_w"]
                       or now - self._last_power_command < 15)):
                reason = "Čekám na potvrzenou rezervu pro bojler"
            elif control and preset != state.attributes.get("preset_mode"):
                await self._call("boiler", "set_preset_mode", preset_mode=preset)
        else:
            reason = "ETA baterie není dostupné"

        thermostat = self._state("boiler")
        power = self._power("boiler_power")
        heating = thermostat.attributes.get("hvac_action") == "heating" if mode is not None else None
        self._publish("boiler", {
            "state": "blocked" if blocked else mode or "unknown",
            "reason": reason,
            "control_enabled": control,
            "eps_active_w": overload_w,
            "target_preset": preset,
            "water_temperature": thermostat.attributes.get("current_temperature") if mode is not None else None,
            "temperature_unit": self.hass.config.units.temperature_unit,
            "boiler_w": power,
            "heating": heating,
            "indicator": self._indicator("boiler", power, False if mode == "off" else True if heating else None,
                                         self.config["boiler_indicator_w"], self.config["boiler_indicator_hold_s"]),
            "last_error": self._errors.get("boiler"),
        })
