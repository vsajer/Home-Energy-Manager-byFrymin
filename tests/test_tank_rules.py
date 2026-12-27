"""One tank with two sources: the plan itself and what really reaches the boiler."""

import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from hem.device_rules import DeviceDecision, fixed_decision, tank_decision
from hem.heating import clean, clean_tank, tank_plan
from test_heating_monitor import ENTITIES, house  # noqa: F401

MONDAY = datetime(2026, 12, 28, 12, 0, tzinfo=timezone.utc)
MORNING = {"enabled": True, "rows": [{"days": [0], "from": "05:00", "to": "07:00", "target": 55}]}


def plan(water, *, low=False, tank=None, now=MONDAY, **changes):
    facts = {"boiler": True, "coil": True, "heat_price": 2, "coil_price": 4, "sun": False, "night": False, "hand": None, **changes}
    return tank_plan(clean_tank(tank), now, water, low, **facts)


def test_the_boiler_holds_the_target_and_outside_its_hours_the_minimum():
    assert plan(48)["boiler"] == 52
    assert plan(48, tank={"program": MORNING})["boiler"] == 40
    early = plan(48, tank={"program": MORNING}, now=MONDAY.replace(hour=6))
    assert (early["boiler"], early["next"]) == (55, 40)


def test_sun_waits_but_never_below_the_minimum():
    assert (plan(48, sun=True)["state"], plan(48, sun=True)["boiler"]) == ("sun", 40)
    assert (plan(39, sun=True)["state"], plan(39, sun=True)["boiler"]) == ("low", 52)
    assert plan(43, low=True, sun=True)["state"] == "low" and plan(45, low=True, sun=True)["state"] == "sun"


def test_the_cheaper_source_that_works_saves_the_minimum():
    assert plan(39)["coil"] is None
    cheap = plan(39, coil_price=1)
    assert (cheap["coil"], cheap["boiler"]) == (45, 35)
    assert plan(39, coil_price=1, coil=False)["coil"] is None
    assert plan(39, boiler=False)["coil"] == 45
    assert plan(39, heat_price=None, coil_price=1)["coil"] is None


def test_hand_wins():
    assert plan(39, hand={"source": "coil", "goal": 55})["coil"] == 55
    assert plan(50, sun=True, hand={"source": "boiler", "goal": 55})["boiler"] == 55


def test_settings_are_checked():
    with pytest.raises(ValueError):
        clean_tank({"minimum": 50, "target": 52})
    with pytest.raises(ValueError):
        clean_tank({"program": {"rows": [{**MORNING["rows"][0], "target": 65}]}})
    assert clean({"water": "flow", "tank": {"enabled": True}})["tank"]["enabled"] is False


def test_the_coil_gets_its_temperature():
    rules = {"goal": None, "target": 52, "solar": 60, "hand": False}
    off, solar, both = (fixed_decision(*case) for case in (("off", True, True, True), (None, True, False, True), (None, True, True, True)))
    assert tank_decision(solar, None, True) is solar
    assert tank_decision(None, rules, True) == DeviceDecision(False)
    assert tank_decision(solar, rules, True).target == 60
    assert (tank_decision(both, rules, True).target, tank_decision(both, rules, False).target) == (52, 60)
    # ON takes from the grid as well, so it stops at the usual temperature.
    assert tank_decision(fixed_decision("on", True, True, False), rules, False).target == 52
    low = {**rules, "goal": 45}
    assert (tank_decision(solar, low, False).target, tank_decision(solar, low, False).forced) == (45, "on")
    assert tank_decision(off, low, True).run is False and tank_decision(off, {**low, "hand": True}, True).run is True


@pytest.fixture
def tank(house):  # noqa: F811
    house.coil = {"ready": True, "heating": False, "temperature": 50, "solar": False, "night": False, "chosen": "", "forecast": None}
    house.controller.coil_facts = lambda: house.coil
    house.controller.entities = {"boiler": "climate.coil"}
    house.asked = 0

    def request():
        house.asked += 1
    house.controller._request = request
    house.module.dt_util.as_local = lambda value: value
    house.module.dt_util.parse_datetime = lambda value: None if value == "None" else datetime.fromisoformat(value)
    house.settings = {**house.settings, "tank": {"enabled": True}, "entities": {**ENTITIES, "water_set": "number.water"}}
    house.set("number.water", "53")
    house.start()
    house.water = lambda: [value for value in house.sent]
    return house


def test_the_boiler_is_written_only_on_a_change_and_gets_its_value_back(tank):
    tank.run(3600)
    assert tank.sent == [52]
    asyncio.run(tank.monitor.release())
    assert tank.sent == [52, 53.0] and "original" not in tank.monitor.memory["tank"]


def test_the_first_value_survives_a_crash(tank):
    memory = tank.monitor.memory
    tank.start(memory)
    tank.settings = {**tank.settings, "tank": {"enabled": False}}
    tank.start(memory)
    assert tank.sent == [53.0]


def test_a_boiler_that_refuses_is_not_written_for_ever(tank):
    tank.set("number.water", "53")
    tank.refuse = True
    tank.settings = {**tank.settings, "tank": {"enabled": True, "target": 50}}
    tank.start()
    tank.run(7200)
    assert len(tank.sent) == 3
    assert any("nenechal" in text for text in tank.published["warnings"])


def test_the_boiler_waits_for_a_sunny_day_only_till_the_afternoon(tank):
    tank.coil.update(solar=True, forecast=20)
    tank.states["sun.sun"] = SimpleNamespace(state="above_horizon", attributes={"next_setting": (tank.now + timedelta(hours=8)).isoformat()})
    tank.run()
    assert tank.published["tank"]["state"] == "sun" and tank.sent[-1] == 40
    tank.run(6 * 3600)
    assert tank.published["tank"]["state"] == "target" and tank.sent[-1] == 52
    tank.coil.update(forecast=5)
    tank.start()
    assert tank.published["tank"]["state"] == "target"


def test_a_press_heats_once_and_ends_by_itself(tank):
    asyncio.run(tank.monitor.tank.async_heat("coil"))
    assert tank.monitor.tank.coil()["goal"] == 55 and tank.asked == 1
    tank.coil["temperature"] = 55
    tank.run()
    assert tank.monitor.tank.coil()["goal"] is None and tank.published["tank"]["hand"] is None
    tank.set("sensor.water", "59")
    tank.run()
    with pytest.raises(ValueError):
        asyncio.run(tank.monitor.tank.async_heat("boiler"))
    tank.coil["ready"] = False
    tank.run()
    with pytest.raises(ValueError):
        asyncio.run(tank.monitor.tank.async_heat("coil"))


def test_switching_off_ends_the_coil_too(tank):
    asyncio.run(tank.monitor.tank.async_heat("coil"))
    tank.monitor.entry.options["heating"] = {**tank.settings, "tank": {"enabled": False}}
    tank.monitor.apply()
    assert tank.monitor.tank.coil() is not None and tank.monitor.tank.coil()["goal"] is None
    tank.run(180)
    assert tank.monitor.tank.coil() is None


def test_water_switched_off_in_the_boiler_leaves_the_coil_alone(tank):
    tank.monitor.memory["tank"]["coil"] = 20
    asyncio.run(tank.monitor.tank.async_heat("coil"))
    tank.monitor.entities["water_enabled"] = "switch.dhw"
    tank.settings = {**tank.settings, "entities": {**tank.settings["entities"], "water_enabled": "switch.dhw"}}
    tank.set("switch.dhw", "off")
    tank.monitor.entry.options["heating"] = tank.settings
    tank.monitor.apply()
    tank.run(1800)
    assert tank.sent[-1] == 53.0 and tank.sent.count(53.0) == 1
    assert tank.monitor.tank.coil()["goal"] == 55 and tank.monitor.memory["tank"]["coil"] == 20


def test_no_water_temperature_gives_the_boiler_back(tank):
    tank.coil["temperature"] = None
    tank.set("sensor.water", "unavailable")
    tank.run(300)
    assert tank.sent == [52]
    tank.run(400)
    assert tank.sent == [52, 53.0] and tank.published["tank"]["state"] == "blocked"


def test_water_the_sun_has_not_warmed_is_heated_late():
    late = plan(45, late=True, tank={"program": MORNING})
    assert (late["state"], late["boiler"], late["coil"]) == ("late", 52, None)
    assert plan(45, late=True, sun=True)["state"] == "late" and plan(39, late=True)["state"] == "low"
    assert (plan(45, late=True, boiler=False)["coil"], plan(45, late=True, coil_price=1)["coil"]) == (52, 52)
    with pytest.raises(ValueError):
        clean_tank({"late_at": "25:00"})


def test_the_late_heating_comes_once_a_day(tank):
    tank.settings = {**tank.settings, "tank": {"enabled": True, "late": True, "late_at": "17:00", "program": MORNING}}
    tank.set("sensor.water", "45")
    tank.start()
    tank.now = tank.now.replace(hour=16, minute=50)
    tank.run()
    assert tank.published["tank"]["state"] == "idle"
    tank.now = tank.now.replace(hour=17, minute=1)
    tank.set("sensor.water", "45")
    tank.run()
    assert tank.published["tank"]["state"] == "late" and tank.sent[-1] == 52
    tank.set("sensor.water", "52")
    tank.run()
    tank.set("sensor.water", "45")
    tank.run()
    assert tank.published["tank"]["state"] == "idle"


def test_a_tank_of_its_own_is_heated_by_the_coil_only(tank):
    # The hours are for the boiler, so they mean nothing here.
    tank.settings = {**tank.settings, "source": "none", "tank": {"enabled": True, "program": MORNING}}
    tank.coil["temperature"] = 38
    tank.start()
    published = tank.published["tank"]
    assert (published["state"], published["ready"]["boiler"], tank.monitor.tank.coil()["goal"]) == ("low", False, 45)
    assert published["next"] is None and published["until"] is None
    assert tank.sent == [] and tank.published["state"] == "idle" and "Kotel" not in published["text"]
    tank.run(3600)
    assert not any("neposílá" in text for text in tank.published["warnings"])


def test_a_tank_of_its_own_says_what_the_chosen_button_does(tank):
    tank.settings = {**tank.settings, "source": "none", "tank": {"enabled": True, "target": 53}}
    tank.start()
    for chosen, words in (("ON", "na 53 °C, i ze sítě"), ("SOLAR", "SOLAR: "), ("SOLAR + NT", "SOLAR a NT: "), ("", "Není zvolené")):
        tank.coil["chosen"] = chosen
        tank.run()
        assert words in tank.published["tank"]["text"]


def test_the_boiler_switched_off_for_the_water_stays_a_reserve(tank):
    tank.settings = {**tank.settings, "tank": {"enabled": True, "main": False}}
    tank.set("sensor.water", "45")
    tank.start()
    published = tank.published["tank"]
    assert tank.sent == [35] and published["main"] is False and "pod 35 °C" in published["text"]
    # Short of warm water, the coil helps although the gas is cheaper.
    tank.set("sensor.water", "38")
    tank.run()
    assert tank.monitor.tank.coil()["goal"] == 45 and tank.sent == [35]
    tank.settings = {**tank.settings, "tank": {"enabled": True, "main": True}}
    tank.monitor.settings = {**tank.monitor.settings, "tank": clean_tank({"enabled": True, "main": True})}
    tank.run(700)
    assert tank.sent[-1] == 52 and tank.monitor.tank.coil()["goal"] is None
