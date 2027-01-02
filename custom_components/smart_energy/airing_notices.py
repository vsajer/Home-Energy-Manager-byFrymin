"""Tell the phone when a zone is worth airing and when it has been aired; it may also be said aloud.

The voice is the careful one: only by day, to somebody who is there and not over what they are watching,
all rooms in one sentence, a few times a day, and not again once it has been ignored.

Who is told is the user's rules and nothing else: the first one that fits the room, the moment and the situation
names the devices, an empty one keeps quiet, and so does HEM when none fits."""

from homeassistant.core import callback
from homeassistant.util import dt as dt_util

from .const import SPEAKERS, notify_targets
from .notify_out import send_notice

QUIET_FROM, QUIET_TO = 22, 7
DAILY, APART, LATER = 3, 3 * 3600, 3600
LATER_ACTION, STOP_ACTION = "HEM_AIR_LATER_", "HEM_AIR_STOP_"
VOICE_DAILY, VOICE_APART, VOICE_IGNORED = 3, 2 * 3600, 2


def quiet(local):
    return local.hour >= QUIET_FROM or local.hour < QUIET_TO


def fits(rule, kind, zone, local, states):
    """Whether the rule speaks about this notice of this zone now."""
    if kind not in rule["what"] or rule["zone"] and zone not in rule["zone"].split(","):
        return False
    if rule["days"] != "all" and (local.weekday() >= 5) != (rule["days"] == "weekend"):
        return False
    now, start, end = f"{local.hour:02}:{local.minute:02}", rule["from"], rule["to"]
    if start != end and not (start <= now < end if start < end else now >= start or now < end):
        return False
    if not rule["entity"]:
        return True
    state = states.get(rule["entity"])
    if rule["state"] == "is":
        return state is not None and state.state.casefold() == rule["value"].casefold()
    active = state is not None and state.state in ("on", "playing", "home")
    return active == (rule["state"] == "on")


def default_rules(settings, fallback):
    """The rules HEM starts with, from the devices chosen before there were rules: by day, to the same ones."""
    def rule(name, zone, targets):
        speakers = [target for target in targets if target.startswith(SPEAKERS)]
        return {"name": name, "zone": zone, "days": "all", "from": "08:00", "to": "21:00", "entity": "", "state": "on",
                "value": "", "what": ["air", "aired", "tank"],
                "screens": ",".join(target for target in targets if target not in speakers),
                "voices": ",".join(notify_targets(settings.get("voice_to")) or speakers)}

    own = [rule(zone.get("name") or "Zóna s vlastními zařízeními", zone["id"], notify_targets(zone["air_to"]))
           for zone in settings["control"]["zones"] if zone.get("air_notify") and zone.get("air_to")]
    return own + [rule("Základní", "", notify_targets(settings.get("notify") or fallback))]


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

    def due(self, zone, local, ruled=False):
        """Whether the zone may be told about now; counts the notice when it may."""
        now = local.timestamp()
        found = self._record(zone, local)
        if (not ruled and quiet(local) or found["stopped"]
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
        zones = {zone["id"] for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        local = dt_util.as_local(dt_util.utcnow())
        self._tanks(rooms, local)
        wanted, shut = [], []
        for room in rooms:
            if room["id"] not in zones:
                continue
            air = room.get("air") or {}
            kind, key = air.get("kind"), room["id"]
            if kind in ("airing", "close"):
                if key in self.asked:  # the wish was heard
                    self.asked.discard(key)
                    self.voice["ignored"] = 0
            else:
                self.closing.discard(key)
                self.said.discard(key)
            if kind == "close":
                screens, voices = self.route("aired", key, local)
                if screens and key not in self.closing:
                    self.closing.add(key)
                    self._task(self._tell("💧 Vyvětráno", f"{room['name']}: zavři okno.", data(key), screens))
                if voices and key not in self.said:
                    shut.append((room, voices))
            elif kind == "vent" and (room.get("humidity") or 0) >= 65:
                screens, voices = self.route("air", key, local)
                if screens and self.due(key, local, True):
                    self._task(self._send(room, screens))
                if voices and not (self._record(key, local)["stopped"] or local.timestamp() < self.later.get(key, 0)):
                    wanted.append((room, voices))
        self._speak(local, wanted, shut)

    def route(self, kind, zone, local):
        """(screens, voices) for a notice of a zone, by the first rule that fits; nobody when none does."""
        settings = self.monitor.settings
        rules = settings.get("notice_rules") or default_rules(settings, self.monitor.controller.config["ev_notify_service"])
        for rule in rules:
            if fits(rule, kind, zone, local, self.hass.states):
                return notify_targets(rule["screens"]), notify_targets(rule["voices"])
        return [], []

    def _speak(self, local, wanted, shut):
        """One sentence for all the rooms, on every device their routes name."""
        presence = self.monitor.settings.get("voice_presence")
        if not (wanted or shut) or presence and not self._is(presence, ("on",)):
            return
        rooms = [room for room, _ in shut or wanted]
        chosen = list(dict.fromkeys(target for _, voices in shut or wanted for target in voices))
        names = together([room["name"] for room in rooms])
        if shut:
            self.said.update(room["id"] for room in rooms)
            self._task(self._say(chosen, f"Vyvětráno: {names}. Můžeš zavřít."))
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
        self.asked = {room["id"] for room in rooms}
        longest = max(room["air"]["minutes"] for room in rooms)
        why = together([f"{room['name']} s vlhkostí {room['humidity']:.0f} %" for room in rooms])
        windows = "okno" if len(rooms) == 1 else "okna"
        self._task(self._say(chosen, f"Je dobrá chvíle vyvětrat: {why}. Otevři {windows} dokořán na {minutes(longest)}."))

    def _is(self, entity, values):
        state = self.hass.states.get(entity)
        return state is not None and state.state in values

    async def _say(self, targets, text):
        reword = getattr(self.monitor, "reword", None)
        for target in targets:
            name = target.removeprefix("notify.")
            if name.startswith("mobile_app_"):
                # The companion app reads it aloud on the phone or tablet.
                if self.hass.services.has_service("notify", name):
                    spoken = await reword(text, "Větrání") if reword else text
                    await self.hass.services.async_call("notify", name, {"message": "TTS", "data": {"tts_text": spoken}})
            else:
                await send_notice(self.hass, target, "💧 Větrání", text)

    def _task(self, job):
        self.entry.async_create_background_task(self.hass, job, "HEM airing notice")

    def _tanks(self, rooms, local):
        wanted = {zone["id"] for zone in self.monitor.settings["control"]["zones"] if zone["air_notify"]}
        # From the tank's sensor, or without one guessed from the power.
        full = {room["id"]: (room["name"], room["dryer"].get("full")) for room in rooms
                if (room.get("dryer") or {}).get("full") or (room.get("dryer") or {}).get("full_guess")}
        for zone in wanted & full.keys() - self.full:
            name, sure = full[zone]
            text = (f"{name}: odvlhčovač má plnou nádobku, vylij ji." if sure
                    else f"{name}: odvlhčovač má asi plnou nádobku, zkontroluj ji.")
            screens, voices = self.route("tank", zone, local)
            if screens:
                self.entry.async_create_background_task(self.hass, self._tell(
                    "💧 Plná nádobka", text,
                    {"tag": "hem-tank-" + zone, "url": "/smart-energy", "clickAction": "/smart-energy"}, screens),
                    "HEM tank notice")
            if voices:
                self.entry.async_create_background_task(self.hass, self._say(voices, text), "HEM tank notice")
        self.full = set(full)

    async def _tell(self, title, text, data, targets):
        for target in targets:
            await send_notice(self.hass, target, title, text, data)

    async def _send(self, room, targets):
        text = f"{room['name']}: vlhkost {room['humidity']:.0f} %. {room['air']['text']}, okno dokořán."
        buttons = [{"action": LATER_ACTION + room["id"], "title": "Připomenout za 1 h"},
                   {"action": STOP_ACTION + room["id"], "title": "Dnes už ne"}]
        await self._tell("💧 Vyvětrej", text, {**data(room["id"]), "actions": buttons}, targets)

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
