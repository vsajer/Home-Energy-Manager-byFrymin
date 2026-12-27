"""One tank, two sources: when the boiler and when the electric coil heats the water.

Off until the user turns it on. To the boiler it writes one thing only, the wanted temperature of the hot water, and
only when it changes, because the boiler stores it. Whenever the rules stop, the boiler gets back the temperature it had.
"""

import asyncio
import logging
from datetime import timedelta

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .heating import HOTTEST, tank_plan

_LOGGER = logging.getLogger(__name__)
HOLD_SECONDS = 600  # a temperature that drops out is replaced by its last value for this long
SUN_SECONDS = 900  # a cloud does not send the boiler to work at once
SUNSET_SECONDS = 2 * 3600  # too late to wait for the sun
HAND_SECONDS = {"boiler": 2 * 3600, "coil": 5 * 3600}
RETRY_SECONDS = 300
TRIES = 3
NAMES = {"boiler": "kotlem", "coil": "spirálou"}


class TankRules:
    def __init__(self, hass, entry, controller, monitor):
        self.hass = hass
        self.entry = entry
        self.controller = controller
        self.monitor = monitor
        self.published = {"enabled": False}
        self.warnings = []
        self._goal = None  # what the coil has to reach, whatever the tariff
        self._ending = 0  # after the rules end, the coil they started is still switched off
        self._seen = None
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
        """Kept over a restart: the temperatures HEM replaced, the press of a button and whether the water is short."""
        return self.monitor.memory.setdefault("tank", {})

    def _save(self):
        self.monitor.store.async_delay_save(self.monitor._snapshot, 1)

    # What the controller asks about the coil

    def coil(self):
        """None while the rules are off, else the temperatures for the coil."""
        now = dt_util.utcnow().timestamp()
        if not self.settings["enabled"] or not self.monitor.settings["enabled"]:
            return {"goal": None, "target": None, "solar": None, "hand": False} if now < self._ending else None
        return {"goal": self._goal, "target": self.settings["target"], "solar": self.settings["solar"],
                "hand": (self.memory.get("hand") or {}).get("source") == "coil"}

    def replaced(self, temperature):
        """The controller is about to change the thermostat of the coil."""
        if "coil" not in self.memory and temperature is not None:
            self.memory["coil"] = temperature
            self._save()

    # Buttons

    async def async_heat(self, source):
        """Heat now with the boiler or the coil; None ends it."""
        async with self.controller.action_lock:
            if source is None:
                self.memory.pop("hand", None)
            else:
                if not self.published["enabled"]:
                    raise ValueError("Nejdřív zapni společná pravidla.")
                if not self.published.get("ready", {}).get(source):
                    raise ValueError("Kotel teď ohřev vody nenabízí." if source == "boiler"
                                     else "Spirálu teď HEM nemůže zapnout. Zkontroluj automatiku bojleru.")
                water = self._water(source)
                if water is None:
                    raise ValueError("Chybí teplota vody.")
                if water > HOTTEST - 2:
                    raise ValueError(f"Voda už má {water:.0f} °C.")
                # A few degrees more than now, else the hysteresis of the boiler would keep it still.
                goal = min(HOTTEST, max(self.settings["target"], round(water) + 5))
                self.memory["hand"] = {"source": source, "goal": goal, "until": dt_util.utcnow().timestamp() + HAND_SECONDS[source]}
            self._save()
            self.controller.audit.record("settings", "water_hand", self.monitor.entities.get("water_set"),
                                         details={"value": NAMES.get(source, "konec")})
        self.monitor.refresh()

    @property
    def alone(self):
        """True for a tank only the coil heats; the boiler, if there is one, has nothing to do with it."""
        return self.monitor.settings["water"] == "electric"

    @property
    def main(self):
        """False when the user has switched the boiler off for the water and left it to the coil."""
        return self.alone or self.settings["main"]

    def _water(self, source=None):
        """The temperature of the tank; the coil stops by the sensor of its own thermostat."""
        coil = self.controller.coil_facts()["temperature"]
        if self.alone:
            return coil
        tank = self.monitor.values.get("water_temperature")
        first, second = (coil, tank) if source == "coil" else (tank, coil)
        return second if first is None else first

    # Rules

    @callback
    def look(self, values):
        """Once per tick. A mistake here must not leave the boiler with an odd request."""
        before = self._goal
        try:
            self._look(values)
        except Exception:
            _LOGGER.exception("The rules of the tank failed")
            self.failed()
        if self._goal != before:
            self.controller._request()

    @callback
    def failed(self):
        self._goal = None
        self._withdraw()
        if self.published.get("enabled"):
            self._block("Pravidla selhala, podrobnosti jsou v logu.")

    def _block(self, text):
        self._goal = None
        self.published = {"enabled": True, "state": "blocked", "text": text, "setpoint": None, "hand": None,
                          "ready": {"boiler": False, "coil": False}}

    def _look(self, values):
        now = dt_util.utcnow().timestamp()
        self.warnings = []
        if values is None or not self.settings["enabled"]:
            if self._goal is not None:
                self._ending = now + 120
            self._goal = self._seen = None
            self._withdraw()
            self.published = {"enabled": False}
            return
        if self.monitor.thermostat.sat_entry() is not None:
            self._withdraw()
            return self._block("Kotel řídí SAT. V Nastavení → Zařízení a služby ho zakaž.")
        if not self.controller.active:
            self._withdraw()
            return self._block("Řízení HEM je vypnuté.")
        coil = self.controller.coil_facts()
        water = self._water()
        if water is not None:
            self._seen = (now, water)
        elif self._seen and now - self._seen[0] < HOLD_SECONDS:
            water = self._seen[1]
        if water is None:
            self._withdraw()
            self._trouble("water", True, "Chybí teplota vody, pravidla bojleru stojí.")
            return self._block("Chybí teplota vody.")
        self._trouble("water", False, "")
        self._entity = None if self.alone else self.monitor.entities.get("water_set")
        state = self.hass.states.get(self._entity) if self._entity else None
        off = values.get("water_enabled") is False and not self.alone
        boiler_ready = state is not None and state.state not in ("unavailable", "unknown") and not off
        hand = self._hand(now, {"boiler": boiler_ready, "coil": coil["ready"]})
        sun = self._sun(coil, now)
        # The hours of the program are for the boiler.
        tank = {**self.settings, "program": {"enabled": False, "rows": []}} if self.alone else self.settings
        plan = tank_plan(
            tank, dt_util.now(), water, self.memory.get("low", False), boiler=boiler_ready and self.main, coil=coil["ready"],
            heat_price=self.monitor.heat_price(), coil_price=self.controller.price(), sun=sun,
            night=coil["night"], hand=hand, late=self._late(water) and now >= self._sun_until)
        if not self.main and not (hand and hand["source"] == "boiler"):
            plan["boiler"] = tank["minimum"] - 5  # only a reserve against cold water
        if plan["low"] != self.memory.get("low", False):
            self.memory["low"] = plan["low"]
            self._save()
        self._goal, self._restored_at = plan["coil"], self._restored_at if off else 0
        if boiler_ready:
            self._ask(plan["boiler"], state, now)
        elif off or self.alone:
            # The boiler heats no water, its temperature is given back for the day it does again.
            self._wish = None
            self._give_back(now, coil=False)
        self._trouble("none", not boiler_ready and not coil["ready"] and plan["low"],
                      "Voda v bojleru je pod minimem a není čím ji ohřát.")
        self.published = {
            "enabled": True, "state": plan["state"], "setpoint": plan["boiler"] if boiler_ready else None,
            "text": self._text(plan, hand, off, boiler_ready) if hand or not self.alone and self.main else self._coil_text(plan, coil, boiler_ready), "until": plan["until"], "next": plan["next"], "water": water,
            "hand": hand and {"source": hand["source"], "goal": hand["goal"]}, "ready": {"boiler": boiler_ready, "coil": coil["ready"]},
            "forecast": coil["forecast"], "cheaper": plan["cheaper"], "main": self.main and not self.alone}

    def _hand(self, now, ready):
        hand = self.memory.get("hand")
        if not hand:
            return None
        water = self._water(hand["source"])
        if (now >= hand["until"] or not ready[hand["source"]]
                or water is not None and water >= hand["goal"] - (1 if hand["source"] == "boiler" else .5)):
            self.memory.pop("hand")
            self._save()
            return None
        return hand

    def _late(self, water):
        """True from the set hour until the water once gets warm that day. What is used up later is not heated again."""
        now, tank = dt_util.now(), self.settings
        if not tank["late"] or now.strftime("%H:%M") < tank["late_at"]:
            return False
        done = self.memory.get("warm") == now.date().isoformat()
        if not done and water >= tank["target"] - 1:
            self.memory["warm"], done = now.date().isoformat(), True
            self._save()
        return not done

    def _sun(self, coil, now):
        """True while the boiler should leave the water to the sun."""
        if not coil["ready"] or not coil["solar"]:
            return False
        if coil["heating"] and not self._goal and not coil["night"]:
            self._sun_until = now + SUN_SECONDS
        if now < self._sun_until:
            return True
        if not self.settings["wait_sun"] or coil["forecast"] is None or coil["forecast"] < self.settings["sun_kwh"]:
            return False
        sun = self.hass.states.get("sun.sun")
        setting = dt_util.parse_datetime(str(sun.attributes.get("next_setting"))) if sun else None
        # After the sunset the next one is tomorrow's.
        return (setting is not None and dt_util.as_local(setting).date() == dt_util.now().date()
                and dt_util.utcnow() < setting - timedelta(seconds=SUNSET_SECONDS))

    @staticmethod
    def _text(plan, hand, off, boiler_ready):
        if hand:
            return f"Ohřívám {NAMES[hand['source']]} na {hand['goal']:.0f} °C."
        if off:
            tail = " Ohřev vody je vypnutý přímo v kotli."
        else:
            tail = "" if boiler_ready else " Kotel teď ohřev vody nenabízí."
        return {"low": f"Voda je pod minimem, ohřívá ji {'spirála' if plan['cheaper'] == 'coil' else 'kotel'}.",
                "sun": "Kotel čeká na přebytek ze solárů, hlídá jen minimum.", "night": "V nízkém tarifu je levnější spirála, kotel hlídá jen minimum.",
                "late": f"Voda v nastavenou hodinu neměla běžnou teplotu, ohřívá ji {'spirála' if plan['cheaper'] == 'coil' else 'kotel'}.",
                "idle": "Mimo nastavené časy kotel hlídá jen minimum.",
                "target": f"Kotel drží vodu na {plan['boiler']:.0f} °C."}[plan["state"]] + tail

    def _coil_text(self, plan, coil, boiler_ready):
        if boiler_ready:
            reserve = f"Kotel jen hlídá, aby voda neklesla pod {plan['boiler']:.0f} °C."
            return f"{self._coil_text(plan, coil, False)} {reserve}" if coil["ready"] else reserve
        if not coil["ready"]:
            return "Pravidla teď neohřívají: bojler je na OFF nebo má vypnutou automatiku. Zvol SOLAR nebo NT."
        return {"low": "Voda je pod minimem, ohřívá ji spirála.",
                "late": "Přebytek ze solárů do nastavené hodiny nestačil, spirála dohřívá ze sítě."}.get(
                    plan["state"], {
                        "ON": f"ON: spirála ohřívá vodu na {self.settings['target']:.0f} °C, i ze sítě.",
                        "SOLAR": "SOLAR: spirála ohřívá přebytkem ze solárů, HEM k tomu hlídá nejnižší teplotu.",
                        "NT": "NT: spirála ohřívá v nízkém tarifu, HEM k tomu hlídá nejnižší teplotu.",
                        "SOLAR + NT": "SOLAR a NT: spirála ohřívá přebytkem ze solárů a v nízkém tarifu, HEM k tomu hlídá nejnižší teplotu.",
                    }.get(coil["chosen"], "Není zvolené SOLAR ani NT, HEM hlídá jen nejnižší teplotu."))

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
        """Give both sources the temperatures they had, once."""
        self._wish = None
        if self.memory.pop("hand", None):
            self._save()
        self._give_back(dt_util.utcnow().timestamp())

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
