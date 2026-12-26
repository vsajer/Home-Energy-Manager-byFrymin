"""Interpret configured inverter alarm entities without guessing vendor codes."""

from math import isfinite
from operator import ge, gt, le, lt
import re


def _normalise(value, numeric):
    if value is None:
        return None
    if not numeric:
        return " ".join(str(value).casefold().split())
    try:
        number = float(value)
        return number if isfinite(number) else None
    except (ValueError, TypeError):
        return None


def active_warning(value):
    """A dedicated warning entity reports a warning whenever it says anything but "nothing"."""
    return value is not None and _normalise(value, False) not in {"", "0", "0.0", "none", "unknown", "unavailable"}


LEVELS = ("fault", "warning", "normal")
COMPARE = re.compile(r"^(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$")
OPERATORS = {">": gt, ">=": ge, "<": lt, "<=": le}


def _entries(settings, kind, level):
    return [item.strip() for item in settings.get(f"alarm_{kind}_{level}", "").split(";") if item.strip()]


def _listed(settings, kind):
    return any(_entries(settings, kind, level) for level in LEVELS)


def _rate(settings, kind, value):
    """Exact values win over comparisons, and the stricter level wins within each."""
    if value is None:
        return "unknown"
    number = _normalise(value, True)
    for level in LEVELS:
        for entry in _entries(settings, kind, level):
            if COMPARE.match(entry):
                continue
            wanted = _normalise(entry, True)
            same = number == wanted if number is not None and wanted is not None else (
                _normalise(value, False) == _normalise(entry, False))
            if same:
                return level
    for level in LEVELS:
        for entry in _entries(settings, kind, level):
            found = COMPARE.match(entry)
            if found and number is not None and OPERATORS[found[1]](number, float(found[2])):
                return level
    return "unknown"


def alarm_status(legacy_configured, legacy, code_configured, code, status_configured, state, warnings, settings,
                 warn_configured=False, warn=None):
    # A warning signal with listed values is rated like the others; without them anything but "nothing" warns.
    rated_warning = warn_configured and _listed(settings, "warn")
    statuses = ["warning"] if not rated_warning and any(active_warning(value) for value in warnings) else []
    if legacy_configured:
        statuses.append({True: "fault", False: "normal"}.get(legacy, "unknown"))
    if code_configured:
        statuses.append(_rate(settings, "code", code if _normalise(code, True) is not None else None))
    # The operating status counts only once the user has listed at least one value for it,
    # so an installation that merely displays it keeps working unchanged.
    if status_configured and _listed(settings, "status"):
        statuses.append(_rate(settings, "status", state))
    if rated_warning:
        statuses.append(_rate(settings, "warn", "0" if warn == "" else warn))
    return next((level for level in ("fault", "unknown", "warning", "normal") if level in statuses), "unconfigured")


def code_and_text(code, text):
    """The code and its text, without repeating a code the inverter's text already starts with."""
    parts = [str(part).strip() for part in (code, text) if part not in (None, "")]
    if len(parts) == 2 and (parts[1] == parts[0]
                            or parts[1].startswith(tuple(parts[0] + mark for mark in (" ", ":", "-", "–")))):
        return parts[1:]
    return parts


def code_name(names, value):
    """The user's own text for a code, written as "302 = Low battery; 401 = Fan"."""
    sample = _normalise(value, False)
    for item in (names or "").split(";"):
        code, separator, name = item.partition("=")
        if separator and sample is not None and _normalise(code, False) == sample:
            return name.strip()
    return None
