from types import SimpleNamespace

from hem.outlets import discoverable


def entity(entity_id, device, name="", category=None):
    return SimpleNamespace(entity_id=entity_id, device_id=device, original_name=name, entity_category=category,
                           disabled_by=None, hidden_by=None)


def test_only_appliances_are_offered():
    entries = [
        entity("switch.pracka", "d1"), entity("sensor.pracka_power", "d1"),
        entity("switch.pracka_child_lock", "d1", "Child lock"),
        entity("switch.pracka_extra", "d1", "Extra", category="config"),
        entity("switch.menic_temperature_breaker", "d2", "Temperature breaker"),
        entity("sensor.pv", "d3"), entity("switch.inverter_output", "d3"),
    ]
    assert discoverable(entries, {"sensor.pv"}) == {"switch.pracka": "d1", "sensor.pracka_power": "d1"}

def test_a_led_strip_is_still_an_appliance():
    assert discoverable([entity("switch.led_pasek", "d1", "LED pásek")], set())
