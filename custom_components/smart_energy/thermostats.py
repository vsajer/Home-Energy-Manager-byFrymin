"""Appliances that have their own thermostat.

HEM leaves the plug alone and only tells the thermostat what to aim for: the value
for surplus energy, or the usual one. The thermostat keeps switching the plug.
Free of Home Assistant imports.
"""

from math import isclose, isfinite

# Domain: (attribute that holds the target, service that sets it).
KINDS = {"humidifier": ("humidity", "set_humidity"), "climate": ("temperature", "set_temperature")}


def _finite(value):
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if isfinite(result) else None


def thermostat_of(automation):
    return (automation or {}).get("thermostat") or None


def valid_thermostat(automation):
    window = automation.get("thermostat_window")
    if window and not (isinstance(window, str) and len(window) <= 255 and window.startswith("binary_sensor.")):
        return False
    entity = automation.get("thermostat")
    if not entity:
        return True
    return (isinstance(entity, str) and len(entity) <= 255 and entity.partition(".")[0] in KINDS
            and all(type(automation.get(key)) in (int, float) and 0 <= automation[key] <= 100
                    for key in ("thermostat_normal", "thermostat_boost")))


def boosted(entity, state, automation):
    """True while the surplus value is set, None when the thermostat cannot be read."""
    if state is None or state.state in {"unknown", "unavailable"}:
        return None
    if state.state == "off":
        return False
    target = _finite(state.attributes.get(KINDS[entity.partition(".")[0]][0]))
    return target is not None and isclose(target, automation["thermostat_boost"], abs_tol=0.05)


def window_of(automation):
    return (automation or {}).get("thermostat_window") if thermostat_of(automation) else None


def window_open(state):
    """An unreadable window sensor does not block; the thermostat keeps its own limits."""
    return state is not None and state.state == "on"


def target_call(entity, automation, boost):
    """Service and data that set the surplus or the usual value."""
    attribute, service = KINDS[entity.partition(".")[0]]
    return service, {attribute: automation["thermostat_boost" if boost else "thermostat_normal"]}


def overload_hold(held, drawing, eps_w, limit_w, watts, clear_since, clock, recovery_s):
    """Return (held, clear_since): keep the thermostat off until there is room again."""
    if eps_w is None:
        return held, None
    if drawing and eps_w > limit_w:
        return True, None
    if not held:
        return False, None
    if eps_w > limit_w - watts:
        return True, None
    clear_since = clock if clear_since is None else clear_since
    return (False, None) if clock - clear_since >= recovery_s else (True, clear_since)
