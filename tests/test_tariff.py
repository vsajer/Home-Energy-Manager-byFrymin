from datetime import datetime

from hem.tariff import intervals, level, plan


def item(start, end, tariff):
    return {"start": f"2026-12-{start}+01:00", "end": f"2026-12-{end}+01:00", "tariff": tariff}


def at(text):
    return datetime.fromisoformat(f"2026-12-{text}+01:00").timestamp()


SCHEDULE = [
    item("25T13:40:00", "25T16:41:00", "NT"),
    item("25T16:41:00", "25T23:10:00", "VT"),
    item("25T23:10:00", "25T23:59:59", "NT"),
    item("26T00:00:00", "26T04:11:00", "NT"),
    item("26T04:11:00", "26T13:40:00", "VT"),
    {"start": "nonsense", "end": "26T13:40:00", "tariff": "NT"},
]


def test_night_is_joined_over_midnight():
    found = plan(intervals(SCHEDULE), at("25T20:00:00"))
    assert found["low"] is False and found["until"] == at("25T23:10:00")
    assert (found["night_start"], found["night_end"]) == (at("25T23:10:00"), at("26T04:11:00"))
    assert found["next_low_start"] == at("25T23:10:00")


def test_running_night_counts_only_what_is_left():
    found = plan(intervals(SCHEDULE), at("26T01:00:00"))
    assert found["low"] is True
    assert (found["night_start"], found["night_end"]) == (at("26T01:00:00"), at("26T04:11:00"))


def test_data_expire():
    rows = intervals(SCHEDULE)
    assert level(plan(rows, at("25T20:00:00")), True, at("25T20:00:00")) == "soon"
    late = at("27T10:00:00")
    assert level(plan(rows, late), True, late) == "expired"
    assert level(None, False, late) == "expired"
    assert level(None, None, late) is None
    assert plan(intervals(None), late) is None
