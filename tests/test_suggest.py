"""Which entities the setup suggests, and what it leaves to the person or to a model."""

from hem.suggest import answers, from_energy, question, suggest


def item(entity, unit=None, device_class=None, device="", device_id=None, platform="solax", name=None):
    return {"entity_id": entity, "name": name or entity.partition(".")[2].replace("_", " "), "unit": unit,
            "device_class": device_class, "platform": platform, "device_id": device_id, "device": device}


def inverter(entity, unit=None, device_class=None):
    return item(entity, unit, device_class, device="Solax X1 inverter", device_id="inv")


HOUSE = [
    inverter("sensor.pv_power", "W", "power"),
    inverter("sensor.pv1_power", "W", "power"),
    inverter("sensor.eps_power", "W", "power"),
    inverter("sensor.battery_capacity", "%", "battery"),
    inverter("sensor.battery_power_charge", "W", "power"),
    inverter("sensor.today_s_solar_energy", "kWh", "energy"),
    item("sensor.phone_battery_level", "%", "battery", platform="mobile_app"),
    item("sensor.door_battery", "%", "battery", platform="zha"),
    item("sensor.solar_forecast_power", "W", "power", platform="forecast_solar"),
]


def test_names_and_the_device_fill_what_is_plain():
    picked, unclear = suggest(HOUSE)
    assert picked["pv"][0] == "sensor.pv_power" and picked["eps"][0] == "sensor.eps_power"
    assert picked["soc"][0] == "sensor.battery_capacity"
    assert picked["battery_power"] == ("sensor.battery_power_charge", "device")
    assert "ev_soc" not in picked and "ev_soc" not in unclear  # neither the phone nor a door is a car
    assert "sensor.solar_forecast_power" not in [entity for entity, _ in picked.values()]


def test_the_energy_panel_is_believed_first():
    energy = {"energy_sources": [
        {"type": "solar", "stat_energy_from": "sensor.today_s_solar_energy", "stat_rate": "sensor.pv1_power"},
        {"type": "battery", "stat_soc": "sensor.battery_capacity", "stat_energy_from": "sensor.total_out",
         "stat_energy_to": "sensor.total_in", "power_config": {"stat_rate_inverted": "sensor.battery_power_charge"}},
        {"type": "grid", "stat_rate": "sensor.house_meter"}]}
    picked, _ = suggest([*HOUSE, item("sensor.house_meter", "W", "power", platform="mqtt")], energy)
    assert picked["pv"] == ("sensor.pv1_power", "energy")
    assert picked["battery_power"] == ("sensor.battery_power_charge", "energy")
    assert picked["pv_energy_today"] == ("sensor.today_s_solar_energy", "energy")
    assert "grid_power" not in picked  # the meter of the house is not the input of the inverter


def test_a_battery_counted_the_other_way_round_is_not_taken():
    energy = {"energy_sources": [{"type": "battery", "stat_rate": "sensor.battery_power_charge",
                                  "power_config": {"stat_rate": "sensor.battery_power_charge"}}]}
    assert "battery_power" not in from_energy(energy, HOUSE)[0]


def test_a_filled_field_stays_and_its_entity_is_not_offered_again():
    picked, _ = suggest(HOUSE, present={"eps": "sensor.pv_power"})
    assert "eps" not in picked and "pv" not in picked


def test_two_equal_candidates_are_a_question_and_only_a_listed_answer_counts():
    house = [item("sensor.wallbox_left", "W", "power"), item("sensor.wallbox_right", "W", "power")]
    picked, unclear = suggest(house)
    assert "ev_power" not in picked and len(unclear["ev_power"]) == 2
    assert "sensor.wallbox_left" in question(unclear, {"ev_power": "Odběr nabíječky"})
    data = {"picks": [{"role": "ev_power", "entity": "sensor.made_up"}, {"role": "source", "entity": "switch.x"},
                      {"role": "ev_power", "entity": "sensor.wallbox_right", "why": "x" * 200}, "nonsense"]}
    advised = answers(data, unclear, [])
    assert list(advised) == ["ev_power"] and advised["ev_power"][0] == "sensor.wallbox_right"
    assert len(advised["ev_power"][1]) == 80
    assert answers(data, unclear, ["sensor.wallbox_right"]) == {} and answers(None, unclear, []) == {}


def test_a_relay_is_suggested_only_by_a_clear_name():
    house = [item("switch.kitchen", platform="mqtt"), item("switch.ats_source", platform="mqtt")]
    picked, unclear = suggest(house)
    assert picked == {"source": ("switch.ats_source", "name")} and "session" not in unclear
