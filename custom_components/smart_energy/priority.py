"""Convert the previous ranking without making formerly shedable loads protected."""

def migrate_priorities(options):
    updated = dict(options)
    legacy_groups = {key: options.get(key, default) for key, default in (
        ("ev_priority", 10), ("boiler_priority", 20), ("outlet_priority", 30),
    )}
    group_ranks = _negative_ranks(legacy_groups.values())
    updated.update({key: group_ranks[value] for key, value in legacy_groups.items()})
    if "outlets" in options:
        outlet_ranks = _negative_ranks(item["priority"] for item in options["outlets"])
        updated["outlets"] = [{**item, "priority": outlet_ranks[item["priority"]]} for item in options["outlets"]]
    return updated


def _negative_ranks(values):
    return {priority: -min(rank, 5) for rank, priority in enumerate(sorted(set(values)), start=1)}

def migrate_priority_range(options):
    """Preserve the ability to manage legacy high-priority outlets."""
    updated = {key: value for key, value in options.items()
               if not key.startswith("battery_guard_") and key not in {"battery_start_soc", "battery_stop_soc"}}
    for key in ("ev_priority", "boiler_priority"):
        if key in updated:
            updated[key] = max(-3, min(3, updated[key]))
    if "outlets" in updated:
        updated["outlets"] = [{**item, "priority": max(-3, min(2, item["priority"]))}
                              for item in updated["outlets"]]
    return updated


RULE_NAMES = {
    "solar": "Stabilní přebytek FVE",
    "eps": "Malá rezerva EPS",
    "tariff": "Nízký tarif na síti",
    "heat": "Bojler potřebuje dohřát",
    "departure": "Příprava před odjezdem",
}


class PriorityScores:
    def __init__(self):
        self.stable = {}
        self.waiting = {}

    def reset(self):
        self.stable.clear()
        self.waiting.clear()

    def evaluate(self, config, loads, *, headroom, eps, source_ready, solar_source, solar_requested,
                 tariff, departure, temperature, now):
        """Rank available loads for each circuit. Base priority governs shedding permission."""
        self.stable = {key: at for key, at in self.stable.items() if key in loads}
        self.waiting = {key: at for key, at in self.waiting.items() if key in loads}
        results = {}
        for key, (base, watts, running, watts_running, eligible) in loads.items():
            eps_load = key != "ev" or solar_source is True
            pv_load = key != "ev" or solar_requested and source_ready and solar_source is True
            surplus = (eligible and pv_load and headroom is not None
                       and headroom + watts_running >= watts)
            if surplus:
                self.stable.setdefault(key, now)
            else:
                self.stable.pop(key, None)
            steady = surplus and now - self.stable[key] >= config["priority_solar_delay_s"]
            near_limit = eps is not None and eps >= (
                config["inverter_limit_w"] - config["eps_reserve_w"] - config["priority_eps_band_w"]
            )
            on_grid = key == "ev" and source_ready and solar_source is False
            group = key if key in {"ev", "boiler"} else "outlets"
            matches = {
                "solar": steady and config[f"priority_solar_{group}"],
                "eps": eps_load and near_limit and config[f"priority_eps_{group}"],
                "tariff": on_grid and tariff,
                "heat": key == "boiler" and temperature is not None and temperature < config["priority_heat_below_c"],
                "departure": key == "ev" and departure,
            }
            if eligible and not running:
                self.waiting.setdefault(key, now)
            else:
                self.waiting.pop(key, None)
            changes = []
            if not config.get("priority_fixed_order"):
                changes = [{"rule": name, "label": RULE_NAMES[name], "points": config[f"priority_{name}_points"]}
                           for name, applies in matches.items()
                           if eligible and applies and config[f"priority_{name}_enabled"]
                           and config[f"priority_{name}_points"]]
            score = max(-3, min(3, base + sum(change["points"] for change in changes)))
            results[key] = {"base": base, "score": score if eligible else None, "changes": changes,
                            "waiting_s": int(now - self.waiting.get(key, now))}
        return results


def ranking_key(scores, key, base, running):
    details = scores.get(key, {})
    score = details.get("score")
    return (-(base if score is None else score), not running, -base, -details.get("waiting_s", 0), key)
