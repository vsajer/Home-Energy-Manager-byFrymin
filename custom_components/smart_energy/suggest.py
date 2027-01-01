"""Which entity probably belongs to which field of the setup.

Without Home Assistant. An entity comes as a plain dict: entity_id, name, unit, device_class, platform,
device_id, device (its name, maker and model). The Energy panel of Home Assistant is believed first, then the
words in the names, helped by the device an entity sits on. What stays a choice between several is left for
the person, or for a model asked about those candidates only.
"""

import json
import re
import unicodedata
from types import SimpleNamespace

from .const import ENTITY_DOMAINS
from .entity_roles import ROLE_QUANTITIES, unit_factor

ASKED_ROLES = 24  # the most fields and candidates of each a model is asked about
ASKED_CHOICES = 8

# A platform that says nothing about which box an entity belongs to.
GENERIC = {"mqtt", "template", "esphome", "modbus", "tasmota", "shelly", "utility_meter", "integration", "rest",
           "sql", "homeassistant", "derivative", "group", "min_max", "statistics", "input_number", "input_boolean"}
NEVER = {"smart_energy", "mobile_app"}  # HEM's own figures, and the batteries of phones
FORECASTS = ("forecast", "solcast")

INVERTER = ("inverter", "menic", "stridac", "solax", "goodwe", "deye", "growatt", "sofar", "victron", "fronius",
            "huawei", "solis", "sunsynk", "axpert", "voltronic", "easun", "must")
WALLBOX = ("wallbox", "charger", "nabijec", "evse", "goecharger", "zaptec", "easee", "keba", "openevse")
CAR = ("vehicle", "vozidlo", "elektromobil", "auto", "auta", "car", "ev", "tesla", "enyaq", "ioniq", "kona")
BOILER = ("boiler", "bojler", "water heater", "ohrivac", "tuv")
GROUPS = {"inverter": INVERTER, "wallbox": WALLBOX, "car": CAR, "boiler": BOILER}

BATTERY = ("battery", "bater", "bat")
GRID = ("grid", "sit", "site", "mains")
EPS = ("eps", "backup", "offgrid", "off grid", "zaloh", "zaloz", "load power", "output power", "ac output", "load")
TODAY = ("today", "daily", "dnes", "denni", "den")
PV = ("pv", "solar", "fve", "fotovolt", "photovolt", "vyroba")


def _rule(*need, avoid=(), group=None, fallback=False):
    """need: every tuple must be met by one of its words; fallback: offer all that sits on the group's device."""
    return SimpleNamespace(need=need, avoid=avoid, group=group, fallback=fallback)


RULES = {
    "pv": _rule(PV, avoid=("pv1", "pv2", "pv3", "string", "forecast", "odhad", "max", "limit", "peak"),
                group="inverter", fallback=True),
    "eps": _rule(EPS, avoid=("max", "limit", "apparent", "zdanlivy", "l1", "l2", "l3"), group="inverter", fallback=True),
    "overload": _rule(EPS, ("active", "instant", "okamzit", "cinny"), group="inverter"),
    "soc": _rule(("soc", "state of charge", "battery capacity", "home battery", "nabiti bater", "domaci bater"),
                 avoid=CAR + ("min", "max", "target", "health", "soh", "limit"), group="inverter", fallback=True),
    "eta": _rule(BATTERY, ("eta", "remaining", "time to", "zbyva", "do nabiti", "to full"), group="inverter"),
    "ev_power": _rule(WALLBOX, avoid=("max", "limit", "offered"), group="wallbox", fallback=True),
    "ev_status": _rule(WALLBOX, ("status", "state", "stav"), group="wallbox", fallback=True),
    "connected": _rule(WALLBOX + CAR + ("plug", "cable", "kabel"), ("connected", "plug", "pripojen", "cable"),
                       avoid=("cloud", "online", "wifi"), group="wallbox"),
    "tariff": _rule(("hdo", "tariff", "tarif", "low rate", "nt"), avoid=("valid", "platn", "data", "schedule")),
    "tariff_schedule": _rule(("hdo", "tariff", "tarif"), ("schedule", "rozvrh", "casy", "times")),
    "tariff_valid": _rule(("hdo", "tariff", "tarif"), ("valid", "platn")),
    "source": _rule(("ats",), avoid=("feedback", "position", "poloha")),
    "grid_relay": _rule(("grid relay", "ac relay", "rele site", "grid switch", "ac input"), group="inverter"),
    "wallbox_source": _rule(WALLBOX, ("source", "zdroj", "solar", "fve"), group="wallbox"),
    "session": _rule(WALLBOX, ("charging", "session", "nabijeni", "enable", "start"), group="wallbox"),
    "current": _rule(WALLBOX, ("current", "proud", "amp"), avoid=GRID + BATTERY, group="wallbox", fallback=True),
    "boiler": _rule(BOILER, avoid=("gas", "kotel"), group="boiler"),
    "battery_power": _rule(BATTERY, avoid=CAR + ("max", "limit", "voltage", "current"), group="inverter",
                           fallback=True),
    "battery_charge_switch": _rule(("grid charge", "ac charge", "charge from grid", "ze site"), group="inverter"),
    "battery_charge_mode": _rule(("grid charge", "charge source", "charger source", "charger priority", "work mode"),
                                 group="inverter"),
    "battery_charge_current": _rule(("grid charge", "ac charge", "battery charge", "nabijeni"), group="inverter"),
    "grid_current": _rule(GRID, avoid=("l2", "l3", "max", "limit", "phase 2", "phase 3"), group="inverter"),
    "grid_current_l2": _rule(GRID, ("l2", "phase 2", "faze 2", "phase b"), group="inverter"),
    "grid_current_l3": _rule(GRID, ("l3", "phase 3", "faze 3", "phase c"), group="inverter"),
    "ev_soc": _rule(CAR, ("soc", "battery", "bater", "nabiti", "level"), avoid=("target", "limit", "max", "min", "12v"),
                    group="car", fallback=True),
    "ev_target_soc": _rule(CAR, ("target", "limit", "cil"), ("soc", "charge", "battery", "nabiti"), group="car"),
    "ev_range": _rule(("range", "dojezd"), group="car"),
    "inverter_alarm": _rule(INVERTER, ("alarm", "fault", "error", "porucha", "problem"), group="inverter"),
    "boiler_power": _rule(BOILER, avoid=("gas", "kotel", "max"), group="boiler"),
    "inverter_alarm_code": _rule(("alarm", "fault", "error", "porucha"), ("code", "kod"), group="inverter"),
    "inverter_alarm_text": _rule(("alarm", "fault", "error", "porucha"), ("text", "message", "popis"),
                                 group="inverter"),
    "inverter_warning_code": _rule(("warning", "vystrah", "varovani"), ("code", "kod"), group="inverter"),
    "inverter_warning_text": _rule(("warning", "vystrah", "varovani"), ("text", "message", "popis"), group="inverter"),
    "ats_feedback": _rule(("ats",), ("feedback", "position", "poloha", "state", "stav")),
    "vehicle_climate": _rule(CAR, ("climate", "klima", "preheat", "predehrev"), group="car"),
    "pv_energy_today": _rule(PV, TODAY + ("energy", "total", "energie", "yield"), avoid=("forecast", "odhad", "pv1", "pv2"),
                             group="inverter"),
    "pv_forecast_today": _rule(("forecast", "odhad", "predpoved", "estimated"), TODAY,
                               avoid=("tomorrow", "zitra", "remaining", "hour")),
    "ev_energy_today": _rule(WALLBOX, ("energy", "energie", "total"), group="wallbox"),
    "boiler_energy_today": _rule(BOILER, ("energy", "energie", "total"), avoid=("gas", "kotel"), group="boiler"),
    "grid_power": _rule(GRID, avoid=("max", "limit", "export limit", "l1", "l2", "l3"), group="inverter"),
    "house_bypass_power": _rule(("bypass",), group="inverter"),
    "eps_voltage": _rule(EPS, group="inverter"),
    "battery_charge_today": _rule(("charge", "nabito", "nabiti"), TODAY, avoid=("discharge", "vybit") + CAR,
                                  group="inverter"),
    "battery_discharge_today": _rule(("discharge", "vybito", "vybiti"), TODAY, avoid=CAR, group="inverter"),
    "inverter_status": _rule(INVERTER + ("run mode", "work mode"), ("status", "mode", "state", "stav", "rezim"),
                             avoid=("alarm", "text"), group="inverter"),
    "inverter_status_text": _rule(("status", "mode", "state", "stav", "rezim"), ("text", "popis"), group="inverter"),
    "inverter_temperature": _rule(("inverter", "menic", "radiator temp", "internal temp", "inner temp"),
                                  group="inverter", fallback=True),
}


def plain(text):
    """Lower case words without accents, framed by spaces."""
    text = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode().lower()
    return f" {' '.join(re.findall('[a-z0-9]+', text))} "


def met(text, term):
    """Short words must stand alone, longer ones may begin a word."""
    if " " in term or len(term) >= 5:
        return f" {term}" in text
    return f" {term} " in text


def _met_any(text, terms):
    return any(met(text, term) for term in terms)


def _fits(role, item):
    domains = ENTITY_DOMAINS[role]
    if item["entity_id"].partition(".")[0] not in ((domains,) if isinstance(domains, str) else domains):
        return False
    if (platform := item.get("platform") or "") in NEVER:
        return False
    if role != "pv_forecast_today" and any(word in platform for word in FORECASTS):
        return False
    if kind := ROLE_QUANTITIES.get(role):
        attributes = {"unit_of_measurement": item.get("unit"), "device_class": item.get("device_class")}
        return unit_factor(SimpleNamespace(attributes=attributes), kind) is not None
    return True


def _daily(item):
    return _met_any(plain(f"{item['entity_id']} {item.get('name')}"), TODAY)


def from_energy(energy, items):
    """What the Energy panel of Home Assistant already says: ({role: entity}, the devices of the inverter)."""
    known = {item["entity_id"]: item for item in items}
    found, grid, devices = {}, [], set()

    def take(role, entity, daily=False):
        if entity in known and _fits(role, known[entity]) and (not daily or _daily(known[entity])):
            found.setdefault(role, entity)

    for source in (energy or {}).get("energy_sources", []):
        kind, power = source.get("type"), source.get("power_config") or {}
        if kind in ("solar", "battery"):
            for key in ("stat_energy_from", "stat_energy_to", "stat_rate", "stat_soc"):
                if device := known.get(source.get(key), {}).get("device_id"):
                    devices.add(device)
        if kind == "solar":
            take("pv_energy_today", source.get("stat_energy_from"))
            take("pv", source.get("stat_rate"))
        elif kind == "battery":
            take("soc", source.get("stat_soc"))
            take("battery_charge_today", source.get("stat_energy_to"), daily=True)
            take("battery_discharge_today", source.get("stat_energy_from"), daily=True)
            # Home Assistant counts discharging as positive, HEM charging: only a sensor
            # that Home Assistant itself has to turn around has the right sign.
            take("battery_power", power.get("stat_rate_inverted"))
        elif kind == "grid":
            grid.append(power.get("stat_rate") or (None if power else source.get("stat_rate")))
    # The meter of the house is not the grid input of the inverter, unless it is the inverter that measures.
    for entity in grid:
        if known.get(entity, {}).get("device_id") in devices:
            take("grid_power", entity)
    return found, devices


def suggest(items, energy=None, present=None):
    """({role: (entity, why)}, {role: [candidates]}) for the fields that are still empty."""
    present = {role: entity for role, entity in (present or {}).items() if entity}
    items = sorted((item for item in items if (item.get("platform") or "") not in NEVER),
                   key=lambda item: item["entity_id"])
    texts = {item["entity_id"]: plain(f"{item['entity_id'].partition('.')[2]} {item.get('name')}") for item in items}
    taken = set(present.values())
    picked, unclear = {}, {}
    direct, devices = from_energy(energy, items)
    for role, entity in direct.items():
        if role not in present and entity not in taken:
            picked[role] = (entity, "energy")
            taken.add(entity)
    # The boxes: those of the Energy panel, and those whose own name says what they are.
    boxes = {group: {item["device_id"] for item in items
                     if item.get("device_id") and _met_any(plain(item.get("device")), words)}
             for group, words in GROUPS.items()}
    boxes["inverter"] |= devices
    platforms = {group: {item.get("platform") for item in items if item.get("device_id") in found} - GENERIC - {None}
                 for group, found in boxes.items()}

    def on(group, item):
        return bool(group) and (item.get("device_id") in boxes[group] or item.get("platform") in platforms[group])

    for role, rule in RULES.items():
        if role in present or role in picked:
            continue
        fitting = [item for item in items if item["entity_id"] not in taken and _fits(role, item)
                   and not _met_any(texts[item["entity_id"]], rule.avoid)]
        scored = []
        for item in fitting:
            # The name of the device counts as well: "Wallbox" with an entity called only "Power".
            text = texts[item["entity_id"]] + plain(item.get("device"))
            if all(_met_any(text, words) for words in rule.need):
                own = sum(_met_any(texts[item["entity_id"]], words) for words in rule.need)
                scored.append((10 * own + (5 if on(rule.group, item) else 0), item))
        scored.sort(key=lambda pair: -pair[0])
        if scored and (len(scored) == 1 or scored[0][0] - scored[1][0] >= 5):
            item = scored[0][1]
            picked[role] = (item["entity_id"], "device" if on(rule.group, item) else "name")
            taken.add(item["entity_id"])
            continue
        choices = [item for _, item in scored]
        if not choices and rule.fallback:
            choices = [item for item in fitting if on(rule.group, item)]
        if choices:
            unclear[role] = choices[:ASKED_CHOICES]
    # An entity given to one field is no choice for another.
    for role in list(unclear):
        unclear[role] = [item for item in unclear[role] if item["entity_id"] not in taken]
        if not unclear[role]:
            del unclear[role]
    return picked, unclear


ANSWER = {"type": "object", "required": ["picks"], "properties": {"picks": {"type": "array", "items": {
    "type": "object", "required": ["role", "entity"],
    "properties": {"role": {"type": "string"}, "entity": {"type": "string"}, "why": {"type": "string"}}}}}}


def question(unclear, labels):
    """What a model is asked about the fields HEM is not sure of."""
    fields = [{"role": role, "pole": labels.get(role, role), "kandidati": [
        {"entity": item["entity_id"], "nazev": item.get("name"), "jednotka": item.get("unit"),
         "zarizeni": item.get("device")} for item in choices]}
        for role, choices in list(unclear.items())[:ASKED_ROLES]]
    return ("Přiřazuješ entity Home Assistantu k polím regulátoru domácí energie. U každého pole vyber nejvýš "
            "jednu entitu, jen z jeho kandidátů. Když si nejsi jistý, pole vynech. Každou entitu použij nejvýš "
            "jednou. Do why napiš krátce česky, podle čeho.\n" + json.dumps(fields, ensure_ascii=False))


def answers(data, unclear, taken):
    """Of what the model said only a listed candidate for a listed field is believed."""
    picks = data.get("picks") if isinstance(data, dict) else None
    taken, result = set(taken), {}
    for pick in picks if isinstance(picks, list) else []:
        if not isinstance(pick, dict):
            continue
        role, entity = pick.get("role"), pick.get("entity")
        if role in result or entity in taken or entity not in [item["entity_id"] for item in unclear.get(role, ())]:
            continue
        result[role] = (entity, str(pick.get("why") or "").strip()[:80])
        taken.add(entity)
    return result
