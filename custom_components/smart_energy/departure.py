"""A bounded permission to energize a connected vehicle using the current source."""

from dataclasses import replace

from .policy import EVPlan, IDLE_STATUSES, MIN_A, plan_ev


def plan_departure(data, allocation, config, window, now, grid_amps):
    stop = EVPlan("departure", "Ukončuji povolení odběru před jízdou.", amps=0)
    if now >= window["until"] or data.connected is not True:
        return stop, True
    if data.source_solar is None or data.source_solar != window["solar"]:
        return replace(stop, reason="Poloha zdroje se změnila nebo není dostupná."), True
    if data.status not in IDLE_STATUSES | {"charging"}:
        return replace(stop, reason="Wallbox nemá dostupný provozní stav."), True
    if not window["solar"]:
        if data.tariff is not True:
            reason = "Příprava ze sítě čeká na nízký tarif" if data.tariff is False else "Stav tarifu není potvrzený"
            return replace(stop, reason=reason), False
        if grid_amps < MIN_A:
            return replace(stop, reason="Čekám na platné měření a volný proud v síti."), False
        return EVPlan("departure", "Napájení pro přípravu vozidla ze sítě.", amps=grid_amps), False
    checked = plan_ev(data, config)
    if not checked.amps or not allocation.amps:
        return replace(stop, reason=checked.reason if not checked.amps else allocation.reason), False
    return replace(allocation, mode="departure", amps=min(allocation.amps, config["ev_preheat_max_a"]),
                   reason="Napájení pro přípravu vozidla z FVE."), False
