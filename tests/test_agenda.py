import types
from datetime import datetime, timedelta, timezone

from hem.agenda import appliance_event, battery_charge
from hem.policy import battery_empty
from test_preheat import House, module  # noqa: F401 - module is a fixture

ZONE = timezone(timedelta(hours=1))


def at(hour, minute=0, day=26):
    return datetime(2026, 12, day, hour, minute, tzinfo=ZONE)


def window(start, end):
    return {"kind": "time", "from": start, "to": end}


PUMP = [{"action": "on", "source": "any", "match": "any", "until": "conditions",
         "when": [window("09:00", "09:05"), window("16:00", "16:05")]}]


def test_next_start_and_end_of_a_clock_rule():
    assert appliance_event(PUMP, False, {}, at(10)) == ("on", at(16))
    assert appliance_event(PUMP, False, {}, at(20)) == ("on", at(9, day=27))
    assert appliance_event(PUMP, True, {}, at(16, 2)) == ("off", at(16, 5))


def test_no_promise_when_something_else_decides():
    wind = {"action": "on", "source": "any", "when": [{"kind": "entity", "entity": "binary_sensor.window",
                                                      "op": "eq", "value": "on"}]}
    assert appliance_event([*PUMP, wind], True, {}, at(16, 2)) is None
    assert appliance_event([*PUMP, wind], False, {}, at(10)) == ("on", at(16))
    assert appliance_event([wind], False, {}, at(10)) is None
    assert appliance_event(PUMP, True, {}, at(10)) is None


CHARGE = [{"action": "on", "source": "low", "match": "all", "hold": 10, "until": "soc", "until_value": 80,
           "when": [{"kind": "soc", "op": "lt", "value": 80}, window("22:00", "06:00")]}]


def test_grid_charging_waits_for_the_low_tariff_to_settle():
    lows = [(at(23, 10).timestamp(), at(4, 11, day=27).timestamp())]
    assert battery_charge(CHARGE, 19, {}, at(20), lows, 600) == (at(23, 20), 80)
    assert battery_charge(CHARGE, 90, {}, at(20), lows, 600) is None
    assert battery_charge(CHARGE, 19, {}, at(23, 30), lows, 600) is None


def test_time_until_the_battery_is_empty():
    assert battery_empty(20, -950, 10) == 120
    assert battery_empty(20, 400, 10) is None
    assert battery_empty(20, -950, 0) is None
    assert battery_empty(0, -950, 10) is None


def test_nothing_is_promised_for_an_appliance_switched_by_hand(module):  # noqa: F811
    house = House(module)
    house.entry.options["control_outlets"] = True
    house.controller.config["control_outlets"] = True

    def pump(**settings):
        return types.SimpleNamespace(entity="switch.pump", enabled=True, priority=1, on=False,
                                     automation={"mode": "rules", "sentences": PUMP, **settings})

    assert [item["kind"] for item in house.controller._agenda([pump()], None)] == ["appliance_on"]
    assert house.controller._agenda([pump(override="off")], None) == []
    assert house.controller._agenda([pump(override="on")], None) == []
