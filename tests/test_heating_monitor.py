"""The heating monitor against simulated states: what it publishes, announces and leaves alone."""

import asyncio
import importlib
import sys
import types
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from hem.programs import record

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"
START = datetime(2026, 12, 28, 6, 0, tzinfo=timezone.utc)
ENTITIES = {"burner": "binary_sensor.burner", "heating": "binary_sensor.heating", "supply": "sensor.supply",
            "pressure": "sensor.pressure", "last_error": "sensor.error", "gas_meter": "sensor.gas",
            "water_temperature": "sensor.water"}


def finish(job):
    """Run a background job to its end, also from inside another loop."""
    with ThreadPoolExecutor(1) as pool:
        pool.submit(asyncio.run, job).result()


@pytest.fixture
def house(monkeypatch):
    for name in ("", ".components", ".const", ".core", ".exceptions", ".helpers", ".helpers.dispatcher",
                 ".helpers.entity_registry", ".helpers.event", ".helpers.storage", ".util", ".util.dt"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    sys.modules["homeassistant.core"].callback = lambda func: func
    sys.modules["homeassistant.exceptions"].HomeAssistantError = type("HomeAssistantError", (Exception,), {})
    sys.modules["homeassistant.helpers"].entity_registry.async_get.return_value.entities = {}
    package = types.ModuleType("hem_heat")
    package.__path__ = [str(ROOT)]
    monkeypatch.setitem(sys.modules, "hem_heat", package)
    module = importlib.import_module("hem_heat.heating_monitor")
    yield House(module)
    for name in [name for name in sys.modules if name.startswith("hem_heat.")]:
        del sys.modules[name]


class House:
    def __init__(self, module):
        self.module, self.now, self.states, self.published = module, START, {}, {}
        module.dt_util.now = module.dt_util.utcnow = lambda: self.now
        self.sat, self.refuse, self.options = [], False, {}
        self.settings = {"enabled": True, "water": "tank", "coil": True, "entities": ENTITIES,
                         "low_pressure": 1, "gas": {"periods": [{"from": "2026-01-01", "supply": 1000}]}}
        self.controller = SimpleNamespace(
            active=True, action_lock=asyncio.Lock(),
            config={"ev_notify_service": "notify.phone", "has_boiler": True}, audit=MagicMock(),
            night_waits=lambda: True, price=lambda low=None: 3.0, supply_price=lambda: 3.0,
            _publish=lambda key, values: self.published.update(values))
        module.notify_targets = lambda value: [value]
        module.send_notice = AsyncMock()
        for entity, value in (("binary_sensor.burner", "off"), ("binary_sensor.heating", "off"), ("sensor.supply", "40"),
                              ("sensor.pressure", "1.5"), ("sensor.error", "A01(1) 1.1.2026"), ("sensor.gas", "100"),
                              ("sensor.water", "52")):
            self.set(entity, value)
        self.start()

    def start(self, memory=None):
        hass = MagicMock()
        hass.states.get = self.states.get
        hass.config.components = set()
        hass.config_entries.async_entries = lambda domain: self.sat if domain == "sat" else []
        self.sent = []

        async def call(domain, service, data, blocking, return_response=False):
            if domain == "weather":
                return {data["entity_id"]: {"forecast": self.forecast}}
            if domain in ("climate", "homeassistant"):
                return self.head(service, data)
            self.sent.append(data["value"])
            if self.refuse:
                raise ValueError("no")
            self.set(data["entity_id"], data["value"])
        hass.services.async_call = call
        entry = MagicMock(options={"heating": self.settings, **self.options}, entry_id="x")
        entry.async_create_background_task = lambda _hass, job, _name: finish(job)
        self.monitor = self.module.HeatingMonitor(hass, entry, self.controller)
        self.monitor.memory = memory or {}
        self.monitor.start()

    def set(self, entity, value):
        unit = {"sensor.gas": "m³", "sensor.pressure": "bar"}.get(entity, "°C")
        self.states[entity] = SimpleNamespace(state=value, attributes={"unit_of_measurement": unit},
                                              last_reported=self.now, last_changed=self.now)

    def run(self, seconds=30, step=30):
        for _ in range(max(1, seconds // step)):
            self.now += timedelta(seconds=step)
            self.monitor._tick()

    def silence(self):
        for entity in self.states:
            self.set(entity, "unavailable")

    @property
    def kinds(self):
        return [message["kind"] for message in reversed(self.monitor.messages)]

    @property
    def notices(self):
        return self.module.send_notice.await_count


def test_an_old_error_is_silent_and_a_new_one_is_told_once(house):
    assert house.kinds == []
    house.set("sensor.error", "A01(1) 2.2.2026")
    house.run()
    assert house.kinds == []
    house.set("sensor.error", "A05(2) 2.2.2026")
    house.run(300)
    assert house.kinds == ["fault"] and house.notices == 1
    house.set("sensor.error", "--(2964) @uptime 5")
    house.run()
    assert house.kinds == ["fault", "note"] and house.notices == 1


def test_pressure_around_the_limit_does_not_repeat_the_notice(house):
    for value in ("0.9", "1.05", "0.95", "1.05"):
        house.set("sensor.pressure", value)
        house.run()
    assert house.kinds == ["pressure"] and house.published["warnings"]
    house.set("sensor.pressure", "1.3")
    house.run()
    assert house.published["warnings"] == []


def test_outage_is_told_after_ten_minutes_and_not_again_after_a_restart(house):
    assert house.monitor.main_wins() is True
    house.silence()
    house.run(300)
    assert house.kinds == [] and house.monitor.main_wins() is False
    house.run(400)
    assert house.kinds == ["offline"] and house.notices == 1
    house.start(house.monitor.memory)
    house.run(1200)
    assert house.kinds == [] and house.notices == 1
    house.set("sensor.supply", "40")
    house.run(700)
    house.silence()
    house.run(700)
    assert house.kinds == ["online", "offline"] and house.notices == 2


def test_a_house_without_readings_is_not_an_outage(house):
    house.settings = {"enabled": True, "entities": {"gas_meter": "sensor.gas"}}
    house.start()
    house.run(1200)
    assert house.kinds == [] and house.published["mode"] is None


def test_gas_time_and_money_are_counted(house):
    house.set("binary_sensor.heating", "on")
    house.run()
    house.set("sensor.gas", "101")
    house.run(120)
    today = house.published["today"]
    assert today["gas"] == 1 and today["heating_s"] == 120
    assert today["kc"] == pytest.approx(10.7 * 1.21, abs=.01)
    assert house.kinds == ["heating"]


def test_the_end_of_the_heating_tells_how_long_it_took(house):
    def texts():
        return [message["text"] for message in reversed(house.monitor.messages) if message["kind"].startswith("heating")]
    house.start()
    house.run()
    house.set("binary_sensor.heating", "on")
    house.run(1380)
    # A short silence of the boiler is not an end.
    house.silence()
    house.run(60)
    house.set("binary_sensor.heating", "on")
    house.run(3900)
    house.set("binary_sensor.heating", "off")
    house.run()
    assert [kind for kind in house.kinds if kind.startswith("heating")] == ["heating", "heating_end"]
    assert texts()[0] == "Začalo topení." and texts()[1].startswith("Topení skončilo po 1 h 2")


def test_a_task_is_told_once(house):
    house.settings["tasks"] = [{"label": "Revize", "due": "2026-12-28"}]
    house.start()
    house.run(120)
    assert house.kinds == ["task"] and house.published["warnings"] == ["Údržba topení: Revize"]


def test_a_mistake_in_the_reading_lets_the_coil_heat(house):
    assert house.monitor.main_wins() is True
    house.monitor._read = MagicMock(side_effect=RuntimeError)
    house.run()
    assert house.monitor.main_wins() is False


def test_switched_off_does_nothing(house):
    house.settings = {}
    house.start()
    house.run()
    assert house.monitor.main_wins() is False and house.monitor.entities == {} and house.published["enabled"] is False


def regulated(house, **control):
    """The house with the thermostat on, a cold room and a boiler that takes requests."""
    house.settings = {"enabled": True, "entities": {**ENTITIES, "target": "number.flow"},
                      "control": {"enabled": True, "room": "sensor.room", "outside": "sensor.outside", **control}}
    for entity, value in (("sensor.room", "20"), ("sensor.outside", "0"), ("number.flow", "0"), ("sensor.supply", "30")):
        house.set(entity, value)
    house.start()
    return house


def control(house):
    return house.published["control"]


def test_the_home_is_the_average_of_the_chosen_thermometers(house):
    for entity, value in (("sensor.kitchen", "22"), ("sensor.hall", "unavailable")):
        house.set(entity, value)
    regulated(house, average=["sensor.kitchen", "sensor.hall"]).run(120)
    assert control(house)["room"] == 21


def test_rooms_drive_the_boiler_only_when_chosen(house):
    for entity, value in (("sensor.kitchen", "22"), ("sensor.hall", "18"), ("binary_sensor.kitchen_window", "off"), ("sensor.kids", "10")):
        house.set(entity, value)
    zones = [{"name": "Kuchyň", "temperature": "sensor.kitchen", "window": "binary_sensor.kitchen_window", "drives": True},
             {"temperature": "sensor.hall", "drives": True}, {"temperature": "sensor.kids"}, {"name": "Půda", "drives": True}]
    regulated(house, zones=zones).run(120)
    # The older field (20 °C) steps back for the average of the chosen rooms.
    assert control(house)["room"] == 20 and house.monitor.entities.get("room") is None
    house.set("binary_sensor.kitchen_window", "on")
    house.run(120)
    # An aired room is left out and the heating goes on.
    assert control(house)["room"] == 18 and control(house)["state"] == "heating"
    house.monitor.settings["control"]["zones"][1]["window_boiler"] = True
    house.monitor.settings["control"]["zones"][1]["window"] = "binary_sensor.kitchen_window"
    house.run(60)
    # A window chosen to block the boiler stops it, and so do all the averaged rooms aired at once.
    assert control(house)["text"].startswith("Otevřené okno") and control(house)["state"] == "idle"
    house.monitor.settings["control"]["zones"][1]["window_boiler"] = False
    house.run(60)
    assert control(house)["text"].startswith("Otevřené okno")


def test_rooms_alone_are_enough(house):
    house.set("sensor.kitchen", "19")
    regulated(house, room="", zones=[{"temperature": "sensor.kitchen", "drives": True}]).run(120)
    assert control(house)["room"] == 19 and control(house)["state"] == "heating"
    with pytest.raises(ValueError):
        house.module.clean({"control": {"enabled": True, "outside": "sensor.outside", "zones": [{"temperature": "sensor.kitchen"}]}})


def test_older_lists_become_rooms(house):
    found = house.module.clean({"control": {"room": "sensor.room", "average": ["sensor.kitchen"], "rooms": ["climate.attic"]}})["control"]
    assert [(zone["temperature"], zone["drives"]) for zone in found["zones"]] == [
        ("sensor.room", True), ("sensor.kitchen", True), ("climate.attic", True)]
    assert house.module.clean({"control": found})["control"] == found


def test_the_older_temperature_at_home_becomes_a_zone(house):
    def cleaned(**control):
        found = house.module.clean({"control": control})["control"]
        assert house.module.clean({"control": found})["control"] == found and "humidity" not in found
        return found["room"], [(zone["name"], zone["temperature"], zone["humidity"], zone["drives"]) for zone in found["zones"]]
    old = {"room": "sensor.room", "humidity": "sensor.air"}
    assert cleaned(**old) == ("", [("Doma", "sensor.room", "sensor.air", True)])
    # The zones that are averaged already, or the zone with the same thermometer, are enough.
    kitchen = {"name": "Kuchyň", "temperature": "sensor.kitchen", "drives": True}
    assert cleaned(**old, zones=[kitchen]) == ("", [("Kuchyň", "sensor.kitchen", "", True)])
    assert cleaned(**old, zones=[{"name": "Hala", "temperature": "sensor.room"}]) == ("", [("Hala", "sensor.room", "", True)])
    # One with heads has a target of its own, so it does not tell how warm the house is.
    assert len(cleaned(**old, zones=[{**kitchen, "output": "valve", "heads": ["climate.a"]}])[1]) == 2
    # A thermostat on the wall goes on until a zone is chosen.
    assert cleaned(room="climate.wall") == ("climate.wall", [])
    assert cleaned(room="climate.wall", zones=[kitchen])[0] == ""


def test_the_older_list_of_windows_goes_to_the_zones(house):
    old = {"windows": ["binary_sensor.a", "binary_sensor.door"], "zones": [{"id": "1", "name": "Kuchyň", "window": "binary_sensor.a"}]}
    found = house.module.clean({"control": old})["control"]
    assert "windows" not in found
    assert [(zone["name"], zone["window"], zone["window_heads"], zone["window_boiler"]) for zone in found["zones"]] == [
        ("Kuchyň", "binary_sensor.a", True, True), ("", "binary_sensor.door", True, True)]
    assert house.module.clean({"control": found})["control"] == found


def test_hem_tells_the_state_of_all_windows(house):
    regulated(house).run()
    assert house.published["windows"] is None
    house.set("binary_sensor.a", "on")
    house.set("binary_sensor.b", "off")
    regulated(house, zones=[{"window": "binary_sensor.a"}, {"window": "binary_sensor.b", "window_boiler": True}]).run(90)
    assert house.published["windows"] == {"open": ["binary_sensor.a"], "blocking": []}
    assert control(house)["state"] == "heating"
    house.set("binary_sensor.b", "on")
    house.run(90)
    assert house.published["windows"] == {"open": ["binary_sensor.a", "binary_sensor.b"], "blocking": ["binary_sensor.b"]}
    assert control(house)["state"] == "idle"


def test_a_window_shows_at_once_while_the_heating_waits(house):
    house.set("binary_sensor.a", "off")
    regulated(house, zones=[{"window": "binary_sensor.a"}]).run()
    watched = house.module.async_track_state_change_event.call_args_list
    changed = next(call.args[2] for call in watched if list(call.args[1]) == ["binary_sensor.a"])
    house.set("binary_sensor.a", "on")
    changed(None)
    room = house.published["rooms"][0]
    assert (room["window"], room["window_now"]) == ("closed", "open")


def test_the_house_says_its_sentences_every_few_hours(house):
    asked = []

    async def model(question, schema, task, structure):
        asked.append(question)
        return {"text": "Doma je klid.\nBaterie je plná."}
    house.monitor._model = model
    house.monitor.settings["review_ai"] = True
    house.controller.diagnostics = {"ev": {"battery_soc": 80, "house_statistics": {"today_kwh": 3.0},
                                           "actual_source": "síť", "eps_w": 0, "house_estimate_w": 1200}}
    house.now = house.now.replace(hour=11, minute=0)
    house.run(60)
    assert len(asked) == 1 and '"baterie_domu_procent": 80' in asked[0] and '"odber_domu_W": 1200' in asked[0]
    assert house.monitor.memory["sentences"]["lines"] == ["Doma je klid.", "Baterie je plná."]
    assert house.published["sentences"]["lines"][0] == "Doma je klid."
    house.now = house.now.replace(hour=13)
    house.run()
    assert len(asked) == 2
    # Right after a start it waits for the sensors.
    house.start({})
    house.monitor._model = model
    house.monitor.settings["review_ai"] = True
    house.run(240)
    assert len(asked) == 2
    house.run(90)
    assert len(asked) == 3
    # Nothing at night.
    house.now = house.now.replace(hour=23)
    house.run()
    assert len(asked) == 3


def test_notices_have_their_own_outputs(house):
    house.settings["notify"] = "notify.tablet,media_player.kitchen"
    house.start()
    house.monitor.record("task", "Text", notify="notify_task")
    assert house.module.send_notice.await_args.args[1] == "notify.tablet,media_player.kitchen"
    with pytest.raises(ValueError):
        house.module.clean({"notify": "light.kitchen"})


@pytest.mark.parametrize(("coming", "warmer"), [(-6, False), (6, True)])
def test_the_forecast_changes_the_water_ahead(house, coming, warmer):
    house.module.dt_util.parse_datetime, house.module.dt_util.as_utc = datetime.fromisoformat, lambda value: value
    house.set("weather.home", "cloudy")
    house.forecast = []
    regulated(house, weather="weather.home").run(60)
    assert "weather" not in control(house)
    plain = control(house)["curve"]
    house.forecast = [{"datetime": (house.now + timedelta(hours=hour)).isoformat(), "temperature": coming} for hour in range(6)]
    # Asked again soon, as long as there is none.
    house.run(180)
    found = control(house)
    assert (found["curve"] < plain) is warmer and (found["weather"]["factor"] < 1) is warmer
    # An old forecast is not used any more.
    house.forecast = []
    house.set("sensor.outside", "0")
    house.run(4 * 3600, 600)
    assert "weather" not in control(house)


def test_the_output_works_without_a_boiler(house):
    house.settings = {"enabled": True, "source": "none", "control": {
        "enabled": True, "room": "sensor.room", "outside": "sensor.outside", "output": "pwm", "period": 10}}
    house.sat = [SimpleNamespace(disabled_by=None, source="user", data={}, options={})]
    house.set("sensor.room", "20")
    house.set("sensor.outside", "0")
    house.start()
    seen = []
    for _ in range(80):
        house.run()
        seen.append(control(house)["pwm"])
    found = control(house)
    assert found["state"] == "heating" and 0 < found["demand"] < 100 and house.sent == []
    assert sum(seen) / len(seen) == pytest.approx(found["demand"] / 100, abs=.12) and True in seen and False in seen
    house.controller.active = False
    house.run()
    assert control(house)["pwm"] is False and control(house)["demand"] == 0


def test_the_output_follows_the_boiler_too_and_can_take_over(house):
    regulated(house).run(120)
    assert control(house)["demand"] > 0 and house.sent[-1] > 0
    house.monitor.settings["control"]["output"] = "pwm"
    house.run(120)
    assert house.sent[-1] == 0 and control(house)["setpoint"] is None and control(house)["demand"] > 0


def test_the_table_of_the_weather_moves_the_wanted_temperature(house):
    house.set("weather.home", "cloudy")
    house.forecast = []
    regulated(house, weather="weather.home", sky={"rain": .5, "sunny": -.5}).run(60)
    plain = control(house)["error"]
    for state, add, kind in (("pouring", .5, "rain"), ("sunny", -.5, "sunny"), ("unavailable", 0, None), ("exceptional", 0, None)):
        house.set("weather.home", state)
        house.run(60)
        found = control(house)
        assert found["error"] == pytest.approx(plain + add, abs=.06) and found["room"] == 20 and found["target"] == 21
        assert found["sky"] == ({"kind": kind, "add": add} if kind else None)


def test_the_weather_tells_the_outside_until_a_sensor_does(house):
    house.set("weather.home", "cloudy")
    house.states["weather.home"].attributes.update(temperature=3, temperature_unit="°C", humidity=88)
    regulated(house, outside="weather.home").run(60)
    settings = house.monitor.settings["control"]
    assert (settings["outside"], settings["weather"]) == ("", "weather.home")
    assert control(house)["outside"] == 3 and control(house)["outside_humidity"] == 88
    house.set("sensor.outside", "5")
    house.set("sensor.air", "97")
    house.states["sensor.air"].attributes["unit_of_measurement"] = "%"
    settings.update(outside="sensor.outside", outside_humidity="sensor.air")
    house.run(60)
    assert control(house)["outside"] == 5 and control(house)["outside_humidity"] == 97
    # A sensor that is lost for hours leaves the word to the weather.
    house.set("sensor.outside", "unavailable")
    house.set("sensor.air", "unavailable")
    for _ in range(8):
        house.set("weather.home", "cloudy")
        house.states["weather.home"].attributes.update(temperature=3, temperature_unit="°C", humidity=88)
        house.set("sensor.room", "20")
        house.run(3000)
    assert control(house)["outside"] == 3 and control(house)["outside_humidity"] == 88


def test_the_table_of_the_weather_has_its_limits(house):
    found = house.module.clean({"control": {"sky": {"rain": 1}}})["control"]["sky"]
    assert found["rain"] == 1 and found["sunny"] == -.2
    with pytest.raises(ValueError):
        house.module.clean({"control": {"sky": {"rain": 3}}})


def test_nothing_is_written_until_the_thermostat_is_on(house):
    regulated(house, enabled=False).run(600)
    assert house.sent == [] and control(house) == {"enabled": False, "room": 20.0, "humidity": None, "outside_humidity": None}


def test_a_cold_room_asks_for_water_again_and_again(house):
    regulated(house).run(300)
    assert control(house)["state"] == "heating" and 35 < house.sent[-1] <= 60
    assert 5 <= len(house.sent) <= 8 and house.published["warnings"] == []


@pytest.mark.parametrize("stop", ["master", "settings", "close", "mistake"])
def test_the_request_is_taken_back_when_hem_stops(house, stop):
    regulated(house)
    assert house.sent[-1] > 0
    if stop == "master":
        house.controller.active = False
        house.run(120)
    elif stop == "settings":
        house.settings["control"]["enabled"] = False
        house.monitor.apply()
        house.run(120)
    elif stop == "mistake":
        house.monitor.thermostat.regulation.step = MagicMock(side_effect=RuntimeError)
        house.run(120)
    else:
        asyncio.run(house.monitor.release())
        house.run(120)
    assert house.sent[-1] == 0 and house.sent.count(0) == 1


def test_sat_has_the_boiler_for_itself(house):
    house.sat = [SimpleNamespace(disabled_by=None, source="user", data={}, options={})]
    regulated(house).run(300)
    assert house.sent == [] and "SAT" in control(house)["text"]
    house.sat[0].disabled_by = "user"
    house.run()
    assert house.sent[-1] > 0
    # Once SAT is back, its request must not be overwritten, not even by a farewell.
    house.sat[0].disabled_by, before = None, len(house.sent)
    house.run(300)
    assert len(house.sent) == before


def test_a_lost_room_sensor_leaves_the_weather_and_both_stop_the_heating(house):
    regulated(house).run(60)
    house.set("sensor.room", "unavailable")
    house.run(300)
    assert house.kinds == [] and control(house)["room"] == 20
    house.run(600)
    assert house.kinds == ["control"] and house.sent[-1] > 0 and control(house)["error"] is None
    house.set("sensor.outside", "unavailable")
    house.run(6 * 3600 + 60, step=60)
    assert house.sent[-1] == 0 and control(house)["state"] == "blocked"
    assert house.kinds.count("control") == 2 and house.kinds.count("sensor") == 2  # each lost sensor is named too


def test_a_sensor_that_froze_is_not_trusted(house):
    regulated(house)
    for _ in range(7 * 60):
        house.set("sensor.outside", "0")
        house.set("sensor.supply", "40")
        house.run(60, step=60)
    assert control(house)["room"] is None and "Chybí teplota doma" in house.published["warnings"][0]


def test_after_a_start_the_thermostat_waits_for_the_sensors(house):
    regulated(house)
    house.set("sensor.room", "unknown")
    house.start()
    house.run(120)
    assert house.sent == [] and control(house)["state"] == "waiting"
    house.set("sensor.room", "20")
    house.run()
    assert house.sent[-1] > 0


def test_an_open_window_and_the_switch_stop_the_heating(house):
    house.set("binary_sensor.window", "off")
    regulated(house, windows=["binary_sensor.window"]).run(60)
    house.set("binary_sensor.window", "on")
    house.run(120)
    assert house.sent[-1] == 0 and "okno" in control(house)["text"] and control(house)["window"]
    house.set("binary_sensor.window", "off")
    house.run()
    assert house.sent[-1] > 0 and control(house)["window"] is None
    house.options = {"heating_thermostat": {"on": False, "target": 21}}
    house.start()
    house.run(60)
    assert set(house.sent) == {0} and control(house)["state"] == "idle"


def test_a_boiler_that_refuses_or_is_overruled_is_told_once(house):
    regulated(house)
    house.refuse = True
    house.run(900)
    assert house.kinds == ["control"] and len(house.published["warnings"]) == 1
    house.refuse = False
    house.run(180)
    assert house.published["warnings"] == []
    for _ in range(20):
        house.set("number.flow", "70")
        house.run()
    assert house.kinds == ["control", "control"] and "něco jiného" in house.published["warnings"][0]


def test_other_rooms_can_ask_for_heat(house):
    regulated(house, rooms=["climate.attic"])
    house.set("sensor.room", "23")
    house.states["climate.attic"] = SimpleNamespace(state="heat", last_reported=house.now, last_changed=house.now, attributes={
        "current_temperature": 18, "temperature": 20, "temperature_unit": "°C", "friendly_name": "Attic"})
    house.run(60)
    assert control(house)["lead"] == "Attic" and house.sent[-1] > 0
    house.states["climate.attic"].state = "off"
    house.run(60)
    assert house.sent[-1] == 0


def test_gas_is_split_between_the_heating_and_the_water(house):
    house.settings["entities"] = {**ENTITIES, "hot_water": "binary_sensor.tap", "modulation": "sensor.power"}
    for entity, value in (("binary_sensor.tap", "off"), ("sensor.power", "20"), ("binary_sensor.burner", "on"),
                          ("binary_sensor.heating", "on")):
        house.set(entity, value)
    house.start()
    house.run(300)
    house.set("binary_sensor.tap", "on")
    house.set("sensor.power", "60")
    house.run(330)  # the first look only finds out that it has changed
    house.set("sensor.gas", "101")
    house.run()
    today = house.published["today"]
    assert today["gas"] == 1 and today["gas_water"] == pytest.approx(.75, abs=.03)
    assert today["kc_water"] == pytest.approx(today["kc"] * today["gas_water"], abs=.02)


def test_hem_counts_the_gas_itself_and_goes_on_from_the_old_meter(house):
    house.set("binary_sensor.reed", "off")
    house.run()
    data = house.monitor.counters.data
    house.settings = {**house.settings, "entities": {**{key: value for key, value in ENTITIES.items() if key != "gas_meter"},
                                                     "gas_pulse": "binary_sensor.reed"}}
    house.settings["gas"]["pulse_m3"] = .1
    house.start()
    house.monitor.counters.data = data
    house.run()
    assert house.published["gas_total"] == 100 and house.published["gas_counted"] is True
    for state in ("on", "off", "on"):
        house.set("binary_sensor.reed", state)
        house.run()
    assert house.published["gas_total"] == pytest.approx(100.2) and house.published["today"]["gas"] == pytest.approx(.2)
    house.monitor.read_meter(50180)
    assert house.published["gas_total"] == 50180 and house.published["today"]["gas"] == pytest.approx(.2)


def test_without_a_price_list_the_energy_dashboard_tells_the_price(house):
    house.settings["gas"] = {"periods": []}
    house.start()
    assert house.monitor.gas_kwh_price() is None
    house.monitor._energy = SimpleNamespace(data={"energy_sources": [
        {"type": "gas", "stat_energy_from": "sensor.gas", "number_energy_price": 21.4}]})
    assert house.monitor.gas_kwh_price() == 2
    # HEM's own price sensor never repeats the price of the energy dashboard, which may be reading that sensor.
    assert house.monitor.gas_m3_price() is None
    house.monitor.settings["gas"].update(periods=[{**dict.fromkeys(("supply", "dist", "other", "supply_month", "dist_month"), 0),
                                                   "from": "2026-01-01", "supply": 1000, "vat": 21}], kwh_per_m3=10)
    assert house.monitor.gas_m3_price() == 12.1


def test_the_program_moves_the_target(house):
    regulated(house, sleep=15, program={"enabled": True, "rows": [{"days": [0], "from": "05:00", "to": "06:10", "target": 22}]})
    house.run()
    assert control(house)["target"] == 22 and control(house)["program"]["following"] is True
    house.run(900)
    assert control(house)["target"] == 15 and control(house)["program"]["until"].startswith("2027-01-04T05:00")


def test_at_home_the_program_decides(house):
    program = {"enabled": True, "rows": [{"days": [0], "from": "05:00", "to": "20:00", "target": 22}]}
    regulated(house, home=21, sleep=15, away=16, program=program).run()
    assert control(house)["mode"] == "home" and list(control(house)["presets"]) == ["home", "away"]
    now = house.now.timestamp()
    for stored, mode in (({"target": 20, "at": now}, "hand"), ({"target": 21, "at": now}, "hand"), ({"target": 16, "at": now, "hold": True}, "away"),
                         ({"target": 20, "at": now, "on": False}, "off"), ({"target": 20, "at": 0}, "home")):
        house.options = {"heating_thermostat": stored}
        house.start()
        house.run()
        assert control(house)["mode"] == mode, stored
    # An axis with one record is one temperature all day.
    house.settings["control"]["program"]["rows"] = [record("00:00", 21)]
    house.options = {"heating_thermostat": {"target": 21, "at": now}}
    house.start()
    house.run()
    assert control(house)["mode"] == "home"


def test_the_regulation_waits_for_the_return_of_the_source(house):
    house.settings = {**house.settings, "source": "none", "water": "electric",
                      "control": {"enabled": True, "room": "sensor.room", "outside": "sensor.out"}}
    house.start()
    assert house.monitor.settings["control"]["enabled"] is True and house.monitor.thermostat.control["enabled"] is False
    assert house.published["control"]["enabled"] is False


def test_windows_have_a_delay_for_opening_and_for_closing(house):
    house.set("sensor.hall", "20")
    house.set("binary_sensor.window", "off")
    zones = [{"name": "", "temperature": "sensor.hall", "window": "binary_sensor.window", "drives": True}, {"id": "7", "name": "Sklep"}]
    regulated(house, zones=zones, window_open=2, window_closed=5).run(60)

    def window():
        return {room["id"]: room["window"] for room in house.published["rooms"]}
    assert window() == {"1": "closed", "7": None, "*": "closed"}
    house.set("binary_sensor.window", "on")
    house.run(90)
    assert window()["1"] == "closed"
    house.run(60)
    assert window()["1"] == "open" and window()["*"] == "open"
    house.set("binary_sensor.window", "off")
    house.run(240)
    assert window()["1"] == "open"
    house.run(90)
    assert window()["1"] == "closed"


def test_the_humidity_at_home_is_the_average_of_the_zones(house):
    for entity, value in (("sensor.a", "60"), ("sensor.b", "71"), ("sensor.c", "unavailable")):
        house.set(entity, value)
        house.states[entity].attributes["unit_of_measurement"] = "%"
    zones = [{"name": name, "humidity": f"sensor.{name}"} for name in "abc"]
    regulated(house, zones=zones).run(60)
    assert control(house)["humidity"] == 66


def test_the_day_is_collected_and_reviewed(house):
    house.start()
    report = house.published["review"]
    assert report["proposal"] is None and report["note"]


def test_only_controlled_appliances_may_be_retimed(house):
    house.options["outlets"] = [
        {"entity": "switch.washer", "enabled": True, "priority": -1, "min_on_s": 120, "min_off_s": 60},
        {"entity": "switch.guarded", "enabled": True, "protection_only": True},
        {"entity": "switch.watched", "enabled": False}]
    house.controller.config.update(has_wallbox=True, control_ev=False, boiler_priority=-2, control_boiler=True)
    house.start()
    knobs = house.monitor.knobs()
    assert set(knobs) == {"boiler_priority", "priority:switch.washer", "min_on_s:switch.washer",
                          "min_off_s:switch.washer"}
    assert knobs["min_off_s:switch.washer"]["reach"] == 300


def test_the_daily_review_goes_on_without_the_heating(house):
    house.settings["enabled"] = False
    house.start()
    assert house.monitor.review.days
    report = house.published["review"]
    assert "7 celých dnech" in report["note"] and report["proposal"] is None


def test_a_silent_sensor_is_told_once_and_its_return_too(house):
    house.settings["control"] = {"zones": [{"id": "a", "name": "Pokojík", "window": "binary_sensor.window"}]}
    house.set("binary_sensor.window", "off")
    house.start()
    house.run(60)
    house.set("binary_sensor.window", "unavailable")
    house.run(960)
    assert house.kinds == ["sensor"] and "Pokojík – okenní čidlo" in house.monitor.messages[0]["text"] and house.notices == 1
    assert house.published["silent"] == ["Pokojík – okenní čidlo"] and "Neodpovídá: Pokojík – okenní čidlo" in house.published["warnings"]
    house.start(house.monitor.memory)
    house.run(1200)
    assert house.kinds == [] and house.notices == 1 and house.published["silent"]
    house.set("binary_sensor.window", "off")
    house.run()
    assert house.kinds == ["sensor"] and house.monitor.messages[0]["text"].startswith("Zase odpovídá") and house.published["silent"] == []


def test_a_notice_is_reworded_only_with_the_advice_on_and_once_for_all_who_get_it(house):
    asked = []

    async def model(question, schema, task, structure):
        asked.append(question)
        return {"text": "Tlak vody klesl na 0,5 bar, dopusť ji."}
    house.monitor._model = model

    async def say():
        return await house.monitor.reword("Tlak topné vody je nízký: 0,5 bar."), await house.monitor.reword("Tlak topné vody je nízký: 0,5 bar.")
    assert asyncio.run(say()) == ("Tlak topné vody je nízký: 0,5 bar.",) * 2 and not asked
    house.monitor.settings["review_ai"] = True
    assert asyncio.run(say()) == ("Tlak vody klesl na 0,5 bar, dopusť ji.",) * 2 and len(asked) == 1
    assert asyncio.run(house.monitor.reword("Tlak je 2 bar.")) == "Tlak je 2 bar."  # the model changed the figure
