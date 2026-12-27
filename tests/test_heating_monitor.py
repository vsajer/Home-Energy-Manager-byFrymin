"""The heating monitor against simulated states: what it publishes, announces and leaves alone."""

import asyncio
import importlib
import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"
START = datetime(2026, 12, 28, 6, 0, tzinfo=timezone.utc)
ENTITIES = {"burner": "binary_sensor.burner", "heating": "binary_sensor.heating", "supply": "sensor.supply",
            "pressure": "sensor.pressure", "last_error": "sensor.error", "gas_meter": "sensor.gas",
            "water_temperature": "sensor.water"}


@pytest.fixture
def house(monkeypatch):
    for name in ("", ".components", ".const", ".core", ".exceptions", ".helpers", ".helpers.dispatcher",
                 ".helpers.entity_registry", ".helpers.event", ".helpers.storage", ".util", ".util.dt"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    sys.modules["homeassistant.core"].callback = lambda func: func
    sys.modules["homeassistant.exceptions"].HomeAssistantError = type("HomeAssistantError", (Exception,), {})
    sys.modules["homeassistant.helpers"].entity_registry.async_get.return_value.entities = {}
    package = types.ModuleType("hem_heat")
    package.__path__ = [str(ROOT)]
    monkeypatch.setitem(sys.modules, "hem_heat", package)
    module = importlib.import_module("hem_heat.heating_monitor")
    yield House(module)
    for name in [name for name in sys.modules if name.startswith("hem_heat.")]:
        del sys.modules[name]


class House:
    def __init__(self, module):
        self.module, self.now, self.states, self.published = module, START, {}, {}
        module.dt_util.now = module.dt_util.utcnow = lambda: self.now
        self.settings = {"enabled": True, "water": "tank", "coil": True, "cheaper_source": True, "entities": ENTITIES,
                         "low_pressure": 1, "gas": {"periods": [{"from": "2026-01-01", "supply": 1000}]}}
        self.controller = SimpleNamespace(
            config={"ev_notify_service": "notify.phone", "has_boiler": True}, audit=MagicMock(),
            price=lambda low=None: 3.0, supply_price=lambda: 3.0,
            _publish=lambda key, values: self.published.update(values))
        module.notify_targets = lambda value: [value]
        module.send_notice = AsyncMock()
        for entity, value in (("binary_sensor.burner", "off"), ("binary_sensor.heating", "off"), ("sensor.supply", "40"),
                              ("sensor.pressure", "1.5"), ("sensor.error", "A01(1) 1.1.2026"), ("sensor.gas", "100"),
                              ("sensor.water", "52")):
            self.set(entity, value)
        self.start()

    def start(self, memory=None):
        hass = MagicMock()
        hass.states.get = self.states.get
        hass.config.components = set()
        entry = MagicMock(options={"heating": self.settings}, entry_id="x")
        entry.async_create_background_task = lambda _hass, job, _name: asyncio.run(job)
        self.monitor = self.module.HeatingMonitor(hass, entry, self.controller)
        self.monitor.memory = memory or {}
        self.monitor.start()

    def set(self, entity, value):
        unit = {"sensor.gas": "m³", "sensor.pressure": "bar"}.get(entity, "°C")
        self.states[entity] = SimpleNamespace(state=value, attributes={"unit_of_measurement": unit})

    def run(self, seconds=30, step=30):
        for _ in range(max(1, seconds // step)):
            self.now += timedelta(seconds=step)
            self.monitor._tick()

    def silence(self):
        for entity in self.states:
            self.set(entity, "unavailable")

    @property
    def kinds(self):
        return [message["kind"] for message in reversed(self.monitor.messages)]

    @property
    def notices(self):
        return self.module.send_notice.await_count


def test_an_old_error_is_silent_and_a_new_one_is_told_once(house):
    assert house.kinds == []
    house.set("sensor.error", "A01(1) 2.2.2026")
    house.run()
    assert house.kinds == []
    house.set("sensor.error", "A05(2) 2.2.2026")
    house.run(300)
    assert house.kinds == ["fault"] and house.notices == 1
    house.set("sensor.error", "--(2964) @uptime 5")
    house.run()
    assert house.kinds == ["fault", "note"] and house.notices == 1


def test_pressure_around_the_limit_does_not_repeat_the_notice(house):
    for value in ("0.9", "1.05", "0.95", "1.05"):
        house.set("sensor.pressure", value)
        house.run()
    assert house.kinds == ["pressure"] and house.published["warnings"]
    house.set("sensor.pressure", "1.3")
    house.run()
    assert house.published["warnings"] == []


def test_outage_is_told_after_ten_minutes_and_not_again_after_a_restart(house):
    assert house.monitor.coil_waits() is True
    house.silence()
    house.run(300)
    assert house.kinds == [] and house.monitor.coil_waits() is False
    house.run(400)
    assert house.kinds == ["offline"] and house.notices == 1
    house.start(house.monitor.memory)
    house.run(1200)
    assert house.kinds == [] and house.notices == 1
    house.set("sensor.supply", "40")
    house.run(700)
    house.silence()
    house.run(700)
    assert house.kinds == ["online", "offline"] and house.notices == 2


def test_a_house_without_readings_is_not_an_outage(house):
    house.settings = {"enabled": True, "entities": {"gas_meter": "sensor.gas"}}
    house.start()
    house.run(1200)
    assert house.kinds == [] and house.published["mode"] is None


def test_gas_time_and_money_are_counted(house):
    house.set("binary_sensor.heating", "on")
    house.run()
    house.set("sensor.gas", "101")
    house.run(120)
    today = house.published["today"]
    assert today["gas"] == 1 and today["heating_s"] == 120
    assert today["kc"] == pytest.approx(10.7 * 1.21, abs=.01)
    assert house.kinds == ["heating"]


def test_a_task_is_told_once(house):
    house.settings["tasks"] = [{"label": "Revize", "due": "2026-12-28"}]
    house.start()
    house.run(120)
    assert house.kinds == ["task"] and house.published["warnings"] == ["Údržba topení: Revize"]


def test_a_mistake_in_the_reading_lets_the_coil_heat(house):
    assert house.monitor.coil_waits() is True
    house.monitor._read = MagicMock(side_effect=RuntimeError)
    house.run()
    assert house.monitor.coil_waits() is False


def test_switched_off_does_nothing(house):
    house.settings = {}
    house.start()
    house.run()
    assert house.monitor.coil_waits() is False and house.monitor.entities == {} and house.published["enabled"] is False
