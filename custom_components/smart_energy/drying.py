"""Humidity of a TH zone: when its dehumidifier should run, and when its window is worth opening. No Home Assistant here."""

from datetime import timedelta
from math import exp

HYSTERESIS = 3  # % of relative humidity the room must climb above the target before drying starts again
ADVICE_SURPLUS = 2  # g/m³ of water the outdoor air must hold less, or airing is not worth the heat
AIRED_SECONDS = 4 * 3600  # how long after a proper airing there is no new advice
SHORT_SECONDS = 180


def absolute(temperature, humidity):
    """Grams of water in a cubic metre of air (Magnus formula)."""
    if temperature is None or humidity is None:
        return None
    return round(216.7 * 6.112 * exp(17.62 * temperature / (243.12 + temperature)) * humidity / 100 / (273.15 + temperature), 1)


def program_target(rows, basic, local):
    """The humidity the program asks for at this moment."""
    minute = local.hour * 60 + local.minute

    def minutes(text):
        return int(text[:2]) * 60 + int(text[3:])
    for row in rows:
        start, end = minutes(row["from"]), minutes(row["to"])
        inside = start <= minute < end if start < end else minute >= start or minute < end
        # A window over midnight belongs to the day it began.
        day = (local - timedelta(days=1)).weekday() if start > end and minute < end else local.weekday()
        if inside and day in row["days"]:
            return row["target"]
    return basic


def quiet_hours(zone, local):
    """Whether the quiet time of the zone runs; a window that ends before it starts goes over midnight."""
    if not zone.get("quiet_from"):
        return False
    start, end, now = zone["quiet_from"], zone["quiet_to"], f"{local.hour:02}:{local.minute:02}"
    return start <= now < end if start < end else now >= start or now < end


def decide(zone, *, humidity, target, source, window_open, outdoor, on, gain=None):
    """(should it run, why); None for the first part means HEM leaves it as it is.

    gain: grams of water per m³ the outdoor air holds less than the room, for a heat recovery unit."""
    if zone["dry_window"] and window_open:
        return False, "Okno je otevřené."
    vent = zone.get("vent")
    # A heat recovery unit draws little and dries with the outdoor air: neither its price nor the warmth outside holds it back.
    if not vent and zone["dry_outdoor"] and outdoor is not None and outdoor >= zone["dry_outdoor"]:
        return False, f"Venku je {outdoor:g} °C, stačí větrat."
    if humidity is None:
        return False, "Vlhkost zóny se nehlásí."
    if vent and gain is not None and gain < 1:
        return False, "Venku je stejně vlhko, větrání nepomůže."
    mould = zone["dry_mould"] and humidity >= zone["dry_mould"]
    if source == "solar":
        target = min(target, zone["dry_solar"])
    elif source == "vt" and not vent and not mould and not (on and humidity > target) and humidity < zone["dry_vt"]:
        return False, f"Drahý proud, suším až od {zone['dry_vt']:g} %."
    if humidity >= target + HYSTERESIS or mould or on and humidity > target:
        doing = "Větrám" if vent else "Suším"
        return True, f"{doing} na {target:g} %." if not mould else f"{doing} kvůli plísni."
    return False, f"Vlhkost je v pořádku, cíl {target:g} %."


def advice(*, inside, outside, humidity, window_open, opened_for, since_aired, outdoor_temperature):
    """What to do with the window: {kind, text, minutes} or None. inside and outside are grams of water per m³."""
    if inside is None or outside is None:
        return None
    minutes = 10 if outdoor_temperature is None or outdoor_temperature >= 10 else 6 if outdoor_temperature >= 0 else 3
    gain = inside - outside
    if window_open:
        left = minutes - int(opened_for // 60)
        if left > 0 and gain > .5:
            return {"kind": "airing", "text": f"Ještě {left} min", "minutes": left}
        return {"kind": "close", "text": "Zavři okno", "minutes": 0}
    if humidity is None or humidity < 60:
        return None
    if gain < ADVICE_SURPLUS:
        return {"kind": "no", "text": "Teď nevětrej", "minutes": 0}
    if since_aired is not None and since_aired < AIRED_SECONDS:
        return {"kind": "later", "text": "Vyvětráno", "minutes": 0, "wait": round(AIRED_SECONDS - since_aired)}
    return {"kind": "vent", "text": f"Vyvětrej {minutes} min", "minutes": minutes}
