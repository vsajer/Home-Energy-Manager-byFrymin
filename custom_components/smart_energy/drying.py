"""Humidity of a TH zone: when its dehumidifier should run, and when its window is worth opening. No Home Assistant here."""

from math import ceil, exp, log, sqrt

HYSTERESIS = 3  # % of relative humidity the room must climb above the target before drying starts again
ADVICE_SURPLUS = 2  # g/m³ of water the outdoor air must hold less, or airing is not worth the heat
AIRED_SECONDS = 4 * 3600  # how long after a proper airing there is no new advice
SHORT_SECONDS = 60  # a window open at least this long was an airing, however long had been advised
COMFORT_HUMIDITY = 50  # % of relative humidity an airing aims for
AIRING_MINUTES = 3, 15


def absolute(temperature, humidity):
    """Grams of water in a cubic metre of air (Magnus formula)."""
    if temperature is None or humidity is None:
        return None
    return round(216.7 * 6.112 * exp(17.62 * temperature / (243.12 + temperature)) * humidity / 100 / (273.15 + temperature), 1)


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


def airing_minutes(inside, outside, temperature, outdoor_temperature, wind=None):
    """The shortest airing with the window wide open that brings the room to a comfortable humidity.

    The air changes the faster the colder it is outside and the more it blows; wind in km/h."""
    if temperature is None or outdoor_temperature is None or inside is None or outside is None or inside <= outside:
        return 10 if outdoor_temperature is None or outdoor_temperature >= 10 else 6 if outdoor_temperature >= 0 else 3
    share = min(max((inside - absolute(temperature, COMFORT_HUMIDITY)) / (inside - outside), .3), .9)
    changes = 5 * sqrt(max(temperature - outdoor_temperature, 1)) + min(wind or 0, 30) / 2  # of the air in an hour
    return min(max(ceil(-log(1 - share) / changes * 60), AIRING_MINUTES[0]), AIRING_MINUTES[1])


def advice(*, inside, outside, humidity, window_open, opened_for, since_aired, outdoor_temperature, temperature=None, wind=None, planned=None):
    """What to do with the window: {kind, text, minutes} or None. inside and outside are grams of water per m³."""
    if inside is None or outside is None:
        return None
    # An open window keeps the length counted when it was opened: the sensors change while it airs.
    minutes = planned or airing_minutes(inside, outside, temperature, outdoor_temperature, wind)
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
