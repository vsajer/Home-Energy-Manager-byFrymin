"""The rules of the hot water: reading, the buttons and the older settings turned into rules."""

from datetime import datetime

from hem.device_rules import valid_device_rules
from hem.sentences import SentenceMemory
from hem.water_rules import lit, managed, migrate, night_waits, press, read

NOON = datetime(2026, 12, 28, 12, 0)
SHARED = {"enabled": True, "source": "gas", "water": "tank", "coil": True}


def on(source, target=None, *when, **more):
    rule = {"action": "on", "source": source, "match": "all", "when": list(when), "hold": 0, "until": "conditions", **more}
    return rule if target is None else {**rule, "target": target}


def look(rules, override=None, local=NOON, **facts):
    return read(rules, SentenceMemory(), {"tariff": "high", **facts}, {}, local, 0, override)


def converted(**options):
    result = migrate(options)
    saved = result["device_rules"]["boiler"]
    assert valid_device_rules(saved) and migrate(result) is None
    return result, saved["sentences"]


def test_each_source_takes_its_first_rule():
    rules = [on("solar", 60), on("low", 52), on("main", 50)]
    day, night = look(rules), look(rules, tariff="low")
    assert (day.coil.target, day.coil.grid, day.coil_index, day.main_index, day.main_target) == (60, False, 0, 2, 50)
    assert (night.coil.target, night.coil.grid, night.coil.solar, night.active) == (52, True, True, (1, 2))
    assert look([on("low", 52)]).coil.run is False
    assert look([on("main", 50)]).coil is None and look([]).coil is None


def test_do_not_heat_ends_the_reading():
    stop = {"action": "off", "match": "all", "when": [], "until": "conditions"}
    plan = look([on("solar"), stop, on("main")])
    assert plan.coil.run and plan.main_index is None
    assert look([stop, on("solar")]).coil.run is False


def test_whenever_takes_from_the_grid_and_on_too():
    assert look([on("any", 45)]).coil.forced == "on" and look([on("any", 45)]).coil.grid
    pressed = look([on("solar", 60), on("low", 52), on("main")], "on")
    assert (pressed.coil.target, pressed.coil.forced, pressed.main_index) == (52, "on", None)
    assert look([on("solar")], "off").coil.run is False


def test_on_is_the_coil_alone():
    rules = [on("solar", 60), on("main", 53)]
    assert look(rules).main_index == 1
    forced = look(rules, override="on")
    assert forced.coil.grid and forced.main_index is None and forced.main_target is None and forced.active == ()
    assert look(rules, override="off").main_index == 1


def test_the_cheaper_source_is_a_condition():
    rules = [on("low", None, {"kind": "cheaper", "value": "coil"}), on("main", None, {"kind": "cheaper", "value": "main"})]
    gas, coil = look(rules, tariff="low", cheaper="main"), look(rules, tariff="low", cheaper="coil")
    assert (gas.coil.run, gas.main_index, coil.coil.run, coil.main_index) == (False, 1, True, None)
    assert night_waits(rules) and not night_waits([on("low")])


def test_buttons_pause_and_resume_their_rules():
    rules = press([], "main", True)
    rules = press(press(rules, "night", True), "solar", True)
    assert [rule["source"] for rule in rules] == ["solar", "low", "main"]
    mine = [on("main", 55), on("main", 50, paused=True)]
    dark = press(mine, "main", False)
    assert not lit(dark, "main") and mine[0].get("paused") is None
    # What the user has paused alone stays paused.
    assert press(dark, "main", True) == mine
    both = press([on("solar_low")], "solar", False)
    assert (lit(both, "solar"), lit(both, "night")) == (False, True)


def test_the_boiler_is_managed_from_the_first_rule_to_the_last():
    paused = [on("main", paused=True)]
    assert not managed(paused, False) and managed(paused, True) and managed([on("main")], False)
    assert not managed([on("solar")], True)


def test_the_plain_buttons_become_rules_and_the_boiler_stays_alone():
    result, rules = converted(boiler_solar=True, boiler_night=False, heating={**SHARED, "tank": {"enabled": False}},
                              device_rules={"boiler": {"sentences": [on("low", 70)], "override": "off"}, "ev": {"override": None}})
    assert [(rule["source"], rule.get("paused", False)) for rule in rules] == [("solar", False), ("low", True), ("main", True)]
    assert not any("target" in rule for rule in rules)
    assert result["device_rules"]["boiler"]["override"] == "off" and "ev" in result["device_rules"]
    assert result["heating"]["tank"] == {"enabled": False, "minimum": 40}


def test_nobody_gets_rules_he_has_not_chosen():
    assert converted()[1] == [] and "heating" not in converted()[0]
    assert [rule["source"] for rule in converted(boiler_solar=False, boiler_night=True)[1]] == ["solar", "low"]


def test_the_common_rules_become_sentences():
    tank = {"enabled": True, "target": 53, "solar": 62, "minimum": 42, "late": True, "late_at": "17:00", "sun_kwh": 9}
    result, rules = converted(boiler_solar=True, boiler_night=True, heating={**SHARED, "tank": tank})
    late, solar, night, main = rules
    assert (late["source"], late["target"], solar["target"], night["target"], main["target"]) == ("main", 53, 62, 53, 53)
    assert night["when"] == [{"kind": "cheaper", "value": "coil"}] and main["match"] == "any"
    assert result["heating"]["tank"] == {"enabled": True, "minimum": 42}
    facts = {"sunset": 16 * 60, "sunrise": 8 * 60, "temp": 50}
    assert look([main], forecast=20, **facts).main_index is None and look([main], forecast=5, **facts).main_index == 0
    assert look([main], local=NOON.replace(hour=15), forecast=20, **facts).main_index == 0
    program = {"enabled": True, "rows": [{"days": [0, 6], "from": "05:00", "to": "07:00", "target": 55}]}
    rules = converted(heating={**SHARED, "tank": {"enabled": True, "program": program}})[1]
    assert rules[-1]["when"][0]["days"] == ["mo", "su"] and rules[-1]["target"] == 55


def test_a_tank_of_its_own_keeps_its_least_temperature():
    rules = converted(boiler_solar=True, heating={"enabled": True, "source": "none", "water": "tank", "tank": {"enabled": True}})[1]
    assert [rule["source"] for rule in rules] == ["any", "solar", "low"]
    assert look(rules, temp=38).coil.target == 45 and look(rules, temp=48).coil.target == 60
