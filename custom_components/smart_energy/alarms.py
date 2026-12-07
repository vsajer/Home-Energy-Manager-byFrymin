"""Interpret configured inverter alarm entities without guessing vendor codes."""

from math import isfinite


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


def alarm_status(legacy_configured, legacy, code_configured, code, text_configured, text, settings):
    statuses = []
    if legacy_configured:
        statuses.append({True: "fault", False: "normal"}.get(legacy, "unknown"))
    for configured, kind, value in ((code_configured, "code", code), (text_configured, "text", text)):
        if not configured:
            continue
        numeric = kind == "code"
        sample = _normalise(value, numeric)
        status = "unknown"
        if sample is not None:
            for candidate in ("fault", "warning", "normal"):
                entries = settings[f"alarm_{kind}_{candidate}"].split(";")
                if any(entry.strip() and sample == _normalise(entry, numeric) for entry in entries):
                    status = candidate
                    break
        statuses.append(status)
    return next((state for state in ("fault", "unknown", "warning", "normal") if state in statuses), "unconfigured")
