from datetime import datetime

from hem.device_rules import decide, valid_device_rules
from hem.sentences import SentenceMemory

NOON = datetime(2026, 6, 1, 12, 0)


def rule(source="solar", **extra):
    return {"action": "on", "source": source, "match": "all", "when": [], "until": "conditions", **extra}


def run(config, facts, memory=None, clock=0):
    return decide(config, memory or SentenceMemory(), facts, {}, NOON, clock)


def test_no_switching_rule_leaves_the_device_to_its_settings():
    assert run({}, {}) is None
    assert run({"sentences": [{"action": "notify", "text": "x", "when": []}]}, {}) is None


def test_low_tariff_rule_waits_for_the_tariff():
    config = {"sentences": [rule("low")]}
    assert not run(config, {"tariff": "high"}).run
    assert not run(config, {}).run
    decision = run(config, {"tariff": "low"})
    assert decision.run and decision.grid and not decision.solar


def test_solar_rule_does_not_require_the_house_to_be_on_solar_already():
    decision = run({"sentences": [rule()]}, {"ats": "grid"})
    assert decision.run and decision.solar and not decision.grid


def test_override_wins():
    assert not run({"sentences": [rule()], "override": "off"}, {}).run
    decision = run({"override": "on"}, {})
    assert decision.run and decision.forced == "on"


def test_reached_charge_releases_only_after_a_drop():
    config = {"sentences": [rule(until="car", until_value=80)]}
    memory = SentenceMemory()
    assert run(config, {"car": 70}, memory).run
    assert not run(config, {"car": 80}, memory, 1).run
    assert not run(config, {"car": 79}, memory, 2).run
    assert run(config, {"car": 77}, memory, 3).run


def test_only_supported_rules_are_saved():
    assert valid_device_rules({"sentences": [rule()], "override": None})
    assert valid_device_rules({"sentences": [rule("any"), rule("main")], "v": 2}) and not valid_device_rules({"v": 1})
    assert not valid_device_rules({"sentences": [rule("main")]}, "ev")
    assert not valid_device_rules({"sentences": [{**rule("main"), "target": 70}]})
    assert not valid_device_rules({"sentences": [{"action": "manual"}]})
    assert not valid_device_rules({"override": "maybe"})
    assert not valid_device_rules({"extra": 1})

def test_thermostat_settings_are_validated():
    rule = {"action": "on", "source": "solar", "when": [], "mode": "heat", "preset": "eco", "target": 55}
    assert valid_device_rules({"sentences": [rule]})
    assert not valid_device_rules({"sentences": [{**rule, "target": 500}]})
