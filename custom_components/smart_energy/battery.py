"""Keep a battery protection latch between the stop and recovery thresholds."""


def battery_protection(previous, soc, config):
    if not (config["has_battery"] and config["battery_guard_enabled"]):
        return False, False
    if soc is None or not 0 <= soc <= 100:
        return previous, True
    threshold = config["battery_guard_resume_soc"] if previous else config["battery_guard_soc"]
    return soc < threshold if previous else soc <= threshold, False
