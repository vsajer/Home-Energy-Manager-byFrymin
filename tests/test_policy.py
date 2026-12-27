from dataclasses import replace

from hem.const import CONTROL_DEFAULTS
from hem.departure import plan_departure
from hem.policy import battery_eta, grid_charge, EVInput, EVPlan, plan_ev, plan_solar, resting_source


def test_silent_changeover_rests_on_the_grid_only_with_a_dead_output():
    assert resting_source(1.5, 300) is False
    # A live output, a missing reading or a long forgotten one say nothing.
    assert resting_source(231.0, 5) is None
    assert resting_source(None, 5) is None
    assert resting_source(1.5, 3600) is None


CONFIG = dict(CONTROL_DEFAULTS)


def make_input(**overrides):
    base = dict(solar=True, night=False, tariff=False, tariff_age=0, connected=True, status="waiting",
                session=False, source_solar=True, pv_w=8000, eps_w=1000, ev_w=0, soc=80)
    base.update(overrides)
    return EVInput(**base)


def test_solar_surplus_is_capped_by_maximum_current():
    plan = plan_solar(make_input(), CONFIG)
    assert plan.amps == CONFIG["solar_max_a"]
    assert plan.source_solar is True


def test_solar_surplus_scales_with_available_power():
    # available = min(5800 - 1000 - 3000, 5500 - 200 - 1000) = 1800 W -> 7 A at 230 V
    plan = plan_solar(make_input(pv_w=5800), CONFIG)
    assert plan.amps == 7


def test_not_enough_surplus_stops_charging():
    plan = plan_solar(make_input(pv_w=5000), CONFIG)
    assert plan.amps == 0


def test_running_session_does_not_need_start_reserve():
    # 1500 W covers 6 A (1380 W) but not 6 A + 350 W start reserve.
    idle = plan_solar(make_input(pv_w=5500), CONFIG)
    running = plan_solar(make_input(pv_w=5500, session=True, ev_w=1400, eps_w=2400), CONFIG)
    assert idle.amps == 0
    assert running.amps and running.amps >= 6


def test_missing_measurement_means_zero_amps():
    for field in ("pv_w", "eps_w", "ev_w", "source_solar"):
        assert plan_solar(make_input(**{field: None}), CONFIG).amps == 0


def test_plan_ev_requires_connected_vehicle():
    assert plan_ev(make_input(connected=False), CONFIG).amps == 0
    assert plan_ev(make_input(connected=None), CONFIG).amps == 0


def test_plan_ev_stops_on_fault_and_charged():
    assert plan_ev(make_input(status="fault"), CONFIG).amps == 0
    assert plan_ev(make_input(status="charged"), CONFIG).amps == 0
    assert plan_ev(make_input(status="nonsense"), CONFIG).amps == 0


def test_both_modes_off_is_manual():
    assert plan_ev(make_input(solar=False, night=False), CONFIG).mode == "manual"


def test_night_mode_waits_for_tariff_delay():
    data = make_input(solar=False, night=True, tariff=True, tariff_age=10, source_solar=False)
    assert plan_ev(data, CONFIG).amps == 0
    ready = replace(data, tariff_age=3600)
    plan = plan_ev(ready, CONFIG)
    assert plan.mode == "night" and plan.amps == CONFIG["night_a"] and plan.source_solar is False


def test_solar_takes_precedence_over_night():
    data = make_input(solar=True, night=True, tariff=True, tariff_age=3600)
    assert plan_ev(data, CONFIG).mode == "solar"


def test_departure_ends_when_window_expires():
    window = {"until": 100, "solar": True}
    plan, finishing = plan_departure(make_input(), EVPlan("solar", "x", True, 10), CONFIG, window, 200, 0)
    assert finishing is True and plan.amps == 0


def test_departure_from_grid_takes_any_tariff():
    window = {"until": 1000, "solar": False}
    for tariff in (True, False, None):
        data = make_input(source_solar=False, tariff=tariff)
        plan, finishing = plan_departure(data, EVPlan("night", "x", False, 6), CONFIG, window, 10, 16)
        assert finishing is False and plan.amps == 16
    # The current the grid can spare still decides.
    plan, _ = plan_departure(data, EVPlan("night", "x", False, 6), CONFIG, window, 10, 0)
    assert plan.amps == 0


def test_departure_solar_is_limited_by_preheat_maximum():
    window = {"until": 1000, "solar": True}
    allocation = EVPlan("solar", "ok", True, 16, 5000)
    plan, finishing = plan_departure(make_input(), allocation, CONFIG, window, 10, 0)
    assert finishing is False
    assert plan.amps == CONFIG["ev_preheat_max_a"]
    assert plan.mode == "departure"


def test_solar_waits_for_the_home_battery():
    config = {**CONFIG, "ev_solar_soc_start": 90, "ev_solar_soc_stop": 50, "ev_solar_eta_min": 30}

    def plan(soc, eta=None, session=False):
        data = EVInput(True, False, False, 999, True, "charging" if session else "plugged_in", session,
                       True, 9000, 1000 if not session else 2400, 1400 if session else 0, soc, 0, eta)
        return plan_solar(data, config).amps

    assert plan(80) == 0
    assert plan(92) > 0
    assert plan(80, eta=20) > 0
    assert plan(60, session=True) > 0
    assert plan(45, session=True) == 0


def test_solar_can_follow_the_battery():
    config = {**CONFIG, "ev_solar_discharge_w": 1000, "ev_solar_soc_stop": 50}

    def plan(battery_w, current=8, session=True, settled=60, settings=config):
        data = EVInput(True, False, False, 999, True, "charging" if session else "plugged_in", session,
                       True, 4000, 2000, 1840 if session else 0, 95, battery_w, None, current, settled)
        return plan_solar(data, settings).amps

    assert plan(500) == 9
    assert plan(-500) == 8
    assert plan(-1500) == 7
    assert plan(-1500, settled=3) == 8
    assert plan(-1500, current=6) == 6
    assert plan(-1500, current=6, settings={**config, "ev_solar_soc_stop": 0}) == 0
    assert plan(0, session=False) == 6
    assert plan(None) == 0

def test_battery_eta():
    assert battery_eta(100, None, 10) == 0
    assert battery_eta(50, 2000, 10) == 158
    assert battery_eta(50, -100, 10) is None
    assert battery_eta(50, 2000, 0) is None


def test_limits_of_grid_charging_the_home_battery():
    def allowed(wanted=True, low=True, age=999, soc=40, fault=False):
        return grid_charge(wanted, low, age, soc, fault)[0]

    assert allowed()
    assert not allowed(wanted=False)
    assert not allowed(fault=True)
    assert not allowed(soc=100)
    assert not allowed(age=10)
    assert allowed(age=10, low=False)


def test_solar_counts_the_house_that_returns_from_the_grid():
    # The house stands on the grid: the inverter shows almost nothing until it gets the house back.
    standing = make_input(pv_w=5800, eps_w=4, source_solar=False)
    assert plan_solar(standing, CONFIG).amps > 7
    returning = replace(standing, returning_w=996)
    assert plan_solar(returning, CONFIG).amps == 7


def test_following_the_battery_does_not_leave_the_grid_without_room_for_the_house():
    config = {**CONFIG, "ev_solar_discharge_w": 1000}
    data = make_input(pv_w=2000, eps_w=4, source_solar=False, battery_w=2000)
    assert plan_solar(data, config).amps == 6
    assert plan_solar(replace(data, returning_w=800), config).amps == 0
