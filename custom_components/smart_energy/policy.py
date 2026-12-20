"""Deterministic energy rules with no Home Assistant dependencies."""

from dataclasses import dataclass
from math import floor

IDLE_STATUSES = frozenset({"charged", "plugged_in", "idle", "sleep", "waiting", "paused"})
KNOWN_STATUSES = IDLE_STATUSES | {"charging", "fault"}
MIN_A = 6
GRID_VOLTAGE_V = 230
NIGHT_TARIFF_DELAY = 600
SOURCE_IDLE_SECONDS = 10
SOURCE_SETTLE_SECONDS = 20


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


def plan_solar(data: EVInput, config: dict) -> EVPlan:
    if None in (data.pv_w, data.eps_w, data.ev_w, data.source_solar):
        return EVPlan("solar", "Chybí platná měření FVE, EPS nebo zdroje", amps=0)
    if data.session is None:
        return EVPlan("solar", "Stav nabíjecí relace není dostupný", amps=0)
    ongoing_solar = data.session and data.source_solar

    house_w = max(0, data.eps_w - data.ev_w) if data.source_solar else data.eps_w
    available_w = min(data.pv_w - house_w - config["pv_reserve_w"],
                      config["inverter_limit_w"] - config.get("eps_reserve_w", 0) - house_w)
    watts_per_amp = GRID_VOLTAGE_V * config["phases"]
    minimum = MIN_A * watts_per_amp
    if not ongoing_solar:
        minimum += config["ev_solar_start_reserve_w"]
    if available_w < minimum:
        return EVPlan("solar", "Nedostatek FV přebytku", amps=0, available_w=available_w)
    amps = min(config["solar_max_a"], floor(available_w / watts_per_amp))
    return EVPlan("solar", "Dostatečný FV přebytek", True, amps, available_w)
