from datetime import datetime, timedelta, timezone

from hem.statistics import EnergyStatistics

START = datetime(2026, 5, 1, 12, 0, 0, tzinfo=timezone.utc)


def make_statistics():
    return EnergyStatistics(hass=None, entry_id="test")


def test_energy_is_integrated_between_samples():
    stats = make_statistics()
    stats.record("ev", START, 3600, True)
    result = stats.record("ev", START + timedelta(seconds=10), 3600, True)
    assert result["today_kwh"] == 0.01
    assert result["estimated"] is True
    assert result["today_s"] == 10


def test_gap_longer_than_limit_is_not_integrated():
    stats = make_statistics()
    stats.record("ev", START, 3600, True)
    result = stats.record("ev", START + timedelta(minutes=5), 3600, True)
    assert result["today_kwh"] == 0.0


def test_daily_meter_wins_over_estimate():
    stats = make_statistics()
    result = stats.record("pv", START, 1000, None, daily_meter=12.5)
    assert result["today_kwh"] == 12.5 and result["estimated"] is False


def test_completed_run_is_reported_once_appliance_stops():
    stats = make_statistics()
    stats.record("washer", START, 0, False)
    stats.record("washer", START + timedelta(seconds=5), 1000, True)
    stats.record("washer", START + timedelta(seconds=15), 1000, True)
    result = stats.record("washer", START + timedelta(seconds=25), 0, False)
    assert result["last"] is not None
    assert result["last"]["seconds"] == 20


def test_new_day_resets_the_counters():
    stats = make_statistics()
    stats.record("ev", START, 3600, True)
    stats.record("ev", START + timedelta(seconds=10), 3600, True)
    result = stats.record("ev", START + timedelta(days=1), 0, False)
    assert result["today_kwh"] == 0.0


def test_retain_drops_unknown_identifiers():
    stats = make_statistics()
    stats.record("ev", START, 1, True)
    stats.record("gone", START, 1, True)
    stats.retain({"ev"})
    assert set(stats.records) == {"ev"} and set(stats.samples) == {"ev"}
