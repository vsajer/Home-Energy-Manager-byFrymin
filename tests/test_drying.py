import asyncio
from datetime import datetime, timedelta, timezone
import sys
from types import SimpleNamespace

from hem.drying import absolute, advice, decide, program_target, quiet_hours
from hem.heating import clean_zones

ZONE = clean_zones({"zones": [{"dryer": "switch.dryer", "dry": True}]})[0]


def test_a_zone_keeps_its_dryer_and_the_protections():
    assert (ZONE["dry_target"], ZONE["dry_solar"], ZONE["dry_vt"], ZONE["dry_outdoor"], ZONE["dry_mould"]) == (60, 50, 65, 14, 70)
    assert clean_zones({"zones": [{}]})[0]["dry"] is False


def test_water_in_the_air():
    assert absolute(20, 50) == 8.6
    assert absolute(None, 50) is None


def test_the_program_wins_over_the_basic_target():
    rows = [{"days": [3], "from": "22:00", "to": "06:00", "target": 55}]
    assert program_target(rows, 60, datetime(2026, 12, 31, 23)) == 55
    assert program_target(rows, 60, datetime(2027, 1, 1, 5)) == 55
    assert program_target(rows, 60, datetime(2026, 12, 31, 12)) == 60


def run(humidity=62, source="nt", window=False, outdoor=2, on=False, target=55):
    return decide(ZONE, humidity=humidity, target=target, source=source, window_open=window, outdoor=outdoor, on=on)[0]


def test_when_the_dryer_runs():
    assert run() and not run(humidity=56) and run(humidity=56, on=True) and not run(humidity=55, on=True)
    assert not run(window=True) and not run(outdoor=15)
    # The sun lets it go lower, an expensive hour waits, mould does not.
    assert run(humidity=54, source="solar")
    assert not run(humidity=62, source="vt") and run(humidity=66, source="vt")
    assert run(humidity=71, source="vt", target=75)


def test_when_the_window_is_worth_opening():
    ask = SimpleNamespace(inside=12, outside=6, humidity=70, window_open=False, opened_for=0, since_aired=None, outdoor_temperature=2)

    def kind(**changes):
        found = advice(**{**vars(ask), **changes})
        return found and found["kind"]
    assert advice(**vars(ask))["minutes"] == 6
    assert kind() == "vent" and kind(outside=11) == "no" and kind(since_aired=600) == "later" and kind(humidity=55) is None
    assert kind(window_open=True, opened_for=60) == "airing" and kind(window_open=True, opened_for=400) == "close"


def test_the_zone_switches_its_dryer(monkeypatch):
    now = datetime(2026, 12, 31, 12, tzinfo=timezone.utc)
    clock = SimpleNamespace(utcnow=lambda: now, as_local=lambda value: value)
    monkeypatch.setitem(sys.modules, "homeassistant.util", SimpleNamespace(dt=clock))
    from hem import zone_dryer
    monkeypatch.setattr(zone_dryer, "dt_util", clock)
    zone = clean_zones({"zones": [{"dryer": "switch.dryer", "dry": True, "humidity": "sensor.rh", "dry_target": 55}]})[0]
    states = {"switch.dryer": SimpleNamespace(state="off", attributes={}, last_changed=now - timedelta(hours=1)),
              "sensor.rh": SimpleNamespace(state="70", attributes={"unit_of_measurement": "%"})}
    calls = []

    async def call(_key, service, *, entity):
        calls.append((service, entity))
    controller = SimpleNamespace(
        heating=SimpleNamespace(settings={"control": {"zones": [zone]}},
                                thermostat=SimpleNamespace(aired=lambda entity: False, _outside=lambda at: 2)),
        active=True, config={"control_outlets": True}, source_solar=lambda: False, _flag=lambda key: True, _why={}, _call=call)
    dryers = zone_dryer.ZoneDryers(SimpleNamespace(states=states), controller)
    data = SimpleNamespace(pv_w=None, eps_w=300)
    asyncio.run(dryers.run([], data, True))
    assert calls == [] and dryers.published[zone["id"]]["reason"] == "Čekám na volný výkon."
    asyncio.run(dryers.run([], data, False))
    assert calls == [("turn_on", "switch.dryer")]
    # A full tank stops it at once.
    states["switch.dryer"] = SimpleNamespace(state="on", attributes={}, last_changed=now)
    states["binary_sensor.tank"] = SimpleNamespace(state="on", attributes={})
    zone["dry_tank"] = "binary_sensor.tank"
    asyncio.run(dryers.run([], data, False))
    assert calls[-1] == ("turn_off", "switch.dryer")


def test_a_heat_recovery_unit_dries_with_the_outdoor_air():
    unit = clean_zones({"zones": [{"dryer": "fan.hrv", "dry": True, "vent": True}]})[0]

    def ask(**changes):
        facts = {"humidity": 62, "target": 55, "source": "vt", "window_open": False, "outdoor": 20, "on": False, "gain": 3, **changes}
        return decide(unit, **facts)[0]
    # Neither the expensive hour nor the warmth outside holds it back; wetter air outdoors and an open window do.
    assert ask() and ask(gain=None)
    assert not ask(gain=0.5) and not ask(gain=-2) and not ask(window_open=True) and not ask(humidity=55)


def test_quiet_hours_may_run_over_midnight():
    zone = clean_zones({"zones": [{"quiet_from": "22:00", "quiet_to": "06:00"}]})[0]

    def at(hour):
        return quiet_hours(zone, datetime(2026, 12, 31, hour, 30))
    assert at(23) and at(5) and not at(6) and not at(21)
    assert not quiet_hours(clean_zones({"zones": [{}]})[0], datetime(2026, 12, 31, 23))
