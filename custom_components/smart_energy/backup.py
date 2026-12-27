"""Save the whole setup of HEM to a JSON document and read it back."""

from math import isfinite
from re import fullmatch

from .appliance_rules import DOMAINS
from .const import CONTROL_DEFAULTS, ENTITY_DOMAINS
from .costs import clean as clean_prices
from .device_rules import DEVICES, valid_device_rules
from .heating import clean as clean_heating, clean_thermostat

FORMAT = "hem-backup"
SCHEMA = 1
SWITCHES = ("ev_solar", "ev_night", "boiler_solar", "boiler_night")
LISTS = ("watched_entities", "discovery_ignored")


def export(data, options, statistics, history, version, created, costs=None, heating=None):
    """The document; running state such as a charge plan or a preheat is left out."""
    keys = (*CONTROL_DEFAULTS, *SWITCHES, *LISTS, "interventions_active", "outlets", "device_rules", "prices", "heating",
            "heating_thermostat")
    return {
        "format": FORMAT, "schema": SCHEMA, "version": version, "created": created,
        "entities": {role: data.get(role) for role in ENTITY_DOMAINS},
        "settings": {key: options[key] for key in keys if key in options},
        "counters": {
            "statistics": {key: {"total_wh": row["total_wh"]} for key, row in statistics.items() if "total_wh" in row},
            "history": {key: history[key] for key in ("total", "months", "estimates", "runtime", "cycles")
                        if key in history},
            **({"costs": costs} if costs else {}),
            **({"heating": {key: heating[key] for key in ("total", "months") if key in heating}} if heating else {}),
        },
    }


def _require(test, message):
    if not test:
        raise ValueError(message)


def parse(document, check_controls, check_outlet):
    """Return the entity assignments and the options of a backup, or raise ValueError."""
    _require(isinstance(document, dict) and document.get("format") == FORMAT, "Tohle není záloha HEM.")
    _require(document.get("schema") == SCHEMA, "Záloha je z jiné verze HEM, kterou neumím načíst.")
    entities, saved = document.get("entities"), document.get("settings")
    _require(isinstance(entities, dict) and isinstance(saved, dict), "Záloha je neúplná.")

    data = {}
    for role, domain in ENTITY_DOMAINS.items():
        if role not in entities:
            continue
        value = entities[role]
        domains = (domain,) if isinstance(domain, str) else domain
        _require(value is None or isinstance(value, str) and value.partition(".")[0] in domains
                 and fullmatch(r"[a-z_]+\.[a-z0-9_]+", value), f"Neplatná entita pro {role}.")
        data[role] = value

    options = {key: saved[key] for key in CONTROL_DEFAULTS if key in saved}
    try:
        check_controls({**CONTROL_DEFAULTS, **options})
    except Exception as err:
        raise ValueError("Hodnoty nastavení v záloze jsou mimo rozsah.") from err
    for key in SWITCHES:
        if key in saved:
            _require(type(saved[key]) is bool, "Neplatná volba SOLAR nebo NT.")
            options[key] = saved[key]
    for key in LISTS:
        if key in saved:
            _require(isinstance(saved[key], list) and len(saved[key]) <= 500
                     and all(isinstance(item, str) for item in saved[key]), "Neplatný seznam entit.")
            options[key] = saved[key]

    outlets = saved.get("outlets", [])
    _require(isinstance(outlets, list) and len(outlets) <= 200, "Neplatný seznam spotřebičů.")
    seen = set()
    for item in outlets:
        entity = item.get("entity") if isinstance(item, dict) else None
        _require(isinstance(entity, str) and entity.partition(".")[0] in DOMAINS and entity not in seen,
                 "Neplatný spotřebič v záloze.")
        seen.add(entity)
        try:
            check_outlet(entity, {key: value for key, value in item.items() if key != "entity"})
        except Exception as err:
            raise ValueError(f"Spotřebič {entity} má neplatné nastavení.") from err
    options["outlets"] = outlets

    rules = saved.get("device_rules", {})
    _require(isinstance(rules, dict) and all(device in DEVICES and valid_device_rules(value, device)
                                             for device, value in rules.items()), "Neplatná pravidla v záloze.")
    options["device_rules"] = rules
    if "prices" in saved:
        options["prices"] = clean_prices(saved["prices"])
    if "heating" in saved:
        options["heating"] = clean_heating(saved["heating"])
    if "heating_thermostat" in saved:
        options["heating_thermostat"] = clean_thermostat(saved["heating_thermostat"])
    # A restored setup never starts switching by itself.
    options.update(interventions_active=False, control_outlets=True)
    return data, options


def _table(value):
    return value if isinstance(value, dict) else {}


def _number(value):
    return type(value) in (int, float) and isfinite(value) and value >= 0


def _larger(target, source):
    """Running totals only grow, so an older backup never turns a counter back."""
    for key, value in source.items() if isinstance(source, dict) else ():
        if _number(value):
            target[key] = max(value, target.get(key, 0))


def merge_counters(document, statistics, history):
    """Add the counters of a backup into the loaded statistics and history."""
    counters = document.get("counters")
    if not isinstance(counters, dict):
        return
    for key, row in _table(counters.get("statistics")).items():
        if isinstance(row, dict) and _number(row.get("total_wh")):
            target = statistics.setdefault(key, {})
            target["total_wh"] = max(row["total_wh"], target.get("total_wh", 0))
    saved = counters.get("history")
    if not isinstance(saved, dict):
        return
    _larger(history.setdefault("total", {}), saved.get("total"))
    _larger(history.setdefault("runtime", {}), saved.get("runtime"))
    for month, row in _table(saved.get("months")).items():
        if fullmatch(r"\d{4}-\d{2}", month):
            _larger(history.setdefault("months", {}).setdefault(month, {}), row)
    for entity, row in _table(saved.get("cycles")).items():
        if isinstance(row, dict) and _number(row.get("count")):
            target = history.setdefault("cycles", {}).setdefault(
                entity, {"count": 0, "start": None, "quiet": None, "counted": False})
            target["count"] = max(int(row["count"]), target["count"])
    estimates = saved.get("estimates")
    if isinstance(estimates, list) and estimates and all(_number(value) for value in estimates):
        history["estimates"] = estimates[-20:]
