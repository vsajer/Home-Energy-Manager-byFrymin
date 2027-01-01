"""Sentence rules: "switch on/off from a source, when conditions hold, until something happens".

Rules are read from the top and the first active one decides. The module is free of
Home Assistant imports; the controller supplies measured facts and entity states.
"""

from dataclasses import dataclass, field

from math import isfinite

from re import fullmatch

from .const import valid_notify_targets

# These name how HEM treats the appliance; only notifications may stand next to them.
ALONE = {"monitor", "manual", "protection"}
NUMBERS = {"surplus", "pv", "eps", "grid", "forecast", "soc", "eta", "invtemp", "car", "temp", "running", "power"}
CHOICES = {
    "tariff": {"low", "high"}, "inverter": {"normal", "warning", "fault"}, "ats": {"solar", "grid"},
    "charger": {"connected", "disconnected"}, "climate": {"on", "off"}, "boiler": {"heating", "idle"},
    "device": {"on", "off"}, "days": {"work", "weekend"}, "season": {"summer", "winter"}, "home": {"yes", "no"},
    "cheaper": {"coil", "main"},  # what heats the water of a shared tank cheaper just now
}
ROOM = {"temperature", "humidity", "window"}
OPERATORS = {"ge", "le", "gt", "lt", "eq", "ne"}
WEEKDAYS = ("mo", "tu", "we", "th", "fr", "sa", "su")  # in the order of datetime.weekday()
SUN_EVENTS = {"sunrise", "sunset"}
SUN_OFFSET = 720  # minutes before or after the event
SOURCES = {"solar", "low", "solar_low", "high", "any"}
UNTIL = {"conditions", "minutes", "time", "car", "temp", "soc", "tariff_end", "sunset"}
MISSING = {None, "", "unknown", "unavailable"}


def _number(value):
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if isfinite(result) else None


def _clock(value):
    return isinstance(value, str) and bool(fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value))


def _entity(value):
    return (isinstance(value, str) and len(value) <= 255
            and bool(fullmatch(r"[a-z0-9_]+\.[a-z0-9_]+", value)))


def valid_sentences(rules, sources=SOURCES):
    """Return True when the stored list contains only supported data."""
    if not isinstance(rules, list) or len(rules) > 30:
        return False
    for rule in rules:
        if isinstance(rule, dict) and rule.get("action") in ALONE:
            if any(other is not rule and (not isinstance(other, dict) or other.get("action") != "notify")
                   for other in rules):
                return False
            continue
        if not (isinstance(rule, dict) and rule.get("action") in {"on", "off", "notify"}
                and rule.get("match", "all") in {"all", "any"}
                and type(rule.get("paused", False)) is bool
                and type(rule.get("hold", 0)) is int and 0 <= rule.get("hold", 0) <= 1440):
            return False
        # What a thermostat should be set to while the rule heats.
        if any(not (isinstance(rule.get(key, ""), str) and len(rule.get(key, "")) <= 50) for key in ("mode", "preset")):
            return False
        # What a regulator does while the rule decides.
        if type(rule.get("reg_off", False)) is not bool or not (
                isinstance(rule.get("reg_mode", ""), str) and len(rule.get("reg_mode", "")) <= 50):
            return False
        level = rule.get("reg_value")
        if level is not None and not (type(level) in (int, float) and 0 <= level <= 100):
            return False
        heat_to = rule.get("target")
        if heat_to is not None and not (type(heat_to) in (int, float) and 5 <= heat_to <= 95):
            return False
        if type(rule.get("rearm", 0)) is not int or not 0 <= rule.get("rearm", 0) <= 1440:
            return False
        after = rule.get("after_w", 0)
        if type(after) is not int or not 0 <= after <= 100000:
            return False
        target = rule.get("to", "")
        if not (isinstance(target, str) and len(target) <= 512 and valid_notify_targets(target)):
            return False
        text = rule.get("text")
        repeat = rule.get("repeat", 0)
        if rule["action"] == "notify" and not (isinstance(text, str) and 0 < len(text) <= 250
                                               and type(repeat) is int and 0 <= repeat <= 10080):
            return False
        if rule["action"] == "on" and rule.get("source") not in sources:
            return False
        until = rule.get("until", "conditions")
        value = rule.get("until_value")
        if until not in UNTIL:
            return False
        if until == "time" and not _clock(value):
            return False
        if until in {"minutes", "car", "temp", "soc"} and (_number(value) is None or _number(value) <= 0):
            return False
        when = rule.get("when", [])
        if not isinstance(when, list) or len(when) > 12 or not all(_valid_condition(item) for item in when):
            return False
    return True


def _valid_condition(item):
    if not isinstance(item, dict):
        return False
    kind = item.get("kind")
    if kind == "time":
        return _clock(item.get("from")) and _clock(item.get("to"))
    if kind == "sun":
        offsets = [item.get(key, 0) for key in ("from_offset", "to_offset")]
        return (item.get("from") in SUN_EVENTS and item.get("to") in SUN_EVENTS
                and all(type(offset) is int and -SUN_OFFSET <= offset <= SUN_OFFSET for offset in offsets))
    if kind == "weekdays":
        days = item.get("days")
        return isinstance(days, list) and 0 < len(days) <= 7 and all(day in WEEKDAYS for day in days)
    if kind in NUMBERS:
        return item.get("op") in OPERATORS and _number(item.get("value")) is not None
    if kind in CHOICES:
        return item.get("value") in CHOICES[kind]
    if kind == "room":
        if not (isinstance(item.get("room"), str) and len(item["room"]) <= 20 and item.get("what") in ROOM):
            return False
        return (item.get("value") in {"open", "closed"} if item["what"] == "window"
                else item.get("op") in OPERATORS and _number(item.get("value")) is not None)
    if kind == "entity":
        value = item.get("value")
        return (_entity(item.get("entity")) and item.get("op") in OPERATORS
                and isinstance(value, str) and len(value) <= 120
                and (item["op"] in {"eq", "ne"} or _number(value) is not None))
    return False


def sentence_references(rules):
    """Entities whose changes must wake the controller."""
    for rule in rules:
        if rule.get("until") == "sunset":
            yield "sun.sun"
        for item in rule.get("when", []):
            if item["kind"] == "entity":
                yield item["entity"]
            elif item["kind"] == "home":
                yield "zone.home"


def _compare(current, op, expected):
    return {"ge": current >= expected, "le": current <= expected, "gt": current > expected,
            "lt": current < expected, "eq": current == expected, "ne": current != expected}[op]


def _within(now, start, end):
    """True from start up to end; a start after the end reaches over midnight."""
    return (now >= start or now < end) if start > end else start <= now < end


def condition_holds(item, facts, states, local):
    """Unknown measurements never satisfy a condition."""
    kind = item["kind"]
    if kind == "time":
        return _within(local.strftime("%H:%M"), item["from"], item["to"])
    if kind == "sun":
        # Today's sunrise and sunset arrive as minutes after local midnight.
        start, end = facts.get(item["from"]), facts.get(item["to"])
        if start is None or end is None:
            return False
        return _within(local.hour * 60 + local.minute, (start + item.get("from_offset", 0)) % 1440,
                       (end + item.get("to_offset", 0)) % 1440)
    if kind == "weekdays":
        return WEEKDAYS[local.weekday()] in item["days"]
    if kind == "entity":
        state = states.get(item["entity"])
        current = state.state if state else None
        if current in MISSING:
            return False
        value, expected = _number(current), _number(item["value"])
        if value is not None and expected is not None:
            return _compare(value, item["op"], expected)
        return item["op"] in {"eq", "ne"} and _compare(current, item["op"], item["value"])
    if kind == "room":
        current = facts.get("rooms", {}).get(item["room"], {}).get(item["what"])
        if current is None:
            return False
        return current == item["value"] if item["what"] == "window" else _compare(current, item["op"], _number(item["value"]))
    current = facts.get(kind)
    if current is None:
        return False
    if kind in NUMBERS:
        return _compare(current, item["op"], _number(item["value"]))
    return current == item["value"]


def source_allows(source, facts):
    solar = facts.get("ats") == "solar"
    grid = facts.get("ats") == "grid"
    low = grid and facts.get("tariff") == "low"
    return {"solar": solar, "low": low, "solar_low": solar or low,
            "high": grid and facts.get("tariff") == "high", "any": True}[source]


@dataclass
class SentenceMemory:
    """What has to survive between evaluations of one appliance."""
    signature: str = ""
    since: dict = field(default_factory=dict)
    active: dict = field(default_factory=dict)
    latched: set = field(default_factory=set)
    notices: list = field(default_factory=list)  # notification rules that started just now
    reached: set = field(default_factory=set)  # charge or temperature targets already met
    armed: set = field(default_factory=set)  # rules that wait for the appliance to have worked first
    spent: set = field(default_factory=set)  # rules that spoke and wait for a long rest before they may again
    resting: dict = field(default_factory=dict)  # since when such a rule has seen the rest

    def finish(self):
        """An outer limit ended the run; wait until the conditions drop before starting again."""
        self.latched.update(self.active)
        self.active.clear()

    def evaluate(self, rules, facts, states, local, clock, allows=source_allows, tune=None):
        """Return the index of the first active switching rule, or None."""
        self.notices = []
        signature = repr(rules)
        if signature != self.signature:
            self.signature = signature
            self.since.clear()
            self.active.clear()
            self.latched.clear()
            self.reached.clear()
            self.armed.clear()
            self.spent.clear()
            self.resting.clear()
        for index, rule in enumerate(rules):
            # What has been learned changes how a rule is judged, not which rule it is.
            rule = tune(rule) if tune else rule
            if rule.get("paused") or rule["action"] in ALONE:
                self.since.pop(index, None)
                self.active.pop(index, None)
                continue
            results = [condition_holds(item, facts, states, local) for item in rule.get("when", [])]
            holds = not results or (all(results) if rule.get("match", "all") == "all" else any(results))
            if rule.get("rearm"):
                # An oven's thermostat switches off again and again; only a long rest ends the baking.
                if not holds:
                    self.resting.pop(index, None)
                elif clock - self.resting.setdefault(index, clock) >= rule["rearm"] * 60:
                    self.spent.discard(index)
            if rule.get("after_w"):
                if (facts.get("power") or 0) >= rule["after_w"] and index not in self.spent:
                    self.armed.add(index)
                holds = holds and index in self.armed
            allowed = rule["action"] != "on" or allows(rule["source"], facts)
            # A reached charge or temperature releases only after a small drop, not on every flicker.
            if index in self.reached:
                current = facts.get(rule["until"])
                if current is not None and current < _number(rule["until_value"]) - 2:
                    self.reached.discard(index)
                    self.latched.discard(index)
            if holds and allowed:
                self.since.setdefault(index, clock)
            else:
                self.since.pop(index, None)
                if index not in self.reached:
                    self.latched.discard(index)
            done = self._done(rule, facts, states, local, clock, self.active.get(index))
            if index in self.active:
                if not allowed or done or rule.get("until", "conditions") == "conditions" and not holds:
                    del self.active[index]
                    if done:
                        self.latched.add(index)
                        if rule.get("until") in {"car", "temp", "soc"}:
                            self.reached.add(index)
                elif (rule["action"] == "notify" and rule.get("repeat")
                      and clock - self.active[index] >= rule["repeat"] * 60):
                    self.active[index] = clock
                    self.notices.append(index)
            elif (index in self.since and index not in self.latched and not done
                  and clock - self.since[index] >= rule.get("hold", 0) * 60):
                self.active[index] = clock
                if rule["action"] == "notify":
                    self.notices.append(index)
        self.armed.difference_update(self.notices)
        self.spent.update(index for index in self.notices if rules[index].get("rearm"))
        return min((index for index in self.active if rules[index]["action"] != "notify"), default=None)

    @staticmethod
    def _done(rule, facts, states, local, clock, started):
        until, value = rule.get("until", "conditions"), rule.get("until_value")
        if until == "minutes":
            return started is not None and clock - started >= _number(value) * 60
        if until == "time":
            return local.strftime("%H:%M") == value
        if until in {"car", "temp", "soc"}:
            current = facts.get(until)
            return current is not None and current >= _number(value)
        if until == "tariff_end":
            return facts.get("tariff") != "low"
        if until == "sunset":
            sun = states.get("sun.sun")
            return sun is not None and sun.state == "below_horizon"
        return False
