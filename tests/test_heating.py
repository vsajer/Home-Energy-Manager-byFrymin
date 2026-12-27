"""The heating: settings, discovery, readings, counters, prices and who warms the water."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from hem.heating import (HeatingCounters, clean, error_code, find_entities, gas_factor, gas_monthly, gas_price, heat_price,
                         imported, main_source_wins, mode, next_due, reading, water_cold)

NOW = datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc)
GAS = {"from": "2026-01-01", "supply": 1000, "dist": 400, "other": 0, "supply_month": 100, "dist_month": 50, "vat": 21}


def entry(uid, entity, platform="mqtt", disabled=None):
    return SimpleNamespace(platform=platform, unique_id=uid, entity_id=entity, disabled_by=disabled)


def test_defaults_are_off_and_clean_is_stable():
    settings = clean(None)
    assert settings["enabled"] is False and settings["cheaper_source"] is False
    assert clean(settings) == settings
    assert clean({**settings, "gas": {"periods": [GAS], "kwh_per_m3": 10.5}})["gas"]["periods"] == [GAS]


def test_coil_and_its_rule_need_a_tank_and_another_source():
    assert clean({"water": "flow", "coil": True, "cheaper_source": True})["coil"] is False
    assert clean({"water": "tank", "coil": True, "cheaper_source": True})["cheaper_source"] is True
    assert clean({"water": "tank", "coil": True, "cheaper_source": True, "source": "electric"})["cheaper_source"] is False


@pytest.mark.parametrize("bad", [
    {"source": "coal"}, {"enabled": 1}, {"efficiency": 500}, {"efficiency": True}, {"entities": {"supply": "switch.x"}},
    {"entities": {"nonsense": "sensor.x"}}, {"entities": []}, {"tasks": [{"label": "", "due": "2027-01-01"}]},
    {"tasks": [{"label": "Revize", "due": "zítra"}]}, {"low_pressure": 2, "high_pressure": 1},
    {"gas": {"periods": [{"from": None}]}}, {"model": 5}, "x",
])
def test_wrong_settings_are_refused(bad):
    with pytest.raises(ValueError):
        clean(bad)


def test_entities_are_found_by_the_id_of_the_gateway():
    entries = [
        entry("boiler_burngas", "binary_sensor.boiler_burngas"), entry("boiler_curflowtemp", "sensor.renamed"),
        entry("boiler_dhw_activated", "switch.boiler_dhw_activated"), entry("boiler_dhw_settemp", "sensor.boiler_dhw_settemp"),
        entry("boiler_rettemp", "sensor.off", disabled="user"), entry("boiler_syspress", "sensor.other", platform="zha"),
        entry("boiler_nrgheat", "sensor.boiler_nrgheat"),
    ]
    assert find_entities(entries, "ems-esp") == {
        "burner": "binary_sensor.boiler_burngas", "supply": "sensor.renamed", "water_enabled": "switch.boiler_dhw_activated",
        "water_target": "sensor.boiler_dhw_settemp", "heat_energy": "sensor.boiler_nrgheat"}
    # Another gateway has its own prefix and is not mixed up with the first one.
    assert find_entities(entries, "ems-esp2") == {}
    assert find_entities([entry("ems-esp2_boiler_hpcompon", "binary_sensor.hp")], "ems-esp2") == {"burner": "binary_sensor.hp"}


def test_readings_and_their_units():
    assert reading("on", None, "bool") is True
    assert reading("unavailable", None, "bool") is None
    assert reading("--", None, "text") is None
    assert reading("35.9", "°C", "°C") == 35.9
    assert reading("212", "°F", "°C") == 100
    assert reading("nan", "°C", "°C") is None
    assert reading("2", "MWh", "kWh") == 2000
    assert reading("5", "GJ", "kWh") is None
    assert reading("150", "kPa", "bar") == 1.5
    assert gas_factor("m³", 10.7) == 10.7 and gas_factor("kWh", 10.7) == 1 and gas_factor(None, 10.7) is None


def test_mode():
    assert mode({}) is None
    assert mode({"supply": 30}) == "idle"
    assert mode({"burner": True, "heating": True, "hot_water": True}) == "water"
    assert mode({"burner": True, "heating": False, "hot_water": False}) == "idle"
    assert mode({"burner": True}) == "heating"


def test_error_code_ignores_the_time_and_plain_notes():
    assert error_code("--(2964) @uptime 240126 - 0 min") == ("2964", False)
    assert error_code("--(2964) @uptime 1 - 0 min") == ("2964", False)
    assert error_code("A01(538) 22.12.2026 20:01 - 17:12") == ("A01 (538)", True)
    assert error_code(None) == (None, False)


def test_prices():
    settings = clean({"source": "gas", "efficiency": 80})
    assert gas_price(GAS) == 1.694
    assert gas_monthly(GAS) == 181.5
    assert heat_price(settings, 1.694, 5) == pytest.approx(2.1175, abs=.001)
    assert heat_price(settings, None, 5) is None
    assert heat_price(clean({"source": "pump", "cop": 4}), None, 5) == 1.25
    assert heat_price(clean({"source": "electric"}), None, 5) == 5


def test_the_coil_gives_way_only_to_a_cheaper_source_that_works():
    settings = clean({"enabled": True, "water": "tank", "coil": True, "cheaper_source": True})
    warm = {"water_temperature": 52, "water_target": 53, "water_enabled": True}
    assert main_source_wins(settings, warm, True, False, 2, 3)
    assert not main_source_wins(settings, warm, True, False, 3, 2)
    assert not main_source_wins(settings, warm, False, False, 2, 3)
    assert not main_source_wins(settings, warm, None, False, 2, 3)
    assert not main_source_wins(settings, warm, True, True, 2, 3)
    assert not main_source_wins(settings, warm, True, False, None, 3)
    assert not main_source_wins(settings, {**warm, "water_enabled": False}, True, False, 2, 3)
    assert not main_source_wins({**settings, "enabled": False}, warm, True, False, 2, 3)
    assert not main_source_wins({**settings, "cheaper_source": False}, warm, True, False, 2, 3)


def test_cold_water_lets_the_coil_heat_until_it_is_warm_again():
    assert water_cold({}) is True
    assert water_cold({"water_temperature": 45, "water_target": 53}) is False
    assert water_cold({"water_temperature": 39, "water_target": 53}) is True
    # Once cold, the water has to come near the target.
    assert water_cold({"water_temperature": 45, "water_target": 53}, True) is True
    assert water_cold({"water_temperature": 48, "water_target": 53}, True) is False
    # A low target is no reason to call the water cold for ever.
    assert water_cold({"water_temperature": 37, "water_target": 40}) is False
    assert water_cold({"water_temperature": 38, "water_target": 40}, True) is False


def test_counters_grow_and_survive_a_silent_or_restarted_meter():
    counters = HeatingCounters()

    def step(minutes, value):
        counters.meter(NOW + timedelta(minutes=minutes), "gas_meter", "sensor.gas", value, lambda gained: {"gas": gained})
        return counters.today(NOW + timedelta(minutes=minutes)).get("gas", 0)

    assert step(0, 50179) == 0
    assert step(1, 50180) == 1
    assert step(2, None) == 1
    # A template that shows zero for a while after a restart must not add the whole meter.
    assert step(3, 0) == 1
    assert step(4, 50181) == 2
    # A new meter starts from its own figure once it has stayed lower for an hour.
    assert step(5, 3) == 2
    assert step(70, 4) == 2
    assert step(71, 5) == 3


def test_growth_during_a_long_absence_belongs_to_the_month_only():
    counters = HeatingCounters()
    counters.meter(NOW - timedelta(days=2), "m", "sensor.a", 10, lambda gained: {"gas": gained})
    counters.meter(NOW, "m", "sensor.a", 20, lambda gained: {"gas": gained})
    assert counters.today(NOW) == {}
    assert counters.months() == [{"month": "2026-12", "gas": 10}]
    # Another entity is another meter, its first figure is only a start.
    counters.meter(NOW, "m", "sensor.b", 900, lambda gained: {"gas": gained})
    assert counters.months()[0]["gas"] == 10


def test_efficiency_and_merge():
    counters = HeatingCounters({"months": {"2026-11": {"gas_kwh": 200, "heat": 150, "water": 34}}, "total": {"kc": 5}})
    assert counters.efficiency() == 92
    assert HeatingCounters({"months": {"2026-11": {"gas_kwh": 200, "heat": 900}}}).efficiency() is None
    assert HeatingCounters().efficiency() is None
    counters.merge({"total": {"kc": 9, "gas": "x"}, "months": {"2026-11": {"heat": 10}, "bad": {"heat": 1}}})
    assert counters.data["total"] == {"kc": 9}
    assert counters.data["months"] == {"2026-11": {"gas_kwh": 200, "heat": 150, "water": 34}}
    counters.merge(None)


def test_next_due():
    assert next_due("2026-12-27", 12) == "2027-12-27"
    assert next_due("2026-11-30", 3) == "2027-02-28"


def test_import_from_the_older_integration():
    layout = {"nodes": [{"type": "boiler"}, {"type": "radiator"}, {"type": "tankHybrid"}, {"type": "floor"}],
              "gasMeter": "sensor.gas", "lowPressure": 1, "highPressure": 2.5,
              "tasks": [{"id": "a", "label": "Revize", "due": "2027-09-01"}]}
    settings = imported({"boiler_model": "Bosch", "mqtt_base": "ems"}, layout)
    assert (settings["source"], settings["water"], settings["coil"], settings["emitter"]) == ("gas", "tank", True, "both")
    assert settings["model"] == "Bosch" and settings["mqtt_base"] == "ems" and settings["enabled"] is False
    assert settings["entities"] == {"gas_meter": "sensor.gas"} and settings["low_pressure"] == 1
    assert settings["tasks"] == [{"label": "Revize", "due": "2027-09-01", "months": 0}]
    assert imported({}, None)["source"] == "gas"


def test_the_thermostat_needs_its_sensors_and_spares_a_floor():
    from hem.heating import clean, clean_thermostat
    assert clean({})["control"]["enabled"] is False
    with pytest.raises(ValueError):
        clean({"control": {"enabled": True, "room": "sensor.a"}})
    with pytest.raises(ValueError):
        clean({"control": {"room": "climate.smart_energy_heating"}})
    floor = clean({"emitter": "floor", "control": {"design": 70, "max_flow": 75}})["control"]
    assert floor["design"] == 45 and floor["max_flow"] == 50
    assert clean_thermostat(None) == {"target": 21, "on": True}
    with pytest.raises(ValueError):
        clean_thermostat({"target": 60})
