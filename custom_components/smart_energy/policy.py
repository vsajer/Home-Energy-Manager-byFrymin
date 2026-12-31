"""Deterministic energy rules with no Home Assistant dependencies."""

from dataclasses import dataclass
from math import ceil, floor

IDLE_STATUSES = frozenset({"charged", "plugged_in", "idle", "sleep", "waiting", "paused"})
KNOWN_STATUSES = IDLE_STATUSES | {"charging", "fault"}
MIN_A = 6
GRID_VOLTAGE_V = 230
NIGHT_TARIFF_DELAY = 600
SOURCE_IDLE_SECONDS = 10
SOURCE_SETTLE_SECONDS = 20
CHARGING_EFFICIENCY = 0.95
# An inverter output below this feeds nothing. A dead output reports rarely, so its reading may be older.
DEAD_OUTPUT_V = 10
DEAD_OUTPUT_MAX_AGE_S = 900


def snap_limit(value, current, low, high, step):
    """A charge limit the car takes, rounded the way the change from its current one went."""
    steps = (value - low) / step
    return int(min(high, max(low, low + (ceil(steps) if value > current else floor(steps)) * step)))


def appliances_off_inverter(source_solar, confirmed, eps_feeds, eps_w, limit_w):
    """A fault of the inverter is no reason to switch off what the grid feeds; an unsure position protects as before."""
    return source_solar is False and confirmed and not eps_feeds and (eps_w is None or eps_w <= limit_w)


def resting_source(output_v, age_s):
    """Where the house is while its changeover says nothing: False for the grid, None if unknown.

    A changeover powered from the inverter output goes silent with it and falls back to the grid.
    """
    dead = output_v is not None and output_v < DEAD_OUTPUT_V and age_s <= DEAD_OUTPUT_MAX_AGE_S
    return False if dead else None


@dataclass(frozen=True)
class EVInput:
    solar: bool | None
    night: bool | None
    tariff: bool | None
    tariff_age: float
    connected: bool | None
    status: str | None
    session: bool | None
    source_solar: bool | None
    pv_w: float | None
    eps_w: float | None
    ev_w: float | None
    soc: float | None
    battery_w: float | None = None  # positive while the home battery charges
    eta_min: float | None = None  # minutes until the home battery is full
    current_a: float | None = None  # wallbox setpoint
    settled_s: float = 999  # since the last command that changed the load
    returning_w: float = 0  # house load that comes back to the inverter with the changeover


@dataclass(frozen=True)
class EVPlan:
    mode: str
    reason: str
    source_solar: bool | None = None
    amps: int | None = None
    available_w: float | None = None


def plan_ev(data: EVInput, config: dict) -> EVPlan:
    """Calculate the desired source and charging current, using 0 A for stop."""
    if data.solar is False and data.night is False:
        return EVPlan("manual", "Oba automatické režimy jsou vypnuté")
    if data.solar is not True and data.night is not True:
        return EVPlan("waiting", "Přepínače režimu nejsou dostupné")

    if data.connected is not True:
        return EVPlan("waiting", "Připojení auta není potvrzené", amps=0)
    if data.status not in KNOWN_STATUSES or data.status in {"fault", "charged"}:
        return EVPlan("waiting", "Nabíječka hlásí konec, poruchu nebo neznámý stav", amps=0)

    solar = plan_solar(data, config) if data.solar else None
    if solar and solar.amps:
        return solar
    if data.night and data.tariff is True and data.tariff_age >= NIGHT_TARIFF_DELAY:
        return EVPlan("night", "Nízký tarif je aktivní", False, config["night_a"])
    if solar:
        return solar
    if data.night and data.tariff is not False:
        return EVPlan("waiting", "Čekám na potvrzený nízký tarif", amps=0)
    return EVPlan("waiting", "Mimo nízký tarif", amps=0)


def battery_eta(soc, charge_w, capacity_kwh):
    """Minutes until the home battery is full, or None while it cannot be told."""
    if soc is None or not capacity_kwh:
        return None
    if soc >= 99.5:
        return 0
    if charge_w is None or charge_w < 50:
        return None
    return ceil((100 - soc) / 100 * capacity_kwh * 60000 / (charge_w * CHARGING_EFFICIENCY))


def battery_empty(soc, power_w, capacity_kwh):
    """Minutes until the home battery is empty, or None while it does not discharge."""
    if not soc or not capacity_kwh or power_w is None or power_w > -100:
        return None
    return round(soc / 100 * capacity_kwh * 60000 * CHARGING_EFFICIENCY / -power_w)


def grid_charge(wanted, source_low, tariff_age, soc, fault):
    """The limits that apply whatever the rules of the home battery say."""
    if not wanted:
        return False, "Pravidla nenabíjejí"
    if fault:
        return False, "Porucha měniče"
    if soc is not None and soc >= 100:
        return False, "Baterie je plná"
    if source_low and tariff_age < NIGHT_TARIFF_DELAY:
        return False, "Čekám na ustálený nízký tarif"
    return True, "Nabíjím baterii ze sítě"


def follows_battery(config):
    return bool(config.get("has_battery", True) and config.get("ev_solar_discharge_w"))


# A charge asked for by hand or for a trip does not wait for the home battery.
NO_BATTERY_RULES = dict.fromkeys(("ev_solar_soc_start", "ev_solar_soc_stop", "ev_solar_eta_min",
                                  "ev_solar_discharge_w"), 0)


def battery_block(data, config, ongoing):
    """Say why the home battery does not let solar charging start or go on."""
    if not config.get("has_battery", True):
        return None
    start, stop = config.get("ev_solar_soc_start", 0), config.get("ev_solar_soc_stop", 0)
    eta = config.get("ev_solar_eta_min", 0)
    if not (start or stop or eta):
        return None
    if data.soc is None:
        return "Stav domácí baterie není dostupný"
    if stop and data.soc < stop:
        return f"Domácí baterie je pod {stop} %"
    if ongoing or not (start or eta):
        return None
    if start and data.soc >= start or eta and data.eta_min is not None and data.eta_min <= eta:
        return None
    wanted = ([f"baterii {start} %"] if start else []) + ([f"nabití do {eta} min"] if eta else [])
    return "Čekám na " + " nebo ".join(wanted)


def _follow_battery(data, config, house_w, watts_per_amp, start_w, ongoing):
    """One amp at a time: up while the battery still charges, down once it discharges too much."""
    if data.battery_w is None:
        return EVPlan("solar", "Chybí výkon domácí baterie", amps=0)
    ceiling = min(config["solar_max_a"],
                  floor((config["inverter_limit_w"] - config.get("eps_reserve_w", 0) - house_w) / watts_per_amp))
    if ceiling < MIN_A:
        return EVPlan("solar", "Na měniči není volný výkon", amps=0)
    draining = data.battery_w < -config["ev_solar_discharge_w"]
    if not ongoing:
        if data.pv_w - data.returning_w < start_w:
            return EVPlan("solar", "FVE teď vyrábí málo", amps=0)
        if draining:
            return EVPlan("solar", "Domácí baterie se vybíjí", amps=0)
        return EVPlan("solar", "Start podle domácí baterie", True, MIN_A)
    current = MIN_A if data.current_a is None else int(data.current_a)
    amps, reason = current, "Proud drží domácí baterie"
    if draining:
        if current > MIN_A:
            # The battery needs a moment to answer the previous step.
            if data.settled_s >= 10:
                amps, reason = current - 1, "Ubírám, domácí baterie se vybíjí"
        elif not config.get("ev_solar_soc_stop"):
            return EVPlan("solar", "Domácí baterie se vybíjí", amps=0)
    elif data.battery_w > config.get("ev_solar_charge_w", 0):
        amps, reason = current + 1, "Baterie se nabíjí, přidávám"
    return EVPlan("solar", reason, True, max(MIN_A, min(amps, ceiling)))


def plan_solar(data: EVInput, config: dict) -> EVPlan:
    if None in (data.pv_w, data.eps_w, data.ev_w, data.source_solar):
        return EVPlan("solar", "Chybí platná měření FVE, EPS nebo zdroje", amps=0)
    if data.session is None:
        return EVPlan("solar", "Stav nabíjecí relace není dostupný", amps=0)
    ongoing_solar = data.session and data.source_solar
    blocked = battery_block(data, config, ongoing_solar)
    if blocked:
        return EVPlan("solar", blocked, amps=0)

    house_w = max(0, data.eps_w - data.ev_w) if data.source_solar else data.eps_w + data.returning_w
    available_w = min(data.pv_w - house_w - config["pv_reserve_w"],
                      config["inverter_limit_w"] - config.get("eps_reserve_w", 0) - house_w)
    watts_per_amp = GRID_VOLTAGE_V * config["phases"]
    minimum = MIN_A * watts_per_amp
    if not ongoing_solar:
        minimum += config["ev_solar_start_reserve_w"]
    if follows_battery(config):
        return _follow_battery(data, config, house_w, watts_per_amp, minimum, ongoing_solar)
    if available_w < minimum:
        return EVPlan("solar", "Nedostatek FV přebytku", amps=0, available_w=available_w)
    amps = min(config["solar_max_a"], floor(available_w / watts_per_amp))
    return EVPlan("solar", "Dostatečný FV přebytek", True, amps, available_w)
