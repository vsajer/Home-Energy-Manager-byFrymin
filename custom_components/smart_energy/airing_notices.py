"""Tell the phone when a zone is worth airing and when it has been aired; a speaker says it to whoever is there."""

from homeassistant.core import callback
from homeassistant.util import dt as dt_util

from .const import notify_targets
from .notify_out import send_notice

QUIET_FROM, QUIET_TO = 22, 7
DAILY, APART, LATER = 3, 3 * 3600, 3600
LATER_ACTION, STOP_ACTION = "HEM_AIR_LATER_", "HEM_AIR_STOP_"


def quiet(local):
    return local.hour >= QUIET_FROM or local.hour < QUIET_TO


def data(zone):
    return {"tag": "hem-air-" + zone, "url": "/smart-energy", "clickAction": "/smart-energy"}


def minutes(count):
    return f"{count} {'minuty' if 1 < count < 5 else 'minut'}"


class AiringNotices:
    def __init__(self, hass, entry, monitor):
        self.hass, self.entry, self.monitor = hass, entry, monitor
        self.told = {}  # {zone: {"day", "count", "after", "stopped"}}
        self.full = set()  # zones whose full tank has been told
        self.closing = set()  # what has already been told it may be shut, until the window is

    def due(self, zone, local):
        """Whether the zone may be told about now; counts the notice when it may."""
        now = local.timestamp()
        found = self._record(zone, local)
        if (quiet(local) or found["stopped"]
                or found["count"] >= DAILY or now < found["after"]):
            return False
        found["count"], found["after"] = found["count"] + 1, now + APART
        return True

    def _record(self, key, local):
        today = local.date().isoformat()
        found = self.told.get(key)
        if not found or found["day"] != today:
            found = self.told[key] = {"day": today, "count": 0, "after": (found or {}).get("after", 0), "stopped": False}
        return found

    @callback
    def look(self, rooms):
        self._tanks(rooms)
        zones = {zone["id"]: zone for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        local = dt_util.as_local(dt_util.utcnow())
        spoken = {}  # {speakers: sentences}; rooms due together are said in one go
        for room in rooms:
            if (zone := zones.get(room["id"])) is None:
                continue
            air = room.get("air") or {}
            kind, key = air.get("kind"), room["id"]
            targets = self.targets(key)
            speakers = tuple(target for target in targets if target.startswith("media_player."))
            screens = [target for target in targets if target not in speakers]
            # A speaker talks only by day, and only when somebody is there to hear it.
            heard = speakers and not quiet(local) and self._heard(zone.get("air_presence"))
            if kind == "close":
                if screens and not quiet(local) and key not in self.closing:
                    self.closing.add(key)
                    self._task(self._tell("💧 Vyvětráno", f"{room['name']}: zavři okno.", data(key), key, screens))
                if heard and "voice:" + key not in self.closing:
                    self.closing.add("voice:" + key)
                    spoken.setdefault(speakers, []).append(f"{room['name']}: je vyvětráno, zavři okno.")
                continue
            if kind != "airing":
                self.closing -= {key, "voice:" + key}
            if kind != "vent" or (room.get("humidity") or 0) < 65:
                continue
            if screens and self.due(key, local):
                self._task(self._send(room, screens))
            if heard and self.due("voice:" + key, local):
                spoken.setdefault(speakers, []).append(
                    f"{room['name']}: teď je dobré vyvětrat, otevři okno dokořán na {minutes(air['minutes'])}.")
        for speakers, sentences in spoken.items():
            self._task(self._tell("💧 Větrání", " ".join(sentences), None, None, speakers))

    def _heard(self, presence):
        """Without a sensor of who is there, the speaker is taken to have a listener."""
        if not presence:
            return True
        state = self.hass.states.get(presence)
        return state is not None and state.state == "on"

    def _task(self, job):
        self.entry.async_create_background_task(self.hass, job, "HEM airing notice")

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

    async def _tell(self, title, text, data, zone, targets=None):
        for target in self.targets(zone) if targets is None else targets:
            await send_notice(self.hass, target, title, text, data)

    async def _send(self, room, targets):
        text = f"{room['name']}: vlhkost {room['humidity']:.0f} %. {room['air']['text']}, okno dokořán."
        buttons = [{"action": LATER_ACTION + room["id"], "title": "Připomenout za 1 h"},
                   {"action": STOP_ACTION + room["id"], "title": "Dnes už ne"}]
        await self._tell("💧 Vyvětrej", text, {**data(room["id"]), "actions": buttons}, room["id"], targets)

    @callback
    def handle_action(self, event):
        action = str(event.data.get("action", ""))
        for prefix in (LATER_ACTION, STOP_ACTION):
            zone = action.removeprefix(prefix) if action.startswith(prefix) else None
            if zone not in self.told:
                continue
            # The answer on the phone holds for what the speaker would say too.
            local = dt_util.as_local(dt_util.utcnow())
            for found in (self._record(zone, local), self._record("voice:" + zone, local)):
                if prefix == STOP_ACTION:
                    found["stopped"] = True
                else:
                    found["after"] = dt_util.utcnow().timestamp() + LATER
                    found["count"] = max(0, found["count"] - 1)
