import asyncio
import importlib
from pathlib import Path
import sys
import types
from unittest.mock import MagicMock

ROOT = Path(__file__).parents[1] / "custom_components" / "smart_energy"


def test_the_notices_of_an_appliance_a_zone_switches_are_looked_at(monkeypatch):
    for name in ("", ".components", ".const", ".core", ".exceptions", ".helpers", ".helpers.dispatcher",
                 ".helpers.entity_registry", ".helpers.event", ".helpers.storage", ".helpers.sun", ".util",
                 ".util.dt"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    sys.modules["homeassistant.core"].callback = lambda func: func
    package = types.ModuleType("hem_zone")
    package.__path__ = [str(ROOT)]
    monkeypatch.setitem(sys.modules, "hem_zone", package)
    module = importlib.import_module("hem_zone.controller")
    module.dt_util.as_local = lambda value: value
    looked = []
    item = types.SimpleNamespace(entity="switch.dryer", automation={"mode": "zone", "sentences": [{"action": "notify"}]})
    controller = types.SimpleNamespace(_appliance_runs={}, active=True, config={"control_outlets": True},
                                       _apply_sentences=lambda found, *_args: looked.append(found.entity))
    data = types.SimpleNamespace(pv_w=None, eps_w=None)
    asyncio.run(module.EnergyController._appliance_actions(controller, [item], data, False))
    assert looked == ["switch.dryer"]
    for name in [name for name in sys.modules if name.startswith("hem_zone.")]:
        del sys.modules[name]
