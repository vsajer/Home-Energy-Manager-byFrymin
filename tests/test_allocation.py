from hem.allocation import allocate
from hem.const import CONTROL_DEFAULTS
from hem.outlets import Outlet, plan_outlets, ranked_outlets
from hem.policy import EVInput
from hem.priority import PriorityScores, ranking_key

CONFIG = {**CONTROL_DEFAULTS, "control_ev": True, "control_outlets": True}


def ev_input(**overrides):
    base = dict(solar=True, night=False, tariff=False, tariff_age=0, connected=True, status="waiting",
                session=False, source_solar=True, pv_w=9000, eps_w=1000, ev_w=0, soc=80)
    base.update(overrides)
    return EVInput(**base)


def outlet(entity, *, priority=-1, watts=500, on=False, age=1000, enabled=True, **extra):
    return Outlet(entity=entity, priority=priority, watts=watts, enabled=enabled, min_on_s=0,
                  min_off_s=0, on=on, age=age, **extra)


def test_overload_sheds_the_lowest_ranked_running_outlet():
    outlets = [outlet("switch.a", priority=0, on=True), outlet("switch.b", priority=-3, on=True)]
    plan = plan_outlets(outlets, 9000, 6000, 3000, 5500)
    assert plan.turn_off == "switch.b"
    assert "switch.a" in plan.targets


def test_outlet_starts_only_with_measured_headroom():
    outlets = [outlet("switch.a", watts=1000)]
    # headroom = min(9000 - 1000 - 3000, 5500 - 1000) = 4500 W
    assert plan_outlets(outlets, 9000, 1000, 3000, 5500).turn_on == "switch.a"
    assert plan_outlets(outlets, 4500, 1000, 3000, 5500).turn_on is None


def test_missing_measurements_keep_the_current_state():
    outlets = [outlet("switch.a", on=True)]
    plan = plan_outlets(outlets, None, 1000, 3000, 5500)
    assert plan.turn_on is None and plan.turn_off is None
    assert plan.targets == frozenset({"switch.a"})


def test_ranked_outlets_skips_disabled_unavailable_and_always_on():
    outlets = [outlet("switch.a"), outlet("switch.b", enabled=False), outlet("switch.c", on=None),
               outlet("switch.d", priority=3)]
    assert [item.entity for item in ranked_outlets(outlets)] == ["switch.a"]


def test_allocation_without_measurements_returns_observed_plan():
    plan, boiler, outlet_plan = allocate(ev_input(pv_w=None), CONFIG, [], False, False)
    assert plan.amps == 0
    assert boiler is False
    assert outlet_plan.turn_on is None


def test_allocation_gives_ev_the_surplus_when_alone():
    plan, _, _ = allocate(ev_input(), CONFIG, [], False, False)
    assert plan.mode == "solar" and plan.amps and plan.amps >= 6


def test_allocation_never_exceeds_inverter_limit_for_ev():
    config = {**CONFIG, "inverter_limit_w": 2500, "eps_reserve_w": 200}
    plan, _, _ = allocate(ev_input(pv_w=20000, eps_w=1500), config, [], False, False)
    # only 800 W of inverter headroom remains, below the 6 A start requirement
    assert plan.amps == 0


def test_boiler_waits_when_ev_with_higher_rank_takes_surplus():
    config = {**CONFIG, "control_boiler": True, "ev_priority": 3, "boiler_priority": -3, "boiler_w": 2000}
    # surplus = min(9000-1000-3000, 5300-1000) = 4300 W: the EV (16 A) leaves no room for 2 kW.
    _, boiler, _ = allocate(ev_input(), config, [], True, False)
    assert boiler is False


def test_priority_ranking_prefers_higher_base_then_running():
    scores = {}
    keys = sorted([("a", -1, False), ("b", 2, False), ("c", -1, True)],
                  key=lambda item: ranking_key(scores, item[0], item[1], item[2]))
    assert [item[0] for item in keys] == ["b", "c", "a"]


def test_fixed_order_scores_equal_base_priority():
    scores = PriorityScores()
    config = {**CONFIG, "priority_fixed_order": True}
    loads = {"ev": (2, 1380, False, 0, True), "boiler": (-2, 2000, False, 0, True)}
    result = scores.evaluate(config, loads, headroom=5000, eps=1000, source_ready=True, solar_source=True,
                             solar_requested=True, tariff=False, departure=False, boiler_heating=False, now=0)
    assert result["ev"]["score"] == 2
    assert result["boiler"]["score"] == -2
