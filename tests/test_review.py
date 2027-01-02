"""The daily review: what is counted, what is called worse and what one change is proposed."""

from datetime import date, timedelta

from hem.review import Review, sentences, sentences_question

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
    review.look(day(0), 60, burner=True, now=0, gas=1.0, outside=4, over=-.2, appliances=[("a", "A", .5, False)],
                energy={"grid_kwh": 1.0, "grid_kc": None})
    review.look(day(0), 120, burner=False, now=60, gas=2.0, outside=6, over=.8, appliances=[("a", "A", None, True)],
                energy={"grid_kwh": .4})
    review.look(day(0), 180, burner=True, water=True, now=70, appliances=[("a", "A", None, True)])
    row = review.days[day(0)]
    assert (row["whole"], row["starts"], row["short"], row["gas"]) == (True, 1, 1, 2.0)
    assert row["over_max"] == .8 and row["appliances"] == {"a": ["A", .5, 1]} and row["grid_kwh"] == 1.0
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


KNOBS = {"min_off_s:switch.washer": {"name": "nejkratší pauzu (Pračka)", "unit": "s", "now": 60, "low": 0, "high": 3600,
                                     "reach": 300, "whole": True},
         "priority:switch.washer": {"name": "prioritu (Pračka)", "unit": "", "now": -1, "low": -3, "high": 2,
                                    "reach": 1, "whole": True}}


def powered(days, *, kc=20.0, times=5):
    review = filled(days)
    for row in review.days.values():
        row.update(house_kwh=12.0, grid_kwh=kc / 5, grid_kc=kc, appliances={"switch.washer": ["Pračka", 1.0, times]})
    return review


def test_costs_and_switching_far_above_usual_are_told():
    review = powered(8)
    review.days[day(7)].update(grid_kc=60.0, appliances={"switch.washer": ["Pračka", 1.0, 40]})
    texts = [text for kind, text in review.findings(day(8))[1] if kind == "worse"]
    assert any("60 Kč" in text for text in texts) and any("40×" in text for text in texts)


def test_the_model_may_propose_a_time_or_a_priority_within_its_reach():
    review = powered(4)
    assert "Pračka" in review.question(day(4), CONTROL, KNOBS)
    review.answer(day(4), {"setting": "min_off_s:switch.washer", "value": 5000, "why": "Často spíná."})
    proposal = review.report(day(4), CONTROL, KNOBS)["proposal"]
    assert (proposal["from"], proposal["to"]) == (60, 360) and "Pračka" in proposal["text"]
    review.answer(day(4), {"setting": "priority:switch.washer", "value": 2})
    assert review.report(day(4), CONTROL, KNOBS)["proposal"]["to"] == 0
    review.answer(day(4), {"setting": "priority:switch.other", "value": 1})
    assert review.report(day(4), CONTROL, KNOBS)["proposal"] is None


def test_a_change_of_consumption_is_judged_by_the_cost_from_the_grid():
    review = powered(8)
    review.answer(day(8), {"setting": "min_off_s:switch.washer", "value": 360})
    proposal = review.report(day(8), CONTROL, KNOBS)["proposal"]
    review.accept(day(8), proposal)
    assert (review.applied["metric"], review.applied["before"]) == ("grid_kc", 20.0)
    later = powered(20, kc=40.0)
    for index in range(9, 17):
        review.days[day(index)] = later.days[day(index)]
    changed = {**KNOBS, "min_off_s:switch.washer": {**KNOBS["min_off_s:switch.washer"], "now": 360}}
    back = review.propose(day(17), CONTROL, changed)
    assert back["revert"] and (back["from"], back["to"]) == (360, 60) and "100 %" in back["why"]


def test_a_windier_day_is_told_and_the_wind_kept_with_a_change():
    review = filled(8)
    for row in review.days.values():
        row.update(wind_sum=100.0, wind_n=10)
    review.days[day(7)].update(wind_sum=250.0)
    texts = [text for _, text in review.findings(day(8))[1]]
    assert any("vítr 25 km/h" in text for text in texts) and any("Foukalo víc" in text for text in texts)
    review.answer(day(8), {"setting": "min_run", "value": 45})
    review.accept(day(8), review.report(day(8), CONTROL)["proposal"])
    assert review.applied["wind"] > 10


def test_airings_are_told_and_asked_about():
    review = filled(8)
    airing = {"at": 100, "seconds": 120, "planned": 3, "before": 66, "after": 66}
    review.look(day(7), 60, airings=[("Kuchyň", airing)])
    # The humidity after it comes late; the same airing is not counted twice.
    review.look(day(7), 120, airings=[("Kuchyň", {**airing, "after": 55})])
    assert ("info", "Větralo se 1×, celkem 2 min.") in review.findings(day(8))[1]
    question = review.question(day(8), CONTROL)
    assert '"vetrani": [{"mistnost": "Kuchyň", "minuty": 2.0, "doporuceno": 3, "vlhkost_pred": 66, "vlhkost_po": 55}]' in question


def test_the_sentences_of_the_model_are_short_lines():
    found = sentences("- Doma je 20 °C.\n\n2. Baterie je plná.\n3 okna jsou otevřená.\na\nb\nc\nd")
    assert found == ["Doma je 20 °C.", "Baterie je plná.", "3 okna jsou otevřená.", "a", "b", "c", "d"]
    assert sentences(None) == []
    assert sentences("Venku je 5,5 °C. Ložnice má 18 °C. 3 okna jsou otevřená! Dnes 3. ledna fouká.") == [
        "Venku je 5,5 °C.", "Ložnice má 18 °C.", "3 okna jsou otevřená!", "Dnes 3. ledna fouká."]
    assert "Kuchyň" in sentences_question({"mistnosti": ["Kuchyň"]}, {})

