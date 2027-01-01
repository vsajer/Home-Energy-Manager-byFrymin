"""What an appliance's own power teaches about its notices. No Home Assistant here.

A rule marked "learn" speaks of a draw under some watts that lasts. The number of watts and the time
start as written and are then tuned from the appliance: what it usually draws while it works, and how
long its ordinary pauses are, the ones that end by themselves. Both stay within bounds of what was written,
so a wrong lesson cannot silence the notice.
"""

from math import ceil

KEPT_PAUSES = 20
LEARNED_AFTER_S = 3600  # of work seen before the watts move
STEP_S = 600  # a longer gap between two looks teaches nothing


def below(rule):
    """The watts the rule waits to get under, or None when it does not speak of a low draw."""
    return next((float(item["value"]) for item in rule.get("when", ())
                 if item["kind"] == "power" and item["op"] in ("lt", "le")), None)


def tuned(rule, learned):
    """The rule as it is to be judged now."""
    watts = below(rule)
    if not rule.get("learn") or watts is None or not learned:
        return rule
    if learned.get("seen", 0) >= LEARNED_AFTER_S:
        # Only upwards: a lower number would let a fault that still draws a little pass unnoticed.
        watts = round(min(max(learned["work"] * 0.05, watts), watts * 2), 1)
    hold = rule.get("hold", 0)
    longest = max(learned.get("pauses", ()), default=0)
    if hold and longest:
        hold = min(max(hold, ceil(longest * 1.5 / 60)), hold * 3)
    return {**rule, "hold": hold,
            "when": [{**item, "value": watts} if item["kind"] == "power" and item["op"] in ("lt", "le") else item
                     for item in rule["when"]]}


def observe(learned, low, rules, on, watts, clock):
    """Take one look at a running appliance; `low` is (since, last look) and comes back updated."""
    rule = next((found for found in rules if found.get("learn") and below(found) is not None), None)
    if rule is None or not on or watts is None:
        return None
    rule = tuned(rule, learned)
    since, seen_at = low or (None, None)
    step = clock - seen_at if seen_at is not None else 0
    if watts < below(rule):
        return (since if since is not None else clock, clock)
    if since is not None:
        pause = clock - since
        # One that lasted as long as the notice waits was told of: a full tank is no ordinary pause.
        if 60 <= pause < rule.get("hold", 0) * 60:
            learned["pauses"] = [*learned.get("pauses", ()), round(pause)][-KEPT_PAUSES:]
    if 0 < step <= STEP_S and watts > 2 * below(rule):
        seen, work = learned.get("seen", 0), learned.get("work", watts)
        learned["work"] = round(work + (watts - work) * min(1, step / max(step, min(seen + step, 6 * 3600))), 1)
        learned["seen"] = seen + step
    return (None, clock)


def replay(rules, powers, switches, start, end, step=60):
    """What the recorded past teaches: look at it every `step` seconds as if it were now.

    `powers` are (time, watts or None) and `switches` (time, whether on or None), both in order.
    """
    learned, low, watts, on = {}, None, None, None
    powers, switches = list(powers), list(switches)
    clock, power, switch = start, 0, 0
    while clock <= end:
        while power < len(powers) and powers[power][0] <= clock:
            watts, power = powers[power][1], power + 1
        while switch < len(switches) and switches[switch][0] <= clock:
            on, switch = switches[switch][1], switch + 1
        low = observe(learned, low, rules, on, watts, clock)
        clock += step
    return learned
