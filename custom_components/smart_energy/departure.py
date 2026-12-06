"""A bounded permission to energize a connected vehicle using the current source."""

from dataclasses import replace

from .policy import EVPlan, IDLE_STATUSES, MIN_A, plan_ev


def plan_departure(data, allocation, config, window, now, grid_ok):
    stop = EVPlan("departure", "Ukončuji povolení odběru před jízdou.", amps=0)
    if now >= window["until"] or data.connected is not True:
        return stop, True
    if data.source_solar is None or data.source_solar != window["solar"]:
        return replace(stop, reason="Poloha zdroje se změnila nebo není dostupná."), True
    if data.status not in IDLE_STATUSES | {"charging"}:
        return replace(stop, reason="Wallbox nemá dostupný provozní stav."), True
    if not window["solar"]:
        if not grid_ok:
            return replace(stop, reason="Čekám na platné měření a volný proud v síti."), False
        return EVPlan("departure", "Napájení pro přípravu vozidla ze sítě.", amps=MIN_A), False
    checked = plan_ev(data, config)
    if not checked.amps or not allocation.amps:
        return replace(stop, reason=checked.reason if not checked.amps else allocation.reason), False
    return replace(allocation, amps=MIN_A, reason="Napájení pro přípravu vozidla z FVE."), False
