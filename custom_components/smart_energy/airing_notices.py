"""Tell the phone when a zone is worth airing and when it has been aired; it may also be said aloud.

The voice is the careful one: only by day, to somebody who is there and not over what they are watching,
all rooms in one sentence, a few times a day, and not again once it has been ignored."""

from homeassistant.core import callback
from homeassistant.util import dt as dt_util

from .const import notify_targets
from .notify_out import send_notice

QUIET_FROM, QUIET_TO = 22, 7
DAILY, APART, LATER = 3, 3 * 3600, 3600
LATER_ACTION, STOP_ACTION = "HEM_AIR_LATER_", "HEM_AIR_STOP_"
VOICE_FROM, VOICE_TO = 8, 21
VOICE_DAILY, VOICE_APART, VOICE_IGNORED = 3, 2 * 3600, 2


def quiet(local):
    return local.hour >= QUIET_FROM or local.hour < QUIET_TO


def data(zone):
    return {"tag": "hem-air-" + zone, "url": "/smart-energy", "clickAction": "/smart-energy"}


def minutes(count):
    return f"{count} {'minuty' if 1 < count < 5 else 'minut'}"


def together(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " a " + names[-1]


class AiringNotices:
    def __init__(self, hass, entry, monitor):
        self.hass, self.entry, self.monitor = hass, entry, monitor
        self.told = {}  # {zone: {"day", "count", "after", "stopped"}}
        self.full = set()  # zones whose full tank has been told
        self.closing, self.said = set(), set()  # zones told on the screen and aloud to shut, until they are
        self.voice = {"day": None, "count": 0, "after": 0, "ignored": 0}
        self.asked = set()  # zones the last spoken wish was about and whose window has not opened since
        self.later = {}  # {zone: time} put off on the phone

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
        zones = {zone["id"] for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        local = dt_util.as_local(dt_util.utcnow())
        wanted, shut, speakers = [], [], set()
        for room in rooms:
            if room["id"] not in zones:
                continue
            air = room.get("air") or {}
            kind, key = air.get("kind"), room["id"]
            targets = self.targets(key)
            speakers.update(target for target in targets if target.startswith("media_player."))
            screens = [target for target in targets if not target.startswith("media_player.")]
            if kind in ("airing", "close"):
                if key in self.asked:  # the wish was heard
                    self.asked.discard(key)
                    self.voice["ignored"] = 0
            else:
                self.closing.discard(key)
                self.said.discard(key)
            if kind == "close":
                if screens and not quiet(local) and key not in self.closing:
                    self.closing.add(key)
                    self._task(self._tell("💧 Vyvětráno", f"{room['name']}: zavři okno.", data(key), key, screens))
                if key not in self.said:
                    shut.append(room)
            elif kind == "vent" and (room.get("humidity") or 0) >= 65:
                if screens and self.due(key, local):
                    self._task(self._send(room, screens))
                if not (self._record(key, local)["stopped"] or local.timestamp() < self.later.get(key, 0)):
                    wanted.append(room)
        self._speak(local, wanted, shut, speakers)

    def _speak(self, local, wanted, shut, speakers):
        settings = self.monitor.settings
        chosen = notify_targets(settings.get("voice_to")) or sorted(speakers)
        if not chosen or not (wanted or shut) or not VOICE_FROM <= local.hour < VOICE_TO:
            return
        presence = settings.get("voice_presence")
        if presence and not self._is(presence, ("on",)):
            return
        if shut:
            # Said over a programme too: an open window costs heat.
            self.said.update(room["id"] for room in shut)
            self._task(self._say(chosen, f"Vyvětráno: {together([room['name'] for room in shut])}. Můžeš zavřít."))
            return
        watched = settings.get("voice_quiet")
        if watched and self._is(watched, ("on", "playing")):
            return
        now, today, voice = local.timestamp(), local.date().isoformat(), self.voice
        if voice["day"] != today:
            voice.update(day=today, count=0, ignored=0)
            self.asked.clear()
        if now < voice["after"] or voice["count"] >= VOICE_DAILY:
            return
        if self.asked:  # the last wish went unheard
            voice["ignored"] += 1
            self.asked.clear()
        if voice["ignored"] >= VOICE_IGNORED:
            return
        voice.update(count=voice["count"] + 1, after=now + VOICE_APART)
        self.asked = {room["id"] for room in wanted}
        longest = max(room["air"]["minutes"] for room in wanted)
        windows = "okno" if len(wanted) == 1 else "okna"
        self._task(self._say(chosen, f"Je dobrá chvíle vyvětrat: {together([room['name'] for room in wanted])}. "
                                     f"Otevři {windows} dokořán na {minutes(longest)}."))

    def _is(self, entity, values):
        state = self.hass.states.get(entity)
        return state is not None and state.state in values

    async def _say(self, targets, text):
        for target in targets:
            name = target.removeprefix("notify.")
            if name.startswith("mobile_app_"):
                # The companion app reads it aloud on the phone or tablet.
                if self.hass.services.has_service("notify", name):
                    await self.hass.services.async_call("notify", name, {"message": "TTS", "data": {"tts_text": text}})
            else:
                await send_notice(self.hass, target, "💧 Větrání", text)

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
            found = self.told.get(zone)
            if found and prefix == STOP_ACTION:
                found["stopped"] = True
            elif found:
                found["after"] = dt_util.utcnow().timestamp() + LATER
                found["count"] -= 1
                self.later[zone] = found["after"]
