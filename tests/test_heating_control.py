"""HEM's heating thermostat against a simulated house, boiler and radiators."""

import pytest

from hem.heating_control import ahead, Advice, Cycling, Pulse, Regulation, Room, curve, implied_design, share

SETTINGS = {"design": 50, "max_flow": 65}


class House:
    """A house that loses heat, water in the radiators and a boiler that cannot burn below its lowest power."""

    def __init__(self, outside, room=20.0, lowest=3500, loss=160, design=48, emitter="radiator", settings=SETTINGS):
        self.outside, self.room, self.water, self.now = outside, room, 25.0, 0
        self.lowest, self.loss, self.emitter, self.settings = lowest, loss, emitter, settings
        # Radiators that just heat this house at -12 °C with the design water.
        self.size = loss * 32 / (design - 20) ** 1.3
        self.burning, self.starts, self.target = False, 0, 21
        self.regulation = Regulation()
        self.locked = 0
        self.rooms = []
        self.last = {}

    def boiler(self, setpoint, seconds):
        if self.burning and (setpoint == 0 or self.water > setpoint + 5):
            self.burning, self.locked = False, self.now + 120
        elif not self.burning and setpoint > 0 and self.water < setpoint - 4 and self.now >= self.locked:
            self.burning = True
            self.starts += 1
        power = min(20000, max(self.lowest, (setpoint - self.water) * 1500)) if self.burning else 0
        given = self.size * max(0, self.water - self.room) ** 1.3
        self.water += (power - given) * seconds / 200000
        self.room += (given - self.loss * (self.room - self.outside)) * seconds / 1.2e7

    def run(self, hours, read=lambda room: round(room, 1)):
        self.starts, self.rooms = 0, []
        for _ in range(int(hours * 120)):
            self.last = self.regulation.step(self.now, self.settings, "gas", self.emitter, {"main": (read(self.room), self.target)},
                                             self.outside, self.water, self.burning, False)
            for _ in range(6):
                self.boiler(self.last["setpoint"], 5)
                self.now += 5
            self.rooms.append(self.room)


def test_curve_follows_the_weather():
    assert curve(50, 20, -12, "radiator") == pytest.approx(50)
    assert curve(50, 20, 20, "radiator") == 20 and curve(50, 20, 30, "radiator") == 20
    assert 20 < curve(50, 20, 10, "radiator") < curve(50, 20, 0, "radiator") < 50
    assert implied_design(curve(47, 21, -3, "floor"), 21, -3, "floor") == pytest.approx(47)
    assert implied_design(30, 21, 17, "floor") is None


@pytest.mark.parametrize("outside", [-12, -5, 0])
def test_the_room_is_brought_to_the_target_and_held(outside):
    house = House(outside, room=19)
    house.run(12)
    assert max(house.rooms) < 21.6
    house.run(24)
    assert 20.7 < min(house.rooms) and max(house.rooms) < 21.3


@pytest.mark.parametrize("outside", [4, 9, 13])
def test_low_demand_runs_in_planned_cycles(outside):
    house = House(outside)
    house.run(12)
    house.run(24)
    assert house.starts <= 24 * 2 + 1
    assert 20.6 < min(house.rooms) and max(house.rooms) < 21.4


def test_a_boiler_that_can_burn_low_is_not_cycled():
    house = House(-5, lowest=1000)
    house.run(24)
    assert not house.last["cycling"] and house.starts <= 3


@pytest.mark.parametrize("design", [40, 60])
def test_a_wrong_curve_is_corrected(design):
    house = House(-5, settings={"design": design, "max_flow": 65})
    house.run(24)
    house.run(24)
    assert 20.7 < min(house.rooms) and max(house.rooms) < 21.3


def test_a_night_setback_turns_the_heating_off_and_the_morning_does_not_overshoot():
    house = House(0)
    house.run(24)
    house.target = 18
    house.run(1)
    assert house.last["setpoint"] == 0 and house.last["state"] == "idle"
    house.run(7)
    house.target = 21
    house.run(12)
    assert max(house.rooms) < 21.6 and house.rooms[-1] > 20.7


def test_over_the_target_nothing_is_heated_until_the_room_is_back_at_it():
    regulation = Regulation()

    def look(now, *temperatures, outside=0):
        rooms = {index: (value, 20) for index, value in enumerate(temperatures)}
        return regulation.step(now, SETTINGS, "gas", "radiator", rooms, outside, 30, False, False)

    assert look(0, 20.2)["state"] == "heating"
    stopped = look(30, 20.3)
    assert stopped["state"] == "idle" and stopped["setpoint"] == 0 and stopped["warm"]
    assert look(60, 20.1, outside=-12)["state"] == "idle"
    # Back at the target it still waits out the half hour, so the burner is not started again at once.
    assert look(90, 20.0)["state"] == "idle"
    assert look(1800, 20.0)["state"] == "idle"
    assert look(1830, 20.0)["state"] == "heating"
    # A room clearly colder than asked for does not wait.
    assert look(1860, 20.3)["state"] == "idle"
    assert look(1890, 19.7)["state"] == "heating"
    # One room at its target is enough to go on, and so is a room that says nothing.
    assert look(1920, 20.0, 21.0)["state"] == "heating"
    assert look(1950, None, 21.0)["state"] == "heating"
    assert look(1980, 20.5, 21.0)["state"] == "idle"


def test_without_the_room_the_curve_heats():
    room = Room(3)
    answer = room.update(0, None, 21, 0, SETTINGS, "radiator")
    assert answer["request"] == pytest.approx(curve(50, 21, 0, "radiator") + 3)


def test_a_new_curve_does_not_move_the_water():
    room = Room(6)
    before = room.update(0, 21, 21, -5, {"design": 45, "max_flow": 65}, "radiator")["request"]
    after = room.update(30, 21, 21, -5, {"design": 50, "max_flow": 65}, "radiator")["request"]
    assert after == pytest.approx(before, abs=.3)


def test_the_neediest_room_decides():
    result = Regulation().step(0, SETTINGS, "gas", "radiator", {"main": (22, 21), "attic": (18, 20)}, 0, 30, False, False)
    assert result["lead"] == "attic" and result["state"] == "heating"


def test_a_window_stops_the_heating_but_not_the_frost_protection():
    regulation = Regulation()
    step = lambda now, room: regulation.step(now, SETTINGS, "gas", "radiator", {"main": (room, 21)}, -5, 30, False, False, allowed=False)
    assert step(0, 19)["setpoint"] == 0
    assert step(30, 5.5)["state"] == "frost" and step(60, 6.5)["setpoint"] == 32
    assert step(90, 7.1)["setpoint"] == 0


def test_water_is_never_asked_over_the_limit():
    for supply in (30, 48, 60):
        result = Regulation().step(0, {"design": 45, "max_flow": 40}, "gas", "floor", {"main": (10, 22)}, -20, supply, False, False)
        assert 0 < result["setpoint"] <= 40


def test_a_source_that_overheats_a_floor_is_stopped():
    regulation = Regulation()
    settings = {"design": 38, "max_flow": 40}
    states = [regulation.step(now, settings, "gas", "floor", {"main": (19, 21)}, -5, 55, True, False)["state"] for now in range(0, 300, 30)]
    assert states[0] == "heating" and states[-1] == "too_hot"


def test_hot_water_does_not_start_the_cycling():
    cycling = Cycling()
    for now in range(0, 1200, 30):
        assert cycling.update(now, 35, 21, 70, True, True, 65, "gas") == 35
    for now in range(1200, 1470, 30):
        cycling.update(now, 35, 21, 60, True, False, 65, "gas")
    assert not cycling.active


def test_a_heat_pump_gets_long_runs():
    cycling = Cycling(True, 40)
    _duty, run, pause = cycling.times(27, 21, "pump")
    assert run >= 900 and pause >= 900 and run + pause >= 2700


def test_advice_needs_evenings_that_agree():
    advice = Advice()
    def evening(day, design):
        start = day * 86400
        for now in range(start, start + 7200, 30):
            advice.add(now, f"2026-01-{day:02}", True, True, curve(design, 21, -2, "radiator"), 21, -2, "radiator")
    for day in range(1, 5):
        evening(day, 44)
    assert advice.result(50)["suggested"] is None
    evening(5, 44)
    assert advice.result(50)["suggested"] == 45 and advice.result(44)["suggested"] == 44
    again = Advice(advice.days)
    assert again.result(46)["suggested"] == 44
    for day in range(6, 11):
        evening(day, 56)
    assert again.result(50)["suggested"] == 45 and advice.result(50)["suggested"] == 50


def test_what_was_learned_survives_a_restart():
    house = House(-5, settings={"design": 42, "max_flow": 65})
    house.run(24)
    house.regulation = Regulation(house.regulation.snapshot())
    house.run(12)
    assert 20.7 < min(house.rooms) and max(house.rooms) < 21.3


@pytest.mark.parametrize(("duty", "expected"), [(0, 0), (.02, 0), (.3, .3), (.5, .5), (.98, 1), (1, 1)])
def test_the_output_is_on_for_its_share_of_time(duty, expected):
    pulse, states = Pulse(), []
    for now in range(0, 9000, 30):
        states.append(pulse.update(now, duty, 900))
    assert sum(states) / len(states) == pytest.approx(expected, abs=.04)
    # Never more than once per cycle.
    assert sum(new and not old for old, new in zip(states, states[1:])) <= 10
    assert pulse.update(9000, 0, 900) is False


def test_the_share_of_heat_follows_the_water():
    assert share(None, 21, 60, "floor") == share(20, 21, 60, "floor") == 0 and share(60, 21, 60, "radiator") == share(70, 21, 60, "both") == 1
    assert .3 < share(40, 21, 60, "radiator") < .5


def test_the_weather_ahead_moves_the_outdoor_temperature():
    assert ahead(5, [5] * 8, "radiator") == {"outside": 5, "trend": 0} and ahead(5, [], "floor")["outside"] == 5
    assert ahead(5, [30] * 8, "both")["outside"] == 9
    # The floor sees a cold front that radiators do not have to mind yet.
    front = [5] * 3 + [-5] * 3
    assert ahead(5, front, "radiator")["trend"] == 0 and ahead(5, front, "floor")["trend"] == -2.5


def test_long_runs_light_the_boiler_far_less_often():
    short = House(5, lowest=3500)
    short.run(24)
    long = House(5, lowest=3500, settings=SETTINGS | {"min_run": 30, "overshoot": 1.0})
    long.run(24)
    assert long.starts < short.starts
    assert max(long.rooms) < 22.6 and min(long.rooms[len(long.rooms) // 2:]) > 20.3
    print(short.starts, long.starts, min(long.rooms), max(long.rooms))


def test_a_long_run_goes_on_to_the_overshoot_and_then_rests():
    regulation = Regulation()
    settings = SETTINGS | {"min_run": 30, "overshoot": 1.0}

    def step(now, room, burning):
        return regulation.step(now, settings, "gas", "radiator", {"main": (room, 21)}, -5, 35.0, burning, False)

    assert step(0, 20.5, False)["setpoint"] >= 45
    assert step(600, 21.7, True)["setpoint"] >= 34
    assert step(1200, 22.0, True)["setpoint"] == 0
    assert step(1800, 20.9, False)["setpoint"] == 0
    assert step(4000, 20.9, False)["setpoint"] > 0


def test_after_the_overshoot_it_waits_until_the_room_falls_under_the_target():
    regulation = Regulation()
    settings = SETTINGS | {"min_run": 30, "overshoot": .3, "undershoot": .2}

    def step(now, room):
        return regulation.step(now, settings, "gas", "radiator", {"main": (room, 21)}, -5, 35.0, False, False)["setpoint"]

    assert step(0, 20.5) > 0
    assert step(600, 21.3) == 0
    # Back at the target, and long after the shortest rest, it still stands.
    assert step(8000, 21.0) == 0
    assert step(9000, 20.9) == 0
    assert step(10000, 20.8) > 0
