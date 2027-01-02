"""Home Energy Manager by Frymin integration for Home Assistant."""

from functools import partial
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import EVENT_HOMEASSISTANT_STOP, Platform
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.start import async_at_started

from .audit import AuditLog
from .const import DOMAIN, NAME, SHORT_NAME, VERSION
from .controller import EnergyController
from .costs import EnergyCosts
from .heating_monitor import HeatingMonitor
from .notify_out import OUTBOX, Outbox
from .history import EnergyHistory
from .panel_api import async_register_commands
from .priority import migrate_priorities, migrate_priority_range
from .programs import SUN, use_sun
from .statistics import EnergyStatistics
from .water_rules import migrate as migrate_water

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.BINARY_SENSOR, Platform.CLIMATE, Platform.NUMBER, Platform.SENSOR, Platform.SWITCH]
PANEL_PATH = "smart-energy"
PANEL_ASSET = "/smart_energy_assets/energy-panel.js"
CARD_ASSET = "/smart_energy_assets/energy-cockpit.js"
APPLIANCE_EDITOR_ASSET = "/smart_energy_assets/appliance-editor.js"
VEHICLE_ASSET = "/smart_energy_assets/vehicle-silver.webp"
PRICES_ASSET = "/smart_energy_assets/prices.js"
AXIS_ASSET = "/smart_energy_assets/axis.js"
HEATING_ASSET = "/smart_energy_assets/heating.js"
ART_ASSET = "/smart_energy_assets/appliance-art.js"


async def async_migrate_entry(hass, entry):
    if entry.version != 1:
        return False
    changes = {}
    if entry.minor_version < 3:
        options = migrate_priorities(entry.options) if entry.minor_version < 2 else dict(entry.options)
        options.pop("outlet_priority", None)
        changes["options"] = options
    if entry.minor_version < 4:
        changes["minor_version"] = 4
        if entry.title == "SMART Energy Manager":
            changes["title"] = NAME
    if entry.minor_version < 5:
        changes["options"] = migrate_priority_range(changes.get("options", entry.options))
        changes["minor_version"] = 5
    if entry.minor_version < 6:
        options = dict(changes.get("options", entry.options))
        if options.pop("control_vehicle", True) is False:
            options.update(control_ev=False, control_source=False)
        changes.update(options=options, minor_version=6)
    if entry.minor_version < 7:
        options = dict(changes.get("options", entry.options))
        outlets = []
        excluded = set()
        for saved in options.get("outlets", []):
            outlet = {**saved, "priority": -1}
            if saved.get("priority") == 3:
                excluded.add(saved["entity"])
                outlet.update(enabled=False, protection_only=False, restart_after_overload=False,
                              automation={**(saved.get("automation") or {}), "mode": "monitor"})
            outlets.append(outlet)
        if "outlets" in options:
            options["outlets"] = outlets
        if "appliance_deadlines" in options:
            options["appliance_deadlines"] = {key: value for key, value in options["appliance_deadlines"].items()
                                              if key not in excluded}
        changes.update(options=options, minor_version=7)
    if changes:
        hass.config_entries.async_update_entry(entry, **changes)
    return True


async def async_setup(hass, config):
    """Serve the bundled panel and dashboard assets once per process."""
    await hass.http.async_register_static_paths([
        StaticPathConfig(PANEL_ASSET, str(Path(__file__).with_name("energy-panel.js")), False),
        StaticPathConfig(CARD_ASSET, str(Path(__file__).with_name("energy-cockpit.js")), False),
        StaticPathConfig(APPLIANCE_EDITOR_ASSET, str(Path(__file__).with_name("appliance-editor.js")), False),
        StaticPathConfig(PRICES_ASSET, str(Path(__file__).with_name("prices.js")), False),
        StaticPathConfig(AXIS_ASSET, str(Path(__file__).with_name("axis.js")), False),
        StaticPathConfig(HEATING_ASSET, str(Path(__file__).with_name("heating.js")), False),
        StaticPathConfig(ART_ASSET, str(Path(__file__).with_name("appliance-art.js")), False),
        StaticPathConfig(VEHICLE_ASSET, str(Path(__file__).with_name("vehicle-silver.webp")), True),
    ])
    async_register_commands(hass)
    # Loaded on every dashboard, so the HEM cards are offered without adding a resource by hand.
    frontend.add_extra_js_url(hass, f"{CARD_ASSET}?v={VERSION}")
    return True


def _sun_of(hass, day):
    """Sunrise and sunset of a date at the house, in minutes after midnight."""
    from homeassistant.helpers.sun import get_astral_event_date
    from homeassistant.util import dt as dt_util
    found = dict(SUN)
    for event in SUN:
        if moment := get_astral_event_date(hass, event, day):
            local = dt_util.as_local(moment)
            found[event] = local.hour * 60 + local.minute
    return found


async def async_setup_entry(hass, entry):
    use_sun(partial(_sun_of, hass))
    if (options := migrate_water(entry.options, bool(entry.data.get("pv_forecast_today")))) is not None:
        hass.config_entries.async_update_entry(entry, options=options)
    audit = AuditLog(hass, entry.entry_id)
    await audit.load()
    statistics = EnergyStatistics(hass, entry.entry_id)
    await statistics.load()
    history = EnergyHistory(hass, entry.entry_id)
    await history.load()
    costs = EnergyCosts(hass, entry.entry_id)
    await costs.load()
    controller = entry.runtime_data = EnergyController(hass, entry, audit, statistics, history, costs)
    controller.outbox = hass.data[OUTBOX] = Outbox(
        hass, lambda: controller.config["notify_wait_min"] * 60,
        lambda job: entry.async_create_background_task(hass, job, "HEM notices"),
        lambda: audit.record("automatic", "appliance_notification", None, error="Oznámení se nepodařilo odeslat."))
    controller.heating = HeatingMonitor(hass, entry, controller)
    await controller.heating.load()
    controller.outbox.voice = controller.heating
    if key := entry.data.get("ai_key"):
        # Typed in during the setup: it belongs with the other private data, not in the entry.
        controller.heating.set_ai_key(key)
        await controller.heating.flush()
        hass.config_entries.async_update_entry(
            entry, data={name: value for name, value in entry.data.items() if name != "ai_key"})
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    registry = er.async_get(hass)
    diagnostics = {
        key: registry.async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_{key}")
        or f"sensor.smart_energy_{key}"
        for key in ("ev", "boiler", "outlets", "heating")
    }
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="smart-energy-panel",
        sidebar_title=SHORT_NAME,
        sidebar_icon="hem:logo",
        module_url=f"{PANEL_ASSET}?v={VERSION}",
        config={
            "entry_id": entry.entry_id,
            "entities": dict(entry.data),
            "diagnostics": diagnostics,
            "eps_limit_w": controller.config["inverter_limit_w"],
        },
        require_admin=True,
    )
    entry.async_on_unload(partial(frontend.async_remove_panel, hass, PANEL_PATH))
    entry.async_on_unload(async_at_started(hass, controller.start))

    # Home Assistant stops without unloading entries, and the counters are otherwise saved once a minute.
    async def save_counters(_event):
        await controller.heating.release()
        await _flush(controller)

    entry.async_on_unload(hass.bus.async_listen(EVENT_HOMEASSISTANT_STOP, save_counters))
    return True


async def _flush(controller):
    await controller.outbox.flush()
    await controller.audit.flush()
    await controller.statistics.flush()
    await controller.history.flush()
    await controller.costs.flush()
    await controller.heating.flush()


async def async_unload_entry(hass, entry):
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    await entry.runtime_data.stop()
    await _flush(entry.runtime_data)
    return True
