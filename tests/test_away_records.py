from datetime import datetime, timezone

from hem.programs import away_allowed, clean_rows

ROWS = [{"days": list(range(7)), "at": "06:00", "target": 22, "away": False},
        {"days": list(range(7)), "at": "22:00", "target": 20}]


def test_only_the_ban_is_kept():
    cleaned = clean_rows(ROWS, 5, 28)
    assert cleaned[0]["away"] is False and "away" not in cleaned[1]


def test_the_record_in_force_decides():
    rows = clean_rows(ROWS, 5, 28)
    assert not away_allowed(rows, datetime(2027, 1, 1, 12, tzinfo=timezone.utc))
    assert away_allowed(rows, datetime(2027, 1, 1, 23, tzinfo=timezone.utc))
    # Over midnight the record of the evening still holds.
    assert away_allowed(rows, datetime(2027, 1, 2, 3, tzinfo=timezone.utc))
    assert away_allowed([], datetime(2027, 1, 1, 12, tzinfo=timezone.utc))
