"""Supported entity domains and defaults."""

DOMAIN = "smart_energy"
VERSION = "1.0.1"
NAME = "Home Energy Manager by Frymin"
SHORT_NAME = "HEM"

PRIORITY_RANGE = (-5, 5)
OUTLET_DEFAULTS = {"enabled": False, "priority": -1, "watts": 500, "min_on_s": 120, "min_off_s": 60,
                   "restart_after_overload": False, "indicator_w": 0, "indicator_hold_s": 30}
INDICATOR_W_RANGE = (0, 50000)
INDICATOR_HOLD_RANGE = (0, 3600)
INDICATOR_OUTLET_RANGES = {"indicator_w": INDICATOR_W_RANGE, "indicator_hold_s": INDICATOR_HOLD_RANGE}
OUTLET_RANGES = {"priority": PRIORITY_RANGE, "watts": (1, 20000), "min_on_s": (0, 86400), "min_off_s": (0, 86400),
                 **INDICATOR_OUTLET_RANGES}

ENTITY_DOMAINS = {
    "pv": "sensor",
    "eps": "sensor",
    "overload": "sensor",
    "soc": "sensor",
    "eta": "sensor",
    "ev_power": "sensor",
    "ev_status": "sensor",
    "connected": "binary_sensor",
    "tariff": "binary_sensor",
    "solar_enabled": "input_boolean",
    "night_enabled": "input_boolean",
    "source": "switch",
    "session": "switch",
    "current": "number",
    "boiler": "climate",
    "battery_power": "sensor",
    "grid_current": "sensor",
    "ev_soc": "sensor",
    "inverter_alarm": "binary_sensor",
    "boiler_power": "sensor",
}
OPTIONAL_ENTITIES = frozenset(ENTITY_DOMAINS) - {"pv", "eps"}

CONTROL_DEFAULTS = {
    "control_ev": False,
    "control_vehicle": True,
    "control_source": False,
    "ats_on_is_solar": True,
    "fixed_source_solar": True,
    "has_battery": True,
    "control_boiler": False,
    "control_outlets": False,
    "ev_priority": -1,
    "boiler_priority": -2,
    "boiler_w": 2000,
    "phases": 1,
    "solar_max_a": 16,
    "night_a": 6,
    "pv_reserve_w": 3000,
    "inverter_limit_w": 5500,
    "power_max_age_s": 180,
    "battery_start_soc": 90,
    "battery_stop_soc": 50,
    "battery_guard_enabled": False,
    "battery_guard_soc": 20,
    "battery_guard_resume_soc": 25,
    "battery_guard_shed": False,
    "grid_limit_a": 0,
    "eps_reserve_w": 200,
    "boiler_limit_w": 4000,
    "boiler_resume_w": 1500,
    "boiler_resume_s": 300,
    "vehicle_target_soc": 100,
    "ev_indicator_w": 50,
    "ev_indicator_hold_s": 30,
    "boiler_indicator_w": 0,
    "boiler_indicator_hold_s": 30,
}

CONTROL_RANGES = {
    "solar_max_a": (6, 32), "night_a": (6, 32), "pv_reserve_w": (0, 20000),
    "inverter_limit_w": (1000, 50000), "power_max_age_s": (15, 600),
    "boiler_w": (1, 10000),
    "battery_start_soc": (0, 100), "battery_stop_soc": (0, 100),
    "battery_guard_soc": (0, 99), "battery_guard_resume_soc": (1, 100),
    "grid_limit_a": (0, 250), "eps_reserve_w": (0, 10000),
    "boiler_limit_w": (500, 50000), "boiler_resume_w": (0, 50000), "boiler_resume_s": (10, 3600),
    "vehicle_target_soc": (1, 100),
    "ev_indicator_w": INDICATOR_W_RANGE, "boiler_indicator_w": INDICATOR_W_RANGE,
    "ev_indicator_hold_s": INDICATOR_HOLD_RANGE, "boiler_indicator_hold_s": INDICATOR_HOLD_RANGE,
    **dict.fromkeys(("ev_priority", "boiler_priority"), PRIORITY_RANGE),
}


def valid_control_limits(settings):
    return (settings["battery_stop_soc"] <= settings["battery_start_soc"]
            and settings["battery_guard_soc"] < settings["battery_guard_resume_soc"]
            and settings["eps_reserve_w"] < settings["inverter_limit_w"]
            and settings["boiler_resume_w"] < min(settings["boiler_limit_w"], settings["inverter_limit_w"]))
