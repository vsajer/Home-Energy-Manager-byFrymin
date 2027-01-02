import asyncio
from datetime import datetime, timedelta, timezone
import sys
from types import SimpleNamespace

from hem.drying import absolute, advice, airing_minutes, decide
from hem.appliance_rules import ApplianceRun
from hem.heating import clean_zones
from hem.programs import SUN, record, use_sun, value_at

ZONE = clean_zones({"zones": [{"dryer": "switch.dryer", "dry": True}]})[0]


def usual_target(zone, now):
    """The humidity target while somebody is home."""
    return value_at(zone["dry_program"]["rows"], now, zone["dry_target"])


def test_a_zone_keeps_its_dryer_and_the_protections():
    assert (ZONE["dry_target"], ZONE["dry_solar"], ZONE["dry_vt"], ZONE["dry_outdoor"], ZONE["dry_mould"]) == (60, 50, 65, 14, 70)
    assert clean_zones({"zones": [{}]})[0]["dry"] is False


def test_water_in_the_air():
    assert absolute(20, 50) == 8.6
    assert absolute(None, 50) is None


def test_a_record_holds_until_the_next_one():
    rows = [record("22:00", 55, [3]), record("06:00", 60, [4])]
    assert value_at(rows, datetime(2026, 12, 31, 23)) == 55
    assert value_at(rows, datetime(2027, 1, 1, 5)) == 55
    assert value_at(rows, datetime(2027, 1, 1, 12)) == 60
    # Over the days without a record the last one goes on.
    assert value_at(rows, datetime(2027, 1, 4, 12)) == 60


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


def test_an_airing_takes_only_as_long_as_it_needs():
    # Cold outside changes the air fast; a little too much water needs the least.
    assert airing_minutes(9.9, 4.7, 19, 4) == 3
    # Nearly as warm outside, the air hardly moves by itself; wind shortens the airing.
    assert airing_minutes(16, 14, 24, 22) == 15
    assert airing_minutes(16, 14, 24, 16) == 10 and airing_minutes(16, 14, 24, 16, wind=30) == 5
    # More water over what is comfortable takes longer.
    assert airing_minutes(15, 9, 21, 12) > airing_minutes(10, 4.7, 21, 12)
    # Without the temperature of the room the season alone decides.
    assert airing_minutes(12, 6, None, 2) == 6
    # An open window keeps the length counted when it was opened.
    found = advice(inside=9, outside=5, humidity=55, window_open=True, opened_for=120, since_aired=None, outdoor_temperature=2, planned=6)
    assert found == {"kind": "airing", "text": "Ještě 4 min", "minutes": 4}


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
                                thermostat=SimpleNamespace(aired=lambda entity: False, _outside=lambda at: 2, humidity_target=usual_target)),
        active=True, config={"control_outlets": True}, source_solar=lambda: False, _flag=lambda key: True, _why={}, _call=call)
    dryers = zone_dryer.ZoneDryers(SimpleNamespace(states=states), controller)
    data = SimpleNamespace(pv_w=None, eps_w=300)
    asyncio.run(dryers.run([], data, True))
    assert calls == [] and dryers.published[zone["id"]]["reason"] == "Čekám na volný výkon."
    asyncio.run(dryers.run([], data, False))
    assert calls == [("turn_on", "switch.dryer")]
    # On and drawing next to nothing for long is shown as a full tank that is only guessed.
    idle = SimpleNamespace(entity="switch.dryer", measured_w=2, automation=None, priority=-1)
    states["switch.dryer"] = SimpleNamespace(state="on", attributes={}, last_changed=now)
    # One that has not dried is not guessed to stand full.
    asyncio.run(dryers.run([idle], data, False))
    assert zone["id"] not in dryers.idle
    idle.measured_w = 200
    asyncio.run(dryers.run([idle], data, False))
    idle.measured_w = 2
    asyncio.run(dryers.run([idle], data, False))
    assert not dryers.published[zone["id"]]["full_guess"]
    dryers.idle[zone["id"]] -= 1200
    asyncio.run(dryers.run([idle], data, False))
    assert dryers.published[zone["id"]]["full_guess"] and not dryers.published[zone["id"]]["full"]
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


def test_the_older_quiet_hours_become_off_records():
    zone = clean_zones({"zones": [{"quiet_from": "22:00", "quiet_to": "06:00", "dry_target": 55}]})[0]
    assert "quiet_from" not in zone
    for program, value in (("dry_program", 55), ("ac_program", 26)):
        def at(hour):
            return value_at(zone[program]["rows"], datetime(2026, 12, 31, hour, 30))
        assert at(23) is None and at(5) is None and at(6) == value and at(21) == value
    assert clean_zones({"zones": [{}]})[0]["dry_program"]["rows"] == [record("00:00", 60)]


def test_the_older_stretches_become_records():
    old = {"zones": [{"dry_target": 60, "dry_program": {"rows": [{"days": [3], "from": "22:00", "to": "06:00", "target": 55}]}}]}
    rows = clean_zones(old)[0]["dry_program"]["rows"]
    assert rows == [record("06:00", 60, [4]), record("22:00", 55, [3])]
    assert clean_zones({"zones": [{"dry_program": {"rows": rows}}]})[0]["dry_program"]["rows"] == rows


def test_the_sun_moves_a_record():
    use_sun(lambda day: {"sunrise": 420, "sunset": 960})
    try:
        rows = [record("sunrise", 50, offset=30), record("sunset", None, offset=-60)]
        at = [value_at(rows, datetime(2026, 12, 31, hour, minute)) for hour, minute in ((7, 20), (8, 0), (14, 59), (15, 0))]
        assert at == [None, 50, 50, None]
    finally:
        use_sun(lambda day: SUN)



def test_an_appliance_axis_switches_when_its_value_changes():
    run = ApplianceRun()
    config = {"schedule": [record("08:00", 1), record("20:00", None)]}

    def at(hour, controlling=True):
        found = run.select(config, {}, datetime(2026, 12, 31, hour, 0), hour * 3600, None, controlling=controlling)
        return found and found[1]["kind"]
    # The first look only remembers; then each record switches once, a switch by hand between them stays.
    assert at(7) is None and at(8) == "on" and at(9) is None and at(20) == "off" and at(21) is None
    assert at(8, controlling=False) is None and at(9) is None


def test_only_the_chosen_states_mean_quiet(monkeypatch):
    clock = SimpleNamespace(utcnow=lambda: datetime(2026, 12, 31, 12, tzinfo=timezone.utc), as_local=lambda moment: moment)
    monkeypatch.setitem(sys.modules, "homeassistant.util", SimpleNamespace(dt=clock))
    from hem import zone_dryer
    monkeypatch.setattr(zone_dryer, "dt_util", clock)
    zone = clean_zones({"zones": [{"quiet_with": "media_player.tv", "quiet_when": ["playing"]}]})[0]
    state = SimpleNamespace(state="paused", attributes={})
    dryers = zone_dryer.ZoneDryers(SimpleNamespace(states=SimpleNamespace(get=lambda _entity: state)), None)
    assert dryers.hush(zone) is None
    state.state = "playing"
    assert dryers.hush(zone)


def test_a_fan_of_the_appliances_is_told_apart_from_a_heat_recovery_unit(monkeypatch):
    clock = SimpleNamespace(utcnow=lambda: datetime(2026, 12, 31, 12, tzinfo=timezone.utc), as_local=lambda moment: moment)
    monkeypatch.setitem(sys.modules, "homeassistant.util", SimpleNamespace(dt=clock))
    from hem import zone_dryer
    monkeypatch.setattr(zone_dryer, "dt_util", clock)
    zone = clean_zones({"zones": [{"dryer": "switch.fan", "dry": False, "vent": True}]})[0]
    controller = SimpleNamespace(outlet_settings=[{"entity": "switch.fan", "automation": {"kind": "extractor"}}],
                                 heating=SimpleNamespace(thermostat=SimpleNamespace(humidity_target=usual_target)))
    dryers = zone_dryer.ZoneDryers(SimpleNamespace(states=SimpleNamespace(get=lambda _entity: None)), controller)
    monkeypatch.setattr(dryers, "zones", lambda: [zone])
    asyncio.run(dryers.run([], None, False))
    assert dryers.published[zone["id"]]["fan"] is True
    assert dryers.published[zone["id"]]["reason"] == "Ventilátor není dostupný."
