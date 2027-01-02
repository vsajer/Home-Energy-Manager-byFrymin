"""Supported entity domains and defaults."""

from re import fullmatch

DOMAIN = "smart_energy"
VERSION = "7.6.0"
NAME = "Home Energy Manager by Frymin"
SHORT_NAME = "HEM"

# Roles HEM switches to change where power comes from.
SOURCE_ROLES = ("source", "wallbox_source")

PRIORITY_RANGE = (-3, 3)
OUTLET_DEFAULTS = {"enabled": False, "priority": -1, "watts": 500, "min_on_s": 120, "min_off_s": 60,
                   "restart_after_overload": False, "protection_only": False, "indicator_w": 10, "indicator_hold_s": 30}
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
    "tariff_schedule": "sensor",
    "tariff_valid": "binary_sensor",
    "source": "switch",
    "grid_relay": "switch",
    "wallbox_source": "switch",
    "session": "switch",
    "current": "number",
    "boiler": ("climate", "switch"),
    "battery_power": "sensor",
    "battery_charge_switch": "switch",
    "battery_charge_mode": "select",
    "battery_charge_current": "number",
    "grid_current": "sensor",
    "grid_current_l2": "sensor",
    "grid_current_l3": "sensor",
    "ev_soc": "sensor",
    "ev_target_soc": ("number", "sensor"),
    "ev_range": "sensor",
    "inverter_alarm": "binary_sensor",
    "boiler_power": "sensor",
    "inverter_alarm_code": "sensor",
    "inverter_alarm_text": "sensor",
    "inverter_warning_code": "sensor",
    "inverter_warning_text": "sensor",
    "ats_feedback": "binary_sensor",
    "vehicle_climate": ("climate", "binary_sensor"),
    "pv_energy_today": "sensor",
    "pv_forecast_today": "sensor",
    "ev_energy_today": "sensor",
    "boiler_energy_today": "sensor",
    "grid_power": "sensor",
    "house_bypass_power": "sensor",
    "eps_voltage": "sensor",
    "battery_charge_today": "sensor",
    "battery_discharge_today": "sensor",
    "inverter_status": "sensor",
    "inverter_status_text": "sensor",
    "inverter_temperature": "sensor",
}
OPTIONAL_ENTITIES = frozenset(ENTITY_DOMAINS) - {"pv", "eps"}

# Automations that must stay off when the household does not have the device.
DEVICE_CONTROLS = {
    "has_battery": ("control_battery",),
    "has_ats": ("control_source",),
    "has_wallbox": ("control_ev", "control_source", "control_wallbox_source", "ev_auto_preheat"),
    "has_boiler": ("control_boiler",),
}

CONTROL_DEFAULTS = {
    "control_ev": False,
    "ev_auto_preheat": False,
    "ev_auto_preheat_minutes": 20,
    "control_source": False,
    "control_wallbox_source": False,
    "wallbox_source_on_is_solar": True,
    "ats_on_is_solar": True,
    "fixed_source_solar": True,
    "has_battery": True,
    "has_wallbox": True,
    "has_ats": True,
    "has_boiler": True,
    "control_boiler": False,
    # No switch in the panel: the master control and each appliance mode decide.
    "control_outlets": True,
    "priority_fixed_order": False,
    "ev_priority": -1,
    "boiler_priority": -2,
    "boiler_w": 2000,
    "phases": 1,
    "solar_max_a": 16,
    "night_a": 6,
    "ev_preheat_max_a": 6,
    "ev_manual_max_a": 16,
    "ev_solar_step_s": 30,
    "ev_night_step_s": 30,
    "ev_preheat_step_s": 30,
    "ev_manual_step_s": 30,
    "ev_solar_start_reserve_w": 350,
    "ev_thermal_enabled": False,
    "ev_thermal_limit_c": 0,
    "ev_thermal_stop_c": 0,
    "ev_thermal_resume_c": 0,
    "ev_thermal_max_a": 6,
    "ev_thermal_resume_s": 300,
    "ev_notify_service": "",
    "ev_notify_connected": True,
    "ev_notify_session": False,
    "ev_notify_preheat": False,
    "ev_notify_protection": True,
    "ev_notify_actions": False,
    # Notices that come within this many minutes leave as one.
    "notify_wait_min": 5,
    "pv_reserve_w": 3000,
    "pv_capacity_w": 0,
    "grid_capacity_w": 0,
    "inverter_limit_w": 5500,
    "power_max_age_s": 180,
    "grid_limit_a": 0,
    "eps_reserve_w": 200,
    "eps_recovery_s": 60,
    "boiler_limit_w": 4000,
    "boiler_resume_w": 1500,
    "boiler_resume_s": 300,
    "home_battery_capacity_kwh": 0,
    # Sentence rules may charge the home battery from the grid.
    "control_battery": False,
    "battery_grid_a": 0,
    # Without its grid relay closed an off-grid inverter cannot charge from the grid.
    "battery_close_relay": False,
    "battery_mode_charge": "",
    "battery_mode_idle": "",
    # Conditions of the fixed SOLAR rule; zero switches each of them off.
    "ev_solar_soc_start": 0,
    "ev_solar_soc_stop": 0,
    "ev_solar_eta_min": 0,
    "ev_solar_discharge_w": 0,
    "ev_solar_charge_w": 0,
    "vehicle_target_soc": 100,
    "vehicle_battery_capacity_kwh": 0,
    "vehicle_capacity_auto": False,
    "vehicle_charging_efficiency": 90,
    "ev_indicator_w": 50,
    "ev_indicator_hold_s": 30,
    "boiler_indicator_w": 0,
    "boiler_indicator_hold_s": 30,
    "ats_feedback_on_is_solar": True,
    "ats_switching_verified": False,
    # A changeover without a position sensor: the switch itself tells where the house is.
    "ats_switch_confirms": False,
    # Without a main meter the grid current is told from what the house takes.
    "grid_estimate": False,
    "grid_reserve_w": 500,
    "alarm_code_normal": "0",
    "alarm_code_warning": "",
    "alarm_code_fault": "",
    "alarm_status_normal": "",
    "alarm_status_warning": "",
    "alarm_status_fault": "",
    "alarm_warn_normal": "",
    "alarm_warn_warning": "",
    "alarm_warn_fault": "",
    "alarm_names_status": "",
    "alarm_names_warn": "",
    "alarm_names_code": "",
    "priority_solar_enabled": True,
    **dict.fromkeys(("priority_solar_ev", "priority_solar_boiler", "priority_solar_outlets"), True),
    "priority_solar_points": 1,
    "priority_solar_delay_s": 90,
    "priority_eps_enabled": True,
    **dict.fromkeys(("priority_eps_ev", "priority_eps_boiler", "priority_eps_outlets"), True),
    "priority_eps_points": -1,
    "priority_eps_band_w": 500,
    "priority_tariff_enabled": True,
    "priority_tariff_points": 2,
    "priority_heat_enabled": True,
    "priority_heat_points": 1,
    "priority_departure_enabled": True,
    "priority_departure_points": 2,
}

CONTROL_RANGES = {
    "solar_max_a": (6, 32), "night_a": (6, 32), "pv_reserve_w": (0, 20000), "pv_capacity_w": (0, 100000),
    "grid_capacity_w": (0, 100000),
    "inverter_limit_w": (1000, 50000), "power_max_age_s": (15, 600),
    "notify_wait_min": (0, 60),
    "boiler_w": (1, 10000),
    "grid_reserve_w": (0, 10000),
    "grid_limit_a": (0, 250), "eps_reserve_w": (0, 10000), "eps_recovery_s": (0, 1800),
    "boiler_limit_w": (500, 50000), "boiler_resume_w": (0, 50000), "boiler_resume_s": (10, 3600),
    "vehicle_target_soc": (1, 100),
    "home_battery_capacity_kwh": (0, 300),
    "battery_grid_a": (0, 500),
    **dict.fromkeys(("ev_solar_soc_start", "ev_solar_soc_stop"), (0, 100)),
    "ev_solar_eta_min": (0, 1440), "ev_solar_discharge_w": (0, 20000), "ev_solar_charge_w": (0, 5000),
    "ev_auto_preheat_minutes": (10, 60),
    **dict.fromkeys(("ev_preheat_max_a", "ev_manual_max_a", "ev_thermal_max_a"), (6, 32)),
    **dict.fromkeys(("ev_solar_step_s", "ev_night_step_s", "ev_preheat_step_s", "ev_manual_step_s"), (1, 900)),
    **dict.fromkeys(("ev_thermal_limit_c", "ev_thermal_stop_c", "ev_thermal_resume_c"), (0, 150)),
    "ev_solar_start_reserve_w": (0, 10000),
    "ev_thermal_resume_s": (10, 3600),
    "vehicle_battery_capacity_kwh": (0, 300),
    "vehicle_charging_efficiency": (50, 100),
    "ev_indicator_w": INDICATOR_W_RANGE, "boiler_indicator_w": INDICATOR_W_RANGE,
    "ev_indicator_hold_s": INDICATOR_HOLD_RANGE, "boiler_indicator_hold_s": INDICATOR_HOLD_RANGE,
    "priority_solar_delay_s": (0, 900),
    "priority_eps_band_w": (0, 10000),
    **dict.fromkeys(("ev_priority", "boiler_priority", "priority_solar_points", "priority_eps_points",
                     "priority_tariff_points", "priority_heat_points", "priority_departure_points"), PRIORITY_RANGE),
}


def notify_targets(value):
    """The outputs chosen for a notification, stored as one comma separated text."""
    return [item for item in (value or "").split(",") if item]


# Outputs that only speak: a sentence goes there, no figures and no buttons.
SPEAKERS = ("media_player.", "assist_satellite.")


def valid_notify_targets(value):
    return all(fullmatch(r"(notify|media_player|assist_satellite)\.[a-z0-9_]+", item) is not None and item != "notify.send_message"
               for item in notify_targets(value))


def valid_control_limits(settings):
    notify = settings.get("ev_notify_service", "")
    return (settings["eps_reserve_w"] < settings["inverter_limit_w"]
            and settings["boiler_resume_w"] < min(settings["boiler_limit_w"], settings["inverter_limit_w"])
            and valid_notify_targets(notify)
            and (not settings.get("ev_thermal_enabled") or
                 0 < settings["ev_thermal_resume_c"] < settings["ev_thermal_limit_c"] < settings["ev_thermal_stop_c"]))
