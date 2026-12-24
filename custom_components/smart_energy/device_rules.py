"""Sentence rules for the car charger and the boiler.

The rules only say whether the device may run and from which source. Current limits,
surplus, tariff delays and protections stay in the regulator that already owns them.
"""

from dataclasses import dataclass

from .sentences import SentenceMemory, valid_sentences

DEVICES = ("ev", "boiler")
SOURCES = {"solar", "low", "solar_low"}
ACTIONS = {"on", "off", "notify"}


@dataclass(frozen=True)
class DeviceDecision:
    run: bool
    solar: bool = False
    grid: bool = False  # grid energy in the low tariff is allowed
    forced: str | None = None  # "on" or "off" pressed in the panel
    index: int | None = None


def valid_device_rules(value):
    if not isinstance(value, dict) or set(value) - {"sentences", "override"}:
        return False
    rules = value.get("sentences", [])
    return (value.get("override") in {None, "on", "off"} and valid_sentences(rules)
            and all(rule["action"] in ACTIONS for rule in rules)
            and all(rule["source"] in SOURCES for rule in rules if rule["action"] == "on"))


def tariff_allows(source, facts):
    """A solar rule asks for solar energy; the regulator waits for the surplus itself."""
    return source != "low" or facts.get("tariff") == "low"


def decide(config, memory: SentenceMemory, facts, states, local, clock):
    """Return the decision, or None when the rules do not control this device."""
    rules = config.get("sentences", [])
    winner = memory.evaluate(rules, facts, states, local, clock, allows=tariff_allows)
    forced = config.get("override")
    if forced:
        return DeviceDecision(forced == "on", solar=forced == "on", grid=forced == "on", forced=forced)
    if not any(rule["action"] in {"on", "off"} for rule in rules):
        return None
    if winner is None or rules[winner]["action"] == "off":
        return DeviceDecision(False, index=winner)
    source = rules[winner]["source"]
    return DeviceDecision(True, solar=source != "low", grid=source != "solar", index=winner)