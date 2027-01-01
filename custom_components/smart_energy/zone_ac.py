"""The air conditioner of a TH zone: it cools or dries by the zone, only when the user lets HEM do so."""

from time import monotonic

from homeassistant.util import dt as dt_util

from .drying import HYSTERESIS
from .heating import reading
from .programs import record_at, value_at

REST_SECONDS = 600
EXPENSIVE_COOL = 28  # °C; in the high tariff it cools only when the room is really hot


def decide(zone, *, temperature, humidity, target, cool, source, window_open, modes, mode):
    """((hvac mode, temperature or None) or None for off, why)."""
    if window_open:
        return None, "Okno je otevřené."
    limit = None if cool is None else zone["ac_solar"] if source == "solar" else cool if source == "nt" else max(cool, EXPENSIVE_COOL)
    if zone["ac_cooling"] and cool is not None and "cool" in modes and temperature is not None and (
            temperature >= limit + .5 or mode == "cool" and temperature > limit - .5):
        return ("cool", limit), f"Chladím na {limit:g} °C."
    if zone["ac_drying"] and target is not None and not zone["dry"] and "dry" in modes and humidity is not None and (
            humidity >= target + HYSTERESIS or mode == "dry" and humidity > target):
        return ("dry", None), f"Suším na {target:g} %."
    return None, "Není potřeba."


class ZoneClimates:
    def __init__(self, hass, controller):
        self.hass, self.controller = hass, controller
        self.published = {}
        self.mine = set()  # zones whose air conditioner HEM has switched on
        self.changed = {}

    async def run(self, protection_hold):
        controller, published = self.controller, {}
        monitor = controller.heating
        for zone in monitor.settings["control"]["zones"] if monitor else []:
            entity = zone.get("ac")
            if not entity:
                continue
            state = self.hass.states.get(entity)
            told = published[zone["id"]] = {"entity": entity, "controlled": zone["ac_auto"], "reason": "HEM ji jen ukazuje, nespíná."}
            if state is None or state.state in ("unknown", "unavailable"):
                told["reason"] = "Klimatizace není dostupná."
                continue
            if not zone["ac_auto"] or not controller.active:
                continue
            sensor = self.hass.states.get(zone["humidity"]) if zone["humidity"] else None
            source = controller.source_solar()
            local = dt_util.as_local(dt_util.utcnow())
            # Nobody to cool for: nothing, or as far from the usual as the record says; a record may forbid Away.
            house = monitor.thermostat
            away = house.zone_away(zone, zone["ac_program"]["rows"], local)
            step = record_at(zone["ac_program"]["rows"], local).get("away_offset") if away else None
            cool = value_at(zone["ac_program"]["rows"], local, zone["ac_cool"])
            if step is not None:
                cool = None if cool is None else cool + step
            wanted, told["reason"] = decide(
                {**zone, "ac_cooling": zone["ac_cooling"] and (not away or step is not None),
                 "ac_solar": zone["ac_solar"] + (step or 0)}, mode=state.state, modes=state.attributes.get("hvac_modes") or [],
                temperature=monitor.thermostat._temperature(zone["temperature"])[0] if zone["temperature"] else None,
                humidity=reading(sensor.state, sensor.attributes.get("unit_of_measurement"), "%") if sensor is not None else None,
                target=house.humidity_target(zone, local),
                cool=cool,
                source="solar" if source else "nt" if controller._flag("tariff") is True else "vt",
                window_open=bool(zone["window"]) and monitor.thermostat.aired(zone["window"]))
            if away and step is None and not wanted and zone["ac_cooling"]:
                told["reason"] = "PRYČ: nechladím."
            hush = controller.dryers.hush(zone)
            if hush:
                wanted, told["reason"] = None, hush
            # Told in its own steps, or an air conditioner that rounds would be told again and again.
            step = state.attributes.get("target_temp_step")
            if wanted and wanted[1] is not None and step:
                wanted = wanted[0], round(round(wanted[1] / step) * step, 2)
            mode = wanted[0] if wanted else "off"
            # What somebody else has switched on is left running.
            if not wanted and zone["id"] not in self.mine:
                continue
            told["sent"] = {"mode": mode, "temperature": wanted[1] if wanted else None}
            same = state.state == mode and (not wanted or wanted[1] is None or state.attributes.get("temperature") == wanted[1])
            if same:
                if not wanted:
                    self.mine.discard(zone["id"])
                continue
            if wanted and monotonic() - self.changed.get(zone["id"], -REST_SECONDS) < REST_SECONDS:
                continue
            if wanted and state.state == "off" and protection_hold:
                told["reason"] = "Čekám na volný výkon."
                continue
            controller._why[entity] = told["reason"]
            if state.state != mode and not await controller._call(entity, "set_hvac_mode", entity=entity, hvac_mode=mode):
                continue
            if wanted:
                self.mine.add(zone["id"])
                if wanted[1] is not None:
                    await controller._call(entity, "set_temperature", entity=entity, temperature=wanted[1])
            self.changed[zone["id"]] = monotonic()
        self.published = published
