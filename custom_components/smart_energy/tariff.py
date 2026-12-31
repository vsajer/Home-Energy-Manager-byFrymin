"""Read the low tariff schedule that an HDO sensor publishes in its `schedule` attribute."""

from datetime import datetime

# A day in the schedule ends at 23:59:59, so neighbours may be a moment apart.
GAP_SECONDS = 90
WARN_SECONDS = 48 * 3600


def intervals(schedule):
    """[(start, end, low)] in time order, neighbouring pieces of the same tariff joined."""
    rows = []
    for item in schedule if isinstance(schedule, list) else []:
        try:
            start = datetime.fromisoformat(item["start"]).timestamp()
            end = datetime.fromisoformat(item["end"]).timestamp()
            low = {"NT": True, "VT": False}[item["tariff"]]
        except (KeyError, TypeError, ValueError):
            continue
        if end > start:
            rows.append((start, end, low))
    joined = []
    for start, end, low in sorted(rows):
        if joined and joined[-1][2] == low and start - joined[-1][1] <= GAP_SECONDS:
            joined[-1] = (joined[-1][0], max(end, joined[-1][1]), low)
        else:
            joined.append((start, end, low))
    return joined


def day(rows, start):
    """[(from, to, "nt" or "vt")] in minutes of the day that begins at the given time."""
    return [(max(0, round((begin - start) / 60)), min(1440, round((end - start) / 60)), "nt" if low else "vt")
            for begin, end, low in rows if end > start and begin < start + 86400]


def plan(rows, now):
    """What applies now and what comes, or None without a usable schedule.

    The night window is the longest stretch of low tariff left within the next day.
    """
    if not rows:
        return None
    current = next((row for row in reversed(rows) if row[0] <= now < row[1] + GAP_SECONDS), None)
    lows = [(max(start, now), end, start) for start, end, low in rows if low and end > now and start < now + 86400]
    night = max(lows, key=lambda row: row[1] - row[0], default=None)
    coming = next((row for row in lows if row[2] > now), None)
    return {
        "low": None if current is None else current[2],
        "until": None if current is None else current[1],
        "next_low_start": None if coming is None else coming[0],
        "next_low_end": None if coming is None else coming[1],
        "night_start": None if night is None else night[0],
        "night_end": None if night is None else night[1],
        "valid_until": rows[-1][1],
    }


def level(found, valid_flag, now):
    """None while the data can be trusted for long enough, else "soon" or "expired"."""
    if valid_flag is False or found is not None and found["low"] is None:
        return "expired"
    if found is not None and found["valid_until"] - now < WARN_SECONDS:
        return "soon"
    return None
