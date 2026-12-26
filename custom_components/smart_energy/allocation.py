"""Divide a common solar budget among EV, water heating and the outlet list."""

from dataclasses import replace
from math import floor

from .outlets import dispatch_outlets, keep_running, outlet_requirement, plan_outlets, ranked_outlets
from .priority import ranking_key
from .policy import GRID_VOLTAGE_V, MIN_A, follows_battery, plan_ev


def allocate(data, config, outlets, boiler_demand, boiler_heating, boiler_on=False, *, scores=None, boiler_measured_w=None):
    scores = scores or {}
    observed_ev = plan_ev(data, config)
    limit = config["inverter_limit_w"]
    reserve = config["pv_reserve_w"]
    start_limit = limit - config.get("eps_reserve_w", 0)
    outlet_plan = plan_outlets(outlets, data.pv_w, data.eps_w, reserve, limit)
    if data.eps_w is None or data.pv_w is None:
        return observed_ev, boiler_demand, outlet_plan

    preview = not any(config[f"control_{name}"] for name in ("ev", "boiler", "outlets"))
    groups = {name for name in ("ev", "boiler") if preview or config[f"control_{name}"]}
    manage_outlets = preview or config["control_outlets"]
    ranked = ranked_outlets(outlets) if manage_outlets else []
    queue = [(config[f"{name}_priority"], name, None) for name in groups]
    queue.extend((item.priority, item.entity, item) for item in ranked)
    running = {item.entity for item in ranked if item.on}
    if data.session and data.source_solar:
        running.add("ev")
    if boiler_on:
        running.add("boiler")
    queue.sort(key=lambda entry: ranking_key(scores, entry[1], entry[0], entry[1] in running))
    ranked.sort(key=lambda item: ranking_key(scores, item.entity, item.priority, item.on))
    boiler_used = (boiler_measured_w if boiler_measured_w is not None else config["boiler_w"]) if boiler_heating and "boiler" in groups else 0
    outlet_used = sum(item.draw_w for item in ranked if item.on)
    other_groups_w = boiler_used + outlet_used
    # EV only enters this budget if solar would be used. A mains session is separate.
    ev_used = (data.ev_w or 0) if "ev" in groups and observed_ev.mode == "solar" and data.source_solar else 0
    house_w = max(0, data.eps_w + data.returning_w - other_groups_w - ev_used)
    remaining = min(data.pv_w - house_w - reserve, start_limit - house_w)
    eva = observed_ev
    allow_boiler = boiler_demand
    per_amp = GRID_VOLTAGE_V * config["phases"]
    eps_overloaded = data.eps_w > limit
    protected_outlets = [item for item in ranked if keep_running(item, eps_overloaded)]
    targets = {item.entity for item in protected_outlets}
    protected_boiler = (boiler_demand and boiler_on and "boiler" in groups
                        and config["boiler_priority"] >= 0 and data.eps_w <= min(config.get("boiler_limit_w", 4000), limit))
    protected_ev = ("ev" in groups and observed_ev.mode == "solar" and data.session and data.source_solar
                    and config["ev_priority"] >= 0 and observed_ev.available_w is not None
                    and max(0, data.eps_w - ev_used) + MIN_A * per_amp <= limit)
    remaining -= sum(item.draw_w for item in protected_outlets) + (boiler_used if protected_boiler else 0)
    if protected_ev:
        remaining -= MIN_A * per_amp

    for _, name, outlet in queue:
        if outlet is not None:
            if name not in targets and (need := outlet_requirement(outlet)) is not None and remaining >= need:
                targets.add(name)
                remaining -= outlet.draw_w
            continue
        if name == "ev" and observed_ev.mode == "solar" and follows_battery(config):
            # Regulated from the battery itself, so the solar surplus budget does not cap it.
            eva = observed_ev
            remaining -= (observed_ev.amps or 0) * per_amp
        elif name == "ev" and observed_ev.mode == "solar":
            baseline = replace(data, eps_w=max(0, data.eps_w + data.returning_w - other_groups_w), returning_w=0)
            potential = plan_ev(baseline, config)
            if protected_ev:
                additional = max(0, min((potential.amps or MIN_A) - MIN_A, floor(remaining / per_amp)))
                eva = replace(potential, amps=MIN_A + additional,
                              reason="Běžící nabíjení je chráněné prioritou" if not additional else potential.reason)
                remaining -= additional * per_amp
            elif potential.amps:
                start_margin = 0 if data.session and data.source_solar else config["ev_solar_start_reserve_w"]
                ceiling = min(potential.amps, floor(remaining / per_amp))
                if ceiling >= MIN_A and remaining >= MIN_A * per_amp + start_margin:
                    eva = replace(potential, amps=ceiling, available_w=remaining)
                    remaining -= ceiling * per_amp
                else:
                    eva = replace(potential, amps=0, available_w=remaining,
                                  reason="Čekám na volný výkon")
            else:
                eva = potential
        elif name == "boiler" and boiler_demand:
            required = boiler_used if boiler_heating else config["boiler_w"]
            allow_boiler = protected_boiler or remaining >= required
            if allow_boiler and not protected_boiler:
                remaining -= required
    if manage_outlets:
        headroom = min(data.pv_w - data.eps_w - reserve, start_limit - data.eps_w)
        outlet_plan = dispatch_outlets(ranked, targets, headroom)
    return eva, allow_boiler, outlet_plan
