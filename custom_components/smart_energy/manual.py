"""Resolve explicit panel actions against current entity states and load limits."""

def manual_service(controller, command, value):
    """Return a validated service call for a known action and configured target."""
    if command in {"boiler_on", "boiler_off", "boiler_preset"}:
        if controller.config["control_boiler"]:
            raise ValueError("Bojler právě řídí automatika. Pro ruční povel ji vypni v nastavení panelu.")
        return _boiler_service(controller, command, value)
    raise ValueError("Neznámý povel.")


def _boiler_service(controller, command, value):
    state = controller._state("boiler")
    if state is None or state.state in {"unknown", "unavailable"}:
        raise ValueError("Termostat bojleru není dostupný.")
    modes = state.attributes.get("hvac_modes", [])
    if command == "boiler_off":
        if "off" not in modes:
            raise ValueError("Termostat nenabízí vypnutí.")
        return "boiler", "set_hvac_mode", {"hvac_mode": "off"}
    if command == "boiler_on":
        mode = next((mode for mode in ("heat", "auto", "heat_cool") if mode in modes), None)
        if mode is None:
            raise ValueError("Termostat nenabízí režim vytápění.")
    elif not isinstance(value, str) or value not in state.attributes.get("preset_modes", []):
        raise ValueError("Termostat tento preset nenabízí.")
    if command == "boiler_on" or value != state.attributes.get("preset_mode"):
        if controller.alarm_state() in {"fault", "unknown"} or controller._eps_tripped:
            raise ValueError("EPS je v ochraně nebo stav měniče není potvrzený.")
        eps = controller._eps()
        limit = min(controller.config["boiler_limit_w"], controller.config["inverter_limit_w"])
        already_heating = state.state != "off" and state.attributes.get("hvac_action") == "heating"
        added = 0 if already_heating else controller.config["boiler_w"]
        if eps is None or eps + added > limit:
            raise ValueError("Bojler nelze zapnout bez potvrzené rezervy na EPS.")
    if command == "boiler_on":
        return "boiler", "set_hvac_mode", {"hvac_mode": mode}
    return "boiler", "set_preset_mode", {"preset_mode": value}

