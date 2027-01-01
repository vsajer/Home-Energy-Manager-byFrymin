"""Appliances that have their own thermostat.

HEM leaves the plug alone and only tells the thermostat what to aim for: the value
for surplus energy, or the usual one. The thermostat keeps switching the plug.
Free of Home Assistant imports.
"""

from math import isclose, isfinite

# Domain: (attribute that holds the target, service that sets it).
KINDS = {"humidifier": ("humidity", "set_humidity"), "climate": ("temperature", "set_temperature")}
# Domain: (attribute that holds the mode, service that sets it, attribute of the service).
MODES = {"humidifier": ("mode", "set_mode", "mode"), "climate": ("preset_mode", "set_preset_mode", "preset_mode")}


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
    mode = automation.get("thermostat_normal_mode", "")
    if not (isinstance(mode, str) and len(mode) <= 50):
        return False
    shift = automation.get("away_offset", 0)
    if type(shift) not in (int, float) or not -20 <= shift <= 20:
        return False
    entity = automation.get("thermostat")
    if not entity:
        return True
    return (isinstance(entity, str) and len(entity) <= 255 and entity.partition(".")[0] in KINDS
            and all(type(automation.get(key)) in (int, float) and 0 <= automation[key] <= 100
                    for key in ("thermostat_normal", "thermostat_boost")))


def boosted(entity, state, automation):
    """True while a rule value or the ON value is set, None when the thermostat cannot be read."""
    if state is None or state.state in {"unknown", "unavailable"}:
        return None
    if state.state == "off":
        return False
    target = _finite(state.attributes.get(KINDS[entity.partition(".")[0]][0]))
    if target is None:
        return False
    normal = automation.get("thermostat_normal")
    raised = [automation["thermostat_boost"], *(rule.get("reg_value") for rule in automation.get("sentences", []))]
    return any(value is not None and value != normal and isclose(target, value, abs_tol=0.05) for value in raised)


def usual_command(automation):
    """What applies while no rule decides."""
    return {"off": False, "value": automation["thermostat_normal"], "mode": automation.get("thermostat_normal_mode") or None}


def rule_command(rule, automation):
    """What the winning rule asks of the regulator; a "switch off" rule returns it to the usual value."""
    if rule is None or rule.get("action") != "on":
        return usual_command(automation)
    if rule.get("reg_off"):
        return {"off": True, "value": None, "mode": None}
    value, mode = rule.get("reg_value"), rule.get("reg_mode") or None
    if value is None and mode is None:
        value = automation["thermostat_boost"]
    return {"off": False, "value": value, "mode": mode}


def command_calls(entity, state, command):
    """Services still needed to reach the value and mode; switching on and off is decided elsewhere."""
    domain = entity.partition(".")[0]
    calls = []
    attribute, service, name = MODES[domain]
    mode = command["mode"]
    offered = state.attributes.get("preset_modes" if domain == "climate" else "available_modes") or []
    if mode and mode in offered and state.attributes.get(attribute) != mode:
        calls.append((service, {name: mode}))
    # The value goes last: a preset may carry a value of its own.
    attribute, service = KINDS[domain]
    value = command["value"]
    if value is not None:
        current = _finite(state.attributes.get(attribute))
        if calls or current is None or not isclose(current, value, abs_tol=0.05):
            calls.append((service, {attribute: value}))
    return calls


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
