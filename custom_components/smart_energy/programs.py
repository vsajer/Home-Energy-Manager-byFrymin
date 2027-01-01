"""Time axes. A record says from when a value holds; it holds until the next record, over midnight and over days.

A record is {days, at, offset, target}: at is a time "HH:MM", "sunrise" or "sunset", offset moves it by minutes and
target is the value to keep, or None for OFF. away False forbids the step down for an empty house or room while the
record holds, away_offset is the step of that record in Away, in the unit of the axis. No Home Assistant here; __init__ hands in the sun of the house.
"""

from datetime import datetime, time, timedelta
from math import isfinite
from re import fullmatch

SUN_EVENTS = ("sunrise", "sunset")
# Minutes after midnight used where nothing tells when the sun rises and sets.
SUN = {"sunrise": 360, "sunset": 1080}
ALL_DAYS = list(range(7))
LIMIT = 80

_sun = [lambda day: SUN]


def use_sun(source):
    """source(date) -> {"sunrise": minute, "sunset": minute} of that day."""
    _sun[0] = source


def _clock(value):
    if not isinstance(value, str) or not fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
        raise ValueError("Neplatný čas programu.")
    return value


def _minutes(text):
    return int(text[:2]) * 60 + int(text[3:])


def _value(value, low, high, label):
    if value is None:
        return None
    if type(value) not in (int, float) or not isfinite(value) or not low <= value <= high:
        raise ValueError(f"Neplatná hodnota: {label}.")
    return value


def _days(value):
    if not isinstance(value, list) or not value or any(type(day) is not int or not 0 <= day <= 6 for day in value):
        raise ValueError("Program potřebuje aspoň jeden den.")
    return sorted(set(value))


def record(at, target, days=ALL_DAYS, offset=0):
    return {"days": list(days), "at": at, "offset": offset, "target": target}


def _from_windows(windows, base, quiet):
    """The older way, stretches from and to with a basic value between them, said as records. quiet: (from, to) of OFF."""
    def on_day(day):
        spans = []
        for before in (1, 0):
            for days, start, end, target, over in windows:
                if (day - before) % 7 in days:
                    begin = start - before * 1440
                    spans.append((over, begin, begin + ((end - start) % 1440 or 1440), target))
        edges = sorted({0, *(edge for _over, begin, end, _target in spans for edge in (begin, end) if 0 < edge < 1440)})
        # Quiet time wins over everything; else of two stretches the one that began later counts.
        return [(edge, max(((over, begin, value) for over, begin, end, value in spans if begin <= edge < end),
                           default=(0, 0, base), key=lambda item: item[:2])[2]) for edge in edges]

    if quiet:
        windows = [*((days, start, end, target, 0) for days, start, end, target in windows),
                   (ALL_DAYS, _minutes(quiet[0]), _minutes(quiet[1]), None, 1)]
    else:
        windows = [(days, start, end, target, 0) for days, start, end, target in windows]
    week = [on_day(day) for day in ALL_DAYS]
    found = {}
    for day in ALL_DAYS:
        last = week[day - 1][-1][1]
        for edge, value in week[day]:
            if value != last:
                found.setdefault((edge, value), []).append(day)
            last = value
    if not found:
        return [record("00:00", week[0][0][1])]
    return [record(f"{edge // 60:02}:{edge % 60:02}", value, days) for (edge, value), days in sorted(found.items(), key=lambda item: item[0][0])]


def clean_rows(raw, low, high, label="teplota programu", base=None, quiet=None, step=(-10, 10)):
    """Records of an axis; rows of the older form are converted. With a basic value the axis is never left empty."""
    if not isinstance(raw, list) or len(raw) > LIMIT or any(not isinstance(item, dict) for item in raw):
        raise ValueError("Neplatný seznam: program.")
    if raw and any("from" in item for item in raw):
        windows = []
        for item in raw:
            start, end = _clock(item.get("from")), _clock(item.get("to"))
            if start == end:
                raise ValueError("Začátek a konec programu musí být různé.")
            windows.append((_days(item.get("days")), _minutes(start), _minutes(end), _value(item.get("target"), low, high, label)))
        return _from_windows(windows, base, quiet)
    if not raw:
        return [] if base is None else _from_windows([], base, quiet)
    rows = []
    for item in raw:
        at = item.get("at")
        offset = item.get("offset", 0)
        if at not in SUN_EVENTS:
            at, offset = _clock(at), 0
        elif type(offset) is not int or not -720 <= offset <= 720:
            raise ValueError("Posun od slunce může být nejvýš 720 minut.")
        rows.append(record(at, _value(item.get("target"), low, high, label), _days(item.get("days")), offset))
        # Only the ban is written down, allowed is the usual.
        if item.get("away") is False:
            rows[-1]["away"] = False
        if item.get("away_offset") is not None:
            rows[-1]["away_offset"] = _value(item["away_offset"], *step, "posun v režimu PRYČ")
    return rows


def minute_of(row, day):
    """Minutes after midnight of a date at which the record begins."""
    if row["at"] in SUN_EVENTS:
        return min(1439, max(0, _sun[0](day)[row["at"]] + row["offset"]))
    return _minutes(row["at"])


def _moments(rows, now):
    """[(moment, value)] around now, in order; of two at the same moment the later in the list counts."""
    found = {}
    for offset in range(-8, 9):
        day = now.date() + timedelta(days=offset)
        for row in rows:
            if day.weekday() in row["days"]:
                found[datetime.combine(day, time(), now.tzinfo) + timedelta(minutes=minute_of(row, day))] = row["target"]
    return sorted(found.items())


def stretch(rows, now):
    """(value now, since when, until when, the value after it) of a non-empty axis."""
    changes, last = [], object()
    moments = _moments(rows, now)
    for moment, value in moments:
        if value != last:
            changes.append((moment, value))
            last = value
    # The first moment only tells where the scan started, not that something changed there.
    past = [item for item in changes if item[0] <= now]
    current = past[-1][1] if past else moments[-1][1]
    since = past[-1][0] if len(past) > 1 else None
    after = next((item for item in changes if item[0] > now), None)
    return current, since, after[0] if after else None, after[1] if after else None


def value_at(rows, now, basic=None):
    """What the axis says now; basic where it has no record at all."""
    return stretch(rows, now)[0] if rows else basic


def away_allowed(rows, now):
    """Whether the record that holds now lets an empty house or room lower the value."""
    return record_at(rows, now).get("away", True)


def away_offset(rows, now, usual):
    """The step down of the record that holds now; the usual one where it says nothing."""
    return record_at(rows, now).get("away_offset", usual)


def record_at(rows, now):
    """The record that holds now, {} for an axis without one."""
    found = {}
    for offset in range(-8, 1):
        day = now.date() + timedelta(days=offset)
        for row in rows:
            if day.weekday() in row["days"]:
                found[datetime.combine(day, time(), now.tzinfo) + timedelta(minutes=minute_of(row, day))] = row
    past = [moment for moment in found if moment <= now]
    return found[max(past)] if past else {}


def resting(rows, now, value):
    """Whether this is the lowest value of an axis that changes: night, as far as the axis tells."""
    values = {row["target"] if row["target"] is not None else 0 for row in rows}
    return len(values) > 1 and value <= min(values)
