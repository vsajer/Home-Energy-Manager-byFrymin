"""The charge limit of the car and HEM's target are one value, carried both ways."""

import asyncio

from test_preheat import House, module  # noqa: F401  (the fixture is used by name)


def house_with_limit(loaded, car):
    house = House(loaded)
    house.set("number.car_limit", str(car))
    house.run(10)
    return house


def target(house):
    return house.controller.target_soc()


def press(house, value):
    asyncio.run(house.controller.async_set_target_soc(value))
    house.run(10)


def test_the_limit_set_in_the_car_reaches_hem(module):  # noqa: F811
    house = house_with_limit(module, 90)
    assert target(house) == 90
    house.set("number.car_limit", "60")
    house.run(10)
    assert target(house) == 60 and house.entry.options["vehicle_target_soc"] == 60
    assert house.writes == []


def test_a_target_set_in_hem_reaches_the_car_in_its_steps(module):  # noqa: F811
    house = house_with_limit(module, 70)
    press(house, 75)
    assert house.writes == [80] and target(house) == 80
    press(house, 75)
    assert house.writes == [80, 70] and target(house) == 70
    press(house, 20)
    assert house.writes[-1] == 50 and target(house) == 50


def test_a_car_that_never_takes_the_value_keeps_its_own(module):  # noqa: F811
    house = house_with_limit(module, 70)
    house.car_takes = False
    press(house, 80)
    # The cloud may be slow, so HEM waits before it gives up.
    house.run(300)
    assert house.writes == [80] and target(house) == 80
    house.run(900)
    assert target(house) == 70 and house.writes == [80]


def test_a_value_entered_while_the_car_is_silent_is_sent_later(module):  # noqa: F811
    house = house_with_limit(module, 70)
    house.set("number.car_limit", "unavailable")
    press(house, 90)
    assert house.writes == [] and target(house) == 90
    house.set("number.car_limit", "70")
    house.run(10)
    assert house.writes == [90] and target(house) == 90
