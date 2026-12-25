from hem.charge_plan import advance, holds, new_plan, worth_saving


def run(plan, start, seconds, watts=3600, connected=True, step=5):
    for now in range(start, start + seconds + 1, step):
        plan = advance(plan, now, watts, connected)
    return plan


def test_delayed_start_holds_until_its_time():
    plan = new_plan(1000, 600, 3600, None)
    assert holds(advance(plan, 1100, 0, True), 1100) == "Čekám na naplánovaný start"
    assert holds(advance(plan, 1600, 0, True), 1600) is None


def test_stops_after_the_energy_and_stays_stopped():
    plan = run(new_plan(0, 0, None, 1.0), 0, 1100)
    assert plan["done"] == "Dodána nastavená energie"
    assert holds(run(plan, 1105, 100), 1205).startswith("Plán nabíjení skončil")


def test_stops_after_the_time_even_without_power():
    plan = run(new_plan(0, 0, 100, None), 0, 100, watts=None)
    assert plan["done"] == "Uplynul nastavený čas"
    assert plan["kwh"] == 0


def test_unplugging_ends_the_plan_only_once_the_car_was_there():
    waiting = new_plan(0, 600, 100, None)
    assert advance(waiting, 10, 0, False) == waiting
    started = run(new_plan(0, 0, 1000, None), 0, 20)
    assert advance(started, 25, 0, False) is None


def test_a_gap_is_not_counted_and_small_changes_are_not_written():
    plan = advance(new_plan(0, 0, None, 50), 0, 11000, True)
    later = advance(plan, 100_000, 11000, True)
    assert round(later["kwh"], 3) == round(11000 * 60 / 3_600_000, 3)
    assert not worth_saving(plan, advance(plan, 1, 100, True)) or plan["seen"] is False
    assert worth_saving(plan, None)
