"""The thermostat of each room: it compares the room's own thermometer with its target and moves the heads on its radiators.

A head is a Zigbee valve that gets a setpoint, or a drive on a relay that is switched or pulsed. It works while the heating
runs; a cold radiator tells nothing, and the batteries of the valves are spared.
"""

import asyncio
import logging

from homeassistant.core import callback
from homeassistant.util import dt as dt_util

from .heating import holiday, lowered, program_at, wanted
from .programs import away_allowed, away_offset, resting
from .heating_control import FROST, Pulse, STEP_LIMIT

_LOGGER = logging.getLogger(__name__)
INTEGRAL_SECONDS = 7200
STRENGTH = 2  # °C of setpoint for each °C the room is off; a valve is slow to open for less
REACH = 3  # °C the setpoint may be away from what the valve itself measures
CLOSED = 5
SWITCH_ON, SWITCH_OFF = .2, .1  # °C under and over the target
BLIND_SHARE = .3  # of the heat while the thermometer of the room is silent
SHORTEST = 180  # seconds; a thermal drive takes that long to open
LASTING = 900  # seconds the heads go on after the heating has stopped
COMMAND_SECONDS, REPEAT_SECONDS = 300, 900
SWITCH_REPEAT = 60


def _clamp(value, low, high):
    return max(low, min(high, value))


class Head:
    """The arithmetic of one room, without Home Assistant."""

    def __init__(self, integral=0):
        self.integral = integral
        self.pulse = Pulse()
        self.on = False
        self.at = None

    def learn(self, now, error, output, hold):
        """The part that removes a lasting difference; it waits while there is nothing to learn from."""
        passed, self.at = 0 if self.at is None else _clamp(now - self.at, 0, STEP_LIMIT), now
        low, high = (-.5, .5) if output == "valve" else (0, .8)
        if not hold and abs(error) < 1:
            self.integral += error * passed / INTEGRAL_SECONDS
        self.integral = _clamp(self.integral, low, high)

    def setpoint(self, error, target, inside, low, high, step):
        """What to tell a valve: its own thermometer sits by the hot radiator, so the setpoint moves with it."""
        if error is None:
            return round(round(_clamp(target, low, high) / step) * step, 2)
        change = _clamp(STRENGTH * (error + self.integral), -REACH, REACH)
        return round(round(_clamp((target if inside is None else inside) + change, low, high) / step) * step, 2)

    def switched(self, now, error, output, period):
        """(on or off, share of the heat) for a drive on a relay."""
        if output == "switch" and error is not None:
            self.pulse.stop()
            self.on = error >= SWITCH_ON if not self.on else error > -SWITCH_OFF
            return self.on, 1 if self.on else 0
        share = BLIND_SHARE if error is None else _clamp(error + self.integral, 0, 1)
        self.on = self.pulse.update(now, share, period, SHORTEST)
        return self.on, share

    def rest(self):
        self.on, self.at = False, None
        self.pulse.stop()


class RoomHeads:
    def __init__(self, hass, entry, thermostat):
        self.hass = hass
        self.entry = entry
        self.thermostat = thermostat
        self.rooms = {}
        self.hand = {}  # what was turned on the thermostat of a room: {id: {target, at, on}}
        self.published = {}
        self.warnings = []
        self._sent = {}  # {head: {value, at, goal, usual}}; a head HEM has not touched is not here
        self._heated = None
        self._failures = {}
        self._overruled = {}
        self._lock = asyncio.Lock()
        self._closed = False

    def load(self, data):
        data = data or {}
        self.rooms = {key: Head(value) for key, value in (data.get("integral") or {}).items()}
        self.hand = {key: dict(value) for key, value in (data.get("hand") or {}).items()}

    def snapshot(self):
        return {"integral": {key: round(head.integral, 4) for key, head in self.rooms.items()}, "hand": self.hand}

    @staticmethod
    def works(zone):
        return bool(zone.get("heat", True) and zone["output"] and zone["heads"] and zone["temperature"].startswith("sensor."))

    def zones(self):
        return [zone for zone in self.thermostat.monitor.settings["control"]["zones"] if self.works(zone)]

    def closed(self, zone):
        """Whether an open window keeps the heads of the zone shut."""
        return zone["window_heads"] and self.thermostat.aired(zone["window"])

    def turned_on(self, zone):
        return self.hand.get(zone["id"], {}).get("on", True)

    def aim(self, zone):
        """{target, following, until, next} of a room: its program, a change by hand, and the house while everybody is away."""
        hand = self.hand.get(zone["id"], {})
        rows, control, now = zone["program"]["rows"], self.thermostat.control, dt_util.now()
        basic = program_at(zone["program"], zone["target"], now)[0]
        # An axis changed in the settings later than a turn by hand is the newer wish.
        turned = "target" in hand and hand.get("base") == repr(rows)
        stored = {"target": hand["target"] if turned else basic, "at": hand["at"] if turned else 0, "hold": False}
        found = wanted(stored, {"program": {"enabled": bool(rows), "rows": rows}, "sleep": zone["target"]}, now)
        vacation = holiday(control, now) if control["enabled"] else None
        step = {**control, "away_offset": away_offset(rows, now, control.get("away_offset", 0))}
        if vacation:
            return {**found, "target": min(found["target"], vacation[0]), "vacation": True, "away": False, "full": None}
        # A step down while everybody is away, or while nothing moves in the room and nobody has turned it by hand.
        hand_turned = not found["following"] and found["target"] != basic
        # The record in force may forbid the step down by itself; leaving by hand still counts.
        allowed = away_allowed(rows, now)
        everybody = self.house_away() or allowed and not hand_turned and self.thermostat.house_lowered()
        # At night, on the basic temperature, a still room is not taken for an empty one.
        asleep = resting(rows, now, found["target"]) if len({row["target"] for row in rows}) > 1 else self.thermostat.night()
        moved = allowed and not everybody and not hand_turned and not asleep and self.thermostat.absent(zone)
        away = everybody or moved
        # Where motion is for the room alone, the boiler still heats to the full target.
        return {**found, "target": lowered(found["target"], step) if away else found["target"], "away": away,
                "full": found["target"] if moved and not zone["motion_boiler"] else None}

    def house_away(self):
        return self.thermostat.control["enabled"] and self.thermostat.stored["hold"]

    def mode(self, zone):
        """off, home for the program or the basic temperature, away, or hand for a temperature turned by hand."""
        if not self.turned_on(zone):
            return "off"
        aim = self.aim(zone)
        if aim["away"]:
            return "away"
        steady = not aim["until"] and aim["target"] == program_at(zone["program"], zone["target"], dt_util.now())[0]
        return "home" if aim["following"] or steady else "hand"

    def set(self, key, *, target=None, on=None, home=False):
        hand = self.hand.setdefault(key, {})
        if home:
            hand.pop("target", None)
            hand["on"] = True
        if target is not None:
            base = next((repr(zone["program"]["rows"]) for zone in self.zones() if zone["id"] == key), None)
            hand.update(target=target, at=round(dt_util.utcnow().timestamp()), base=base)
        if on is not None:
            hand["on"] = on

    def demands(self):
        """The rooms the boiler should heat for: {key: (temperature, target, name)}."""
        now, result = dt_util.utcnow().timestamp(), {}
        for zone in self.zones():
            temperature = self.thermostat.held(zone["temperature"], now)
            if zone["drives"] and self.turned_on(zone) and temperature is not None:
                result["room:" + zone["id"]] = (temperature, self.target(zone, boiler=True), zone["name"])
        return result

    def target(self, zone, boiler=False):
        """What the room is heated to now: an open window brings it down to the temperature for it."""
        aim = self.aim(zone)
        early = None if aim["away"] else self.thermostat.ahead(aim)
        target = early["target"] if early else aim["full"] if boiler and aim["full"] else aim["target"]
        return min(target, self.thermostat.control["window_target"]) if self.closed(zone) else target

    # Regulation

    def _runs(self, now, found):
        """Whether the heating runs, or did a moment ago. A source that tells nothing is taken as running."""
        own = self.thermostat.published
        if found == "heating" or own.get("state") in ("heating", "frost") or found is None and not own["enabled"]:
            self._heated = now
        elif found == "water" and self._heated is not None:
            self._heated = max(self._heated, now - LASTING / 2)  # heating goes on after the tank
        return self._heated is not None and now - self._heated < LASTING

    @callback
    def look(self, found, alive):
        now = dt_util.utcnow().timestamp()
        self.warnings, calls = [], []
        zones = self.zones() if alive else []
        known = {zone["id"] for zone in self.thermostat.monitor.settings["control"]["zones"]}
        for kept in (self.rooms, self.hand):
            for key in [key for key in kept if key not in known]:
                del kept[key]
        used = {head for zone in zones for head in zone["heads"]}
        for head in [head for head in self._sent if head not in used]:
            calls += self._let_go(head)
        runs = self._runs(now, found) if zones else False
        self.published = {}
        for zone in zones:
            calls += self._room(zone, now, runs)
        if calls and not self._closed:
            self.entry.async_create_background_task(self.hass, self._write(calls), "HEM radiator heads")

    def _room(self, zone, now, runs):
        head = self.rooms.setdefault(zone["id"], Head())
        aim, on = self.aim(zone), self.turned_on(zone)
        target, output = self.target(zone), zone["output"]
        temperature = self.thermostat.held(zone["temperature"], now)
        frozen = temperature is not None and temperature < FROST
        opened = self.closed(zone)
        closed = not on and not frozen
        error = None if temperature is None else (FROST + 1 if frozen and not on else target) - temperature
        name = zone["name"] or zone["temperature"]
        if temperature is None:
            self.warnings.append(f"{name}: chybí teplota TH zóny, hlavice jedou nouzově")
        shown = {**aim, "target": target, "mode": self.mode(zone), "output": output, "on": on, "runs": runs, "temperature": temperature, "window": opened}
        head.learn(now, error or 0, output, not runs or closed or opened or error is None)
        calls = []
        if error is not None and not closed:
            # What the order is made of: degrees of the setpoint, or per cent of the heat.
            unit, digits = (STRENGTH, 1) if output == "valve" else (100, 0)
            shown["terms"] = {"room": round(unit * error, digits), **({} if output == "switch" else {"learned": round(unit * head.integral, digits)})}
        if output == "valve":
            values = []
            for entity in zone["heads"]:
                state = self.hass.states.get(entity)
                if state is None or state.state in ("unavailable", "unknown"):
                    self.warnings.append(f"{name}: hlavice {self._name(entity)} neodpovídá")
                    continue
                values.append(self._sent.get(entity, {}).get("value"))
                if runs:
                    calls += self._valve(entity, state, head, error, target, closed, opened and not frozen, now, name)
                    values[-1] = self._sent[entity]["value"]
            shown["setpoints"] = [value for value in values if value is not None]
            # The last order of each head, for the window of the zones.
            shown["sent"] = {entity: self._sent[entity]["value"] for entity in zone["heads"] if entity in self._sent}
        else:
            if closed or not runs:
                head.rest()
                wants, share = False, 0
            else:
                wants, share = head.switched(now, error, output, zone["period"] * 60)
            shown.update(active=wants, share=round(share * 100))
            for entity in zone["heads"]:
                calls += self._switch(entity, wants, now, name)
        shown["text"] = ("Vypnuto, hlídá se jen mráz." if not on else "Otevřené okno, drží se jen teplota pro větrání." if opened
                         else "Kotel netopí, hlavice čekají." if not runs else "Chybí teplota TH zóny." if error is None
                         else "Přitápí." if error > .2 else "Je teplo, nepřitápí." if error < -.2 else "Drží teplotu.")
        self.published[zone["id"]] = shown
        return calls

    def _name(self, entity):
        state = self.hass.states.get(entity)
        return state and state.attributes.get("friendly_name") or entity

    def _valve(self, entity, state, head, error, target, closed, aired, now, name):
        attributes = state.attributes
        low, high = max(CLOSED, attributes.get("min_temp") or CLOSED), attributes.get("max_temp") or 30
        step = max(.1, attributes.get("target_temp_step") or .5)
        # With the window open the valve is told the temperature for it as it is, so it does not chase the cold draught.
        value = low if closed else head.setpoint(None if aired else error, target, attributes.get("current_temperature"), low, high, step)
        calls = []
        # A valve that follows its own week program would undo every setpoint.
        if state.state != "heat" and "heat" in (attributes.get("hvac_modes") or ()):
            calls.append((entity, "climate", "set_hvac_mode", {"hvac_mode": "heat"}))
        if "manual" in (attributes.get("preset_modes") or ()) and attributes.get("preset_mode") != "manual":
            calls.append((entity, "climate", "set_preset_mode", {"preset_mode": "manual"}))
        sent, goal = self._sent.get(entity), (target, closed, aired)
        since = None if sent is None else now - sent["at"]
        shows = attributes.get("temperature")
        foreign = sent is not None and since >= SWITCH_REPEAT and shows is not None and abs(shows - sent["value"]) >= 1
        if sent is not None and since >= SWITCH_REPEAT and not foreign:
            self._overruled.pop(entity, None)
        if calls and since is not None and since < SWITCH_REPEAT:
            calls = []
        if sent is None or sent["goal"] != goal or since >= COMMAND_SECONDS and value != sent["value"] or foreign and since >= COMMAND_SECONDS:
            if foreign and sent["goal"] == goal:
                self._overruled[entity] = self._overruled.get(entity, 0) + 1
            calls.append((entity, "climate", "set_temperature", {"temperature": value}))
            self._sent[entity] = {"value": value, "at": now, "goal": goal, "usual": target}
        elif calls:
            self._sent[entity]["at"] = now
        if self._overruled.get(entity, 0) >= 3:
            self.warnings.append(f"{name}: hlavici {self._name(entity)} přestavuje i něco jiného, třeba automatizace")
        self._refused(entity, name)
        return calls

    def _switch(self, entity, wants, now, name):
        state, sent = self.hass.states.get(entity), self._sent.get(entity)
        if state is None or state.state in ("unavailable", "unknown"):
            self.warnings.append(f"{name}: hlavice {self._name(entity)} neodpovídá")
            return []
        self._refused(entity, name)
        if (state.state == "on") == wants or sent is not None and sent["value"] == wants and now - sent["at"] < SWITCH_REPEAT:
            return []
        self._sent[entity] = {"value": wants, "at": now}
        return [(entity, "homeassistant", "turn_on" if wants else "turn_off", {})]

    def _refused(self, entity, name):
        if self._failures.get(entity, 0) >= 3:
            self.warnings.append(f"{name}: hlavice {self._name(entity)} nepřijímá povely")

    def _let_go(self, entity):
        """HEM no longer looks after the head: a relay goes off, a valve holds the target by itself."""
        sent = self._sent.pop(entity)
        self._failures.pop(entity, None)
        self._overruled.pop(entity, None)
        if entity.startswith("climate."):
            return [(entity, "climate", "set_temperature", {"temperature": sent["usual"]})]
        return [(entity, "homeassistant", "turn_off", {})] if sent["value"] else []

    async def _write(self, calls):
        async with self._lock:
            for entity, domain, service, data in calls:
                try:
                    async with asyncio.timeout(10):
                        await self.hass.services.async_call(domain, service, {"entity_id": entity, **data}, blocking=True)
                    self._failures.pop(entity, None)
                except Exception as err:  # one head that fails must not keep the others from their orders
                    self._failures[entity] = self._failures.get(entity, 0) + 1
                    _LOGGER.debug("The head %s refused %s: %s", entity, service, err)

    async def close(self):
        """HEM or Home Assistant is going down."""
        if self._closed:
            return
        self._closed = True
        calls = [call for head in list(self._sent) for call in self._let_go(head)]
        await self._write(calls)
