"""Which of what HEM relies on has fallen silent. No Home Assistant here."""

from re import fullmatch

GONE_SECONDS = 900  # a restart or a short dropout is not worth a word
STALE_SECONDS = 12 * 3600  # a thermometer that has said nothing for this long is stuck
# Players, speakers and phones are off as a matter of course; what HEM reads and switches is not.
DOMAINS = {"sensor", "binary_sensor", "switch", "climate", "number", "select", "input_boolean", "input_number",
           "humidifier", "fan", "weather", "water_heater", "light", "cover"}
PARTS = {"temperature": "teploměr", "humidity": "vlhkoměr", "window": "okenní čidlo", "motion": "pohybové čidlo",
         "heads": "hlavice", "dryer": "odvlhčovač", "dry_tank": "čidlo nádobky", "ac": "klimatizace"}


def _entities(value):
    """Every entity named anywhere inside a stored setting."""
    if isinstance(value, str):
        if fullmatch(r"[a-z_]+\.[a-z0-9_]+", value) and value.partition(".")[0] in DOMAINS and "smart_energy" not in value:
            yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from _entities(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            yield from _entities(item)


def relied_on(zones, outlets, others, name_of):
    """{entity: what it is to the person}; name_of(entity) names what has no better word."""
    found = {}
    for zone in zones:
        room = zone.get("name")
        for key, value in zone.items():
            for entity in _entities(value):
                # A zone without a name of its own is told by what the entity calls itself.
                found.setdefault(entity, f"{room} – {PARTS.get(key) or name_of(entity)}" if room else name_of(entity))
    for item in outlets:
        if not item.get("enabled"):
            continue
        automation = item.get("automation") or {}
        appliance = automation.get("name") or name_of(item["entity"])
        for entity in _entities(item["entity"]):
            found.setdefault(entity, appliance)
        for entity in _entities(item.get("power_sensor")):
            found.setdefault(entity, f"{appliance} – měření")
        for entity in _entities(automation):
            found.setdefault(entity, name_of(entity))
    for entity in _entities(others):
        found.setdefault(entity, name_of(entity))
    return found


def listed(labels, most=6):
    """Each thing once, and not more of them than anybody reads."""
    found = list(dict.fromkeys(labels))
    return found if len(found) <= most else [*found[:most], f"a dalších {len(found) - most}"]


def silent(wanted, get, now, gone_since, told=()):
    """{entity: (label, why)} with why "gone" or "stuck". gone_since keeps when each was first missed.

    What has been told of already counts at once: after a restart it is not news that it is back."""
    found = {}
    for entity, label in wanted.items():
        state = get(entity)
        if state is None or state.state == "unavailable":
            if now - gone_since.setdefault(entity, now) >= GONE_SECONDS or entity in told:
                found[entity] = label, "gone"
            continue
        gone_since.pop(entity, None)
        if entity.startswith("sensor.") and state.attributes.get("device_class") in ("temperature", "humidity"):
            reported = getattr(state, "last_reported", None) or getattr(state, "last_updated", None)
            if reported is not None and now - reported.timestamp() >= STALE_SECONDS:
                found[entity] = label, "stuck"
    return found
