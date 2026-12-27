"""Sentence rules for the car charger and the boiler.

The rules only say whether the device may run and from which source. Current limits,
surplus, tariff delays and protections stay in the regulator that already owns them.
"""

from dataclasses import dataclass, replace

from .sentences import SentenceMemory, valid_sentences

DEVICES = ("ev", "boiler", "battery")
SOURCES = {"solar", "low", "solar_low"}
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
    sources = GRID_SOURCES if device == "battery" else SOURCES
    if not isinstance(value, dict) or set(value) - {"sentences", "override"}:
        return False
    rules = value.get("sentences", [])
    return (value.get("override") in {None, "on", "off"} and valid_sentences(rules)
            and all(rule["action"] in ACTIONS for rule in rules)
            and all(rule["source"] in sources for rule in rules if rule["action"] == "on"))


def tariff_allows(source, facts):
    """A solar rule asks for solar energy; the regulator waits for the surplus itself."""
    return facts.get("tariff") == source if source in {"low", "high"} else True


def fixed_decision(override, solar, night, tariff_low):
    """SOLAR and NT of the boiler, the same choices as the car has.

    solar and night are None until one of them is first chosen; HEM then only protects.
    """
    if override:
        on = override == "on"
        return DeviceDecision(on, solar=on, grid=on, forced=override)
    if solar is None and night is None:
        return None
    run = bool(solar) or bool(night) and tariff_low is True
    return DeviceDecision(run, solar=run and bool(solar), grid=run and bool(night))


def tank_decision(decision, tank, tariff_low):
    """The same for a coil that shares its tank with the boiler; tank is None while the common rules are off."""
    if tank is None:
        return decision
    if tank["goal"] is not None and (tank["hand"] or decision is None or decision.forced != "off"):
        return DeviceDecision(True, solar=True, grid=True, forced="on", target=tank["goal"])
    if decision is None:
        return DeviceDecision(False)
    if not decision.run:
        return decision
    # From the sun the water may be hotter than from the grid, which feeds ON as well.
    paid = decision.forced == "on" or decision.grid and tariff_low is True
    return replace(decision, target=tank["target"] if paid else tank["solar"])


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