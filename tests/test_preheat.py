"""The controller cycle against a simulated house, ATS and wallbox while a car is preheated."""

import asyncio
import importlib
import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock

import pytest

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"
START = datetime(2026, 12, 28, 6, 0, tzinfo=timezone.utc)
ROLES = {"source": "switch.ats", "eps_voltage": "sensor.eps_v", "eps": "sensor.eps", "pv": "sensor.pv",
         "soc": "sensor.soc", "connected": "binary_sensor.cable", "ev_status": "sensor.status",
         "session": "switch.session", "current": "number.current", "ev_power": "sensor.ev_w",
         "grid_current": "sensor.grid_a", "grid_relay": "switch.relay", "vehicle_climate": "climate.car",
         "tariff": "binary_sensor.low", "ev_target_soc": "number.car_limit"}
UNITS = {"sensor.eps_v": "V", "sensor.eps": "W", "sensor.pv": "W", "sensor.soc": "%", "sensor.ev_w": "W",
         "sensor.grid_a": "A", "number.current": "A", "number.car_limit": "%"}


@pytest.fixture
def module(monkeypatch):
    """The controller with Home Assistant stubbed and a clock the test moves."""
    for name in ("", ".components", ".components.climate", ".const", ".core", ".exceptions", ".helpers",
                 ".helpers.dispatcher", ".helpers.event", ".helpers.storage", ".helpers.sun", ".util", ".util.dt"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    sys.modules["homeassistant.core"].callback = lambda func: func
    sys.modules["homeassistant.exceptions"].HomeAssistantError = type("HomeAssistantError", (Exception,), {})
    package = types.ModuleType("hem_sim")
    package.__path__ = [str(ROOT)]
    monkeypatch.setitem(sys.modules, "hem_sim", package)
    loaded = importlib.import_module("hem_sim.controller")
    loaded.seconds = 0
    loaded.monotonic = lambda: 1000 + loaded.seconds
    loaded.dt_util.utcnow = lambda: START + timedelta(seconds=loaded.seconds)
    loaded.dt_util.now = loaded.dt_util.utcnow
    loaded.dt_util.as_local = lambda value: value
    yield loaded
    for name in [name for name in sys.modules if name.startswith("hem_sim.")]:
        del sys.modules[name]


class House:
    def __init__(self, module, *, pv=0, load=400, ats="on", override=None, remembered=None):
        self.module, self.pv, self.load, self.states, self.calls = module, pv, load, {}, []
        self.silent, self.tasks, self.writes, self.car_takes = ats == "unavailable", [], [], True
        for entity, value in (("switch.ats", ats), ("switch.session", "off"), ("number.current", "6"),
                              ("binary_sensor.cable", "on"), ("sensor.status", "sleep"), ("climate.car", "off"),
                              ("binary_sensor.low", "off"), ("switch.relay", "off"), ("sensor.grid_a", "0"),
                              ("sensor.soc", "40")):
            self.set(entity, value)
        self.physics()
        options = {"interventions_active": True, "control_ev": True, "control_source": override is None,
                   "ats_switching_verified": True, "ats_switch_confirms": True, "grid_estimate": True,
                   "grid_limit_a": 13, "grid_reserve_w": 500, "ev_preheat_max_a": 15, "power_max_age_s": 600,
                   "ev_auto_preheat": True, "ev_auto_preheat_minutes": 20, "has_boiler": False,
                   "control_boiler": False, "control_battery": False}
        if override:
            options["ats_override"] = override
        self.entry = types.SimpleNamespace(data=ROLES, options=options, entry_id="x",
                                           async_create_background_task=self.background)
        hass = MagicMock()
        hass.states.get = self.states.get
        hass.services.async_call = self.call
        hass.config_entries.async_update_entry = self.update
        costs = None
        if remembered is not None:
            costs = MagicMock()
            costs.house_base = lambda watts=None: remembered
            costs.price.return_value = None
        self.controller = module.EnergyController(hass, self.entry, MagicMock(), costs=costs)
        self.controller._running = True
        self.controller._request = lambda *args: None

    def background(self, hass, coro, name):
        self.tasks.append(coro)
        return MagicMock()

    def update(self, entry, options=None, **kwargs):
        entry.options = options
        return True

    def set(self, entity, value):
        now = self.module.dt_util.utcnow()
        old = self.states.get(entity)
        attributes = {"unit_of_measurement": UNITS[entity]} if entity in UNITS else {}
        if entity == "number.current":
            attributes.update(min=6, max=16, step=1)
        if entity == "number.car_limit":
            attributes.update(min=50, max=100, step=10)
        changed = old.last_changed if old and old.state == value else now - timedelta(seconds=0 if old else 3600)
        self.states[entity] = types.SimpleNamespace(entity_id=entity, state=value, attributes=attributes,
                                                    last_changed=changed, last_updated=now, last_reported=now)

    async def call(self, domain, service, data, **kwargs):
        entity = data["entity_id"]
        value = str(data["value"]) if service == "set_value" else {"turn_on": "on", "turn_off": "off"}[service]
        if entity == "number.car_limit":
            self.writes.append(data["value"])
            if not self.car_takes:
                return
        if self.states[entity].state != value and not entity.startswith("number."):
            self.calls.append((entity.partition(".")[2], value))
        self.set(entity, value)

    def physics(self):
        charging = self.states["switch.session"].state == "on"
        ev_w = float(self.states["number.current"].state) * 230 if charging else 0
        if charging:
            self.set("sensor.status", "charging")
        elif self.states["sensor.status"].state == "charging":
            self.set("sensor.status", "paused")
        self.set("sensor.ev_w", str(ev_w))
        self.set("sensor.pv", str(self.pv))
        self.set("sensor.eps", str(self.load + ev_w if self.states["switch.ats"].state == "on" else 0))
        self.set("sensor.eps_v", "1.5" if self.silent else "230")

    def run(self, seconds):
        async def cycles():
            for _ in range(seconds // 5):
                self.module.seconds += 5
                self.physics()
                await self.controller._evaluate()
                while self.tasks:
                    await self.tasks.pop()

        asyncio.run(cycles())

    def preheat(self, seconds=240):
        self.run(60)
        self.set("climate.car", "heat_cool")
        self.run(seconds)

    def climate_off(self):
        self.set("climate.car", "off")
        self.run(180)


def test_dark_preheat_moves_the_house_to_the_grid_and_back(module):
    house = House(module)
    house.preheat()
    assert house.calls == [("ats", "off"), ("session", "on")]
    house.climate_off()
    assert house.calls[2:] == [("session", "off"), ("ats", "on")]
    assert house.controller.departure is None


def test_sunny_preheat_leaves_the_house_on_the_inverter(module):
    house = House(module, pv=6000)
    house.preheat()
    house.climate_off()
    assert house.calls == [("session", "on"), ("session", "off")]


def test_fading_sun_moves_a_running_preheat_to_the_grid(module):
    house = House(module, pv=6000)
    house.preheat(120)
    house.pv = 0
    house.run(240)
    assert house.calls == [("session", "on"), ("session", "off"), ("ats", "off"), ("session", "on")]
    # The window runs out with the climate still on.
    house.run(1200)
    assert house.calls[4:] == [("session", "off"), ("ats", "on")]


def test_preheat_does_not_move_a_house_the_grid_cannot_take(module):
    house = House(module, load=2000)
    house.preheat()
    assert house.calls == []


def test_preheat_leaves_a_house_held_on_the_inverter_by_hand(module):
    house = House(module, override="inverter")
    house.preheat()
    assert house.calls == []


def test_silent_changeover_on_a_dead_output_preheats_from_the_grid(module):
    house = House(module, ats="unavailable", override="grid", remembered=400)
    house.preheat()
    assert house.calls == [("session", "on")]
