"""Units and state semantics for the signals used by HEM."""

from math import isfinite


POWER_UNITS = {"W": 1, "kW": 1000, "MW": 1000000}
QUANTITIES = {
    "power": {"label": "W, kW, MW", "classes": ("power",), "factors": POWER_UNITS},
    "current": {"label": "A, mA", "classes": ("current",), "factors": {"A": 1, "mA": .001}},
    "voltage": {"label": "V, mV", "classes": ("voltage",), "factors": {"V": 1, "mV": .001}},
    "setpoint": {"label": "A", "classes": ("current",), "factors": {"A": 1}},
    "energy": {"label": "Wh, kWh, MWh", "classes": ("energy",), "factors": {"Wh": .001, "kWh": 1, "MWh": 1000}},
    "percent": {"label": "%", "classes": ("battery",), "factors": {"%": 1}},
    "duration": {"label": "s, min, h, d", "classes": ("duration",), "factors": {"s": 1 / 60, "min": 1, "h": 60, "d": 1440}},
    "distance": {"label": "km, mi", "classes": ("distance",), "factors": {"km": 1, "mi": 1.609344}},
    "temperature": {"label": "°C, °F", "classes": ("temperature",), "factors": {"°C": 1, "°F": 5 / 9}},
}
ROLE_QUANTITIES = {
    **dict.fromkeys(("pv", "eps", "overload", "ev_power", "boiler_power", "battery_power", "grid_power",
                     "house_bypass_power"), "power"),
    **dict.fromkeys(("grid_current", "grid_current_l2", "grid_current_l3"), "current"),
    **dict.fromkeys(("pv_energy_today", "pv_forecast_today", "ev_energy_today", "boiler_energy_today",
                     "battery_charge_today", "battery_discharge_today"), "energy"),
    "eps_voltage": "voltage",
    "inverter_temperature": "temperature",
    "current": "setpoint", "battery_charge_current": "setpoint", "eta": "duration", "soc": "percent", "ev_soc": "percent",
    "ev_target_soc": "percent", "ev_range": "distance",
}


def quantity_spec(role):
    return QUANTITIES.get(ROLE_QUANTITIES.get(role))


def unit_factor(state, kind):
    spec = QUANTITIES[kind]
    device_class = state.attributes.get("device_class")
    if device_class and device_class not in spec["classes"]:
        return None
    return spec["factors"].get(state.attributes.get("unit_of_measurement"))


def quantity_value(state, kind, *, signed=False):
    factor = unit_factor(state, kind) if state is not None else None
    if factor is None:
        return None
    try:
        value = float(state.state) * factor
    except (TypeError, ValueError):
        return None
    if kind == "temperature":
        if state.attributes.get("unit_of_measurement") == "°F":
            value -= 32 * factor
        return value if isfinite(value) else None
    if not isfinite(value) or (not signed and value < 0) or (kind == "percent" and value > 100):
        return None
    return value


def vehicle_climate_active(state, entity):
    """Distinguish a reported HVAC action from the selected HVAC mode."""
    if state is None or state.state in {"unknown", "unavailable"}:
        return None
    if entity.partition(".")[0] == "binary_sensor":
        return {"on": True, "off": False}.get(state.state)
    if state.state == "off":
        return False
    action = state.attributes.get("hvac_action")
    if action not in (None, "", "unknown", "unavailable"):
        return {
            "heating": True, "cooling": True, "drying": True, "fan": True,
            "preheating": True, "defrosting": True, "idle": False, "off": False,
        }.get(action)
    return None
