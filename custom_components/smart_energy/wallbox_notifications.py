"""Send wallbox updates and accept expiring profile choices from HA Companion."""

from secrets import token_urlsafe
from time import monotonic

from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .const import SPEAKERS, notify_targets
from .notify_out import amount, length, send_notice


PROFILES = {"solar": "Povolit SOLAR", "night": "Povolit NT"}
ACTION_LIFETIME = 600
CONFIRMATIONS = {"solar": "SOLAR povolen.", "night": "NT povolen."}


def _clock():
    return dt_util.as_local(dt_util.utcnow()).strftime("%H:%M")


class WallboxNotifications:
    def __init__(self, controller):
        self.controller = controller
        self.hass = controller.hass
        self._previous = {}
        self._actions = {}
        self._last_notice = {}
        self._started = {}  # what is running now: when it began and the car's energy counter then

    def _energy(self):
        statistics = self.controller.statistics
        return statistics.total_kwh("ev") if statistics else None

    def _car(self):
        soc = self.controller._last_wallbox_readings.get("ev_soc")
        return [] if soc is None else [f"auto {round(soc)} %, cíl {round(self.controller.target_soc())} %"]

    def _finished(self, key, verb):
        """How long it took and what the car took, when HEM saw it start."""
        started = self._started.pop(key, None)
        if started is None:
            return []
        since, energy = started
        parts = [f"{verb} {length(monotonic() - since)}"]
        now = self._energy()
        if None not in (energy, now) and now - energy >= 0.05:
            parts.append(f"nabito {amount(now - energy)} kWh")
        return parts

    async def update(self, *, connected, charging, preparing, protection, mode):
        config = self.controller.config
        states = {"connected": connected, "session": charging, "preheat": preparing, "protection": protection}
        previous = self._previous.copy()
        self._previous.update((key, value) for key, value in states.items() if value is not None)
        if connected is not True:
            self._actions.clear()
        for key in ("session", "preheat"):
            if previous.get(key) is False and states[key] is True:
                self._started[key] = (monotonic(), self._energy())
        if not config["ev_notify_service"]:
            return
        if connected is True and previous.get("connected") is False and config["ev_notify_connected"]:
            plug = self.controller._state("connected")
            choices = []
            self._actions.clear()
            if config["ev_notify_actions"] and self.controller.active and not self.controller.departure and plug:
                token = token_urlsafe(18)
                now = monotonic()
                for profile, label in PROFILES.items():
                    action = f"HEM_{token}_{profile}"
                    self._actions[action] = (profile, now + ACTION_LIFETIME, (plug.entity_id, plug.last_changed), config["ev_notify_service"])
                    choices.append({"action": action, "title": label, "authenticationRequired": True})
            selected = {"solar": "SOLAR", "night": "NT", "departure": "Předehřev", "waiting": "Čeká", "manual": "ON"}
            await self._send(f"Auto připojeno. Režim: {selected.get(mode, 'Čeká')}.", self._car(), choices=choices, now=True)
        for key, started, ended, verb in (
            ("session", "Nabíjení auta začalo.", "Nabíjení auta skončilo.", "trvalo"),
            ("preheat", "Příprava vozidla začala.", "Příprava vozidla skončila.", "trvala"),
        ):
            value = states[key]
            if previous.get(key) is None or value is None or value == previous[key]:
                continue
            details = [] if value else self._finished(key, verb)
            if not config[f"ev_notify_{key}"]:
                continue
            if key == "session":
                source = {True: "z FVE", False: "ze sítě"}.get(self.controller.source_solar())
                if value and source:
                    details.append(source)
                details += self._car()
            await self._send(started if value else ended, details)
        if protection and protection != previous.get("protection") and config["ev_notify_protection"]:
            now = monotonic()
            if now - self._last_notice.get(protection, float("-inf")) >= 60:
                self._last_notice[protection] = now
                await self._send(protection, warning=True, now=True)

    async def handle_action(self, event):
        action = event.data.get("action")
        pending = self._actions.get(action) if isinstance(action, str) else None
        if pending is None or not self.controller.config["ev_notify_actions"]:
            return
        profile, expires, plug_changed, service = pending
        if service != self.controller.config["ev_notify_service"]:
            return
        if monotonic() >= expires:
            self._actions.clear()
            return
        user_id = event.context.user_id
        user = await self.hass.auth.async_get_user(user_id) if user_id else None
        if not user or not user.is_active or not user.is_admin or self._actions.get(action) != pending:
            return
        self._actions.clear()
        try:
            await self.controller.run_manual(f"charge_profile_{profile}", None, event.context, notification_plug=plug_changed)
        except ValueError as err:
            await self._send(str(err), now=True)
        else:
            await self._send(CONFIRMATIONS[profile], now=True)

    async def _send(self, message, details=(), *, choices=(), warning=False, now=False):
        # An answer somebody waits for, and a warning, do not queue behind the other notices.
        figures = " · ".join([_clock(), *details])
        for output in notify_targets(self.controller.config["ev_notify_service"]):
            # A speaker reads the sentence only; figures belong on a screen.
            text = message if output.startswith(SPEAKERS) else f"{message}\n{figures}"
            await self._send_to(output, text, choices, warning, now)

    async def _send_to(self, target, message, choices, warning, now):
        data = {"url": "/smart-energy", "clickAction": "/smart-energy"}
        if choices:
            data["actions"] = choices
            data["tag"] = "hem-wallbox-plug"
        try:
            await send_notice(self.hass, target, f"{'⚠️' if warning else '🚗'} HEM · Wallbox", message, data, now=now)
        except HomeAssistantError:
            self.controller.audit.record("automatic", "wallbox_notification", error="Oznámení se nepodařilo odeslat.")
