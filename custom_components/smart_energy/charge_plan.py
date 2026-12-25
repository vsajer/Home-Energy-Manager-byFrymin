"""A one-time plan for the car: when charging may start and when it has to stop."""

# A longer gap between two readings, such as a restart, is not counted as charging.
MAX_STEP_S = 60


def new_plan(now, delay_s, stop_s, stop_kwh):
    return {"start": now + delay_s, "stop_s": stop_s or None, "stop_kwh": stop_kwh or None,
            "kwh": 0.0, "last": None, "seen": False, "done": None}


def advance(plan, now, watts, connected):
    """Return the plan after this reading, or None once the car has left with it."""
    if connected is False and (plan["done"] or plan["seen"]):
        return None
    if plan["done"] or now < plan["start"]:
        return plan
    step = min(MAX_STEP_S, now - plan["last"]) if plan["last"] is not None else 0
    plan = {**plan, "last": now, "seen": plan["seen"] or connected is True,
            "kwh": plan["kwh"] + max(0, watts or 0) * max(0, step) / 3_600_000}
    if plan["stop_kwh"] and plan["kwh"] >= plan["stop_kwh"]:
        plan["done"] = "Dodána nastavená energie"
    elif plan["stop_s"] and now >= plan["start"] + plan["stop_s"]:
        plan["done"] = "Uplynul nastavený čas"
    return plan


def holds(plan, now):
    """Say why charging has to wait or stay stopped, or None when it may run."""
    if plan is None:
        return None
    if plan["done"]:
        return "Plán nabíjení skončil: " + plan["done"].lower()
    return "Čekám na naplánovaný start" if now < plan["start"] else None


def worth_saving(old, new):
    """Readings come every few seconds, the plan is written only when it really moved."""
    if old is None or new is None:
        return old is not new
    return (old["done"], old["seen"], int(old["kwh"] * 10)) != (new["done"], new["seen"], int(new["kwh"] * 10))
