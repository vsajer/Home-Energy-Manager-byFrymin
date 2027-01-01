"""Validate and evaluate appliance rules. Settings contain data, never service names or templates."""

from dataclasses import dataclass, field
from math import isfinite
from re import fullmatch

from .programs import clean_rows, value_at
from .sentences import SentenceMemory, sentence_references, valid_sentences
from .thermostats import valid_thermostat

DOMAINS = {"switch", "climate", "humidifier", "fan", "light"}
ACTIONS = {"on", "off", "preset", "timer", "finish", "restart", "follow", "notify"}
TESTS = {"eq", "ne", "lt", "le", "gt", "ge", "missing"}
DAYS = ("mo", "tu", "we", "th", "fr", "sa", "su")


def entity_id(value, domain=None):
    return (isinstance(value, str) and len(value) <= 255 and
            bool(fullmatch(r"[a-z0-9_]+\.[a-z0-9_]+", value))
            and (domain is None or value.startswith(domain + ".")))


def clock_time(value):
    return isinstance(value, str) and bool(fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", value))


def validate_automation(value, entity):
    def require(test):
        if not test:
            raise ValueError("Zkontroluj spouštěče, podmínky a akce spotřebiče.")

    def number(n, high=86400):
        return type(n) is int and 0 <= n <= high

    # A counter corrected by hand may stand above what was measured, so the difference has a sign.
    def offset(n, high):
        return type(n) is int and -high <= n <= high

    def text(string, limit=120):
        return isinstance(string, str) and len(string) <= limit

    def condition(item):
        require(isinstance(item, dict))
        if item.get("kind") == "window":
            require(clock_time(item.get("from")) and clock_time(item.get("to")))
            days = item.get("days", [])
            require(isinstance(days, list) and all(day in DAYS for day in days))
        else:
            require(item.get("kind") == "state" and entity_id(item.get("entity"))
                    and item.get("test") in TESTS and text(item.get("value", ""))
                    and number(item.get("seconds", 0)))
            if item["test"] in {"lt", "le", "gt", "ge"}:
                require(finite(item.get("value")) is not None)

    require(isinstance(value, dict))
    require(value.get("mode") in {"monitor", "manual", "solar", "rules", "protection"})
    require(value["mode"] != "protection" or entity.split(".")[0] in DOMAINS)
    for key in ("name", "room"):
        require(text(value.get(key, "")))
    require(text(value.get("program_labels", ""), 500))
    require(isinstance(value.get("icon", ""), str) and
            (not value.get("icon") or bool(fullmatch(r"mdi:[a-z0-9-]{1,60}", value["icon"]))))
    color = value.get("icon_color", "")
    require(isinstance(color, str) and (not color or bool(fullmatch(r"#[0-9a-f]{6}", color))))
    require(text(value.get("alert_state", ""), 40) and text(value.get("alert_text", ""), 60))
    for key, domain in (("timer", "timer"), ("energy", "sensor"), ("program", None), ("hours", None),
                        ("alert_entity", None)):
        require(not value.get(key) or entity_id(value[key], domain))
    require(number(value.get("max_on_s", 0), 604800))
    require(number(value.get("estimate_w", 0), 20000))
    require(type(value.get("cycles", False)) is bool)
    require(number(value.get("cycle_w", 10), 100000))
    require(number(value.get("cycle_pause_min", 5), 240))
    require(offset(value.get("cycles_offset", 0), 10 ** 9))
    require(number(value.get("service_hours", 0), 1000000))
    require(type(value.get("solar_only", True)) is bool)
    require(value.get("override") in {None, "on", "off"})
    require(valid_thermostat(value))
    require(value.get("overload", "normal") in {"first", "normal", "never"})
    require(isinstance(value.get("kind", ""), str) and len(value.get("kind", "")) <= 20)
    require(value.get("hours_source", "off") in {"off", "on", "power"})
    require(number(value.get("hours_w", 10), 100000))
    require(offset(value.get("hours_offset", 0), 10 ** 10))
    require(valid_sentences(value.get("sentences", [])))
    phases = value.get("power_states", [])
    require(isinstance(phases, list) and len(phases) <= 10)
    for phase in phases:
        require(isinstance(phase, dict) and number(phase.get("above"), 100000)
                and text(phase.get("label"), 40) and bool(phase["label"]))
    blocks = value.get("blocks", [])
    require(isinstance(blocks, list) and len(blocks) <= 8)
    for block in blocks:
        require(isinstance(block, dict) and text(block.get("name", ""))
                and block.get("effect") in {"hold", "stop", "resume"})
        condition(block.get("when"))
    # The ON/OFF axis: records of when to switch, as programs.py tells them; 1 is ON.
    axis = value.get("schedule", [])
    require(isinstance(axis, list) and not any(isinstance(row, dict) and "from" in row for row in axis))
    try:
        clean_rows(axis, 1, 1, "časová osa")
    except ValueError:
        require(False)
    rules = value.get("rules", [])
    require(isinstance(rules, list) and len(rules) <= 30)
    for rule in rules:
        require(isinstance(rule, dict) and text(rule.get("name", ""))
                and type(rule.get("enabled", True)) is bool)
        require(rule.get("match", "all") in {"all", "any"})
        require(rule.get("running", "keep") in {"keep", "extend", "replace"})
        triggers = rule.get("triggers")
        require(isinstance(triggers, list) and 1 <= len(triggers) <= 8)
        for trigger in triggers:
            require(isinstance(trigger, dict))
            kind = trigger.get("kind")
            require(kind in {"time", "interval", "state", "surplus"})
            if kind == "time":
                require(clock_time(trigger.get("at")))
            elif kind == "interval":
                require(type(trigger.get("minutes")) is int and 1 <= trigger["minutes"] <= 1440)
            elif kind == "state":
                condition(trigger)
            else:
                require(number(trigger.get("watts"), 100000) and number(trigger.get("seconds", 0)))
        conditions = rule.get("conditions", [])
        require(isinstance(conditions, list) and len(conditions) <= 12)
        for item in conditions:
            condition(item)
        action = rule.get("action")
        require(isinstance(action, dict) and action.get("kind") in ACTIONS)
        kind = action["kind"]
        require(number(action.get("seconds", 0)))
        if kind in {"timer", "finish"}:
            require(entity_id(value.get("timer"), "timer"))
        if kind == "preset":
            require(entity.startswith("climate.") and text(action.get("value")) and bool(action["value"]))
        if kind == "follow":
            require(entity_id(action.get("entity")) and entity != action["entity"])
        if kind == "notify":
            require(text(action.get("value"), 250) and bool(action["value"]) and
                    number(action.get("repeat_s", 0)) and
                    (not action.get("repeat_s") or action["repeat_s"] >= 30))
    return value


def finite(value):
    try:
        result = float(value)
        return result if isfinite(result) else None
    except (TypeError, ValueError):
        return None


def references(config):
    for key in ("timer", "energy", "program", "hours"):
        if config.get(key):
            yield config[key]
    yield from sentence_references(config.get("sentences", []))
    for block in config.get("blocks", []):
        if block["when"]["kind"] == "state":
            yield block["when"]["entity"]
    for rule in config.get("rules", []):
        for spec in (*rule["triggers"], *rule.get("conditions", []), rule["action"]):
            if entity_id(spec.get("entity")):
                yield spec["entity"]


def matches(spec, states, now):
    if spec["kind"] == "window":
        minute = now.strftime("%H:%M")
        start, end = spec["from"], spec["to"]
        overnight = start > end
        inside = (minute >= start or minute < end) if overnight else start <= minute < end
        weekday = (now.weekday() - int(overnight and minute < end)) % 7
        return inside and (not spec.get("days") or DAYS[weekday] in spec["days"])
    state = states.get(spec["entity"])
    current = state.state if state else None
    test = spec["test"]
    if current in {None, "unknown", "unavailable"}:
        return test == "missing"
    if test == "missing":
        return False
    if spec.get("seconds") and (now - state.last_changed).total_seconds() < spec["seconds"]:
        return False
    expected = spec.get("value", "")
    if test in {"eq", "ne"}:
        return (current == expected) == (test == "eq")
    value, target = finite(current), finite(expected)
    if value is None or target is None:
        return False
    return {"lt": value < target, "le": value <= target, "gt": value > target, "ge": value >= target}[test]


def conditions_hold(rule, states, local):
    conditions = [matches(test, states, local) for test in rule.get("conditions", ())]
    return not conditions or (all(conditions) if rule.get("match", "all") == "all" else any(conditions))


@dataclass
class ApplianceRun:
    """Track edge-triggered rules and pending work for one configured appliance."""
    seen: dict = field(default_factory=dict)
    surplus_since: dict = field(default_factory=dict)
    next_notice: dict = field(default_factory=dict)
    pending: tuple | None = None
    pending_rule: dict | None = None
    expires: float | None = None
    resume_at: float | None = None
    held_action: tuple | None = None
    service_due: bool = False
    limit_hit: bool = False
    was_on: bool | None = None
    reason: str = ""
    sentences: SentenceMemory = field(default_factory=SentenceMemory)
    low: tuple | None = None  # since when the draw has been low, for what the notices learn
    sentence_rule: int | None = None
    sentence_wanted: bool = False
    winner: int | None = None
    override: str | None = None

    def select(self, config, states, local, clock, surplus, *, controlling):
        selected = None
        for index, rule in enumerate(config.get("rules", [])):
            fired = False
            steady = False
            for number, trigger in enumerate(rule["triggers"]):
                key = (index, number)
                previous = self.seen.get(key)
                kind = trigger["kind"]
                if kind in {"time", "interval"}:
                    current = local.replace(second=0, microsecond=0)
                    due = (current.strftime("%H:%M") == trigger["at"] if kind == "time" else
                           (current.hour * 60 + current.minute) % trigger["minutes"] == 0)
                    fired |= due and current != previous
                    steady |= due
                elif kind == "state":
                    current = matches(trigger, states, local)
                    action = rule["action"]
                    if action["kind"] == "follow":
                        source = states.get(action.get("entity"))
                        current = (current, source.state if source else None)
                        fired |= current[0] and current != previous
                        steady |= current[0]
                    else:
                        fired |= current and previous is False
                        steady |= current
                else:
                    if surplus is not None and surplus >= trigger["watts"]:
                        since = self.surplus_since.setdefault(key, clock)
                        current = clock - since >= trigger.get("seconds", 0)
                    else:
                        self.surplus_since.pop(key, None)
                        current = False
                    fired |= current and previous is not True
                    steady |= current
                self.seen[key] = current
            allowed = conditions_hold(rule, states, local)
            action = rule["action"]
            notify = action["kind"] == "notify"
            repeat = action.get("repeat_s", 0) if notify else 0
            next_notice = self.next_notice.get(index)
            if not (steady and allowed):
                self.next_notice.pop(index, None)
            if selected is None and rule.get("enabled", True) and allowed and (controlling or notify):
                if fired or repeat and steady and next_notice is not None and clock >= next_notice:
                    selected = (rule, action)
                    if repeat:
                        self.next_notice[index] = clock + repeat
        if config.get("schedule"):
            # The axis switches at the moment its value changes, so a switch by hand stays until the next record.
            on, previous = value_at(config["schedule"], local) is not None, self.seen.get("axis")
            self.seen["axis"] = on
            if selected is None and controlling and previous is not None and on != previous:
                selected = ({"name": "Časová osa", "axis": True}, {"kind": "on" if on else "off"})
        return selected
