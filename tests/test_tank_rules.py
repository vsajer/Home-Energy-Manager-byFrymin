"""The boiler of a shared tank: what really reaches it when the rules of the water change."""

import asyncio

import pytest
from hem.water_rules import WaterPlan
from test_heating_monitor import ENTITIES, house  # noqa: F401


@pytest.fixture
def tank(house):  # noqa: F811
    house.coil = {"heating": False, "temperature": 50}
    house.controller.coil_facts = lambda: house.coil
    house.controller.entities = {"boiler": "climate.coil"}
    house.controller.water = WaterPlan(main_index=0, main_target=52)
    house.controller.main_lit = lambda: True
    house.settings = {**house.settings, "tank": {"enabled": True}, "entities": {**ENTITIES, "water_set": "number.water"}}
    house.set("number.water", "53")
    house.start()
    house.run(150)
    return house


def says(tank, seconds=30, **rule):
    tank.controller.water = WaterPlan(**rule)
    tank.run(seconds)
    return tank.published["tank"]["state"]


def test_the_boiler_is_written_only_on_a_change_and_gets_its_value_back(tank):
    tank.run(3600)
    assert tank.sent == [52]
    asyncio.run(tank.monitor.release())
    assert tank.sent == [52, 53.0] and "original" not in tank.monitor.memory["tank"]


def test_nothing_is_lowered_right_after_a_start_nor_before_the_rules_are_read(tank):
    tank.set("number.water", "53")
    tank.controller.water = None
    tank.start()
    tank.run(300)
    assert tank.sent == [] and tank.published["tank"]["state"] == "blocked"
    says(tank, 60)
    assert tank.sent == []
    says(tank, 120)
    assert tank.sent == [40]


def test_without_a_rule_the_boiler_keeps_the_least(tank):
    assert says(tank) == "idle" and tank.sent == [52, 40]
    assert "40 °C" in tank.published["tank"]["text"]
    # A rule without a temperature keeps the one the boiler had by itself.
    assert says(tank, main_index=2) == "target" and tank.sent[-1] == 53
    assert "Pravidlo 3" in tank.published["tank"]["text"]


def test_the_boiler_waits_only_for_a_coil_that_stands_above_it(tank):
    tank.coil["heating"] = True
    assert says(tank, main_index=1, main_target=52, coil_index=0) == "sun" and tank.sent[-1] == 40
    tank.coil["heating"] = False
    tank.run(600)
    assert tank.published["tank"]["state"] == "sun"
    tank.run(600)
    assert tank.published["tank"]["state"] == "target" and tank.sent[-1] == 52
    tank.coil["heating"] = True
    assert says(tank, main_index=0, main_target=52, coil_index=1) == "target"


def test_a_press_heats_once_and_ends_by_itself(tank):
    tank.set("sensor.water", "50")
    tank.run()
    asyncio.run(tank.monitor.tank.async_heat(True))
    assert tank.published["tank"]["hand"] == {"goal": 55} and tank.sent[-1] == 55
    tank.set("sensor.water", "54")
    tank.run()
    assert tank.published["tank"]["hand"] is None and tank.sent[-1] == 52
    tank.set("sensor.water", "59")
    tank.run()
    with pytest.raises(ValueError):
        asyncio.run(tank.monitor.tank.async_heat(True))


def test_the_coil_keeps_its_rules_when_the_boiler_has_none(tank):
    tank.monitor.memory["tank"]["coil"] = 20
    tank.monitor.entry.options["heating"] = {**tank.settings, "tank": {"enabled": False}}
    tank.monitor.apply()
    tank.run(600)
    assert tank.sent == [52, 53.0] and tank.monitor.memory["tank"]["coil"] == 20
    assert tank.monitor.tank.own_coil() == 20 and tank.monitor.tank.own_coil() is None


def test_water_switched_off_in_the_boiler_gives_its_value_back(tank):
    tank.monitor.entities["water_enabled"] = "switch.dhw"
    tank.settings = {**tank.settings, "entities": {**tank.settings["entities"], "water_enabled": "switch.dhw"}}
    tank.set("switch.dhw", "off")
    tank.monitor.entry.options["heating"] = tank.settings
    tank.monitor.apply()
    tank.run(1800)
    assert tank.sent[-1] == 53.0 and tank.sent.count(53.0) == 1


def test_the_first_value_survives_a_crash(tank):
    memory = tank.monitor.memory
    tank.start(memory)
    tank.settings = {**tank.settings, "tank": {"enabled": False}}
    tank.start(memory)
    assert tank.sent == [53.0]


def test_a_boiler_that_refuses_is_not_written_for_ever(tank):
    tank.set("number.water", "53")
    tank.refuse = True
    tank.settings = {**tank.settings, "tank": {"enabled": True}}
    tank.start()
    tank.run(7200)
    assert len(tank.sent) == 3
    assert any("nenechal" in text for text in tank.published["warnings"])


def test_no_water_temperature_gives_the_boiler_back(tank):
    tank.coil["temperature"] = None
    tank.set("sensor.water", "unavailable")
    tank.run(300)
    assert tank.sent == [52]
    tank.run(400)
    assert tank.sent == [52, 53.0] and tank.published["tank"]["state"] == "blocked"
