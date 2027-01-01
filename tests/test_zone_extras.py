"""Air conditioner of a zone, airing notices and the tariff strip."""

import importlib
import sys
import types
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from hem.tariff import day

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "smart_energy"

ZONE = {"ac_cooling": True, "ac_drying": True, "ac_solar": 24, "dry": False}


@pytest.fixture
def load(monkeypatch):
    for name in ("", ".components", ".core", ".exceptions", ".helpers", ".util", ".util.dt"):
        monkeypatch.setitem(sys.modules, "homeassistant" + name, MagicMock())
    sys.modules["homeassistant.core"].callback = lambda func: func
    package = types.ModuleType("hem_extra")
    package.__path__ = [str(ROOT)]
    monkeypatch.setitem(sys.modules, "hem_extra", package)
    return lambda name: importlib.import_module("hem_extra." + name)


def ask(decide, **changes):
    facts = {"temperature": 26.0, "humidity": 50.0, "target": 60, "cool": 26, "source": "nt", "window_open": False,
             "modes": ["cool", "dry", "off"], "mode": "off", "zone": ZONE} | changes
    return decide(facts.pop("zone"), **facts)[0]


def test_cooling_follows_the_power(load):
    ask_ = lambda **changes: ask(load("zone_ac").decide, **changes)
    assert ask_(temperature=26.6) == ("cool", 26)
    assert ask_(temperature=24.6, source="solar") == ("cool", 24)
    assert ask_(temperature=27.0, source="vt") is None
    assert ask_(temperature=28.6, source="vt") == ("cool", 28)
    assert ask_(temperature=25.8, mode="cool") == ("cool", 26)
    assert ask_(temperature=29.0, window_open=True) is None


def test_drying_only_without_a_dehumidifier(load):
    ask_ = lambda **changes: ask(load("zone_ac").decide, **changes)
    assert ask_(temperature=22.0, humidity=64.0) == ("dry", None)
    assert ask_(temperature=22.0, humidity=64.0, zone=ZONE | {"dry": True}) is None


def test_airing_notices_are_rare(load):
    notices = load("airing_notices").AiringNotices(None, None, SimpleNamespace())
    at = lambda hour, minute=0: datetime(2026, 1, 5, hour, minute)
    assert not notices.due("a", at(6))
    assert notices.due("a", at(8))
    assert not notices.due("a", at(10))
    assert notices.due("a", at(11, 1))
    assert notices.due("a", at(15))
    assert not notices.due("a", at(19))


def test_day_of_tariff():
    assert day([(-3600, 7200, True), (7200, 100000, False), (200000, 300000, True)], 0) == [(0, 120, "nt"), (120, 1440, "vt")]


def test_a_zone_sends_its_notices_to_its_own_devices(load):
    monitor = SimpleNamespace(
        settings={"notify": "notify.house", "control": {"zones": [{"id": "1", "air_to": "notify.child"}, {"id": "2"}]}},
        controller=SimpleNamespace(config={"ev_notify_service": "notify.car"}))
    notices = load("airing_notices").AiringNotices(None, None, monitor)
    assert notices.targets("1") == ["notify.child"] and notices.targets("2") == ["notify.house"]


def test_the_voice_is_careful(load, monkeypatch):
    said, clock = [], [datetime(2026, 1, 5, 12)]
    states = {"binary_sensor.hall": SimpleNamespace(state="off"), "media_player.tv": SimpleNamespace(state="playing")}
    module = load("airing_notices")
    monitor = SimpleNamespace(
        settings={"notify": "", "voice_to": "notify.mobile_app_tablet", "voice_presence": "binary_sensor.hall",
                  "voice_quiet": "media_player.tv",
                  "control": {"zones": [{"id": "1", "air_notify": True}, {"id": "2", "air_notify": True}]}},
        controller=SimpleNamespace(config={"ev_notify_service": ""}))
    notices = module.AiringNotices(SimpleNamespace(states=states), None, monitor)
    notices._say = lambda targets, text: text
    notices._task = said.append
    monkeypatch.setattr(module.dt_util, "as_local", lambda now: clock[0], raising=False)
    monkeypatch.setattr(module.dt_util, "utcnow", lambda: None, raising=False)

    def look(kind, hour):
        clock[0] = datetime(2026, 1, 5, hour)
        air = {"kind": kind, "minutes": 3}
        notices.look([{"id": key, "name": name, "humidity": 70, "air": air} for key, name in (("1", "Bath"), ("2", "Hall"))])

    look("vent", 9)  # nobody there
    states["binary_sensor.hall"].state = "on"
    look("vent", 9)  # over the television
    states["media_player.tv"].state = "off"
    look("vent", 7)  # too early
    assert said == []
    look("vent", 9)
    look("vent", 10)  # too soon
    assert said == ["Je dobrá chvíle vyvětrat: Bath a Hall. Otevři okna dokořán na 3 minuty."]
    look("close", 10)
    look("close", 10)
    assert said[1:] == ["Vyvětráno: Bath a Hall. Můžeš zavřít."]
    for hour in (12, 15, 18):
        look("vent", hour)
    assert len(said) == 4  # three wishes a day


def test_the_voice_gives_up_when_ignored(load, monkeypatch):
    said, clock = [], [datetime(2026, 1, 5, 9)]
    module = load("airing_notices")
    monitor = SimpleNamespace(
        settings={"notify": "media_player.hall", "control": {"zones": [{"id": "1", "air_notify": True}]}},
        controller=SimpleNamespace(config={"ev_notify_service": ""}))
    notices = module.AiringNotices(SimpleNamespace(states={}), None, monitor)
    notices._say = lambda targets, text: targets
    notices._task = said.append
    monkeypatch.setattr(module.dt_util, "as_local", lambda now: clock[0], raising=False)
    monkeypatch.setattr(module.dt_util, "utcnow", lambda: None, raising=False)
    for hour in (9, 12, 15, 18):
        clock[0] = datetime(2026, 1, 5, hour)
        notices.look([{"id": "1", "name": "Bath", "humidity": 70, "air": {"kind": "vent", "minutes": 3}}])
    assert said == [["media_player.hall"], ["media_player.hall"]]
