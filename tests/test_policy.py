from dataclasses import replace

from hem.const import CONTROL_DEFAULTS
from hem.departure import plan_departure
from hem.policy import EVInput, EVPlan, plan_ev, plan_solar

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


def test_departure_from_grid_needs_low_tariff():
    window = {"until": 1000, "solar": False}
    data = make_input(source_solar=False, tariff=False)
    plan, finishing = plan_departure(data, EVPlan("night", "x", False, 6), CONFIG, window, 10, 16)
    assert finishing is False and plan.amps == 0
    plan, _ = plan_departure(replace(data, tariff=True), EVPlan("night", "x", False, 6), CONFIG, window, 10, 16)
    assert plan.amps == 16


def test_departure_solar_is_limited_by_preheat_maximum():
    window = {"until": 1000, "solar": True}
    allocation = EVPlan("solar", "ok", True, 16, 5000)
    plan, finishing = plan_departure(make_input(), allocation, CONFIG, window, 10, 0)
    assert finishing is False
    assert plan.amps == CONFIG["ev_preheat_max_a"]
    assert plan.mode == "departure"
