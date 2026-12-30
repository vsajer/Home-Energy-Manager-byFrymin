import importlib
import types
from datetime import datetime, timedelta, timezone

from hem.history import EnergyHistory, counts_hours, programme, source_category
from test_preheat import House, module  # noqa: F401 - module is a fixture

START = datetime(2026, 5, 1, 12, 0, 0, tzinfo=timezone.utc)


def at(seconds):
    return START + timedelta(seconds=seconds)


def make():
    return EnergyHistory(hass=None, entry_id="test")


def test_category_follows_source_then_tariff():
    assert source_category(True, True, True) == "solar"
    assert source_category(False, True, True) == "nt"
    assert source_category(False, False, True) == "vt"
    assert source_category(False, None, False) == "vt"
    assert source_category(False, None, True) is None
    assert source_category(None, True, True) is None


def test_energy_is_split_by_category_and_month():
    history = make()
    history.record("ev", at(0), 3600, "nt")
    history.record("ev", at(10), 3600, "vt")
    history.record("ev", at(20), 3600, "vt")
    assert history.total_kwh("ev", "nt") == 0.01
    assert history.total_kwh("ev", "vt") == 0.01
    assert history.summary("ev")["months"][0]["month"] == "2026-05"


def test_grid_power_passed_on_by_the_inverter_counts_in_its_tariff():
    history = make()
    # A quarter of what the inverter delivers comes from the grid in the low tariff.
    for second in range(0, 3601, 10):
        history.record("ev", at(second), 4000, "solar", ("nt", 0.25), 4.0)
    assert history.total_kwh("ev", "nt") == 1.0
    assert history.total_kwh("ev", "solar") == 3.0
    # The 3 kWh the sun gave would have cost 12 Kč.
    assert history.summary("ev")["months"][0]["saved"] == 12


def test_gap_between_samples_is_not_counted():
    history = make()
    history.record("ev", at(0), 3600, "nt")
    history.record("ev", at(600), 3600, "nt")
    assert history.total_kwh("ev", "nt") == 0


def test_capacity_from_a_home_session():
    history = make()
    history.observe_car(at(0), 20, True, True, False, 0)
    history.data["session"]["wh"] = 30_000
    history.observe_car(at(10), 70, False, False, False, 0)
    assert history.capacity() == 54.0
    history.observe_car(at(20), 70, False, False, False, 0)
    assert history.total_kwh("ev", "away") == 0


def test_short_or_preheated_session_gives_no_estimate():
    history = make()
    history.observe_car(at(0), 50, True, True, False, 60)
    history.data["session"]["wh"] = 5_000
    history.observe_car(at(10), 58, False, False, False, 60)
    history.observe_car(at(20), 20, True, True, True, 60)
    history.data["session"]["wh"] = 30_000
    history.observe_car(at(30), 70, False, False, False, 60)
    assert history.capacity() is None


def test_late_battery_level_is_not_counted_as_charged_elsewhere():
    history = make()
    history.observe_car(at(0), 20, True, True, False, 60)
    history.data["session"]["wh"] = 20_000
    history.observe_car(at(10), 20, False, False, False, 60)
    history.observe_car(at(20), 50, False, False, False, 60)
    assert history.total_kwh("ev", "away") == 0


def test_charge_away_from_home_is_estimated():
    history = make()
    history.observe_car(at(0), 30, False, False, False, 60)
    history.observe_car(at(10), 60, False, False, False, 60)
    assert history.total_kwh("ev", "away") == 20.0


def test_runtime_counts_only_working_intervals():
    history = make()
    assert history.runtime("switch.a", at(0), True) == 0
    assert history.runtime("switch.a", at(10), False) == 10
    assert history.runtime("switch.a", at(20), True) == 10
    assert history.runtime("switch.a", at(100), True) == 10  # a gap is not counted

def test_operating_hours_count_from_the_last_reset():
    history = EnergyHistory(None, "test")
    history.data["runtime"] = {"switch.pool": 5400}
    assert history.hours("switch.pool") == 1.5
    assert history.hours("switch.pool", 3600) == 0.5
    assert history.hours("switch.pool", 9000) == 0
    assert history.hours("switch.unknown") == 0


def test_operating_hours_are_opt_in():
    assert not counts_hours({})
    assert counts_hours({"hours_source": "on"})
    assert counts_hours({"service_hours": 100})
    assert not counts_hours({"hours_source": "off", "service_hours": 100})
    assert not counts_hours({"hours_source": "on", "hours": "sensor.pump_hours"})


def test_a_break_inside_a_wash_is_one_cycle():
    history = EnergyHistory(None, "test")
    start = datetime(2026, 5, 1, 12, 0, tzinfo=timezone.utc)
    def at(seconds, watts):
        return history.cycle("switch.washer", start + timedelta(seconds=seconds), watts, 10, 300)
    assert at(0, 2000) == 0
    assert at(60, 200) == 1
    assert at(120, 3) == 1
    assert at(300, 500) == 1
    assert at(600, 2) == 1
    assert at(900, 2) == 1
    assert at(1000, 900) == 1
    assert at(1070, 900) == 2
    assert at(1100, None) == 2


def test_a_short_spike_is_not_a_cycle():
    history = EnergyHistory(None, "test")
    start = datetime(2026, 5, 1, 12, 0, tzinfo=timezone.utc)
    history.cycle("switch.washer", start, 50, 10, 300)
    history.cycle("switch.washer", start + timedelta(seconds=10), 0, 10, 300)
    assert history.cycle("switch.washer", start + timedelta(seconds=200), 50, 10, 300) == 0


def test_a_programme_is_followed_over_its_pauses_and_the_next_one_gets_a_time_left():
    history = make()

    def look(second, watts, kwh=0, kc=0):
        return history.job("switch.washer", at(second), watts, 10, 600, kwh, kc)

    def run(start, seconds, kwh):
        for second in range(start, start + seconds, 60):
            # A pause in the middle, shorter than the ten minutes, is part of the programme.
            look(second, 2 if 1200 <= second - start < 1500 else 800, kwh, kwh * 6)
        for second in range(start + seconds, start + seconds + 660, 60):
            answer = look(second, 1, kwh + .9, (kwh + .9) * 6)
        return answer

    first = run(0, 3600, 1)
    assert first["running_s"] is None and first["remaining_s"] is None
    assert first["last"] == {"start": round(at(0).timestamp()), "end": round(at(3600).timestamp()),
                             "seconds": 3600, "kwh": .9, "kc": 5.4}
    look(9000, 800, 2, 12)
    going = look(9600, 800, 2.2, 13)
    assert going["running_s"] == 600 and going["remaining_s"] == 3000 and going["last"]["seconds"] == 3600


def test_a_short_or_unwatched_run_is_not_a_programme():
    history = make()
    for second in range(0, 300, 60):
        history.job("switch.washer", at(second), 800, 10, 600, 0, None)
    for second in range(300, 1020, 60):
        answer = history.job("switch.washer", at(second), 0, 10, 600, 0, None)
    assert answer["last"] is None
    history.job("switch.washer", at(2000), 800, 10, 600, 0, None)
    # Home Assistant was away for an hour: what ran meanwhile is not known.
    assert history.job("switch.washer", at(5600), 800, 10, 600, 0, None)["running_s"] == 0


def test_which_appliances_have_programmes():
    assert programme({"kind": "washer"}, "switch.a") == (10, 600)
    assert programme({}, "switch.pračka") == (10, 600)
    assert programme({"name": "Myčka"}, "switch.b") == (10, 900)
    assert programme({"kind": "other", "cycles": True, "cycle_w": 20, "cycle_pause_min": 3}, "switch.c") == (20, 180)
    assert programme({"kind": "tv"}, "switch.pracka") is None and programme({}, "switch.lamp") is None


def test_the_controller_follows_the_programme_of_a_washer(module):  # noqa: F811
    house = House(module)
    house.controller.history = importlib.import_module("hem_sim.history").EnergyHistory(None, "x")
    washer = types.SimpleNamespace(entity="switch.pracka", automation={"kind": "washer"}, measured_w=800)
    lamp = types.SimpleNamespace(entity="switch.lamp", automation=None, measured_w=60)
    found = house.controller._jobs([washer, lamp], {"switch.pracka": True, "switch.lamp": True})
    assert list(found) == ["switch.pracka"] and found["switch.pracka"]["running_s"] == 0
