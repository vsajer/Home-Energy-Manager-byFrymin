"""The heads on the radiators: what each kind is told, when, and what is left behind."""

from datetime import timedelta
from types import SimpleNamespace

import pytest

from hem.heating import clean
from hem.programs import record
from test_heating_monitor import finish, house, regulated  # noqa: F401  (house is a fixture)

ROOM = {"id": "m", "name": "Kitchen", "temperature": "sensor.mum", "window": "binary_sensor.mum_window", "target": 23}
VALVE = {**ROOM, "output": "valve", "heads": ["climate.kitchen"]}
RELAY = {**ROOM, "output": "switch", "heads": ["switch.drive"]}


@pytest.fixture
def flat(house):  # noqa: F811
    return Flat(house)


class Flat:
    def __init__(self, house):  # noqa: F811
        self.house, self.calls = house, []

    def start(self, zone, **control):
        house = self.house  # noqa: F811
        house.set("sensor.mum", "22")
        house.set("binary_sensor.mum_window", "off")
        self.valve(current=25, temperature=20, state="auto")
        house.states["switch.drive"] = SimpleNamespace(state="off", attributes={})

        def head(service, data):
            self.calls.append((data["entity_id"], service, data.get("temperature")))
            entity = house.states[data["entity_id"]]
            if service == "set_temperature":
                entity.attributes["temperature"] = data["temperature"]
            elif service == "set_hvac_mode":
                entity.state = data["hvac_mode"]
            else:
                entity.state = "on" if service == "turn_on" else "off"
        house.head = head
        regulated(house, zones=[zone], **control)
        house.run(60)
        return self

    def valve(self, current=25, temperature=20, state="heat"):
        self.house.states["climate.kitchen"] = SimpleNamespace(state=state, attributes={
            "current_temperature": current, "temperature": temperature, "hvac_modes": ["off", "heat", "auto"],
            "min_temp": 5, "max_temp": 30, "target_temp_step": .5})

    def room(self, value, seconds=30):
        self.house.set("sensor.mum", str(value))
        self.house.run(seconds)

    @property
    def shown(self):
        return self.house.published["rooms"][0]["heating"]


def test_a_valve_goes_to_manual_and_its_setpoint_follows_its_own_thermometer(flat):
    flat.start(VALVE)
    # The room lacks 1 °C, so the valve has to want 2 °C more than it measures by the hot radiator.
    assert flat.calls == [("climate.kitchen", "set_hvac_mode", None), ("climate.kitchen", "set_temperature", 27)]
    assert flat.shown["sent"] == {"climate.kitchen": 27}
    flat.calls.clear()
    flat.house.states["climate.kitchen"].attributes["current_temperature"] = 26
    flat.house.run(200)
    assert flat.calls == []  # the batteries are spared
    flat.house.run(120)
    assert flat.calls == [("climate.kitchen", "set_temperature", 28)]
    flat.room(24, 330)
    assert flat.calls[-1][2] < 26 and flat.shown["text"].startswith("Je teplo")


def test_an_open_window_brings_the_valve_down_and_frost_opens_it(flat):
    flat.start(VALVE)
    flat.house.set("binary_sensor.mum_window", "on")
    flat.house.run(120)
    assert flat.calls[-1] == ("climate.kitchen", "set_temperature", 16)
    flat.room(5, 60)
    assert flat.calls[-1][2] > 20


def test_a_window_may_leave_the_heads_alone(flat):
    flat.start({**VALVE, "window_heads": False, "drives": True})
    flat.house.set("binary_sensor.mum_window", "on")
    flat.house.run(400)
    assert flat.calls[-1][2] == 27 and flat.shown["text"] == "Přitápí."


def test_the_order_tells_what_it_is_made_of(flat):
    flat.start({**VALVE, "drives": True})
    flat.room(22.5, 3600)
    terms = flat.shown["terms"]
    assert terms["room"] > 0 and terms["learned"] > 0
    assert abs(flat.calls[-1][2] - (flat.house.states["climate.kitchen"].attributes["current_temperature"] + terms["room"] + terms["learned"])) <= .5


def test_something_else_moving_the_valve_is_told(flat):
    flat.start(VALVE)
    for _ in range(40):
        flat.house.states["climate.kitchen"].attributes["temperature"] = 18
        flat.house.run(30)
    assert sum(call[1] == "set_temperature" for call in flat.calls) <= 6
    assert any("přestavuje i něco jiného" in text for text in flat.house.published["warnings"])
    flat.house.run(330)
    flat.house.run(330)
    assert not any("přestavuje" in text for text in flat.house.published["warnings"])


def test_a_relay_switches_with_a_gap_and_goes_off_with_the_heating(flat):
    flat.start(RELAY)
    assert flat.calls == [("switch.drive", "turn_on", None)] and flat.shown["active"]
    flat.room(23)
    assert flat.shown["active"]
    flat.room(23.1)
    assert flat.calls[-1][1] == "turn_off"
    flat.room(22.9)
    assert not flat.shown["active"]
    flat.room(22.7)
    assert flat.shown["active"]
    flat.house.monitor.thermostat.entry.options["heating_thermostat"] = {"on": False}
    flat.house.run(600)
    assert flat.shown["active"]
    flat.house.run(400)
    assert flat.calls[-1][1] == "turn_off" and flat.shown["text"].startswith("Kotel netopí")


def test_pulses_follow_the_missing_heat(flat):
    flat.start({**RELAY, "output": "pwm", "period": 20})
    flat.room(22.5, 1200)
    on = 0
    for _ in range(80):
        flat.house.run(30)
        on += flat.house.states["switch.drive"].state == "on"
    assert .45 <= on / 80 <= .75
    flat.room(24, 60)
    assert flat.house.states["switch.drive"].state == "off"


def test_a_lost_thermometer_leaves_the_valve_to_itself(flat):
    flat.start(VALVE)
    flat.house.set("sensor.mum", "unavailable")
    flat.house.run(1000)
    assert flat.calls[-1][2] == 23 and any("chybí teplota TH zóny" in text for text in flat.house.published["warnings"])


def test_a_released_head_is_not_left_with_an_odd_order(flat):
    flat.start(VALVE)
    flat.house.controller.active = False
    flat.house.run()
    assert flat.calls[-1] == ("climate.kitchen", "set_temperature", 23)
    count = len(flat.calls)
    flat.house.run(600)
    assert len(flat.calls) == count
    flat.house.controller.active = True
    flat.house.run()
    finish(flat.house.monitor.thermostat.close())
    assert flat.calls[-1] == ("climate.kitchen", "set_temperature", 23)


def test_the_room_has_its_own_target_for_the_boiler(flat):
    flat.start({**VALVE, "drives": True}, home=19)
    flat.house.set("sensor.room", "25")
    flat.house.run(120)
    control = flat.house.published["control"]
    # It is warm at home, yet the boiler heats for the one room, which is not in the average.
    assert control["room"] == 25 and control["state"] == "heating" and control["lead"] == "Kitchen"
    flat.house.set("binary_sensor.mum_window", "on")
    flat.house.run(120)
    assert flat.house.published["control"]["state"] == "idle"


def test_the_program_a_change_by_hand_and_a_newer_setting(flat):
    everyday = {"days": list(range(7)), "from": "05:00", "to": "06:30", "target": 22}
    flat.start({**VALVE, "program": {"rows": [everyday]}}, preheat=False)
    heads = flat.house.monitor.thermostat.heads
    assert flat.shown["target"] == 22
    heads.set("m", target=25)
    flat.house.run()
    assert flat.shown["target"] == 25
    flat.house.run(1900)
    assert flat.shown["target"] == 23  # the program has moved on
    heads.set("m", target=20)
    flat.house.monitor.settings["control"]["zones"][0]["program"]["rows"] = [record("00:00", 24)]
    flat.house.run()
    assert flat.shown["target"] == 24
    heads.set("m", on=False)
    flat.house.run()
    assert flat.shown["on"] is False and flat.calls[-1][2] == 5
    kept = heads.snapshot()
    heads.load(kept)
    assert heads.hand["m"]["on"] is False


def test_home_gives_the_word_back_to_the_program(flat):
    everyday = {"days": list(range(7)), "from": "05:00", "to": "20:00", "target": 22}
    flat.start({**VALVE, "program": {"rows": [everyday]}}, preheat=False)
    heads = flat.house.monitor.thermostat.heads

    def after(**change):
        heads.set("m", **change)
        flat.house.run()
        return flat.shown["mode"], flat.shown["target"]
    assert flat.shown["mode"] == "home"
    assert after(target=25) == ("hand", 25)
    assert after(on=False)[0] == "off"
    assert after(home=True) == ("home", 22)
    # With one record on the axis home is that temperature.
    flat.house.monitor.settings["control"]["zones"][0]["program"]["rows"] = [record("00:00", 23)]
    flat.house.run()
    assert (flat.shown["mode"], flat.shown["target"]) == ("home", 23)
    assert after(target=20) == ("hand", 20) and after(home=True) == ("home", 23)


def test_the_house_away_lowers_the_rooms(flat):
    flat.start(VALVE, away_offset=-.3)
    flat.house.monitor.thermostat.entry.options["heating_thermostat"] = {"target": 20, "hold": True}
    flat.house.run()
    assert flat.shown["target"] == 22.7 and flat.shown["mode"] == "away"


def test_a_room_with_nobody_moving_is_lowered(flat):
    flat.start({**VALVE, "motion": "binary_sensor.kitchen_motion", "motion_delay": 10}, away_offset=-.5)
    flat.house.set("binary_sensor.kitchen_motion", "off")
    flat.house.run(300)
    assert flat.shown["target"] == 23 and flat.shown["mode"] == "home"
    flat.house.run(600)
    assert flat.shown["target"] == 22.5 and flat.shown["mode"] == "away"
    flat.house.set("binary_sensor.kitchen_motion", "on")
    flat.house.run()
    assert flat.shown["target"] == 23 and flat.shown["mode"] == "home"


def test_settings():
    def zones(*items):
        return clean({"control": {"zones": list(items)}})["control"]["zones"]
    plain = zones({"temperature": "sensor.a"})[0]
    assert (plain["output"], plain["heads"], plain["target"]) == ("", [], 21)
    assert zones(*zones(VALVE)) == zones(VALVE)
    for wrong in ({**VALVE, "output": "switch"}, {**VALVE, "output": "x"}, {**VALVE, "heads": ["climate.a"] * 5}, {**VALVE, "target": 40}):
        with pytest.raises(ValueError):
            zones(wrong)
    with pytest.raises(ValueError):
        zones(VALVE, {**VALVE, "id": "n"})
    assert timedelta(minutes=plain["period"]) == timedelta(minutes=20)


def test_motion_may_be_for_the_room_alone(flat):
    flat.start({**VALVE, "drives": True, "motion": "binary_sensor.kitchen_motion", "motion_delay": 10, "motion_boiler": False},
               away_offset=-.5)
    flat.house.set("binary_sensor.kitchen_motion", "off")
    flat.house.run(900)
    heads = flat.house.monitor.thermostat.heads
    zone = flat.house.monitor.thermostat.control["zones"][0]
    assert flat.shown["target"] == 22.5 and heads.target(zone, boiler=True) == 23


def test_an_empty_house_goes_down_when_asked(flat):
    flat.start({**VALVE, "motion": "binary_sensor.kitchen_motion", "motion_delay": 240}, away_offset=-.5,
               house_motion="binary_sensor.house_motion", house_motion_delay=10, house_motion_away=True)
    flat.house.set("binary_sensor.house_motion", "off")
    flat.house.run(300)
    assert flat.shown["target"] == 23 and flat.house.published["control"]["house"] == "here"
    flat.house.run(600)
    assert flat.shown["target"] == 22.5 and flat.house.published["control"]["house"] == "empty"


def test_a_still_room_at_night_keeps_its_temperature(flat):
    night = {"enabled": True, "rows": [{"days": list(range(7)), "from": "05:00", "to": "05:01", "target": 22}]}
    flat.start({**VALVE, "motion": "binary_sensor.kitchen_motion", "motion_delay": 10}, away_offset=-.5, program=night,
               preheat=False, house_motion="binary_sensor.kitchen_motion", house_motion_delay=10, house_motion_away=True)
    flat.house.set("binary_sensor.kitchen_motion", "off")
    flat.house.run(900)
    assert flat.shown["target"] == 23 and flat.shown["mode"] == "home"


def test_motion_brings_the_house_back_from_away(flat):
    flat.start({**VALVE, "motion": "binary_sensor.kitchen_motion"}, away_offset=-.5, away_return_after=10)
    thermostat = flat.house.monitor.thermostat
    flat.house.run()
    # The stubbed Home Assistant does not keep what is saved by itself.
    thermostat.hass.config_entries.async_update_entry = lambda entry, options: entry.options.update(options) or True
    finish(thermostat.async_set_mode("away"))
    assert thermostat.mode() == "away"
    # The motion of leaving does not count, however long it lasts.
    flat.house.set("binary_sensor.kitchen_motion", "on")
    flat.house.run(900)
    assert thermostat.mode() == "away"
    flat.house.set("binary_sensor.kitchen_motion", "off")
    flat.house.run(60)
    flat.house.set("binary_sensor.kitchen_motion", "on")
    flat.house.run(60)
    assert thermostat.mode() == "home"
