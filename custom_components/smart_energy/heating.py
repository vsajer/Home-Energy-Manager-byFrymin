"""What HEM knows about the heating: its setup, the entities it reads, counters and the price of heat.

Nothing here talks to the boiler: heating_monitor.py reads it and thermostat.py, once turned on, asks it for warm water.
"""

from datetime import date, datetime, time, timedelta
from math import isfinite
from re import fullmatch, match

from .const import valid_notify_targets
from .programs import away_offset, clean_rows, stretch
from .wording import STYLES

SOURCES = ("gas", "pump", "electric", "solid", "district", "none")  # none: a house where only the water is heated
WATERS = ("none", "flow", "tank", "electric")  # electric: a tank of its own, which the main source does not heat
EMITTERS = ("radiator", "floor", "both")
SWITCHES = {"enabled": False, "coil": False,
            "notify_fault": True, "notify_offline": True, "notify_pressure": True, "notify_task": True,
            "notify_entities": True, "ai_notices": True, "review_ai": False}
# At home, outside the times of the program and away.
PRESETS = ("home", "sleep")
# °C added to the wanted temperature at home while the weather is like this: more means more heat.
SKIES = {"sunny": -.2, "partly": -.1, "cloudy": 0, "fog": .1, "rain": .2, "snow": .3, "wind": .3, "clear_night": .1}
CONDITIONS = {"sunny": "sunny", "partlycloudy": "partly", "cloudy": "cloudy", "fog": "fog", "rainy": "rain", "pouring": "rain", "hail": "rain",
              "lightning": "rain", "lightning-rainy": "rain", "snowy": "snow", "snowy-rainy": "snow", "windy": "wind",
              "windy-variant": "wind", "clear-night": "clear_night"}
HOTTEST = 60  # °C; the boiler is never asked for hotter water
NUMBERS = {"efficiency": (90, 50, 110), "cop": (3, 1, 8), "low_pressure": (0, 0, 10), "high_pressure": (0, 0, 10)}
DEFAULT_BASE = "ems-esp"
# Kč per MWh and Kč per month, both without VAT, as the gas supplier prints them.
GAS_PER_MWH = ("supply", "dist", "other")
GAS_PER_MONTH = ("supply_month", "dist_month")
MONTH_DAYS = 30.4375
KWH_PER_M3 = 10.7
PULSE_M3 = .01  # what one turn of the last wheel of a usual house meter lets through
SHOW_UNITS = ("m3", "kwh")

# What is read, the domains it may come from, the kind of value and the EMS-ESP names of it, the preferred first.
BINARY = ("binary_sensor", "switch")
FIELDS = {
    "burner": (BINARY, "bool", ("burngas", "hpcompon")),
    "modulation": (("sensor",), "%", ("curburnpow", "hpcompspd")),
    "heating": (BINARY, "bool", ("heatingactive",)),
    "hot_water": (BINARY, "bool", ("tapwateractive",)),
    "water_charging": (BINARY, "bool", ("dhw_charging", "dhw1_charging", "wwcharging")),
    "water_enabled": (BINARY, "bool", ("dhw_activated", "dhw1_activated", "wwactivated")),
    "pump": (BINARY, "bool", ("heatingpump",)),
    "supply": (("sensor",), "°C", ("curflowtemp",)),
    "target": (("sensor", "number"), "°C", ("selflowtemp",)),
    "return": (("sensor",), "°C", ("rettemp",)),
    "supply_limit": (("number", "sensor"), "°C", ("heatingtemp",)),
    "heating_enabled": (("switch", "binary_sensor"), "bool", ("heatingactivated",)),
    "outdoor": (("sensor",), "°C", ("outdoortemp",)),
    "pressure": (("sensor",), "bar", ("syspress",)),
    "water_temperature": (("sensor",), "°C", ("dhw_curtemp", "dhw1_curtemp", "wwcurtemp")),
    "water_target": (("sensor", "number"), "°C", ("dhw_settemp", "dhw1_settemp", "wwsettemp")),
    "water_set": (("number",), "°C", ("dhw_seltemp", "dhw1_seltemp", "wwseltemp")),
    "water_once": (("switch",), "bool", ("dhw_onetime", "dhw1_onetime", "wwonetime")),
    "water_comfort": (("select",), "text", ("dhw_comfort1", "dhw_comfort", "dhw1_comfort1", "dhw1_comfort", "wwcomfort1", "wwcomfort")),
    "water_drop": (("number",), "°C", ("dhw_hyston", "dhw1_hyston", "wwhyston")),
    "water_flow": (("sensor",), "l/min", ("dhw_curflow", "dhw1_curflow", "wwcurflow")),
    "water_recharging": (BINARY, "bool", ("dhw_recharging", "dhw1_recharging", "wwrecharging")),
    "water_valve": (BINARY, "bool", ("dhw_3wayvalve", "dhw1_3wayvalve", "ww3wayvalve")),
    "water_circulation": (BINARY, "bool", ("dhw_circ", "dhw1_circ", "wwcirc")),
    "water_disinfecting": (BINARY, "bool", ("dhw_disinfecting", "dhw1_disinfecting", "wwdisinfecting")),
    "water_low": (("number", "sensor"), "°C", ("dhw_seltemplow", "dhw1_seltemplow", "wwseltemplow")),
    "water_max": (("number", "sensor"), "°C", ("dhw_maxtemp", "dhw1_maxtemp", "wwmaxtemp")),
    "water_starts": (("sensor",), "", ("dhw_starts", "dhw1_starts", "wwstarts")),
    "water_runtime": (("sensor",), "min", ("dhw_workm", "dhw1_workm", "wwworkm")),
    "exhaust": (("sensor",), "°C", ("exhausttemp",)),
    # Settings of the boiler itself, offered to be changed by hand.
    "burner_max": (("number",), "%", ("burnmaxpower",)),
    "burner_min": (("number",), "%", ("burnminpower",)),
    "burner_pause": (("number",), "min", ("burnminperiod",)),
    "hysteresis_on": (("number",), "°C", ("boilhyston",)),
    "hysteresis_off": (("number",), "°C", ("boilhystoff",)),
    "pump_max": (("number",), "%", ("pumpmodmax",)),
    "pump_min": (("number",), "%", ("pumpmodmin",)),
    "pump_after": (("number",), "min", ("pumpdelay",)),
    "starts": (("sensor",), "", ("burnstarts",)),
    "runtime": (("sensor",), "min", ("burnworkmin",)),
    "service_code": (("sensor",), "text", ("servicecode",)),
    "service_number": (("sensor",), "text", ("servicecodenumber",)),
    "last_error": (("sensor",), "text", ("lastcode",)),
    "heat_energy": (("sensor",), "kWh", ("nrgheat",)),
    "water_energy": (("sensor",), "kWh", ("dhw_nrg", "dhw1_nrg", "wwnrg")),
    # The maintenance planned in the boiler: off, by hours, by date or by hand.
    "service_mode": (("select", "sensor"), "text", ("maintenance",)),
    "service_date": (("text", "sensor", "date"), "text", ("maintenancedate",)),
    "service_hours": (("number", "sensor"), "h", ("maintenancetime",)),
    # Never guessed: the house has its own meters.
    "gas_meter": (("sensor", "counter", "input_number"), "gas", ()),
    # A reed contact on the meter; HEM counts its pulses when there is no gas_meter.
    "gas_pulse": (("binary_sensor",), "bool", ()),
    "power": (("sensor",), "W", ()),
    "electricity_meter": (("sensor",), "kWh", ()),
}
# The main thing each source burns.
# Wood, pellets and district heating have no meter HEM could price.
METERS = {"gas": "gas_meter", "pump": "electricity_meter", "electric": "electricity_meter"}
NOTHING = {"", "unknown", "unavailable", "none", "-", "--", "—"}


def _number(value, low, high, name):
    if type(value) not in (int, float) or not isfinite(value) or not low <= value <= high:
        raise ValueError(f"Neplatné číslo: {name}.")
    return value


def _text(value, limit, name):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"Neplatný text: {name}.")
    return value.strip()


def _day(value, name):
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError):
        raise ValueError(f"Neplatné datum: {name}.") from None


def _dict(value, name):
    if not isinstance(value, dict):
        raise ValueError(f"Neplatné nastavení: {name}.")
    return value


def _rows(value, limit, name):
    if not isinstance(value, list) or len(value) > limit:
        raise ValueError(f"Neplatný seznam: {name}.")
    return [_dict(item, name) for item in value]


def _choice(value, allowed, name):
    if value not in allowed:
        raise ValueError(f"Neplatná volba: {name}.")
    return value


def clean_gas(raw):
    """The gas price lists in their stored shape."""
    raw = _dict(raw or {}, "ceny plynu")
    rows = {}
    for item in _rows(raw.get("periods", []), 100, "ceníky plynu"):
        row = {"from": _day(item.get("from"), "platí od")}
        row.update({key: _number(item.get(key, 0), 0, 100000, key) for key in GAS_PER_MWH + GAS_PER_MONTH})
        row["vat"] = _number(item.get("vat", 21), 0, 100, "DPH")
        rows[row["from"]] = row
    # What the bill of the gas is worked out from. An empty reading means the meter as it is now.
    bill = {key: _day(raw[key], "vyúčtování plynu") if raw.get(key) else "" for key in ("billing_from", "reading_date")}
    for key in ("start", "reading"):
        bill[key] = None if raw.get(key) in (None, "") else _number(raw[key], 0, 10000000, "stav plynoměru")
    return {"periods": [rows[key] for key in sorted(rows)], **bill,
            "advance": _number(raw.get("advance", 0), 0, 1000000, "záloha za plyn"),
            "kwh_per_m3": _number(raw.get("kwh_per_m3", KWH_PER_M3), 5, 15, "kWh z m³"),
            "pulse_m3": _number(raw.get("pulse_m3", PULSE_M3), .0001, 10, "m³ na pulz")}


NOTICE_KINDS = ("air", "aired", "tank")
NOTICE_WHEN = ("binary_sensor", "switch", "input_boolean", "media_player", "remote", "person", "device_tracker",
               "sensor", "input_select", "select", "climate", "fan", "light", "vacuum", "lock", "cover", "timer",
               "schedule", "calendar", "sun", "zone", "alarm_control_panel")


def _notice_rules(rows):
    """Who is told what in which situation; the first rule that fits wins."""
    if not isinstance(rows, list) or len(rows) > 20:
        raise ValueError("Neplatná pravidla upozornění.")
    result = []
    for raw in rows:
        if not isinstance(raw, dict):
            raise ValueError("Neplatné pravidlo upozornění.")
        rule = {"name": _text(raw.get("name", ""), 60, "název pravidla"), "zone": _text(raw.get("zone", ""), 512, "TH zóny pravidla")}
        rule["days"] = _choice(raw.get("days", "all"), ("all", "work", "weekend"), "dny pravidla")
        for key in ("from", "to"):
            rule[key] = raw.get(key, "00:00")
            if not isinstance(rule[key], str) or not fullmatch(r"([01]\d|2[0-3]):[0-5]\d", rule[key]):
                raise ValueError("Neplatný čas pravidla.")
        rule["entity"] = _entity(raw["entity"], NOTICE_WHEN) if raw.get("entity") else ""
        rule["state"] = _choice(raw.get("state", "on"), ("on", "off", "is"), "stav podmínky")
        rule["value"] = _text(raw.get("value", ""), 64, "hodnota podmínky")
        what = raw.get("what", ["air"])
        if not isinstance(what, list) or any(kind not in NOTICE_KINDS for kind in what):
            raise ValueError("Neplatný druh upozornění.")
        rule["what"] = [kind for kind in NOTICE_KINDS if kind in what]
        for key in ("screens", "voices"):
            rule[key] = _text(raw.get(key, ""), 512, "výstupy pravidla")
            if not valid_notify_targets(rule[key]):
                raise ValueError("Neplatný výstup pravidla.")
        result.append(rule)
    return result


def _entity(value, domains):
    if (not isinstance(value, str) or not fullmatch(r"[a-z_]+\.[a-z0-9_]+", value) or value.partition(".")[0] not in domains
            or value == "climate.smart_energy_heating"):
        raise ValueError(f"Neplatná entita: {str(value)[:80]}.")
    return value


def _clock(value):
    if not isinstance(value, str) or not fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
        raise ValueError("Neplatný čas programu.")
    return value


def clean_program(raw, low=5, high=28, base=None, quiet=None, step=(-10, 10)):
    """What to heat to from when on; programs.py tells what a record is."""
    raw = _dict(raw or {}, "program topení")
    if type(raw.get("enabled", False)) is not bool:
        raise ValueError("Neplatná volba: program topení.")
    return {"enabled": raw.get("enabled", False), "rows": clean_rows(raw.get("rows", []), low, high, base=base, quiet=quiet, step=step)}


def clean_tank(raw):
    """Whether HEM asks the boiler for the temperature of the water, and the least it keeps; raises ValueError."""
    raw = _dict(raw or {}, "teplá voda")
    if type(raw.get("enabled", False)) is not bool:
        raise ValueError("Neplatná volba: teplá voda.")
    return {"enabled": raw.get("enabled", False), "minimum": _number(raw.get("minimum", 40), 30, 50, "nejnižší teplota vody")}


# How the heads on the radiators of a room are moved: on and off, in pulses, or as a valve that gets a setpoint.
ZONE_OUTPUTS = {"": (), "switch": ("switch", "input_boolean"), "pwm": ("switch", "input_boolean"), "valve": ("climate",)}
ZONE = {"temperature": ("sensor", "climate"), "humidity": ("sensor",), "window": ("binary_sensor",), "motion": ("binary_sensor",)}


QUIET_WITH = ("media_player", "remote", "switch", "input_boolean", "binary_sensor")
DRYERS = ("switch", "input_boolean", "humidifier", "fan")


def _clean_dryer(item, zone):
    """The dehumidifier of a zone and when it runs; HEM switches it only when chosen so."""
    zone["dryer"] = _entity(item["dryer"], DRYERS) if item.get("dryer") else ""
    for key, default in (("dry", False), ("dry_window", True), ("vent", False)):
        zone[key] = item.get(key, default)
        if type(zone[key]) is not bool:
            raise ValueError("Neplatná volba: odvlhčování TH zóny.")
    zone["dry_target"] = _number(item.get("dry_target", 60), 35, 80, "cílová vlhkost")
    zone["dry_solar"] = _number(item.get("dry_solar", 50), 35, 80, "vlhkost ze slunce")
    zone["dry_vt"] = _number(item.get("dry_vt", 65), 35, 90, "vlhkost v drahém proudu")
    # Zero switches the protection off.
    zone["dry_outdoor"] = _number(item.get("dry_outdoor", 14), 0, 30, "venkovní teplota")
    zone["dry_mould"] = _number(item.get("dry_mould", 70), 0, 90, "mez proti plísni")
    zone["dry_hand"] = _choice(item.get("dry_hand", ""), ("", "on", "off"), "ruční ovládání odvlhčovače")
    zone["dry_tank"] = _entity(item["dry_tank"], ("binary_sensor",)) if item.get("dry_tank") else ""
    # The air conditioner of the zone, and whether the phone is told to open its window.
    zone["ac"] = _entity(item["ac"], ("climate",)) if item.get("ac") else ""
    for key, default in (("ac_auto", False), ("ac_cooling", True), ("ac_drying", True), ("air_notify", False)):
        zone[key] = item.get(key, default)
        if type(zone[key]) is not bool:
            raise ValueError("Neplatná volba: klimatizace a větrání TH zóny.")
    zone["ac_cool"] = _number(item.get("ac_cool", 26), 18, 30, "chlazení TH zóny")
    zone["ac_solar"] = _number(item.get("ac_solar", 24), 18, 30, "chlazení ze slunce")
    # Where the zone's notices go; empty means the outputs chosen for the heating.
    zone["air_to"] = _text(item.get("air_to", ""), 512, "výstupy upozornění TH zóny")
    if not valid_notify_targets(zone["air_to"]):
        raise ValueError("Neplatný výstup upozornění.")
    # The zone's noisy devices rest while something like a TV is on; hours of rest are OFF records on their axes.
    # Until 6.5.0 those hours were a setting of their own; they move onto the axes.
    quiet = (_clock(item["quiet_from"]), _clock(item["quiet_to"])) if item.get("quiet_from") and item.get("quiet_to") else None
    zone["quiet_with"] = _entity(item["quiet_with"], QUIET_WITH) if item.get("quiet_with") else ""
    # The states of that entity which mean quiet; none chosen: whenever it is not off or resting.
    states = item.get("quiet_when", [])
    if not isinstance(states, list) or len(states) > 10 or any(not isinstance(state, str) or not fullmatch(r"[a-z0-9_]{1,30}", state) for state in states):
        raise ValueError("Neplatná volba: stavy pro ticho.")
    zone["quiet_when"] = list(dict.fromkeys(states))
    zone["dry_program"] = {"rows": clean_program(item.get("dry_program"), 35, 80, zone["dry_target"], quiet, (-20, 20))["rows"]}
    zone["ac_program"] = {"rows": clean_program(item.get("ac_program"), 18, 30, zone["ac_cool"], quiet)["rows"]}


def clean_zones(raw):
    """The rooms of the house, filled in one by one, so any part may still be missing."""
    zones = raw.get("zones")
    if zones is None:
        # Until 4.4.2 there were two bare lists: thermometers averaged with the main one, and thermostats with targets of their own.
        average, own = raw.get("average") or [], raw.get("rooms") or []
        found = dict.fromkeys([*([raw["room"]] if average and raw.get("room") else []), *average, *own])
        zones = [{"temperature": entity, "drives": True} for entity in found]
    rows = _rows(zones, 30, "TH zóny")
    # The rules of the appliances point at a room by its ID, so it may be renamed.
    used, result, taken = {str(item.get("id")) for item in rows if item.get("id")}, [], set()
    for item in rows:
        own = _text(str(item.get("id") or ""), 20, "TH zóna") or next(str(n) for n in range(1, 100) if str(n) not in used)
        used.add(own)
        zone = {"id": own, "name": _text(item.get("name", ""), 60, "název TH zóny"), "drives": item.get("drives", False)}
        if type(zone["drives"]) is not bool:
            raise ValueError("Neplatná volba: TH řídí kotel.")
        # An open window closes the heads of its own zone, and only when chosen so stops the boiler for the whole house.
        for key, default in (("window_heads", True), ("window_boiler", False), ("heat", True)):
            zone[key] = item.get(key, default)
            if type(zone[key]) is not bool:
                raise ValueError("Neplatná volba: okno TH zóny.")
        zone["output"] = _choice(item.get("output", ""), ZONE_OUTPUTS, "výstup TH zóny")
        heads = item.get("heads", [])
        if not isinstance(heads, list) or len(heads) > 4:
            raise ValueError("Neplatný seznam: hlavice.")
        zone["heads"] = list(dict.fromkeys(_entity(head, ZONE_OUTPUTS[zone["output"]]) for head in heads)) if zone["output"] else []
        if taken & set(zone["heads"]):
            raise ValueError("Jedna hlavice nemůže být ve dvou TH zónách.")
        taken.update(zone["heads"])
        zone["target"] = _number(item.get("target", 21), 5, 28, "teplota TH zóny")
        zone["period"] = _number(item.get("period", 20), 10, 60, "délka cyklu PWM")
        zone["motion_delay"] = _number(item.get("motion_delay", 30), 1, 240, "prodleva pohybu")
        zone["program"] = {"rows": clean_program(item.get("program"), base=zone["target"])["rows"]}
        # Motion lowers the boiler's target too, or only the room with its heads.
        zone["motion_boiler"] = item.get("motion_boiler", True) is not False
        _clean_dryer(item, zone)
        if zone["dryer"] and zone["dryer"] in taken:
            raise ValueError("Jeden odvlhčovač nemůže být ve dvou TH zónách.")
        taken.add(zone["dryer"])
        result.append({**zone, **{key: _entity(item[key], domains) if item.get(key) else "" for key, domains in ZONE.items()}})
    return result


def _windows_to_zones(windows, zones):
    """Until 4.4.6 the windows that stop the boiler had a list of their own; now each belongs to a zone."""
    if not isinstance(windows, list) or len(windows) > 20:
        raise ValueError("Neplatný seznam: okna.")
    for window in dict.fromkeys(_entity(item, ("binary_sensor",)) for item in windows):
        own = [zone for zone in zones if zone["window"] == window]
        for zone in own:
            zone["window_boiler"] = True
        if not own:
            zones = clean_zones({"zones": [*zones, {"window": window, "window_boiler": True}]})
    return zones


def _home_to_zones(room, humidity, zones):
    """Until 4.4.9 the temperature at home had a field of its own; now it is the average of the zones. (what is left of the field, zones)"""
    averaged = any(zone["drives"] and zone["temperature"].startswith("sensor.") and not zone["heads"] for zone in zones)
    if averaged or not room:
        return "", zones
    if not room.startswith("sensor."):
        return room, zones  # a thermostat in a zone would bring its own target, so it stays until a zone is chosen
    own = next((zone for zone in zones if zone["temperature"] == room and not zone["heads"]), None)
    if own:
        return "", [{**zone, "drives": True} if zone is own else zone for zone in zones]
    return "", clean_zones({"zones": [*zones, {"name": "Doma", "temperature": room, "humidity": humidity, "drives": True}]})


def clean_control(raw, emitter):
    """The settings of HEM's own thermostat; raises ValueError."""
    raw = _dict(raw or {}, "regulace")
    floor = emitter == "floor"
    result = {"enabled": raw.get("enabled", False)}
    if type(result["enabled"]) is not bool:
        raise ValueError("Neplatná volba: regulace.")
    for key, domains in (("room", ("sensor", "climate")), ("outside", ("sensor", "weather")), ("outside_humidity", ("sensor",)), ("weather", ("weather",))):
        result[key] = _entity(raw[key], domains) if raw.get(key) else ""
    # The weather tells the temperature outside unless a sensor of the house does; until 4.4.9 it had to be chosen twice.
    if result["outside"].startswith("weather."):
        result["weather"], result["outside"] = result["weather"] or result["outside"], ""
    humidity = _entity(raw["humidity"], ("sensor",)) if raw.get("humidity") else ""
    result["room"], result["zones"] = _home_to_zones(result["room"], humidity, _windows_to_zones(raw.get("windows", []), clean_zones(raw)))
    # Minutes before an opened window counts as open and a closed one as closed.
    for key, default in (("window_open", 1), ("window_closed", 0)):
        result[key] = _number(raw.get(key, default), 0, 120, "prodleva okna")
    # Nobody anywhere: by a sensor of the whole house, or else by all sensors of the zones.
    result["house_motion"] = _entity(raw["house_motion"], ("binary_sensor",)) if raw.get("house_motion") else ""
    result["house_motion_delay"] = _number(raw.get("house_motion_delay", 60), 5, 720, "prodleva pohybu v domě")
    # Motion at home ends being away, but not the motion of leaving: it has to start this long after.
    result["away_return_after"] = _number(raw.get("away_return_after", 15), 0, 240, "návrat z režimu PRYČ")
    # Too warm water would harm a floor, so its limits are lower.
    result["design"] = min(_number(raw.get("design", 35 if floor else 50), 25, 80, "teplota vody při mrazu"), 45 if floor else 80)
    result["max_flow"] = min(_number(raw.get("max_flow", 40 if floor else 60), 25, 80, "nejvyšší teplota vody"), 50 if floor else 80)
    # A boiler whose lowest power is more than the house takes: one long run and a long rest instead of many short.
    result["min_run"] = _number(raw.get("min_run", 0), 0, 120, "nejkratší běh hořáku")
    result["overshoot"] = _number(raw.get("overshoot", .3), .3, 2, "překmit nad cíl")
    # After a stop for warmth: how far under the target the house falls before it is heated again.
    result["undershoot"] = _number(raw.get("undershoot", 0), 0, 1, "pokles pod cíl")
    for key, default in zip(PRESETS, (21, 19)):
        result[key] = _number(raw.get(key, default), 5, 28, "teplota režimu")
    # Being away is a step down from being at home, never up. Until 5.3.1 it was a temperature of its own.
    before = raw.get("away")
    step = max(-10, min(0, before - result["home"])) if isinstance(before, (int, float)) else -5
    result["away_offset"] = _number(raw.get("away_offset", step), -10, 0, "posun v režimu PRYČ")
    result["window_target"] = _number(raw.get("window_target", 16), 5, 25, "teplota při otevřeném okně")
    result["vacation"] = clean_vacation(raw.get("vacation"))
    result["preheat"] = raw.get("preheat", True)
    if type(result["preheat"]) is not bool:
        raise ValueError("Neplatná volba předstihu.")
    table = _dict(raw.get("sky") or {}, "počasí")
    result["sky"] = {key: _number(table.get(key, default), -2, 2, "koeficient počasí") for key, default in SKIES.items()}
    # What obeys the thermostat: the water of the boiler, or only the switched output anything in Home Assistant can follow.
    result["output"] = raw.get("output", "water")
    if result["output"] not in ("water", "pwm"):
        raise ValueError("Neplatná volba: výstup termostatu.")
    result["period"] = _number(raw.get("period", 15), 5, 60, "délka cyklu PWM")
    found = _dict(raw.get("program") or {}, "program topení")
    rows = found.get("rows") or []
    # A paused program of the older kind, or none, is one temperature all day: that of being at home.
    older = not rows or any(isinstance(row, dict) and "from" in row for row in rows)
    if older and not (rows and found.get("enabled") is True):
        rows, base = [], result["home"]
    else:
        base = result["sleep"]
    result["program"] = {"enabled": True, "rows": clean_program({"rows": rows}, base=base)["rows"]}
    measured = result["room"] or any(zone["drives"] and zone["temperature"].startswith("sensor.") for zone in result["zones"])
    if result["enabled"] and not (measured and (result["outside"] or result["weather"])):
        raise ValueError("Nejdřív vyber počasí nebo teplotu venku a aspoň u jedné TH zóny teploměr a TH řídí kotel.")
    return result


def clean_vacation(raw):
    """Days away from home with a temperature of their own; empty dates mean none. Raises ValueError."""
    raw = _dict(raw or {}, "dovolená")
    result = {key: _day(raw[key], "dovolená") if raw.get(key) else "" for key in ("from", "to")}
    if bool(result["from"]) != bool(result["to"]) or result["from"] > result["to"]:
        raise ValueError("Dovolená potřebuje datum od i do, ve správném pořadí.")
    return {**result, "target": _number(raw.get("target", 16), 5, 28, "teplota o dovolené")}


def holiday(control, now):
    """(target, start, end) of the vacation running now, or None."""
    found = control.get("vacation") or {}
    if not found.get("from") or not found["from"] <= now.date().isoformat() <= found["to"]:
        return None
    start = datetime.combine(date.fromisoformat(found["from"]), time(), now.tzinfo)
    end = datetime.combine(date.fromisoformat(found["to"]), time(), now.tzinfo) + timedelta(days=1)
    return found["target"], start, end


def lowered(target, control):
    """The target while nobody is there."""
    return round(max(5, target + control["away_offset"]), 1)


def clean_thermostat(raw):
    """What the user turns every day: the target of the room, on or off, when it was turned and whether it outlasts the program."""
    raw = _dict(raw or {}, "termostat")
    if type(raw.get("on", True)) is not bool or type(raw.get("hold", False)) is not bool:
        raise ValueError("Neplatná volba: termostat.")
    return {"target": _number(raw.get("target", 21), 5, 28, "cílová teplota"), "on": raw.get("on", True),
            "at": _number(raw.get("at", 0), 0, 1e11, "čas změny"), "hold": raw.get("hold", False)}


# What OFF on a heating axis means: the heating only guards against frost.
OFF_TARGET = 5


def program_at(program, base, now):
    """(target, start of this stretch, its end, the target after it) of a heating program; base only when it has no record."""
    if not program["rows"]:
        return base, None, None, None
    current, since, until, after = stretch(program["rows"], now)
    return (OFF_TARGET if current is None else current, since, until,
            None if until is None else OFF_TARGET if after is None else after)


def wanted(stored, control, now):
    """What the thermostat aims at now: {target, following, until, next}. A change by hand lasts until the program moves on.

    hold is being away: the target of the moment at home, a step down.
    """
    program, away = control["program"], holiday(control, now)
    if stored["hold"]:
        if away:
            return {"target": away[0], "following": False, "until": away[2].isoformat(), "next": None}
        home = (program_at(program, control["sleep"], now)[0] if program["enabled"] and program["rows"] else control["home"])
        rows = program["rows"] if program["enabled"] else []
        step = {**control, "away_offset": away_offset(rows, now, control["away_offset"])}
        return {"target": lowered(home, step), "following": False, "until": None, "next": None}
    if away:
        following = stored["at"] <= away[1].timestamp()
        return {"target": away[0] if following else stored["target"], "following": following,
                "until": away[2].isoformat(), "next": None, "vacation": True}
    if not program["enabled"] or not program["rows"]:
        return {"target": stored["target"], "following": False, "until": None, "next": None}
    target, since, until, after = program_at(program, control["sleep"], now)
    following = stored["at"] <= (since.timestamp() if since else 0)
    return {"target": target if following else stored["target"], "following": following,
            "until": until.isoformat() if until else None, "next": after}


LEAD_HOURS = 6
# °C per hour before the house has shown its own pace.
WARMING = {"radiator": .7, "both": .5, "floor": .3}
COOLING = .3


def early_start(aim, now, warming, cooling):
    """Before a change of the program: {target, goal, at} to steer by, so the house is there about on time; else None.

    The target moves bit by bit and reaches the new one two thirds of the way, the rest is for the house to follow.
    """
    if not aim.get("following") or aim.get("vacation") or aim.get("next") is None or not aim.get("until"):
        return None
    step = aim["next"] - aim["target"]
    if not step:
        return None
    lead = min(LEAD_HOURS, abs(step) / (warming if step > 0 else cooling)) * 3600
    left = datetime.fromisoformat(aim["until"]).timestamp() - now.timestamp()
    if not 0 < left < lead:
        return None
    return {"target": round(aim["target"] + step * min(1, (1 - left / lead) * 1.5), 1), "goal": aim["next"], "at": aim["until"]}


class Pace:
    """How fast the house warms up and cools down, in °C per hour, measured on the house itself."""

    LIMITS = {"up": (.1, 3), "down": (.05, 2)}

    def __init__(self, data=None):
        self.rates = {way: data[way] for way in self.LIMITS if isinstance((data or {}).get(way), (int, float))}
        self.start = None

    def look(self, now, temperature, way):
        """way: "up" while it is heated towards a target above, "down" while nothing heats, else None."""
        if self.start:
            was, began, before = self.start
            if way == was and temperature is not None and now - began < 2 * 3600:
                return
            self.start = None
            hours = (now - began) / 3600
            change = 0 if temperature is None else (temperature - before if was == "up" else before - temperature)
            # A shorter stretch or a smaller change says more about the sensor than about the house.
            if hours >= 1 and change >= .3:
                low, high = self.LIMITS[was]
                rate = min(high, max(low, change / hours))
                self.rates[was] = round(.7 * self.rates[was] + .3 * rate if was in self.rates else rate, 3)
        if way and temperature is not None:
            self.start = way, now, temperature

    def of(self, emitter):
        return self.rates.get("up", WARMING[emitter]), self.rates.get("down", COOLING)


def clean(raw):
    """The heating settings in their stored shape; raises ValueError."""
    raw = _dict(raw or {}, "topení")
    result = {}
    for key, default in SWITCHES.items():
        result[key] = raw.get(key, default)
        if type(result[key]) is not bool:
            raise ValueError(f"Neplatná volba: {key}.")
    for key, (default, low, high) in NUMBERS.items():
        result[key] = _number(raw.get(key, default), low, high, key)
    if result["low_pressure"] and result["high_pressure"] and result["low_pressure"] >= result["high_pressure"]:
        raise ValueError("Dolní mez tlaku musí být pod horní.")
    result["source"] = _choice(raw.get("source", "gas"), SOURCES, "zdroj tepla")
    result["water"] = _choice(raw.get("water", "none"), WATERS, "teplá voda")
    result["emitter"] = _choice(raw.get("emitter", "radiator"), EMITTERS, "topení")
    if result["source"] == "none":
        result["water"] = {"tank": "electric", "flow": "none"}.get(result["water"], result["water"])
    if result["water"] != "tank":
        result["coil"] = result["water"] == "electric"
    result["show_unit"] = _choice(raw.get("show_unit", "m3"), SHOW_UNITS, "jednotka plynu")
    result["ai_style"] = _choice(raw.get("ai_style", "friendly"), tuple(STYLES), "povaha AI")
    result["model"] = _text(raw.get("model", ""), 80, "název")
    # Where the notices of the heating go; empty means the outputs chosen for the car.
    result["notify"] = _text(raw.get("notify", ""), 512, "výstupy upozornění")
    if not valid_notify_targets(result["notify"]):
        raise ValueError("Neplatný výstup upozornění.")
    # Airing said aloud: where, only while this sensor sees somebody, and never over this device.
    result["voice_to"] = _text(raw.get("voice_to", ""), 512, "hlasové výstupy")
    if not valid_notify_targets(result["voice_to"]):
        raise ValueError("Neplatný hlasový výstup.")
    result["voice_presence"] = _entity(raw["voice_presence"], ("binary_sensor",)) if raw.get("voice_presence") else ""
    result["notice_rules"] = _notice_rules(raw.get("notice_rules", []))
    result["mqtt_base"] = _text(raw.get("mqtt_base", DEFAULT_BASE), 100, "základ MQTT") or DEFAULT_BASE
    entities = {}
    for field, entity in _dict(raw.get("entities", {}), "entity").items():
        if field not in FIELDS:
            raise ValueError("Neznámý údaj topení.")
        if not entity:
            continue
        if (not isinstance(entity, str) or not fullmatch(r"[a-z_]+\.[a-z0-9_]+", entity)
                or entity.partition(".")[0] not in FIELDS[field][0]):
            raise ValueError(f"Neplatná entita: {str(entity)[:80]}.")
        entities[field] = entity
    result["entities"] = entities
    tasks = []
    for item in _rows(raw.get("tasks", []), 30, "údržba"):
        label = _text(item.get("label", ""), 80, "název údržby")
        if not label:
            raise ValueError("Údržba potřebuje název.")
        tasks.append({"label": label, "due": _day(item.get("due"), "termín údržby"),
                      "months": int(_number(item.get("months", 0), 0, 120, "opakování"))})
    result["tasks"] = tasks
    result["gas"] = clean_gas(raw.get("gas"))
    result["control"] = clean_control(raw.get("control"), result["emitter"])
    result["tank"] = clean_tank(raw.get("tank"))
    if result["water"] != "tank":
        result["tank"]["enabled"] = False
    return result


def find_entities(entries, mqtt_base):
    """The EMS-ESP readings among the registry entries, matched by the ID the gateway gives them."""
    known = [entry for entry in entries if entry.platform == "mqtt" and entry.disabled_by is None and entry.unique_id]
    base = mqtt_base.strip().lower().replace("/", "_") or DEFAULT_BASE

    def readings(prefix):
        found = {}
        for entry in known:
            uid = entry.unique_id.lower()
            if uid.startswith(prefix):
                key = uid[len(prefix):]
                found.setdefault(key, []).append(entry.entity_id)
        return found

    found = readings(f"{base}_boiler_")
    if not found and base == DEFAULT_BASE:
        found = readings("boiler_")
    result = {}
    for field, (domains, _kind, names) in FIELDS.items():
        for name in names:
            fitting = sorted(entity for entity in found.get(name, ()) if entity.partition(".")[0] in domains)
            if fitting:
                result[field] = fitting[0]
                break
    return result


def flag(value):
    """True, False, or None when the state says neither."""
    return {"on": True, "true": True, "1": True, "off": False, "false": False, "0": False}.get(str(value).lower())


def reading(value, unit, kind):
    """A state as the value HEM works with, or None. Units are converted to those of FIELDS."""
    if value is None or str(value).strip().lower() in NOTHING:
        return None
    if kind == "bool":
        return flag(value)
    if kind == "text":
        return str(value).strip()[:200]
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not isfinite(number):
        return None
    if kind == "°C":
        return round((number - 32) * 5 / 9, 1) if unit == "°F" else number
    if kind == "kWh":
        factor = {"kWh": 1, "MWh": 1000, "Wh": .001}.get(unit)
        return None if factor is None else number * factor
    if kind == "W":
        factor = {"W": 1, "kW": 1000}.get(unit)
        return None if factor is None else round(number * factor)
    if kind == "bar":
        factor = {"bar": 1, "mbar": .001, "kPa": .01, "hPa": .001, "psi": .0689476}.get(unit, 1 if not unit else None)
        return None if factor is None else round(number * factor, 2)
    if kind == "l/min":
        factor = {"m³/h": 1000 / 60, "L/h": 1 / 60, "l/h": 1 / 60}.get(unit, 1)
        return round(number * factor, 1)
    if kind == "min":
        return number * {"h": 60, "s": 1 / 60}.get(unit, 1)
    return number


SERVICE_MODES = ("off", "hours", "date", "manual")  # in the order EMS-ESP offers them, whatever the language
SERVICE_NAMES = {"off": "off", "vyp": "off", "time": "hours", "čas": "hours", "date": "date", "datum": "date", "manual": "manual", "manuální": "manual"}


def service_plan(mode, options, day, hours):
    """The next maintenance as the boiler has it: {"due": date} or {"hours": number}, or None when it plans none."""
    if options and len(options) == len(SERVICE_MODES) and mode in options:
        kind = SERVICE_MODES[options.index(mode)]
    else:
        kind = SERVICE_NAMES.get(str(mode).lower()) if mode else "date"
    if kind == "hours":
        return {"hours": round(hours)} if hours else None
    if kind != "date" or not day:
        return None
    for pattern in ("%d.%m.%Y", "%Y-%m-%d"):
        try:
            found = datetime.strptime(day.strip()[:10], pattern).date()
        except ValueError:
            continue
        # A boiler nobody has set shows a year long gone.
        return {"due": found.isoformat()} if found.year >= 2020 else None
    return None


def gas_factor(unit, kwh_per_m3):
    """kWh in one unit of the gas meter; None for a unit HEM cannot price."""
    return {"m³": kwh_per_m3, "m3": kwh_per_m3, "L": kwh_per_m3 / 1000, "kWh": 1, "MWh": 1000, "Wh": .001}.get(unit)


# The readings that tell what the source is doing; without any of them its silence means nothing.
MODE_FIELDS = ("burner", "heating", "hot_water", "water_charging", "supply")


def mode(values):
    """What the source is doing: water, heating, idle, or None when it does not report."""
    if all(values.get(key) is None for key in MODE_FIELDS):
        return None
    if values.get("hot_water") or values.get("water_charging"):
        return "water"
    # Some heat pumps report only the compressor.
    if values.get("heating") or values.get("heating") is None and values.get("burner"):
        return "heating"
    return "idle"


def error_code(text):
    """(code, is it a fault) of an EMS-ESP last error, such as "A01(538) 22.12.2026 20:01" or "--(2964) @uptime 5".

    The time in it changes by itself, so only the code tells a new error from the known one.
    """
    if not text:
        return None, False
    found = match(r"\s*([^\s(]*)\s*\((\d+)\)", text)
    if found is None:
        code = text.split()[0]
        return (None, False) if code.lower() in NOTHING else (code, True)
    display, number = found.groups()
    # Without a display code the boiler only notes something, it has not failed.
    plain = display.strip("-") == ""
    return (number if plain else f"{display} ({number})"), not plain


def gas_price(period):
    """Kč per kWh of gas with VAT."""
    return round(sum(period[key] for key in GAS_PER_MWH) / 1000 * (1 + period["vat"] / 100), 4)


def gas_monthly(period):
    return round(sum(period[key] for key in GAS_PER_MONTH) * (1 + period["vat"] / 100), 2)


def gas_billing(gas, today, meter=None):
    """What the gas has cost since the start of the billing period, or None without the figures.

    Without a reading typed in, what the meter shows now counts. The gas is spread over the price lists by days.
    """
    typed = gas["reading"] is not None
    reading = gas["reading"] if typed else meter
    if not gas["periods"] or not gas["billing_from"] or gas["start"] is None or reading is None:
        return None
    start = date.fromisoformat(gas["billing_from"])
    end = date.fromisoformat(typed and gas["reading_date"] or today)
    days = (end - start).days
    m3 = reading - gas["start"]
    if days <= 0 or m3 < 0:
        return None
    kwh = m3 * gas["kwh_per_m3"]
    energy = fixed = 0.0
    edges = [row["from"] for row in gas["periods"][1:]]
    for index, row in enumerate(gas["periods"]):
        first = start if index == 0 else max(start, date.fromisoformat(row["from"]))
        last = end if index == len(edges) else min(end, date.fromisoformat(edges[index]))
        span = max(0, (last - first).days)
        energy += span / days * kwh * gas_price(row)
        fixed += span / MONTH_DAYS * gas_monthly(row)
    paid = gas["advance"] * days / MONTH_DAYS
    return {"days": days, "m3": round(m3, 1), "kwh": round(kwh), "energy": round(energy), "fixed": round(fixed),
            "total": round(energy + fixed), "advances": round(paid), "balance": round(paid - energy - fixed), "live": not typed}


def heat_price(settings, gas_kwh_price, electricity_price):
    """Kč per kWh of heat from the main source now, or None without its price."""
    if settings["source"] == "gas":
        return None if gas_kwh_price is None else round(gas_kwh_price / (settings["efficiency"] / 100), 3)
    if electricity_price is None or settings["source"] not in METERS:
        return None
    return round(electricity_price / (settings["cop"] if settings["source"] == "pump" else 1), 3)


def water_cold(values, before=False):
    """True while the main source does not keep the tank warm, or nothing says that it does.

    Once cold, the water has to come close to its target again, so the coil does not switch on and off.
    """
    water, target = values.get("water_temperature"), values.get("water_target")
    if water is None:
        return True
    aim = target if target is not None else 50
    return water < min(aim, 50) - 2 if before else water < min(40, aim - 5) or water < aim - 12


def main_source_wins(settings, values, usable, cold, heat, coil):
    """True when the tank is better left to the boiler or the heat pump than to the coil in the low tariff.

    The coil gives way only to a source that works and keeps the water warm; in any doubt it heats as before.
    """
    if settings["water"] != "tank":
        return False  # nothing but the coil heats that water
    if not (settings["enabled"] and usable) or cold or None in (heat, coil):
        return False
    return values.get("water_enabled") is not False and heat < coil


# The *_water ones are the part of the same thing that went into the hot water.
COUNTED = ("gas", "gas_kwh", "kwh", "kc", "heat", "water", "heating_s", "water_s", "gas_water", "gas_kwh_water", "kwh_water", "kc_water")
PULSE_GAP = 1  # s; a reed contact may tremble, the wheel never turns this fast
# A counter that stays lower for this long has really started over; a shorter drop is a restart of its source.
LOWER_SECONDS = 3600
# What a counter gained while HEM was away longer than this belongs to no single day.
GAP_SECONDS = 6 * 3600
KEPT_MONTHS = 36


class HeatingCounters:
    """Gas, electricity, heat, money and running time by day and month, from meters that only grow."""

    def __init__(self, data=None):
        self.data = {"meters": {}, "day": {}, "months": {}, "total": {}, "pulse": {}, "burnt": {}}
        for key, value in (data or {}).items():
            if key in self.data and isinstance(value, dict):
                self.data[key] = value

    def _add(self, now, amounts, day=True):
        today = now.date().isoformat()
        if self.data["day"].get("date") != today:
            self.data["day"] = {"date": today}
        months = self.data["months"]
        rows = [months.setdefault(today[:7], {}), self.data["total"], *([self.data["day"]] if day else [])]
        for row in rows:
            for key, value in amounts.items():
                row[key] = row.get(key, 0) + value
        for old in sorted(months)[:-KEPT_MONTHS]:
            del months[old]

    def grow(self, now, field, entity, value):
        """(what the meter gained since the last look, whether it belongs to today)."""
        if value is None:
            return 0, True
        stamp = now.timestamp()
        row = self.data["meters"].get(field)
        if row is None or row.get("entity") != entity:
            self.data["meters"][field] = {"entity": entity, "value": value, "at": stamp}
            return 0, True
        if value < row["value"]:
            since = row.setdefault("lower", stamp)
            if stamp - since >= LOWER_SECONDS:
                self.data["meters"][field] = {"entity": entity, "value": value, "at": stamp}
            return 0, True
        gained, away = value - row["value"], stamp - row["at"]
        crossed = away > GAP_SECONDS and now.date() != now.fromtimestamp(row["at"], now.tzinfo).date()
        self.data["meters"][field] = {"entity": entity, "value": value, "at": stamp}
        return gained, not crossed

    def meter(self, now, field, entity, value, amounts):
        """Add amounts(gained) for a meter that has moved."""
        gained, today = self.grow(now, field, entity, value)
        if gained > 0:
            self._add(now, amounts(gained), today)

    def run(self, now, what, seconds, strength=1):
        self._add(now, {what + "_s": seconds})
        self.data["burnt"][what] = self.data["burnt"].get(what, 0) + seconds * strength

    def water_share(self, found):
        """How much of what the meter has just gained went into the hot water. A meter moves in steps, so the time since
        its last step decides."""
        burnt, self.data["burnt"] = self.data["burnt"], {}
        whole = burnt.get("heating", 0) + burnt.get("water", 0)
        return burnt.get("water", 0) / whole if whole else 1 if found == "water" else 0

    def pulse(self, now, on, size):
        """Count a contact on the gas meter; True when it has moved. One missed while HEM was away is counted once."""
        row = self.data["pulse"]
        if on is None or on == row.get("on"):
            return False
        before, row["on"] = row.get("on"), on
        stamp = now.timestamp()
        if not on or before is None or stamp - row.get("at", 0) < PULSE_GAP:
            return False
        row["at"] = stamp
        row["m3"] = round(row.get("m3", 0) + size, 6)
        return True

    def set_meter(self, now, value):
        """The user has read the meter; the difference is not a consumption."""
        self.data["pulse"]["m3"] = value
        self.data["meters"]["gas_meter"] = {"entity": "pulse", "value": value, "at": now.timestamp()}

    def today(self, now):
        row = self.data["day"]
        return {key: round(row[key], 3) for key in COUNTED if key in row} if row.get("date") == now.date().isoformat() else {}

    def months(self):
        return [{"month": key, **{name: round(row[name], 2) for name in COUNTED if name in row}}
                for key, row in sorted(self.data["months"].items(), reverse=True)]

    def efficiency(self):
        """Heat got out of the gas in percent, once there is enough of both to tell."""
        burnt = made = 0
        # Only months with both meters say anything.
        for row in self.data["months"].values():
            if row.get("gas_kwh") and row.get("heat", 0) + row.get("water", 0):
                burnt += row["gas_kwh"]
                made += row.get("heat", 0) + row.get("water", 0)
        if burnt < 100:
            return None
        share = made / burnt * 100
        # Outside of this one of the meters is wrong, not the boiler.
        return round(share) if 50 <= share <= 115 else None

    def merge(self, saved):
        """Take the larger of the stored and the backed-up counters."""
        if not isinstance(saved, dict):
            return
        pairs = [(self.data["total"], saved.get("total"))]
        months = saved.get("months")
        for month, row in months.items() if isinstance(months, dict) else ():
            if isinstance(month, str) and fullmatch(r"\d{4}-\d{2}", month) and isinstance(row, dict):
                pairs.append((self.data["months"].setdefault(month, {}), row))
        for target, source in pairs:
            for key in COUNTED:
                value = source.get(key) if isinstance(source, dict) else None
                if type(value) in (int, float) and isfinite(value) and value > target.get(key, 0):
                    target[key] = value


def next_due(due, months):
    """The next date of a repeated task."""
    day = date.fromisoformat(due)
    index = day.year * 12 + day.month - 1 + months
    year, month = index // 12, index % 12 + 1
    for last in (day.day, 30, 29, 28):
        try:
            return date(year, month, last).isoformat()
        except ValueError:
            continue
    raise ValueError("Neplatný termín.")


def imported(settings, layout):
    """Heating settings taken over from the older integration "Přehled topení"."""
    result = {"model": settings.get("boiler_model") or "", "mqtt_base": settings.get("mqtt_base") or DEFAULT_BASE}
    layout = layout if isinstance(layout, dict) else {}
    kinds = {node.get("type") for node in layout.get("nodes") or [] if isinstance(node, dict)}
    if kinds & {"heatPump", "heatPumpIndoor"}:
        result["source"] = "pump"
    elif "electricBoiler" in kinds and "boiler" not in kinds:
        result["source"] = "electric"
    if kinds & {"tank", "tankHybrid", "tankElectric"}:
        result.update(water="tank", coil=bool(kinds & {"tankHybrid", "tankElectric"}))
    elif "tap" in kinds:
        result["water"] = "flow"
    if "floor" in kinds:
        result["emitter"] = "both" if "radiator" in kinds else "floor"
    for old, new in (("lowPressure", "low_pressure"), ("highPressure", "high_pressure")):
        if type(layout.get(old)) in (int, float):
            result[new] = layout[old]
    meter = layout.get("gasMeter")
    if isinstance(meter, str) and meter.startswith("sensor."):
        result["entities"] = {"gas_meter": meter}
    result["tasks"] = [{"label": item["label"], "due": item["due"]} for item in layout.get("tasks") or []
                       if isinstance(item, dict) and item.get("label") and item.get("due")]
    try:
        return clean(result)
    except ValueError:
        return clean({key: result[key] for key in ("model", "mqtt_base")} if len(result["model"]) <= 80 else {})
