"""Sentence rules for the car charger and the boiler.

The rules only say whether the device may run and from which source. Current limits,
surplus, tariff delays and protections stay in the regulator that already owns them.
"""

from dataclasses import dataclass

from .sentences import SentenceMemory, valid_sentences

DEVICES = ("ev", "boiler", "battery")
SOURCES = {"solar", "low", "solar_low"}
# The water: the coil from a source or whenever, and the boiler or the heat pump of the same tank.
WATER_SOURCES = {*SOURCES, "any", "main"}
MAIN_RANGE = (30, 60)  # °C; the boiler is never asked for hotter water
# The home battery rules only ever mean charging from the grid.
GRID_SOURCES = {"low", "high", "any"}
ACTIONS = {"on", "off", "notify"}


@dataclass(frozen=True)
class DeviceDecision:
    run: bool
    solar: bool = False
    grid: bool = False  # grid energy in the low tariff is allowed
    forced: str | None = None  # "on" or "off" pressed in the panel
    index: int | None = None
    # Thermostat settings asked for by the winning rule; empty leaves them alone.
    mode: str | None = None
    preset: str | None = None
    target: float | None = None


def valid_device_rules(value, device="boiler"):
    sources = {"battery": GRID_SOURCES, "boiler": WATER_SOURCES}.get(device, SOURCES)
    if not isinstance(value, dict) or set(value) - {"sentences", "override", "v"} or value.get("v", 2) != 2:
        return False
    rules = value.get("sentences", [])
    return (value.get("override") in {None, "on", "off"} and valid_sentences(rules, sources)
            and all(rule["action"] in ACTIONS for rule in rules)
            and all(rule["source"] in sources for rule in rules if rule["action"] == "on")
            and all(MAIN_RANGE[0] <= rule.get("target", 50) <= MAIN_RANGE[1] for rule in rules
                    if rule["action"] == "on" and rule["source"] == "main"))


def tariff_allows(source, facts):
    """A solar rule asks for solar energy; the regulator waits for the surplus itself."""
    return facts.get("tariff") == source if source in {"low", "high"} else True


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
    rule = rules[winner]
    source = rule["source"]
    return DeviceDecision(True, solar=source != "low", grid=source != "solar", index=winner,
                          mode=rule.get("mode") or None, preset=rule.get("preset") or None, target=rule.get("target"))