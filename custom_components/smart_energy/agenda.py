"""What the stored rules will do next, as far as the clock and the tariff alone can tell.

Nothing here switches anything; it only feeds the news line of the overview.
"""

from datetime import timedelta

from .sentences import condition_holds

# Conditions whose future is known in advance.
CLOCK = {"time", "sun", "weekdays", "days"}


def _facts(facts, moment):
    return {**facts, "days": "weekend" if moment.weekday() >= 5 else "work"}


def _rule_holds(rule, facts, moment):
    results = [condition_holds(item, _facts(facts, moment), {}, moment) for item in rule.get("when", [])]
    return not results or (all(results) if rule.get("match", "all") == "all" else any(results))


def boundaries(rules, facts, local, hours=24):
    """Moments within the next day at which a clock condition can change."""
    minutes = {0}
    for rule in rules:
        for item in rule.get("when", []):
            if item["kind"] == "time":
                for edge in (item["from"], item["to"]):
                    hour, minute = edge.split(":")[:2]
                    minutes.add(int(hour) * 60 + int(minute))
            elif item["kind"] == "sun":
                for side in ("from", "to"):
                    base = facts.get(item[side])
                    if base is not None:
                        minutes.add((base + item.get(side + "_offset", 0)) % 1440)
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    moments = {midnight + timedelta(days=day, minutes=minute) for day in (0, 1) for minute in minutes}
    return sorted(moment for moment in moments if local < moment <= local + timedelta(hours=hours))


def appliance_event(rules, on, facts, local):
    """("on" | "off", moment) when only the clock decides the next change, else None."""
    switching = [rule for rule in rules if rule.get("action") == "on" and not rule.get("paused")]
    clocked = [rule for rule in switching if rule.get("source", "any") == "any" and rule.get("when")
               and all(item["kind"] in CLOCK for item in rule["when"])]
    if on is None or not clocked:
        return None
    # Another kind of rule may keep it running, so its end cannot be promised.
    if on and (len(clocked) != len(switching)
               or any(rule.get("until", "conditions") != "conditions" for rule in clocked)):
        return None

    def holds(moment):
        return any(_rule_holds(rule, facts, moment) for rule in clocked)

    if holds(local) != on:
        return None
    for moment in boundaries(clocked, facts, local):
        if holds(moment) != on:
            return ("off" if on else "on", moment)
    return None


def battery_charge(rules, soc, facts, local, lows, delay_s):
    """(moment, target charge or None) of the next start of charging from the grid, else None.

    lows are (start, end) timestamps of the low tariff; delay_s is how long HEM lets it settle.
    """
    best = None
    for rule in rules:
        if rule.get("action") != "on" or rule.get("paused") or rule.get("source") not in {"low", "any"}:
            continue
        if any(item["kind"] not in CLOCK | {"soc"} for item in rule.get("when", [])):
            continue
        target = float(rule["until_value"]) if rule.get("until") == "soc" else None
        if soc is None or target is not None and soc >= target:
            continue
        hold = timedelta(minutes=rule.get("hold", 0))
        wait = max(hold, timedelta(seconds=delay_s)) if rule["source"] == "low" else hold
        known = {**facts, "soc": soc}

        def ready(moment):
            if not (_rule_holds(rule, known, moment) and _rule_holds(rule, known, moment - hold)):
                return False
            if rule["source"] != "low":
                return True
            stamp = moment.timestamp()
            return any(start + wait.total_seconds() <= stamp < end for start, end in lows)

        # Ready now means it is already charging or held back by something else.
        if ready(local):
            continue
        candidates = {edge + hold for edge in boundaries([rule], facts, local)} | {local + hold}
        if rule["source"] == "low":
            candidates |= {local.fromtimestamp(start + wait.total_seconds(), local.tzinfo) for start, _ in lows}
        moment = next((value for value in sorted(candidates)
                       if local < value <= local + timedelta(hours=24) and ready(value)), None)
        if moment and (best is None or moment < best[0]):
            best = (moment, target)
    return best
