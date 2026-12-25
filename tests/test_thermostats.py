from types import SimpleNamespace

from hem.thermostats import boosted, overload_hold, target_call, valid_thermostat, window_of, window_open

CONFIG = {"thermostat": "humidifier.detsky", "thermostat_normal": 65, "thermostat_boost": 55}


def state(value, **attributes):
    return SimpleNamespace(state=value, attributes=attributes)


def test_valid_thermostat():
    assert valid_thermostat({})
    assert valid_thermostat(CONFIG)
    assert not valid_thermostat({**CONFIG, "thermostat": "switch.plug"})
    assert not valid_thermostat({"thermostat": "climate.room"})


def test_boosted_reads_the_target():
    assert boosted("humidifier.detsky", state("on", humidity=55), CONFIG) is True
    assert boosted("humidifier.detsky", state("on", humidity=65), CONFIG) is False
    assert boosted("humidifier.detsky", state("off", humidity=55), CONFIG) is False
    assert boosted("humidifier.detsky", state("unavailable"), CONFIG) is None
    assert boosted("humidifier.detsky", None, CONFIG) is None


def test_target_call_follows_the_domain():
    assert target_call("humidifier.detsky", CONFIG, True) == ("set_humidity", {"humidity": 55})
    assert target_call("climate.room", CONFIG, False) == ("set_temperature", {"temperature": 65})


def test_overload_hold_waits_for_room():
    assert overload_hold(False, True, 4500, 4000, 500, None, 0, 60) == (True, None)
    assert overload_hold(True, False, 3800, 4000, 500, 5, 10, 60) == (True, None)
    assert overload_hold(True, False, 1000, 4000, 500, None, 10, 60) == (True, 10)
    assert overload_hold(True, False, 1000, 4000, 500, 10, 70, 60) == (False, None)
    assert overload_hold(False, False, 9000, 4000, 500, None, 0, 60) == (False, None)


def test_window():
    config = {**CONFIG, "thermostat_window": "binary_sensor.window"}
    assert valid_thermostat(config)
    assert not valid_thermostat({**CONFIG, "thermostat_window": "switch.window"})
    assert window_of(config) == "binary_sensor.window"
    assert window_of({"thermostat_window": "binary_sensor.window"}) is None
    assert window_open(state("on"))
    assert not window_open(state("off"))
    assert not window_open(None)
