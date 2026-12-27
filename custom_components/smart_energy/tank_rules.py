"""One tank, two sources: what the rules of the water ask of the boiler.

Off until a rule lets the boiler heat. To the boiler it writes one thing only, the wanted temperature of the hot water, and
only when it changes, because the boiler stores it. Whenever the rules stop, the boiler gets back the temperature it had.
"""

import asyncio
import logging

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .heating import HOTTEST

_LOGGER = logging.getLogger(__name__)
HOLD_SECONDS = 600  # a temperature that drops out is replaced by its last value for this long
START_SECONDS = 120  # after a start some readings are still missing, so nothing is lowered yet
SUN_SECONDS = 900  # a cloud does not send the boiler to work at once
HAND_SECONDS = 2 * 3600
RETRY_SECONDS = 300
TRIES = 3


def reading_of(state):
    try:
        return float(state.state)
    except (AttributeError, ValueError):
        return None


class TankRules:
    def __init__(self, hass, entry, controller, monitor):
        self.hass = hass
        self.entry = entry
        self.controller = controller
        self.monitor = monitor
        self.published = {"enabled": False}
        self.warnings = []
        self._seen = None
        self._started = None
        self._sun_until = 0
        self._wish = None
        self._tries = 0
        self._tried_at = 0
        self._entity = None
        self._restored_at = 0
        self._lock = asyncio.Lock()
        self._told = set()
        self._closed = False

    @property
    def settings(self):
        return self.monitor.settings["tank"]

    @property
    def memory(self):
        """Kept over a restart: the temperatures HEM replaced, and the press of a button."""
        return self.monitor.memory.setdefault("tank", {})

    def _save(self):
        self.monitor.store.async_delay_save(self.monitor._snapshot, 1)

    # What the controller asks about the coil

    def replaced(self, temperature):
        """The controller is about to change the thermostat of the coil."""
        if "coil" not in self.memory and temperature is not None:
            self.memory["coil"] = temperature
            self._save()

    def own_coil(self):
        """The temperature the thermostat of the coil had, once no rule gives it another."""
        coil = self.memory.pop("coil", None)
        if coil is not None:
            self._save()
        return coil

    # Buttons

    async def async_heat(self, on):
        """Heat once with the boiler, or end it."""
        async with self.controller.action_lock:
            if not on:
                self.memory.pop("hand", None)
            else:
                if not self.published.get("ready"):
                    raise ValueError("Kotel teď ohřev vody nenabízí.")
                water = self._water()
                if water is None:
                    raise ValueError("Chybí teplota vody.")
                if water > HOTTEST - 2:
                    raise ValueError(f"Voda už má {water:.0f} °C.")
                # A few degrees more than now, else the hysteresis of the boiler would keep it still.
                goal = min(HOTTEST, max(self.memory.get("original", 0), round(water) + 5))
                self.memory["hand"] = {"goal": goal, "until": dt_util.utcnow().timestamp() + HAND_SECONDS}
            self._save()
            self.controller.audit.record("settings", "water_hand", self.monitor.entities.get("water_set"),
                                         details={"value": "kotlem" if on else "konec"})
        self.monitor.refresh()

    def _water(self):
        tank = self.monitor.values.get("water_temperature")
        return self.controller.coil_facts()["temperature"] if tank is None else tank

    # Rules

    @callback
    def look(self, values):
        """Once per tick. A mistake here must not leave the boiler with an odd request."""
        try:
            self._look(values)
        except Exception:
            _LOGGER.exception("The rules of the tank failed")
            self.failed()

    @callback
    def failed(self):
        self._withdraw()
        if self.published.get("enabled"):
            self._block("Pravidla selhala, podrobnosti jsou v logu.")

    def _block(self, text):
        self.published = {"enabled": True, "state": "blocked", "text": text, "setpoint": None, "hand": None, "ready": False}

    def _look(self, values):
        now = dt_util.utcnow().timestamp()
        self.warnings = []
        if values is None or not self.settings["enabled"]:
            self._seen = None
            self._withdraw()
            self.published = {"enabled": False}
            return
        if self.monitor.thermostat.sat_entry() is not None:
            self._withdraw()
            return self._block("Kotel řídí SAT. V Nastavení → Zařízení a služby ho zakaž.")
        if not self.controller.active:
            self._withdraw()
            return self._block("Řízení HEM je vypnuté.")
        if self.controller.water is None:
            if not self.published.get("text"):
                self._block("Pravidla se načítají.")
            return
        self._started = self._started or now
        water = self._water()
        if water is not None:
            self._seen = (now, water)
        elif self._seen and now - self._seen[0] < HOLD_SECONDS:
            water = self._seen[1]
        if water is None:
            self._withdraw()
            self._trouble("water", True, "Chybí teplota vody, pravidla ohřevu kotlem stojí.")
            return self._block("Chybí teplota vody.")
        self._trouble("water", False, "")
        self._entity = self.monitor.entities.get("water_set")
        state = self.hass.states.get(self._entity) if self._entity else None
        off = values.get("water_enabled") is False
        ready = state is not None and state.state not in ("unavailable", "unknown") and not off
        hand, plan, least = self._hand(now, ready, water), self.controller.water, self.settings["minimum"]
        found, wish = "idle", least
        if hand:
            found, wish = "hand", hand["goal"]
        elif plan.main_index is not None:
            if self._sun(plan, now):
                found = "sun"
            else:
                # Without a temperature in the rule the boiler keeps the one it had by itself.
                own = self.memory.get("original", reading_of(state))
                found, wish = "target", max(least, plan.main_target if plan.main_target is not None else own or least)
        if not off:
            self._restored_at = 0
        if ready and (wish >= (reading_of(state) or 0) or now - self._started >= START_SECONDS):
            self._ask(wish, state, now)
        elif not ready and off:
            # The boiler heats no water, its temperature is given back for the day it does again.
            self._wish = None
            self._give_back(now, coil=False)
        self.published = {
            "enabled": True, "state": found, "setpoint": wish if ready else None, "water": water, "ready": ready,
            "text": self._text(found, wish, plan, off, ready), "hand": hand and {"goal": hand["goal"]}, "main": self.controller.main_lit()}

    def _hand(self, now, ready, water):
        hand = self.memory.get("hand")
        if hand and (now >= hand["until"] or not ready or water >= hand["goal"] - 1):
            self.memory.pop("hand")
            self._save()
            return None
        return hand

    def _sun(self, plan, now):
        """True while the coil heats the water by a rule that stands above the one of the boiler."""
        above = plan.coil_index is not None and plan.coil_index < plan.main_index
        if not above:
            self._sun_until = 0
        elif self.controller.coil_facts()["heating"]:
            self._sun_until = now + SUN_SECONDS
        return now < self._sun_until

    @staticmethod
    def _text(found, wish, plan, off, ready):
        if off:
            return "Ohřev vody je vypnutý přímo v kotli."
        if not ready:
            return "Kotel teď ohřev vody nenabízí."
        if found == "idle" and plan.coil is not None and plan.coil_index is None and plan.coil.forced == "on":
            return f"Tlačítko ON: vodu ohřívá spirála, kotel hlídá jen {wish:.0f} °C."
        return {"hand": f"Kotel jednou ohřeje vodu na {wish:.0f} °C.",
                "sun": f"Vodu ohřívá spirála, kotel čeká a hlídá jen {wish:.0f} °C.",
                "idle": f"Žádné pravidlo teď kotel nepouští, hlídá jen {wish:.0f} °C.",
                "target": f"Pravidlo {(plan.main_index or 0) + 1}: kotel drží vodu na {wish:.0f} °C."}[found]

    def _trouble(self, key, holds, text):
        if holds:
            self.warnings.append(text.rstrip("."))
            if key not in self._told:
                self._told.add(key)
                self.monitor.record("control", text, notify="notify_fault")
        else:
            self._told.discard(key)

    # Commands

    def _ask(self, wish, state, now):
        """The boiler stores each request, so it is written only when it differs, and not over and over."""
        try:
            present = float(state.state)
        except ValueError:
            return
        step = state.attributes.get("step") or 1
        wish = max(state.attributes.get("min", 0), min(state.attributes.get("max", 100), round(wish / step) * step))
        if "original" not in self.memory:
            self.memory["original"] = present
            self._save()
        if wish != self._wish:
            self._wish, self._tries, self._tried_at = wish, 0, 0
        differs = abs(present - wish) > .4
        if not differs:
            self._tries = 0
        elif self._tries < TRIES and now - self._tried_at >= RETRY_SECONDS:
            self._tries, self._tried_at = self._tries + 1, now
            self.controller.audit.record("automatic", "water_target", self._entity, details={"value": wish})
            self._send(self._write("number", "set_value", self._entity, value=wish))
        self._trouble("refused", differs and self._tries >= TRIES and now - self._tried_at >= RETRY_SECONDS,
                      "Kotel si nenechal nastavit teplotu vody, nebo ji mění i něco jiného.")

    def _send(self, job):
        self.entry.async_create_background_task(self.hass, job, "HEM hot water request")

    def _withdraw(self):
        """Give both sources the temperatures they had, once. The coil goes on by its own rules."""
        self._wish = None
        if self.memory.pop("hand", None):
            self._save()
        self._give_back(dt_util.utcnow().timestamp(), coil=not self.controller.active)

    def _give_back(self, now, coil=True):
        waiting = "original" in self.memory or coil and "coil" in self.memory
        if waiting and not self._closed and now - self._restored_at >= RETRY_SECONDS:
            self._restored_at = now
            self._send(self._restore(coil))

    async def _restore(self, with_coil=True):
        # Kept until the boiler takes it, so that a gateway that is just away gets it later.
        original = self.memory.get("original")
        entity = self._entity or self.monitor.entities.get("water_set") or self.monitor.settings["entities"].get("water_set")
        state = self.hass.states.get(entity) if entity else None
        if original is not None and state is not None and state.state != "unavailable":
            if await self._write("number", "set_value", entity, value=original):
                self.memory.pop("original", None)
                self.controller.audit.record("automatic", "water_release", entity, details={"value": original})
        coil, entity = self.memory.get("coil"), self.controller.entities["boiler"]
        if with_coil and coil is not None and (not entity.startswith("climate.") or await self._write(
                "climate", "set_temperature", entity, temperature=coil)):
            self.memory.pop("coil", None)
        self._save()

    async def _write(self, domain, service, entity, **data):
        async with self._lock:
            try:
                async with asyncio.timeout(8):
                    await self.hass.services.async_call(domain, service, {"entity_id": entity, **data}, blocking=True)
                return True
            except (HomeAssistantError, TimeoutError, ValueError) as err:
                self.controller.audit.record("automatic", service, entity, details=data, error=str(err) or type(err).__name__)
                return False

    async def close(self):
        """HEM or Home Assistant is going down: nobody would look after the water any more."""
        if self._closed:
            return
        self._closed = True
        if "original" in self.memory or "coil" in self.memory:
            await self._restore()
