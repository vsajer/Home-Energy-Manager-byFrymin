"""The dehumidifiers of the TH zones: the zone decides when they run, the rules of the appliance are left aside."""

from homeassistant.util import dt as dt_util

from .drying import absolute, decide
from .heating import reading

REST_SECONDS = 600  # a compressor must not be switched on and off in quick turns
FULL_BELOW_W, FULL_AFTER_SECONDS = 10, 1200
WORKED_W = 50  # only one that has dried can be guessed to have stopped over its tank
AFTER_SECONDS = 300  # how long the quiet lasts after the TV has gone off
SILENT = ("off", "standby", "idle", "unavailable", "unknown")


class ZoneDryers:
    def __init__(self, hass, controller):
        self.worked, self.stalled = set(), set()
        self.idle = {}  # {zone: since when its dehumidifier has drawn next to nothing}
        self.hass = hass
        self.controller = controller
        self.published = {}
        self.loud = {}  # {zone: when its quiet with the TV ends}

    def hush(self, zone):
        """Why the zone's devices have to be silent now, or None."""
        now = dt_util.utcnow()
        state = self.hass.states.get(zone["quiet_with"]) if zone.get("quiet_with") else None
        chosen = zone.get("quiet_when")
        if state is not None and (state.state in chosen if chosen else state.state not in SILENT):
            self.loud[zone["id"]] = now.timestamp() + AFTER_SECONDS
            return f"Klid, běží {state.attributes.get('friendly_name', zone['quiet_with'])}."
        if now.timestamp() < self.loud.get(zone["id"], 0) and zone.get("quiet_with"):
            return "Klid ještě pár minut po vypnutí."
        return None

    def tells_tank(self, entity):
        """Whether the notice rules speak of this dehumidifier's tank, so its own notice of it would say it twice."""
        return any(zone.get("dryer") == entity and zone.get("air_notify") and not zone.get("vent") for zone in self.zones())

    def zones(self):
        monitor = self.controller.heating
        return monitor.settings["control"]["zones"] if monitor else []

    def taken(self):
        """{entity: zone} of the dehumidifiers HEM switches for a zone."""
        return {zone["dryer"]: zone for zone in self.zones() if zone.get("dryer") and zone["dry"]}

    def gain(self, zone):
        """How much less water the outdoor air holds than the room's, g/m³; None when it cannot be told."""
        thermostat = self.controller.heating.thermostat
        state = self.hass.states.get(zone["temperature"]) if zone["temperature"] else None
        sensor = self.hass.states.get(zone["humidity"]) if zone["humidity"] else None
        if state is None or sensor is None:
            return None
        temperature = state.attributes.get("current_temperature") if zone["temperature"].startswith("climate.") else state.state
        inside = absolute(reading(temperature, state.attributes.get("unit_of_measurement"), "°C"),
                          reading(sensor.state, sensor.attributes.get("unit_of_measurement"), "%"))
        outside = absolute(thermostat._outside(dt_util.utcnow().timestamp()), thermostat._outside_humidity())
        return None if inside is None or outside is None else inside - outside

    def headed(self):
        """{entity: zone} of the radiator heads HEM moves for a zone."""
        return {head: zone for zone in self.zones()
                if zone.get("heat", True) and zone.get("output") and str(zone.get("temperature", "")).startswith("sensor.") for head in zone.get("heads", ())}

    async def run(self, outlets, data, protection_hold):
        controller, published = self.controller, {}
        found = {item.entity: item for item in outlets}
        for zone in self.zones():
            entity = zone.get("dryer")
            if not entity:
                continue
            state, item = self.hass.states.get(entity), found.get(entity)
            on = None if state is None or state.state in ("unknown", "unavailable") else state.state != "off"
            local = dt_util.as_local(dt_util.utcnow())
            target = controller.heating.thermostat.humidity_target(zone, local)
            hand = item.automation.get("override") if item and item.automation else None
            hand = hand or zone["dry_hand"]
            told = published[zone["id"]] = {
                "entity": entity, "on": on, "target": target, "hand": hand, "controlled": zone["dry"], "vent": zone["vent"],
                "name": state.attributes.get("friendly_name", entity) if state is not None else entity,
                "watts": item.measured_w if item else None, "reason": "HEM jen ukazuje, nespíná."}
            # A bathroom or kitchen fan is switched like a heat recovery unit, only it is not called one.
            told["fan"] = any(part["entity"] == entity and (part.get("automation") or {}).get("kind") == "extractor"
                              for part in getattr(controller, "outlet_settings", ()))
            tank = self.hass.states.get(zone["dry_tank"]) if zone["dry_tank"] else None
            full = told["full"] = tank is not None and tank.state == "on"
            # Without a word from the tank: a dehumidifier that is on and draws next to nothing for long likely stands full.
            # It is only shown; switching it off would take away the very sign it is told by.
            resting = on and not zone["vent"] and not told["fan"] and told["watts"] is not None and told["watts"] < FULL_BELOW_W
            if not resting:
                if zone["id"] in self.stalled:  # told once; it has to dry again first
                    self.stalled.discard(zone["id"])
                    self.worked.discard(zone["id"])
                if told["watts"] is not None and told["watts"] >= WORKED_W:
                    self.worked.add(zone["id"])
            idle = resting and zone["id"] in self.worked
            now = dt_util.utcnow().timestamp()
            since = self.idle.setdefault(zone["id"], now) if idle else self.idle.pop(zone["id"], None)
            # A tank sensor that answers "not full" is believed.
            told["full_guess"] = bool(idle) and now - since >= FULL_AFTER_SECONDS and (tank is None or tank.state != "off")
            if told["full_guess"]:
                self.stalled.add(zone["id"])
            if on is None:
                told["reason"] = "Ventilátor není dostupný." if told["fan"] else "Rekuperace není dostupná." if zone["vent"] else "Odvlhčovač není dostupný."
                continue
            if not zone["dry"]:
                continue
            if not (controller.active and controller.config["control_outlets"]) or item and item.priority == 3:
                told["reason"] = "Ovládání spotřebičů z HEM je vypnuté."
                continue
            source = controller.source_solar()
            sensor = self.hass.states.get(zone["humidity"]) if zone["humidity"] else None
            window = self.hass.states.get(zone["window"]) if zone["window"] else None
            forced = False
            if hand:
                wanted, told["reason"], forced = hand == "on", "Ručně zapnuto." if hand == "on" else "Ručně vypnuto.", True
            elif target is None:
                wanted, told["reason"], forced = False, "V ose je OFF.", True
            else:
                wanted, told["reason"] = decide(
                    zone, target=target, on=on,
                    humidity=reading(sensor.state, sensor.attributes.get("unit_of_measurement"), "%") if sensor is not None else None,
                    source="solar" if source else "nt" if controller._flag("tariff") is True else "vt",
                    window_open=window is not None and controller.heating.thermostat.aired(zone["window"]),
                    outdoor=controller.heating.thermostat._outside(dt_util.utcnow().timestamp()),
                    gain=self.gain(zone) if zone["vent"] else None)
                forced = not wanted and window is not None and controller.heating.thermostat.aired(zone["window"])
            hush = None if hand else self.hush(zone)
            if hush:
                wanted, forced, told["reason"] = False, True, hush
            if full:
                wanted, forced, told["reason"] = False, True, "Plná nádobka, vylij ji."
            told["wanted"] = wanted
            if wanted == on:
                continue
            rested = forced or (dt_util.utcnow() - state.last_changed).total_seconds() >= REST_SECONDS
            if not rested:
                told["reason"] += " Čekám 10 minut od posledního přepnutí."
                continue
            if wanted:
                if item and item.restart_blocked:
                    told["reason"] = "Po přetížení čeká na uvolnění u spotřebiče."
                    continue
                if protection_hold if item is None else not controller._appliance_start_allowed(
                        item, source, data.pv_w, data.eps_w, protection_hold):
                    told["reason"] = "Čekám na volný výkon."
                    continue
            controller._why[entity] = told["reason"]
            await controller._call(entity, "turn_on" if wanted else "turn_off", entity=entity)
        # A change is told at once, not at the next look of the heating.
        def seen(found):
            return {key: (part["on"], part["hand"], part["reason"]) for key, part in found.items()}
        changed = seen(published) != seen(self.published)
        self.published = published
        refresh = getattr(controller.heating, "refresh", None)
        if changed and refresh:
            refresh()
