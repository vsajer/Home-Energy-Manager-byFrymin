import asyncio
import importlib.util
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"


def load_setup(monkeypatch):
    """Load the package ``__init__`` with Home Assistant and its own modules replaced."""
    for name in ("", ".components", ".components.http", ".const", ".helpers", ".helpers.start"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    for name in ("audit", "const", "controller", "costs", "heating_monitor", "history", "panel_api", "priority", "statistics"):
        monkeypatch.setitem(sys.modules, "hem_setup." + name, MagicMock())
    spec = importlib.util.spec_from_file_location("hem_setup", ROOT / "__init__.py",
                                                  submodule_search_locations=[str(ROOT)])
    module = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, "hem_setup", module)
    spec.loader.exec_module(module)
    return module


def test_stopping_home_assistant_saves_the_counters(monkeypatch):
    module = load_setup(monkeypatch)
    stores = {name: AsyncMock() for name in ("AuditLog", "EnergyStatistics", "EnergyHistory", "EnergyCosts", "HeatingMonitor")}
    for name, store in stores.items():
        setattr(module, name, MagicMock(return_value=store))
    controller = MagicMock(audit=stores["AuditLog"], statistics=stores["EnergyStatistics"],
                           history=stores["EnergyHistory"], costs=stores["EnergyCosts"],
                           heating=stores["HeatingMonitor"])
    module.EnergyController = MagicMock(return_value=controller)
    module.panel_custom.async_register_panel = AsyncMock()
    hass = MagicMock()
    hass.config_entries.async_forward_entry_setups = AsyncMock()

    async def run():
        await module.async_setup_entry(hass, MagicMock(data={}))
        event, save = hass.bus.async_listen.call_args.args
        assert event is module.EVENT_HOMEASSISTANT_STOP
        for store in stores.values():
            store.flush.assert_not_awaited()
        await save(None)

    asyncio.run(run())
    for store in stores.values():
        store.flush.assert_awaited_once()


def test_a_key_typed_in_the_setup_moves_to_the_private_store(monkeypatch):
    module = load_setup(monkeypatch)
    for name in ("AuditLog", "EnergyStatistics", "EnergyHistory", "EnergyCosts"):
        setattr(module, name, MagicMock(return_value=AsyncMock()))
    heating = AsyncMock()
    heating.set_ai_key = MagicMock()
    module.HeatingMonitor = MagicMock(return_value=heating)
    module.EnergyController = MagicMock(return_value=MagicMock(heating=heating))
    module.panel_custom.async_register_panel = AsyncMock()
    hass = MagicMock()
    hass.config_entries.async_forward_entry_setups = AsyncMock()
    entry = MagicMock(data={"pv": "sensor.pv", "ai_key": "abc"})

    asyncio.run(module.async_setup_entry(hass, entry))

    heating.set_ai_key.assert_called_once_with("abc")
    heating.flush.assert_awaited_once()
    assert any(call.kwargs.get("data") == {"pv": "sensor.pv"} for call in hass.config_entries.async_update_entry.call_args_list)
