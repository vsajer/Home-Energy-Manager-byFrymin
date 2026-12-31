"""Tell the phone when a zone is worth airing; quiet at night, a few times a day at most."""

from homeassistant.core import callback
from homeassistant.util import dt as dt_util

from .const import notify_targets
from .notify_out import send_notice

QUIET_FROM, QUIET_TO = 22, 7
DAILY, APART, LATER = 3, 3 * 3600, 3600
LATER_ACTION, STOP_ACTION = "HEM_AIR_LATER_", "HEM_AIR_STOP_"


class AiringNotices:
    def __init__(self, hass, entry, monitor):
        self.hass, self.entry, self.monitor = hass, entry, monitor
        self.told = {}  # {zone: {"day", "count", "after", "stopped"}}
        self.full = set()  # zones whose full tank has been told

    def due(self, zone, local):
        """Whether the zone may be told about now; counts the notice when it may."""
        now, today = local.timestamp(), local.date().isoformat()
        found = self.told.get(zone)
        if not found or found["day"] != today:
            found = self.told[zone] = {"day": today, "count": 0, "after": (found or {}).get("after", 0), "stopped": False}
        if (local.hour >= QUIET_FROM or local.hour < QUIET_TO or found["stopped"]
                or found["count"] >= DAILY or now < found["after"]):
            return False
        found["count"], found["after"] = found["count"] + 1, now + APART
        return True

    @callback
    def look(self, rooms):
        self._tanks(rooms)
        wanted = {zone["id"] for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        local = dt_util.as_local(dt_util.utcnow())
        for room in rooms:
            if (room["id"] not in wanted or (room.get("air") or {}).get("kind") != "vent"
                    or (room.get("humidity") or 0) < 65 or not self.due(room["id"], local)):
                continue
            self.entry.async_create_background_task(self.hass, self._send(room), "HEM airing notice")

    def _tanks(self, rooms):
        wanted = {zone["id"] for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        full = {room["id"]: room["name"] for room in rooms if (room.get("dryer") or {}).get("full")}
        for zone in wanted & full.keys() - self.full:
            self.entry.async_create_background_task(self.hass, self._tell(
                "💧 Plná nádobka", f"{full[zone]}: odvlhčovač má plnou nádobku, vylij ji.",
                {"tag": "hem-tank-" + zone, "url": "/smart-energy", "clickAction": "/smart-energy"}, zone), "HEM tank notice")
        self.full = set(full)

    def targets(self, zone):
        """The zone's own devices, else those of the heating, else those of the car."""
        settings = self.monitor.settings
        own = next((found.get("air_to") for found in settings["control"]["zones"] if found["id"] == zone), "")
        return notify_targets(own or settings["notify"] or self.monitor.controller.config["ev_notify_service"])

    async def _tell(self, title, text, data, zone):
        for target in self.targets(zone):
            await send_notice(self.hass, target, title, text, data)

    async def _send(self, room):
        text = f"{room['name']}: vlhkost {room['humidity']:.0f} %. {room['air']['text']}, okno dokořán."
        data = {"tag": "hem-air-" + room["id"], "url": "/smart-energy", "clickAction": "/smart-energy", "actions": [
            {"action": LATER_ACTION + room["id"], "title": "Připomenout za 1 h"},
            {"action": STOP_ACTION + room["id"], "title": "Dnes už ne"}]}
        await self._tell("💧 Vyvětrej", text, data, room["id"])

    @callback
    def handle_action(self, event):
        action = str(event.data.get("action", ""))
        for prefix in (LATER_ACTION, STOP_ACTION):
            found = self.told.get(action.removeprefix(prefix)) if action.startswith(prefix) else None
            if found and prefix == STOP_ACTION:
                found["stopped"] = True
            elif found:
                found["after"] = dt_util.utcnow().timestamp() + LATER
                found["count"] -= 1
