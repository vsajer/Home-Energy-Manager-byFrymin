"""Send wallbox updates and accept expiring profile choices from HA Companion."""

from secrets import token_urlsafe
from time import monotonic

from homeassistant.exceptions import HomeAssistantError

from .const import notify_targets


PROFILES = {"manual": "Manuál", "solar": "Povolit SOLAR", "night": "Povolit NT"}
ACTION_LIFETIME = 600
CONFIRMATIONS = {"manual": "Manuál nastaven.", "solar": "SOLAR povolen.", "night": "NT povolen."}


class WallboxNotifications:
    def __init__(self, controller):
        self.controller = controller
        self.hass = controller.hass
        self._previous = {}
        self._actions = {}
        self._last_notice = {}

    async def update(self, *, connected, charging, preparing, protection, mode):
        config = self.controller.config
        states = {"connected": connected, "session": charging, "preheat": preparing, "protection": protection}
        previous = self._previous.copy()
        self._previous.update((key, value) for key, value in states.items() if value is not None)
        if connected is not True:
            self._actions.clear()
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
            selected = {"solar": "SOLAR", "night": "NT", "departure": "Předehřev", "waiting": "Čeká", "manual": "Manuál"}
            await self._send(f"Auto připojeno. Režim: {selected.get(mode, 'Čeká')}.", choices=choices)
        for key, started, ended in (
            ("session", "Nabíjení auta začalo.", "Nabíjení auta skončilo."),
            ("preheat", "Příprava vozidla začala.", "Příprava vozidla skončila."),
        ):
            value = states[key]
            if config[f"ev_notify_{key}"] and previous.get(key) is not None and value is not None and value != previous[key]:
                await self._send(started if value else ended)
        if protection and protection != previous.get("protection") and config["ev_notify_protection"]:
            now = monotonic()
            if now - self._last_notice.get(protection, float("-inf")) >= 60:
                self._last_notice[protection] = now
                await self._send(protection)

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
            await self._send(str(err))
        else:
            await self._send(CONFIRMATIONS[profile])

    async def _send(self, message, *, choices=()):
        for phone in notify_targets(self.controller.config["ev_notify_service"]):
            await self._send_to(phone.partition(".")[2], message, choices)

    async def _send_to(self, service, message, choices):
        if not service.startswith("mobile_app_") or not self.hass.services.has_service("notify", service):
            return
        data = {"url": "/smart-energy", "clickAction": "/smart-energy"}
        if choices:
            data["actions"] = choices
            data["tag"] = "hem-wallbox-plug"
        try:
            await self.hass.services.async_call("notify", service, {"title": "HEM · Wallbox", "message": message, "data": data})
        except HomeAssistantError:
            self.controller.audit.record("automatic", "wallbox_notification", error="Mobilní notifikaci se nepodařilo odeslat.")
