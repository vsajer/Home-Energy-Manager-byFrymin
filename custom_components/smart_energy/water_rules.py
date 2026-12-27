"""The rules of the hot water: sentences for the coil and for the boiler that heats the same tank.

The rules are the only truth. The buttons SOLAR, NT and KOTEL just pause and resume the rules of their source.
The module is free of Home Assistant imports.
"""

from dataclasses import dataclass

from .device_rules import DeviceDecision, tariff_allows
from .sentences import WEEKDAYS

VERSION = 2  # rules stored without it are older than this module and are not used
BUTTONS = {"solar": {"solar", "solar_low"}, "night": {"low", "solar_low"}, "main": {"main"}}
OWN = {"solar": "solar", "night": "low", "main": "main"}


@dataclass(frozen=True)
class WaterPlan:
    coil: DeviceDecision | None = None  # None: no rule speaks about the coil, HEM only protects it
    coil_index: int | None = None
    main_index: int | None = None  # the rule that lets the boiler heat now
    main_target: float | None = None  # None keeps the temperature the boiler has by itself
    active: tuple = ()


def _rule(source, when=(), target=None, on=True, **more):
    rule = {"action": "on", "source": source, "match": "all", "when": list(when), "hold": 0, "until": "conditions", **more}
    if target is not None:
        rule["target"] = target
    return rule if on else {**rule, "paused": True, "held": True}


def heats(rule, sources):
    return rule.get("action") == "on" and rule.get("source") in sources


def is_coil(rule):
    return rule.get("action") == "on" and rule.get("source") != "main"


def lit(rules, button):
    """True while a rule of this button may work."""
    return any(heats(rule, BUTTONS[button]) and not rule.get("paused") for rule in rules)


def night_waits(rules):
    """True when NT heats only while the coil is the cheaper source."""
    return any(heats(rule, BUTTONS["night"]) and not rule.get("paused")
               and {"kind": "cheaper", "value": "coil"} in rule.get("when", []) for rule in rules)


def press(rules, button, on):
    """Resume or pause the rules of one button. What the user has paused alone stays paused."""
    rules, sources, own = [dict(rule) for rule in rules], BUTTONS[button], OWN[button]
    mine = [rule for rule in rules if heats(rule, sources)]
    if lit(rules, button) == on:
        return rules
    if not on:
        for rule in mine:
            if rule["source"] == "solar_low":
                rule["source"] = "low" if own == "solar" else "solar"  # the other half goes on
            elif not rule.get("paused"):
                rule.update(paused=True, held=True)
        return rules
    held = [rule for rule in mine if rule.get("held")] or mine
    for rule in held:
        rule.pop("paused", None)
        rule.pop("held", None)
        rule["source"] = own
    if not mine:
        if len(rules) >= 30:
            raise ValueError("Pravidel už je 30, nejdřív některé smaž.")
        # The sun first, the boiler last, so that the boiler waits for the coil.
        place = {"solar": 0, "main": len(rules)}.get(button)
        if place is None:
            place = next((index for index, rule in enumerate(rules) if heats(rule, {"main"})), len(rules))
        rules.insert(place, _rule(own))
    return rules


def plan(rules, active, override, tariff_low, goal=None):
    """What the active rules mean for each source: the first one that fits wins, "do not heat" ends the reading."""
    solar = grid = anytime = main = None
    for index in sorted(active):
        rule = rules[index]
        if rule["action"] == "notify":
            continue
        if rule["action"] == "off":
            break
        source = rule["source"]
        if source == "main":
            main = index if main is None else main
        elif source == "any":
            anytime = index if anytime is None else anytime
        else:
            if source != "low" and solar is None:
                solar = index
            if source != "solar" and tariff_low is True and grid is None:
                grid = index
    result = {"main_index": main, "main_target": rules[main].get("target") if main is not None else None}
    if override:
        on = override == "on"
        if on:  # ON is the coil alone; the boiler goes on with its rules once ON is over
            result = {"main_index": None, "main_target": None}
            main = None
        # ON takes from the grid, so it heats to what the rules for the grid ask for.
        coil = sorted((rule for rule in rules if is_coil(rule) and rule.get("target") is not None),
                      key=lambda rule: rule["source"] == "solar")
        target = coil[0]["target"] if on and coil else None
        decision, index = DeviceDecision(on, solar=on, grid=on, forced=override, target=target), None
    elif not any(is_coil(rule) or rule.get("action") == "off" for rule in rules):
        decision, index = None, None
    else:
        paid = min((index for index in (anytime, grid) if index is not None), default=None)
        index = paid if paid is not None else solar
        if index is None:
            decision = DeviceDecision(False)
        else:
            rule = rules[index]
            decision = DeviceDecision(
                True, solar=solar is not None or index == anytime, grid=paid is not None, index=index,
                forced="on" if index == anytime else None,
                mode=rule.get("mode") or None, preset=rule.get("preset") or None, target=rule.get("target"))
    return WaterPlan(decision, index, active=tuple(i for i in (index, main) if i is not None), **result)


def read(rules, memory, facts, states, local, clock, override=None):
    memory.evaluate(rules, facts, states, local, clock, allows=tariff_allows)
    return plan(rules, memory.active, override, facts.get("tariff") == "low")


def managed(rules, before):
    """The boiler gets its temperature from HEM since a rule first let it heat until the last such rule is deleted."""
    mains = [rule for rule in rules if heats(rule, {"main"})]
    return bool(mains) and (before or any(not rule.get("paused") for rule in mains))


def migrate(options, forecast=True):
    """The older switches, temperatures and hours of the hot water as rules; None when there is nothing to change."""
    saved = options.get("device_rules", {}).get("boiler") or {}
    if saved.get("v") == VERSION:
        return None
    heating = options.get("heating") or {}
    tank = {"enabled": False, "main": True, "wait_sun": True, "late": False, "late_at": "17:00", "target": 52,
            "minimum": 40, "solar": 60, "sun_kwh": 10, **(heating.get("tank") or {})}
    water = heating.get("water") if heating.get("enabled") else None
    if heating.get("source") == "none" and water == "tank":
        water = "electric"
    shared = water == "tank"
    coil = heating.get("coil") is True if shared else True
    ruled = tank["enabled"] is True and water in ("tank", "electric")
    by_main = shared and tank["main"] is True
    target = tank["target"] if ruled else None
    rules = []
    if ruled and coil and not by_main:
        rules.append(_rule("any", [{"kind": "temp", "op": "lt", "value": tank["minimum"]}], tank["minimum"] + 5,
                           until="temp", until_value=tank["minimum"] + 5))
    if ruled and tank["late"]:
        rules.append(_rule("main" if by_main else "any", [
            {"kind": "time", "from": tank["late_at"], "to": "23:59" if tank["late_at"] != "23:59" else "00:00"},
            {"kind": "temp", "op": "lt", "value": target - 1}], target, until="temp", until_value=target))
    if coil and ("boiler_solar" in options or "boiler_night" in options):
        rules.append(_rule("solar", target=tank["solar"] if ruled else None, on=bool(options.get("boiler_solar"))))
        gives_way = shared and (heating.get("cheaper_source") is True or ruled and by_main)
        rules.append(_rule("low", [{"kind": "cheaper", "value": "coil"}] if gives_way else [], target,
                           on=bool(options.get("boiler_night"))))
    if shared:
        program = tank.get("program") or {}
        wait = [{"kind": "forecast", "op": "lt", "value": tank["sun_kwh"]}] if forecast and coil and tank["wait_sun"] and options.get("boiler_solar") else []
        if ruled and program.get("enabled") and program.get("rows"):
            rules += [_rule("main", [{"kind": "weekdays", "days": [WEEKDAYS[day] for day in row["days"]]},
                                     {"kind": "time", "from": row["from"], "to": row["to"]}], row["target"], on=by_main)
                      for row in program["rows"][:20]]
        elif ruled and wait:
            # On a sunny day the boiler starts two hours before the sunset.
            rules.append(_rule("main", [*wait, {"kind": "sun", "from": "sunset", "from_offset": -120, "to": "sunrise",
                                                "to_offset": 0}], target, on=by_main, match="any"))
        else:
            rules.append(_rule("main", target=target, on=ruled and by_main))
    result = {**options, "device_rules": {**options.get("device_rules", {}), "boiler": {
        "sentences": rules, "override": saved.get("override"), "v": VERSION}}}
    if heating:
        result["heating"] = {**heating, "tank": {"enabled": ruled and shared, "minimum": tank["minimum"]}}
    return result
