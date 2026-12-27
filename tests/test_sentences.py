from datetime import datetime
from types import SimpleNamespace

import pytest
from hem.appliance_rules import validate_automation
from hem.outlets import shed_choice
from hem.sentences import SentenceMemory, sentence_references, valid_sentences

NOON = datetime(2026, 6, 1, 12, 0)


def on(when=(), **extra):
    return {"action": "on", "source": "solar", "match": "all", "when": list(when),
            "hold": 0, "until": "conditions", **extra}


SURPLUS = {"kind": "surplus", "op": "ge", "value": 2000}


def run(memory, rules, clock=0, local=NOON, states=None, **facts):
    return memory.evaluate(rules, {"ats": "solar", **facts}, states or {}, local, clock)


def test_rule_follows_conditions_and_source():
    memory, rules = SentenceMemory(), [on([SURPLUS])]
    assert run(memory, rules, surplus=2500) == 0
    assert run(memory, rules, surplus=100) is None
    assert run(memory, rules, surplus=2500, ats="grid") is None
    assert run(memory, rules) is None  # unknown measurement


def test_first_active_rule_wins():
    stop = {"action": "off", "match": "all", "when": [{"kind": "eps", "op": "ge", "value": 4000}],
            "until": "conditions"}
    memory = SentenceMemory()
    assert run(memory, [stop, on([SURPLUS])], surplus=3000, eps=4500) == 0
    assert run(memory, [stop, on([SURPLUS])], surplus=3000, eps=100) == 1


def test_conditions_must_last():
    memory, rules = SentenceMemory(), [on([SURPLUS], hold=5)]
    assert run(memory, rules, clock=0, surplus=3000) is None
    assert run(memory, rules, clock=299, surplus=3000) is None
    assert run(memory, rules, clock=300, surplus=3000) == 0


def test_minutes_end_does_not_restart_until_conditions_drop():
    memory, rules = SentenceMemory(), [on([SURPLUS], until="minutes", until_value=1)]
    assert run(memory, rules, clock=0, surplus=3000) == 0
    assert run(memory, rules, clock=30, surplus=0) == 0  # runs for the whole minute
    assert run(memory, rules, clock=60, surplus=3000) is None
    assert run(memory, rules, clock=70, surplus=3000) is None
    assert run(memory, rules, clock=80, surplus=0) is None
    assert run(memory, rules, clock=90, surplus=3000) == 0


def test_temperature_end_and_pause():
    memory, rules = SentenceMemory(), [on(until="temp", until_value=55)]
    assert run(memory, rules, temp=60) is None
    memory = SentenceMemory()
    assert run(memory, rules, temp=40) == 0
    assert run(memory, rules, temp=55) is None
    assert run(SentenceMemory(), [on(paused=True)]) is None


def test_entity_conditions_and_references():
    rules = [on([{"kind": "entity", "entity": "sensor.a", "op": "gt", "value": "5"},
                 {"kind": "home", "value": "yes"}], match="any", until="sunset")]
    states = {"sensor.a": SimpleNamespace(state="6")}
    assert run(SentenceMemory(), rules, states=states) == 0
    assert run(SentenceMemory(), rules, states={}) is None
    assert set(sentence_references(rules)) == {"sun.sun", "sensor.a", "zone.home"}


def test_sun_condition_reaches_over_midnight_and_moves_by_the_offset():
    night = [on([{"kind": "sun", "from": "sunset", "from_offset": 20, "to": "sunrise", "to_offset": -10}])]
    sun = {"sunrise": 8 * 60, "sunset": 16 * 60}

    def holds(hour, minute, **facts):
        return run(SentenceMemory(), night, local=datetime(2026, 12, 28, hour, minute), **facts) == 0

    assert not holds(16, 19, **sun)
    assert holds(16, 20, **sun)
    assert holds(0, 0, **sun)
    assert holds(7, 49, **sun)
    assert not holds(7, 50, **sun)
    assert not holds(12, 0, **sun)
    assert not holds(0, 0)  # without sunrise and sunset nothing is assumed


def test_weekdays_condition():
    rules = [on([{"kind": "weekdays", "days": ["mo", "we"]}])]
    active = [day for day in range(7, 14)  # 7 December 2026 is a Monday
              if run(SentenceMemory(), rules, local=datetime(2026, 12, day, 12, 0)) == 0]
    assert active == [7, 9]


def test_sun_and_weekdays_are_validated():
    sun = {"kind": "sun", "from": "sunset", "to": "sunrise"}
    assert valid_sentences([on([sun, {"kind": "weekdays", "days": ["su"]}])])
    assert not valid_sentences([on([{**sun, "from": "noon"}])])
    assert not valid_sentences([on([{**sun, "from_offset": 721}])])
    assert not valid_sentences([on([{**sun, "to_offset": 1.5}])])
    assert not valid_sentences([on([{"kind": "weekdays", "days": []}])])
    assert not valid_sentences([on([{"kind": "weekdays", "days": ["monday"]}])])


def test_validation():
    assert valid_sentences([on([SURPLUS, {"kind": "time", "from": "22:00", "to": "06:00"}])])
    assert not valid_sentences([on([{"kind": "surplus", "op": "ge", "value": "x"}])])
    assert not valid_sentences([on(source="reactor")])
    assert not valid_sentences([on(until="time", until_value="25:00")])
    validate_automation({"mode": "rules", "sentences": [on([SURPLUS])]}, "switch.kettle")


def test_monitor_only_stands_alone():
    assert valid_sentences([{"action": "monitor"}])
    assert not valid_sentences([{"action": "monitor"}, on()])
    assert run(SentenceMemory(), [{"action": "monitor"}]) is None


def test_power_states_are_validated():
    validate_automation({"mode": "monitor", "power_states": [{"above": 10, "label": "Pere"}]}, "switch.washer")
    with pytest.raises(ValueError):
        validate_automation({"mode": "monitor", "power_states": [{"above": 10, "label": ""}]}, "switch.washer")

def test_manual_and_protection_stand_alone():
    for action in ("manual", "protection"):
        assert valid_sentences([{"action": action}])
        assert not valid_sentences([on(), {"action": action}])


def test_notification_does_not_block_switching():
    memory = SentenceMemory()
    rules = [{"action": "notify", "text": "Hotovo", "when": []}, on()]
    assert run(memory, rules) == 1
    assert memory.notices == [0]
    assert run(memory, rules) == 1
    assert memory.notices == []
    assert valid_sentences(rules)
    assert not valid_sentences([{"action": "notify", "text": ""}])


def test_long_low_draw_notice_next_to_monitor_and_its_repeat():
    notice = {"action": "notify", "text": "Nízká spotřeba", "hold": 720, "repeat": 60,
              "when": [{"kind": "power", "op": "lt", "value": 100}]}
    rules = [{"action": "monitor"}, notice]
    assert valid_sentences(rules)
    memory = SentenceMemory()
    for clock, expected in ((0, []), (43199, []), (43200, [1]), (43260, []), (46800, [1])):
        assert run(memory, rules, clock=clock, power=20) is None
        assert memory.notices == expected


def test_override_values():
    validate_automation({"mode": "rules", "override": "off"}, "switch.kettle")
    with pytest.raises(ValueError):
        validate_automation({"mode": "rules", "override": "maybe"}, "switch.kettle")


def test_a_counter_corrected_upwards_is_accepted():
    validate_automation({"mode": "monitor", "hours_offset": -91800, "cycles_offset": -113}, "switch.washer")
    with pytest.raises(ValueError):
        validate_automation({"mode": "monitor", "cycles_offset": 1.5}, "switch.washer")


def test_overload_choice():
    def item(name, choice=None):
        return SimpleNamespace(entity=name, automation={"overload": choice} if choice else None)

    washer, heater, pool = item("washer", "never"), item("heater", "first"), item("pool")
    assert shed_choice([washer, heater, pool]) == "heater"
    assert shed_choice([washer, pool]) == "pool"
    assert shed_choice([washer]) is None


def test_notice_waits_for_previous_run():
    rule = {"action": "notify", "text": "Done", "after_w": 100, "when": [{"kind": "power", "op": "lt", "value": 5}]}
    assert valid_sentences([rule])
    memory = SentenceMemory()
    for clock, power, fired in [(0, 1, []), (10, 500, []), (20, 1, [0]), (30, 1, [])]:
        memory.evaluate([rule], {"power": power}, {}, None, clock)
        assert memory.notices == fired

def test_notice_target_must_be_a_phone():
    rule = {"action": "notify", "text": "Done", "when": []}
    assert valid_sentences([{**rule, "to": "notify.mobile_app_pixel"}])
    assert not valid_sentences([{**rule, "to": "script.open_door"}])


def test_a_room_is_a_condition():
    humid = {"kind": "room", "room": "2", "what": "humidity", "op": "ge", "value": 60}
    closed = {"kind": "room", "room": "2", "what": "window", "value": "closed"}
    rules = [on([humid, closed])]
    assert valid_sentences(rules) and not valid_sentences([on([{**closed, "value": "on"}])])
    assert not valid_sentences([on([{**humid, "what": "light"}])])
    room = {"humidity": 65, "window": "closed"}
    assert run(SentenceMemory(), rules, rooms={"2": room}) == 0
    assert run(SentenceMemory(), rules, rooms={"2": {**room, "window": "open"}}) is None
    assert run(SentenceMemory(), rules, rooms={"2": {**room, "humidity": None}}) is None
    assert run(SentenceMemory(), rules, rooms={}) is None
