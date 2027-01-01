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


def test_total_counter_shows_only_todays_gain():
    stats = make_statistics()
    assert stats.meter_today("boiler", START, "sensor.boiler_total", 589.9, True, False) == 0
    assert stats.meter_today("boiler", START + timedelta(hours=2), "sensor.boiler_total", 591.4, True, False) == 1.5
    tomorrow = START + timedelta(days=1)
    # Yesterday's last reading is the base, also when the counter has not moved yet.
    assert stats.meter_today("boiler", tomorrow, "sensor.boiler_total", 591.4, False, False) == 0
    assert stats.meter_today("boiler", tomorrow, "sensor.boiler_total", 592.0, True, False) == 0.6


def test_daily_counter_is_taken_as_it_is():
    stats = make_statistics()
    assert stats.meter_today("ev", START, "sensor.energy_today", 3.2, True, True) == 3.2
    assert stats.meter_today("pv", START, "sensor.pv", 8.0, True, False) == 0
    tomorrow = START + timedelta(days=1)
    # A counter seen to drop restarts by itself.
    assert stats.meter_today("pv", tomorrow, "sensor.pv", 0.1, True, False) == 0.1
    assert stats.meter_today("pv", tomorrow, "sensor.pv", 0.4, False, False) is None


def test_total_keeps_growing_over_midnight():
    stats = make_statistics()
    late = START.replace(hour=23, minute=59, second=55)
    stats.record("switch.pool", late, 720, True)
    stats.record("switch.pool", late + timedelta(seconds=10), 720, True)
    assert stats.total_kwh("switch.pool") == 0.002
    assert stats.total_kwh("switch.unknown") == 0


def test_total_counter_taken_up_during_the_day_keeps_what_was_counted():
    stats = make_statistics()
    for second in range(0, 181, 10):
        stats.record("socket", START + timedelta(seconds=second), 1000, True)
    later = START + timedelta(minutes=4)
    assert stats.meter_today("socket", later, "sensor.socket_total", 120.0, True, False) == 0.05
    assert stats.meter_today("socket", later, "sensor.socket_total", 120.2, True, False) == 0.25
