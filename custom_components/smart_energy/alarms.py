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


def active_warning(value):
    """A dedicated warning entity reports a warning whenever it says anything but "nothing"."""
    return value is not None and _normalise(value, False) not in {"", "0", "0.0", "none", "unknown", "unavailable"}


def alarm_status(legacy_configured, legacy, code_configured, code, status_configured, state, warnings, settings):
    statuses = ["warning"] if any(active_warning(value) for value in warnings) else []
    if legacy_configured:
        statuses.append({True: "fault", False: "normal"}.get(legacy, "unknown"))
    # The operating status counts only once the user has listed at least one value for it,
    # so an installation that merely displays it keeps working unchanged.
    status_configured = status_configured and any(
        settings[f"alarm_status_{level}"].strip() for level in ("fault", "warning", "normal"))
    for configured, kind, value in ((code_configured, "code", code), (status_configured, "status", state)):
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
