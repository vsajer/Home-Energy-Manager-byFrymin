from datetime import datetime, timedelta, timezone

from hem.history import EnergyHistory, source_category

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
