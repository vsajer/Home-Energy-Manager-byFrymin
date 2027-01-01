"""Administrator-only settings actions for the HEM panel."""

from datetime import datetime, timezone

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import Context, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from .device_rules import DEVICES, valid_device_rules
from .backup import export, merge_counters, parse
from .changes import changed
from .costs import billing, clean as clean_prices, monthly_fee, period_for, unit_price
from .const import (
    CONTROL_DEFAULTS, CONTROL_RANGES, DEVICE_CONTROLS, DOMAIN, ENTITY_DOMAINS, INDICATOR_OUTLET_RANGES, OPTIONAL_ENTITIES,
    OUTLET_DEFAULTS, OUTLET_RANGES, VERSION, valid_control_limits,
)
from .heating import FIELDS as HEATING_FIELDS, clean as clean_heating, gas_billing, gas_monthly, next_due
from .review import SETTINGS
from .entity_roles import QUANTITIES, ROLE_QUANTITIES, quantity_spec, unit_factor
from .outlets import discoverable, NON_OUTLET_METERS, valid_outlet_meter
from .appliance_rules import DOMAINS, validate_automation

OUTLET_SCHEMA = vol.Schema({
    vol.Required("enabled"): bool,
    vol.Optional("restart_after_overload", default=False): bool,
    vol.Optional("protection_only", default=False): bool,
    vol.Optional("power_sensor"): str,
    vol.Optional("automation"): dict,
    **{(vol.Optional(key, default=0 if key == "indicator_w" else OUTLET_DEFAULTS[key]) if key in INDICATOR_OUTLET_RANGES else vol.Required(key)):
       vol.All(int, vol.Range(min=minimum, max=maximum))
       for key, (minimum, maximum) in OUTLET_RANGES.items()},
})
CONTROLS_SCHEMA = vol.Schema({
    **{vol.Required(key): bool for key, value in CONTROL_DEFAULTS.items() if type(value) is bool},
    **{vol.Required(key): vol.All(str, vol.Length(max=512))
       for key, value in CONTROL_DEFAULTS.items() if isinstance(value, str)},
    vol.Required("phases"): vol.In((1, 3)),
    **{vol.Required(key): vol.All(int, vol.Range(min=low, max=high))
       for key, (low, high) in CONTROL_RANGES.items()},
})


@callback
def async_register_commands(hass):
    websocket_api.async_register_command(hass, read_outlets)
    websocket_api.async_register_command(hass, write_outlet)
    websocket_api.async_register_command(hass, ignore_found)
    websocket_api.async_register_command(hass, device_rules)
    websocket_api.async_register_command(hass, ev_modes)
    websocket_api.async_register_command(hass, charge_plan)
    websocket_api.async_register_command(hass, manual_appliance)
    websocket_api.async_register_command(hass, read_controls)
    websocket_api.async_register_command(hass, write_controls)
    websocket_api.async_register_command(hass, command_device)
    websocket_api.async_register_command(hass, subscribe_entities)
    websocket_api.async_register_command(hass, write_entity)
    websocket_api.async_register_command(hass, subscribe_audit)
    websocket_api.async_register_command(hass, write_mode)
    websocket_api.async_register_command(hass, write_departure)
    websocket_api.async_register_command(hass, export_backup)
    websocket_api.async_register_command(hass, import_backup)
    websocket_api.async_register_command(hass, read_prices)
    websocket_api.async_register_command(hass, write_prices)
    websocket_api.async_register_command(hass, read_heating)
    websocket_api.async_register_command(hass, write_heating)
    websocket_api.async_register_command(hass, answer_review)
    websocket_api.async_register_command(hass, write_ai_key)
    websocket_api.async_register_command(hass, test_ai_key)
    websocket_api.async_register_command(hass, finish_heating_task)
    websocket_api.async_register_command(hass, set_gas_meter)
    websocket_api.async_register_command(hass, heat_water)


def _check_controls(settings):
    if not valid_control_limits(CONTROLS_SCHEMA(settings)):
        raise ValueError


def _check_outlet(entity, settings):
    settings = OUTLET_SCHEMA(settings)
    if "automation" in settings:
        validate_automation(settings["automation"], entity)


def _loaded_entry(hass, connection, msg):
    entry = hass.config_entries.async_get_entry(msg["entry_id"])
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        connection.send_error(msg["id"], "not_found", "Integrace není právě načtená.")
        return None
    return entry


def _result(entry):
    return {
        "outlets": entry.options.get("outlets", []),
        "defaults": OUTLET_DEFAULTS,
        "ignored": entry.options.get("discovery_ignored", []),
        "excluded": [entity for key in ("source", "wallbox_source", "session") if (entity := entry.data.get(key))]
                    + ["switch.smart_energy_ev_solar", "switch.smart_energy_ev_night",
                       "switch.smart_energy_boiler_solar", "switch.smart_energy_boiler_night"],
    }


def _controls(entry):
    values = {key: entry.options.get(key, default) for key, default in CONTROL_DEFAULTS.items()}
    return {**values, "control_outlets": True}


def _entity_settings(entry):
    return {
        "mapping": {role: entry.data.get(role) for role in ENTITY_DOMAINS},
        "domains": ENTITY_DOMAINS,
        "measurements": {role: {
            "units": list(QUANTITIES[quantity]["factors"]),
            "classes": QUANTITIES[quantity]["classes"],
            "label": QUANTITIES[quantity]["label"],
        } for role, quantity in ROLE_QUANTITIES.items()},
        "optional": sorted(OPTIONAL_ENTITIES),
        "watched": entry.options.get("watched_entities", []),
    }


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/entities/subscribe", vol.Required("entry_id"): str})
def subscribe_entities(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return

    @callback
    def send_settings():
        connection.send_event(msg["id"], _entity_settings(entry))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, f"{DOMAIN}_entities_{entry.entry_id}", send_settings
    )
    connection.send_result(msg["id"])
    send_settings()


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/audit/subscribe", vol.Required("entry_id"): str})
def subscribe_audit(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    audit = entry.runtime_data.audit

    @callback
    def send_record(payload):
        connection.send_event(msg["id"], payload)

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, audit.signal, send_record)
    connection.send_result(msg["id"])
    send_record({"history": audit.records})


def _validate_assignment(entry, role, entity, state=None):
    domain = ENTITY_DOMAINS[role]
    domains = (domain,) if isinstance(domain, str) else domain
    if entry.options.get("departure_window") and role in {"connected", "ev_status", "ev_power", "source", "wallbox_source", "session", "current"}:
        raise ValueError("Nejprve ukonči přípravu vozidla.")
    if entity is None and role in OPTIONAL_ENTITIES:
        if entry.options.get("interventions_active"):
            raise ValueError("Pro odebrání přiřazení nejprve vypni řízení HEM.")
        return
    if not entity or entity.partition(".")[0] not in domains:
        raise ValueError(f"Vyber entitu typu {' nebo '.join(domains)}.")
    if state is not None and (spec := quantity_spec(role)) and unit_factor(state, ROLE_QUANTITIES[role]) is None:
        raise ValueError(f"Vyber měření v jednotkách {spec['label']}.")
    for group in (("source", "wallbox_source", "grid_relay", "session", "boiler"),):
        if role in group and any(entity == entry.data.get(key) for key in group if key != role):
            raise ValueError("Pro tyto dvě role vyber různé entity.")
    outlets = entry.options.get("outlets", [])
    if entity.startswith("switch.") and any(item["entity"] == entity for item in outlets):
        raise ValueError("Spínač je už přiřazený jako solární zásuvka.")
    if role in NON_OUTLET_METERS and any(item.get("power_sensor") == entity for item in outlets):
        raise ValueError("Senzor už měří příkon solární zásuvky.")
    control = {"source": "control_ev", "wallbox_source": "control_ev", "session": "control_ev", "current": "control_ev",
               "boiler": "control_boiler",
               **dict.fromkeys(("battery_charge_switch", "battery_charge_mode", "battery_charge_current"),
                               "control_battery")}.get(role)
    if control and entry.options.get(control) and entry.options.get("interventions_active"):
        raise ValueError("Před změnou ovládané entity vypni její automatické řízení v regulátoru.")


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/entities/save", vol.Required("entry_id"): str,
    vol.Required("role"): vol.Any(vol.In(tuple(ENTITY_DOMAINS)), None),
    vol.Required("expected"): vol.Any(str, None), vol.Required("entity"): vol.Any(str, None),
})
@websocket_api.async_response
async def write_entity(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    role, expected, entity = msg["role"], msg["expected"], msg["entity"]
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            connection.send_error(msg["id"], "conflict", "Integrace se právě načítá. Zkus to znovu.")
            return
        watched = entry.options.get("watched_entities", [])
        if ((role is not None and entry.data.get(role) != expected)
                or (role is None and expected is not None and expected not in watched)):
            connection.send_error(msg["id"], "conflict", "Entita se mezitím změnila. Otevři úpravu znovu.")
            return
        try:
            if entity != expected:
                if entity is not None and hass.states.get(entity) is None and er.async_get(hass).async_get(entity) is None:
                    raise ValueError("Vyber existující entitu Home Assistantu.")
                if role is not None:
                    _validate_assignment(entry, role, entity, hass.states.get(entity) if entity is not None else None)
                elif entity in watched:
                    raise ValueError("Tato entita už je v seznamu sledovaných.")
        except ValueError as err:
            connection.send_error(msg["id"], "invalid_format", str(err))
            return

        if entity != expected:
            if role is not None:
                data = {**entry.data, role: entity}
                if hass.config_entries.async_update_entry(entry, data=data):
                    controller.apply_entities(data, role)
            else:
                updated = [entity if item == expected else item for item in watched
                           if item != expected or entity is not None]
                if expected is None:
                    updated.append(entity)
                hass.config_entries.async_update_entry(entry, options={**entry.options, "watched_entities": updated})
            if role is not None:
                action = "entity_assign"
            elif entity is None:
                action = "watch_remove"
            else:
                action = "watch_add" if expected is None else "watch_change"
            controller.audit.record("settings", action, entity or expected, details={"role": role, "previous": expected})
            async_dispatcher_send(hass, f"{DOMAIN}_entities_{entry.entry_id}")
        connection.send_result(msg["id"])


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/controls", vol.Required("entry_id"): str})
def read_controls(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], {"values": _controls(entry), "ranges": CONTROL_RANGES})


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/controls/save", vol.Required("entry_id"): str,
    vol.Required("expected"): dict, vol.Required("settings"): dict,
})
@websocket_api.async_response
async def write_controls(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        settings = CONTROLS_SCHEMA(msg["settings"])
        if (not valid_control_limits(settings)
                or any(type(settings[key]) is not type(default) for key, default in CONTROL_DEFAULTS.items())):
            raise ValueError
    except (vol.Invalid, ValueError):
        connection.send_error(msg["id"], "invalid_format", "Zkontroluj hodnoty a jejich rozsahy.")
        return
    for device, controls in DEVICE_CONTROLS.items():
        if not settings[device]:
            settings.update(dict.fromkeys(controls, False))
    if settings["control_source"] and not settings["control_ev"]:
        connection.send_error(msg["id"], "invalid_format", "Přepínání přes IN Grid relé vyžaduje automatiku nabíječky EV.")
        return

    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            connection.send_error(msg["id"], "conflict", "Integrace se právě načítá. Zkus to znovu.")
            return
        if _controls(entry) != msg["expected"]:
            connection.send_error(msg["id"], "conflict", "Nastavení se mezitím změnilo. Otevři ho znovu.")
            return
        if controller.departure:
            connection.send_error(msg["id"], "conflict", "Před změnou limitů nejprve ukonči přípravu vozidla.")
            return
        previous = _controls(entry)
        if hass.config_entries.async_update_entry(entry, options={**entry.options, **settings}):
            controller.apply_controls(settings)
            changes = {key: value for key, value in settings.items() if value != previous[key]}
            if changes:
                controller.audit.record("settings", "controls_save", details={"changed": changed(previous, {**previous, **changes})})
        connection.send_result(msg["id"], {"values": _controls(entry), "ranges": CONTROL_RANGES})


async def set_mode(hass, entry, key, enabled):
    """Switch a part of the control on or off; (code, message) when that is not possible now."""
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            return "conflict", "Integrace se právě načítá."
        if controller.departure and key in {"interventions_active", "control_source", "control_ev"}:
            return "blocked", "Nejprve ukonči přípravu vozidla a počkej na potvrzení wallboxu."
        options = {**entry.options, key: enabled}
        if enabled and any(key in controls and not _controls(entry)[device]
                           for device, controls in DEVICE_CONTROLS.items()):
            return "blocked", "Toto zařízení je v nastavení systému vypnuté."
        if key == "control_source" and enabled and (not options.get("control_ev") or not entry.data.get("source")):
            return "blocked", "Automatika ATS vyžaduje přiřazený ATS a automatický wallbox."
        if key == "control_ev" and not enabled:
            options["control_source"] = False
        if hass.config_entries.async_update_entry(entry, options=options):
            controller.apply_controls(_controls(entry))
            controller.audit.record("settings", "mode_change", details={key: enabled})


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/mode/set", vol.Required("entry_id"): str, vol.Required("enabled"): bool,
    vol.Required("key"): vol.In(("interventions_active", "control_source",
                                "control_ev", "control_boiler", "control_outlets")),
})
@websocket_api.async_response
async def write_mode(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    if problem := await set_mode(hass, entry, msg["key"], msg["enabled"]):
        connection.send_error(msg["id"], *problem)
    else:
        connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/vehicle/prepare", vol.Required("entry_id"): str,
    vol.Required("minutes"): vol.In((0, 10, 20, 30, 45, 60)), vol.Optional("allow_grid"): bool,
    vol.Optional("start"): int,
})
@websocket_api.async_response
async def write_departure(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    controller = entry.runtime_data
    try:
        async with controller.action_lock:
            if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
                raise ValueError("Integrace se právě načítá.")
            controller.set_departure(msg["minutes"], msg.get("start"))
    except ValueError as err:
        connection.send_error(msg["id"], "blocked", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/device/command", vol.Required("entry_id"): str,
    vol.Required("command"): str, vol.Optional("value"): vol.Any(bool, int, float, str),
    vol.Required("mapping"): dict,
})
@websocket_api.async_response
async def command_device(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        await entry.runtime_data.run_manual(
            msg["command"], msg.get("value"), Context(user_id=connection.user.id), mapping=msg["mapping"]
        )
    except ValueError as err:
        connection.send_error(msg["id"], "command_refused", str(err))
        return
    connection.send_result(msg["id"])


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/outlets", vol.Required("entry_id"): str})
def read_outlets(hass, connection, msg):
    """Read current outlet settings."""
    if (entry := _loaded_entry(hass, connection, msg)) is not None:
        result = _result(entry)
        result["devices"] = discoverable(er.async_get(hass).entities.values(),
                                         {value for value in entry.data.values() if isinstance(value, str)})
        connection.send_result(msg["id"], result)


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/outlets/save", vol.Required("entry_id"): str, vol.Required("entity"): str,
    vol.Required("expected"): vol.Any(dict, None), vol.Required("settings"): vol.Any(dict, None),
})
def write_outlet(hass, connection, msg):
    """Save a single outlet, protecting it against edits in another tab."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    entity = msg["entity"]
    outlets = entry.options.get("outlets", [])
    current = next((item for item in outlets if item["entity"] == entity), None)
    if current != msg["expected"]:
        connection.send_error(msg["id"], "conflict", "Nastavení se mezitím změnilo. Otevři zásuvku znovu.")
        return

    settings = msg["settings"]
    if settings is not None:
        if (entity.partition(".")[0] not in DOMAINS or entity in _result(entry)["excluded"]
                or (current is None and hass.states.get(entity) is None
                    and er.async_get(hass).async_get(entity) is None)):
            connection.send_error(msg["id"], "invalid_format", "Vyber dostupnou entitu spotřebiče.")
            return
        try:
            settings = OUTLET_SCHEMA(settings)
            if "automation" in settings:
                automation = settings["automation"]
                validate_automation(automation, entity)
                if entity == entry.data.get("boiler") and any(
                        rule["action"]["kind"] not in {"preset", "notify"} for rule in automation.get("rules", [])):
                    raise ValueError("U bojleru nastav presety a vypnutí nastav v části Blokace a limity.")
                if entity == entry.data.get("boiler") and automation.get("sentences"):
                    raise ValueError("Pravidla větou nelze použít pro bojler řízený HEM.")
                settings["enabled"] = automation["mode"] in {"solar", "rules", "protection"}
                settings["protection_only"] = automation["mode"] == "protection"
            if settings["protection_only"]:
                settings["restart_after_overload"] = False
            if any(type(settings[key]) is not int for key in OUTLET_RANGES):
                raise ValueError
        except (vol.Invalid, ValueError, TypeError):
            connection.send_error(msg["id"], "invalid_format", "Zkontroluj nastavení spotřebiče a jeho pravidla.")
            return

    updated = [item for item in outlets if item["entity"] != entity]
    if settings is not None:
        meter = settings.get("power_sensor")
        if meter and not valid_outlet_meter(hass.states, entry.data, updated, meter,
                                           (current or {}).get("power_sensor")):
            connection.send_error(msg["id"], "invalid_format", "Vyber samostatný senzor příkonu ve W nebo kW.")
            return
        replacement = {**settings, "entity": entity}
        if current == replacement:
            connection.send_result(msg["id"], _result(entry))
            return
        updated.append(replacement)
    blocked = entry.options.get("outlet_restart_blocked", [])
    # Pressing ON again also releases an appliance held off after an overload.
    pressed = (settings or {}).get("automation", {}).get("override") != ((current or {}).get("automation") or {}).get("override")
    if settings is None or not settings["enabled"] or settings["restart_after_overload"] or pressed:
        blocked = [identifier for identifier in blocked if identifier != entity]
    options = {**entry.options, "outlets": updated, "outlet_restart_blocked": blocked}
    if entity in options.get("appliance_deadlines", {}) and (settings is None or
            (settings.get("automation") or {}).get("mode") == "monitor"):
        options["appliance_deadlines"] = {key: value for key, value in options["appliance_deadlines"].items() if key != entity}
    if hass.config_entries.async_update_entry(entry, options=options):
        entry.runtime_data.apply_outlets(updated)
        action = "outlet_remove" if settings is None else "outlet_edit" if current else "outlet_add"
        details = {"changed": changed(current, replacement)} if action == "outlet_edit" else settings
        entry.runtime_data.audit.record("settings", action, entity, details=details)
    connection.send_result(msg["id"], _result(entry))


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/discovery/ignore", vol.Required("entry_id"): str, vol.Required("entity"): str,
    vol.Optional("restore", default=False): bool,
})
def ignore_found(hass, connection, msg):
    """Stop offering a found device or counting a stored meter, or take that back."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    before = set(entry.options.get("discovery_ignored", []))
    ignored = sorted(before - {msg["entity"]} if msg["restore"] else before | {msg["entity"]})[:500]
    hass.config_entries.async_update_entry(entry, options={**entry.options, "discovery_ignored": ignored})
    connection.send_result(msg["id"], _result(entry))


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/device_rules", vol.Required("entry_id"): str,
    vol.Optional("device"): vol.In(DEVICES), vol.Optional("settings"): dict,
})
def device_rules(hass, connection, msg):
    """Read, or save for one device, the sentence rules of the charger and the boiler."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    saved = dict(entry.options.get("device_rules", {}))
    if "device" in msg and "settings" in msg:
        if not valid_device_rules(msg["settings"], msg["device"]):
            connection.send_error(msg["id"], "invalid_format", "Zkontroluj pravidla.")
            return
        difference = changed(saved.get(msg["device"]), msg["settings"])
        if msg["device"] == "boiler":
            controller = entry.runtime_data
            if controller.save_water_rules(msg["settings"], automatic="sentences" in difference) and difference:
                controller.audit.record("settings", "rules_save", details={"device": "boiler", "changed": difference})
            connection.send_result(msg["id"], {"rules": entry.options.get("device_rules", {})})
            return
        saved[msg["device"]] = msg["settings"]
        if hass.config_entries.async_update_entry(entry, options={**entry.options, "device_rules": saved}):
            if msg["device"] == "ev":
                entry.runtime_data.drop_finished_plan()
            entry.runtime_data.apply_device_rules()
            if difference:
                entry.runtime_data.audit.record("settings", "rules_save",
                                                details={"device": msg["device"], "changed": difference})
    connection.send_result(msg["id"], {"rules": saved})


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/ev_modes", vol.Required("entry_id"): str,
    vol.Optional("solar"): bool, vol.Optional("night"): bool, vol.Optional("main"): bool,
    vol.Optional("device"): vol.In(("ev", "boiler")),
})
@websocket_api.async_response
async def ev_modes(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        controller = entry.runtime_data
        if "main" in msg and msg.get("device") == "boiler":
            async with controller.action_lock:
                controller.set_boiler_main(msg["main"])
            connection.send_result(msg["id"])
            return
        change = controller.async_set_boiler_modes if msg.get("device") == "boiler" else controller.async_set_ev_modes
        await change(solar=msg.get("solar"), night=msg.get("night"))
    except ValueError as err:
        connection.send_error(msg["id"], "blocked", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/charge_plan", vol.Required("entry_id"): str,
    vol.Required("delay_s"): vol.All(int, vol.Range(min=0, max=172800)),
    vol.Required("stop_s"): vol.All(int, vol.Range(min=0, max=172800)),
    vol.Required("stop_kwh"): vol.All(vol.Coerce(float), vol.Range(min=0, max=300)),
})
@websocket_api.async_response
async def charge_plan(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        entry.runtime_data.set_charge_plan(msg["delay_s"], msg["stop_s"], msg["stop_kwh"])
    except ValueError as err:
        connection.send_error(msg["id"], "blocked", str(err))
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/appliance/manual", vol.Required("entry_id"): str,
    vol.Required("entity"): str, vol.Required("action"): vol.In(("on", "off", "timer", "finish", "preset")),
    vol.Optional("seconds"): vol.All(int, vol.Range(min=1, max=86400)), vol.Optional("value"): str,
})
@websocket_api.async_response
async def manual_appliance(hass, connection, msg):
    entry = _loaded_entry(hass, connection, msg)
    if entry is None:
        return
    controller = entry.runtime_data
    try:
        await controller.run_appliance_manual(msg, Context(user_id=connection.user.id))
    except ValueError as err:
        connection.send_error(msg["id"], "blocked", str(err))
        return
    connection.send_result(msg["id"])


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/backup/export", vol.Required("entry_id"): str})
def export_backup(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    controller = entry.runtime_data
    connection.send_result(msg["id"], export(
        entry.data, entry.options, controller.statistics.records, controller.history.data,
        VERSION, datetime.now(timezone.utc).isoformat(timespec="seconds"), controller.costs.data,
        controller.heating.counters.data))


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/backup/import", vol.Required("entry_id"): str, vol.Required("backup"): dict,
})
@websocket_api.async_response
async def import_backup(hass, connection, msg):
    """Replace the setup with a backup and reload; management stays off."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            connection.send_error(msg["id"], "conflict", "Integrace se právě načítá. Zkus to znovu.")
            return
        if controller.departure:
            connection.send_error(msg["id"], "blocked", "Nejprve ukonči přípravu vozidla.")
            return
        try:
            data, options = parse(msg["backup"], _check_controls, _check_outlet)
        except ValueError as err:
            connection.send_error(msg["id"], "invalid_format", str(err))
            return
        # Unloading flushes both stores, so the merged counters are written before the reload.
        merge_counters(msg["backup"], controller.statistics.records, controller.history.data)
        controller.costs.merge((msg["backup"].get("counters") or {}).get("costs"))
        controller.heating.counters.merge((msg["backup"].get("counters") or {}).get("heating"))
        hass.config_entries.async_update_entry(entry, data={**entry.data, **data}, options=options)
        controller.apply_outlets(options["outlets"])
        controller.audit.record("settings", "backup_restore", details={"created": str(msg["backup"].get("created"))[:40]})
    connection.send_result(msg["id"])
    hass.config_entries.async_schedule_reload(entry.entry_id)


def _prices(hass, entry):
    """The price list with what it means today and what has been counted so far."""
    controller = entry.runtime_data
    prices = clean_prices(entry.options.get("prices"))
    today = dt_util.now().date().isoformat()
    period = period_for(prices["periods"], today)
    registry = er.async_get(hass)
    ids = {key: registry.async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_{key}")
           for key in ("price_vt", "price_nt", "grid_vt_energy", "grid_nt_energy", "pv_savings")}
    return {
        "prices": prices,
        "current": None if period is None else {
            "from": period["from"], "vt": unit_price(period, False), "nt": unit_price(period, True),
            "monthly": monthly_fee(period)},
        "counters": controller.costs.data,
        "billing": billing(prices, today),
        "entities": ids,
    }


@callback
@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/prices", vol.Required("entry_id"): str})
def read_prices(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], _prices(hass, entry))


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/prices/save", vol.Required("entry_id"): str, vol.Required("prices"): dict,
})
@websocket_api.async_response
async def write_prices(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        prices = clean_prices(msg["prices"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
        return
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            connection.send_error(msg["id"], "conflict", "Integrace se právě načítá. Zkus to znovu.")
            return
        if hass.config_entries.async_update_entry(entry, options={**entry.options, "prices": prices}):
            controller.audit.record("settings", "prices_save")
            for update in list(controller.listeners):
                update()
    connection.send_result(msg["id"], _prices(hass, entry))



async def _heating(entry):
    """The heating settings with everything the panel shows around them."""
    heating = entry.runtime_data.heating
    period = heating.gas_period()
    registry = er.async_get(heating.hass)
    _entity, meter, unit = heating.gas_meter(heating.values) if heating.values else (None, None, None)
    own = {key: registry.async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_{key}") for key in ("gas_price", "gas_meter")}
    return {
        "settings": heating.settings,
        "ai_key": bool(heating.ai_key),
        "ai_key_ok": bool(heating.ai_key and heating.ai_key_ok),
        # Offered until the heating is saved for the first time.
        "suggestion": None if "heating" in entry.options else await heating.suggestion(),
        "fields": {key: {"domains": domains, "kind": kind} for key, (domains, kind, _names) in HEATING_FIELDS.items()},
        "entities": heating.entities,
        "service_plan": heating.service(),
        "coil": entry.runtime_data.entities["boiler"],
        "has_boiler": entry.runtime_data.config["has_boiler"],
        "notify_shared": entry.runtime_data.config["ev_notify_service"],
        "advice": heating.thermostat.regulation.advice.result(heating.settings["control"]["design"]),
        "messages": heating.messages,
        "months": heating.counters.months(),
        "efficiency": heating.counters.efficiency(),
        # What the energy dashboard of Home Assistant can take over.
        "energy": {"price": own["gas_price"], "meter": heating.entities.get("gas_meter") or own["gas_meter"]},
        "gas_billing": gas_billing(heating.settings["gas"], dt_util.now().date().isoformat(), meter if unit in ("m³", "m3") else None),
        "gas_total": heating.gas_meter(heating.values)[1] if heating.values else None,
        "prices": {"gas": heating.gas_kwh_price(), "gas_from_energy": period is None, "gas_month": None if period is None else gas_monthly(period),
                   "heat_vt": heating.heat_price(False), "heat_nt": heating.heat_price(True),
                   "vt": entry.runtime_data.price(False), "nt": entry.runtime_data.price(True)},
    }


@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/heating", vol.Required("entry_id"): str})
@websocket_api.async_response
async def read_heating(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is not None:
        connection.send_result(msg["id"], await _heating(entry))


async def _save_heating(hass, connection, msg, change):
    """Store what change() makes of the current settings, unless somebody else was faster."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            connection.send_error(msg["id"], "conflict", "Integrace se právě načítá. Zkus to znovu.")
            return
        previous = controller.heating.settings
        try:
            settings = clean_heating(change(previous))
        except ValueError as err:
            connection.send_error(msg["id"], "invalid_format", str(err))
            return
        if hass.config_entries.async_update_entry(entry, options={**entry.options, "heating": settings}):
            controller.audit.record("settings", "heating_save", details={"changed": changed(previous, settings)})
            controller.heating.apply()
    connection.send_result(msg["id"], await _heating(entry))


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/save", vol.Required("entry_id"): str,
    vol.Required("expected"): dict, vol.Required("settings"): dict,
})
@websocket_api.async_response
async def write_heating(hass, connection, msg):
    def change(previous):
        if msg["expected"] != previous:
            raise ValueError("Nastavení se mezitím změnilo. Otevři ho znovu.")
        return msg["settings"]

    await _save_heating(hass, connection, msg, change)


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/ai_key", vol.Required("entry_id"): str,
    vol.Required("key"): vol.All(str, vol.Length(max=200)),
})
@websocket_api.async_response
async def write_ai_key(hass, connection, msg):
    """Store or, with an empty text, forget the key to Gemini. A new key turns the advice on."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    key = msg["key"].strip()
    if key and not (key.isascii() and key.isprintable() and " " not in key):
        connection.send_error(msg["id"], "invalid_format", "Tohle nevypadá jako klíč.")
        return
    entry.runtime_data.heating.set_ai_key(key)
    entry.runtime_data.audit.record("settings", "heating_ai_key")
    if key:
        def change(previous):
            return {**previous, "review_ai": True}

        await _save_heating(hass, connection, msg, change)
        entry.runtime_data.heating.refresh()
    else:
        connection.send_result(msg["id"], await _heating(entry))


@websocket_api.require_admin
@websocket_api.websocket_command({"type": "smart_energy/heating/ai_test", vol.Required("entry_id"): str})
@websocket_api.async_response
async def test_ai_key(hass, connection, msg):
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    heating = entry.runtime_data.heating
    if not heating.ai_key:
        connection.send_error(msg["id"], "blocked", "Žádný klíč uložený není.")
        return
    ok, text = await heating.test_ai_key()
    connection.send_result(msg["id"], {**await _heating(entry), "test": {"ok": ok, "text": text}})


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/review", vol.Required("entry_id"): str,
    vol.Required("proposal"): str, vol.Required("apply"): bool,
})
@websocket_api.async_response
async def answer_review(hass, connection, msg):
    """Make the change the daily review proposes, or turn it down."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    heating = entry.runtime_data.heating
    now = dt_util.now()
    day = now.date().isoformat()
    proposal = heating.review_report(now)["proposal"]
    if proposal is None or proposal["id"] != msg["proposal"]:
        connection.send_error(msg["id"], "invalid_format", "Návrh už neplatí. Otevři kartu znovu.")
        return
    if msg["apply"] and proposal["setting"] in SETTINGS:
        def change(previous):
            heating.review.accept(day, proposal)
            heating.save_soon()
            return {**previous, "control": {**previous["control"], proposal["setting"]: proposal["to"]}}

        await _save_heating(hass, connection, msg, change)
        heating.refresh()
        return
    if msg["apply"]:
        if problem := await _apply_power(hass, entry, proposal["setting"], proposal["to"]):
            connection.send_error(msg["id"], "blocked", problem)
            return
        heating.review.accept(day, proposal)
    else:
        heating.review.refuse(day, proposal)
    heating.save_soon()
    heating.refresh()
    connection.send_result(msg["id"], await _heating(entry))


async def _apply_power(hass, entry, key, value):
    """Change a priority or a time of an appliance as the panel would; says why when it cannot be done now."""
    controller = entry.runtime_data
    async with controller.action_lock:
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data is not controller:
            return "Integrace se právě načítá. Zkus to znovu."
        if key in ("ev_priority", "boiler_priority"):
            if controller.departure:
                return "Před změnou nejprve ukonči přípravu vozidla."
            previous = _controls(entry)
            if hass.config_entries.async_update_entry(entry, options={**entry.options, key: value}):
                controller.apply_controls(_controls(entry))
                controller.audit.record("settings", "controls_save",
                                        details={"changed": changed(previous, {**previous, key: value})})
            return None
        field, _, entity = key.partition(":")
        outlets = entry.options.get("outlets", [])
        current = next((item for item in outlets if item["entity"] == entity), None)
        if current is None or field not in ("priority", "min_on_s", "min_off_s"):
            return "Spotřebič už v HEM není."
        replacement = {**current, field: value}
        updated = [replacement if item is current else item for item in outlets]
        if hass.config_entries.async_update_entry(entry, options={**entry.options, "outlets": updated}):
            controller.apply_outlets(updated)
            controller.audit.record("settings", "outlet_edit", entity, details={"changed": changed(current, replacement)})
        return None


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/task_done", vol.Required("entry_id"): str,
    vol.Required("label"): str, vol.Required("due"): str,
})
@websocket_api.async_response
async def finish_heating_task(hass, connection, msg):
    """A repeated task moves to its next date after today, a single one is gone."""
    today = dt_util.now().date().isoformat()

    def change(previous):
        tasks = []
        for task in previous["tasks"]:
            if (task["label"], task["due"]) == (msg["label"], msg["due"]):
                if not task["months"]:
                    continue
                task = {**task, "due": next_due(max(today, task["due"]), task["months"])}
            tasks.append(task)
        return {**previous, "tasks": tasks}

    await _save_heating(hass, connection, msg, change)


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/heat_water", vol.Required("entry_id"): str,
    vol.Required("on"): bool,
})
@websocket_api.async_response
async def heat_water(hass, connection, msg):
    """Heat the tank once with the boiler, or end it."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    try:
        await entry.runtime_data.heating.tank.async_heat(msg["on"])
    except ValueError as err:
        connection.send_error(msg["id"], "blocked", str(err))
        return
    connection.send_result(msg["id"], await _heating(entry))


@websocket_api.require_admin
@websocket_api.websocket_command({
    "type": "smart_energy/heating/meter", vol.Required("entry_id"): str,
    vol.Required("value"): vol.All(vol.Coerce(float), vol.Range(min=0, max=10_000_000)),
})
@websocket_api.async_response
async def set_gas_meter(hass, connection, msg):
    """What the gas meter shows just now, for a meter whose pulses HEM counts."""
    if (entry := _loaded_entry(hass, connection, msg)) is None:
        return
    entry.runtime_data.heating.read_meter(round(msg["value"], 4))
    entry.runtime_data.audit.record("settings", "heating_meter", details={"value": msg["value"]})
    connection.send_result(msg["id"], await _heating(entry))
