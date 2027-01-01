"""The daily review: what is counted, what is called worse and what one change is proposed."""

from datetime import date, timedelta

from hem.review import Review

START = date(2027, 1, 1)
CONTROL = {"min_run": 30, "overshoot": .5}


def day(index):
    return (START + timedelta(days=index)).isoformat()


def filled(days, *, starts=4, short=0, gas=8.0, over=.1, over_max=.4, kwh=1.0):
    review = Review()
    for index in range(days):
        review.days[day(index)] = {"whole": True, "gas": gas, "starts": starts, "short": short, "out_sum": 4, "out_n": 1,
                                   "over_sum": over, "over_n": 1, "over_max": over_max,
                                   "appliances": {"switch.fridge": ["Lednice", kwh]}}
    return review


def test_a_day_is_collected_from_looks():
    review = Review()
    review.look(day(0), 60, burner=True, now=0, gas=1.0, outside=4, over=-.2, appliances=[("a", "A", .5)])
    review.look(day(0), 120, burner=False, now=60, gas=2.0, outside=6, over=.8, appliances=[("a", "A", None)])
    review.look(day(0), 180, burner=True, water=True, now=70)
    row = review.days[day(0)]
    assert (row["whole"], row["starts"], row["short"], row["gas"]) == (True, 1, 1, 2.0)
    assert row["over_max"] == .8 and row["appliances"] == {"a": ["A", .5]}
    late = Review()
    late.look(day(0), 40000)
    assert not late.days[day(0)]["whole"]


def test_a_worse_day_is_told():
    review = filled(8)
    review.days[day(7)].update(gas=12.0, starts=30, appliances={"switch.fridge": ["Lednice", 2.0]})
    texts = [text for kind, text in review.findings(day(8))[1] if kind == "worse"]
    assert len(texts) == 3 and "50 %" in texts[0] and "30×" in texts[1] and "Lednice" in texts[2]


def test_no_proposal_before_a_week_is_watched():
    review = filled(6, starts=20, short=10)
    assert review.report(day(6), CONTROL)["proposal"] is None
    assert "po 7 celých dnech" in review.report(day(6), CONTROL)["note"]


def test_short_runs_propose_a_longer_run_and_a_refusal_rests_a_week():
    review = filled(8, starts=20, short=10)
    proposal = review.report(day(8), CONTROL)["proposal"]
    assert (proposal["setting"], proposal["from"], proposal["to"]) == ("min_run", 30, 45)
    review.refuse(day(8), proposal)
    assert review.report(day(9), CONTROL)["proposal"] is None
    assert review.report(day(16), CONTROL)["proposal"] is not None


def test_nothing_past_the_limits_and_nothing_without_heating_control():
    review = filled(8, starts=20, short=10)
    assert review.report(day(8), {"min_run": 60, "overshoot": .3})["proposal"] is None
    assert review.report(day(8), {})["proposal"] is None


def test_an_applied_change_is_watched_and_offered_back_when_worse():
    review = filled(8, over_max=1.5)
    proposal = review.propose(day(8), CONTROL)
    assert (proposal["setting"], proposal["to"]) == ("overshoot", .3)
    review.accept(day(8), proposal)
    worse = filled(20, gas=10.0, over_max=1.5)
    for index in range(9, 17):
        review.days[day(index)] = worse.days[day(index)]
    assert review.propose(day(12), {"overshoot": .3}) is None
    back = review.propose(day(17), {"overshoot": .3})
    assert back["revert"] and (back["from"], back["to"]) == (.3, .5)


def test_the_model_adds_a_proposal_held_to_the_limits():
    review = filled(4)
    assert "Lednice" in review.question(day(4), CONTROL) and filled(2).question(day(2), CONTROL) is None
    review.answer(day(4), {"advice": "Zkus delší běh.", "setting": "min_run", "value": 500, "why": "Krátké běhy."})
    report = review.report(day(4), CONTROL)
    assert report["advice"] == "Zkus delší běh."
    assert (report["proposal"]["from"], report["proposal"]["to"]) == (30, 60)
    assert review.report(day(5), CONTROL)["proposal"] is None  # yesterday's answer is not repeated
    review.refuse(day(4), report["proposal"])
    assert review.report(day(4), CONTROL)["proposal"] is None


def test_the_model_cannot_touch_anything_else():
    review = filled(4)
    for data in ({"setting": "max_flow", "value": 80}, {"setting": "min_run", "value": "60"}, None):
        review.answer(day(4), data)
        assert review.report(day(4), CONTROL)["proposal"] is None
