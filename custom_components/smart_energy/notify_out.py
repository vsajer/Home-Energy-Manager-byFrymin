"""Deliver notices to a phone, a notify service or entity, or speak them on a media player.

What comes close together leaves as one message, so that the phone does not keep ringing.
"""

import asyncio
from re import search
from unicodedata import combining, normalize


# The same devices the panel draws, by the chosen mdi icon first and then by the name.
ICON_SIGNS = (("washing-machine", "🧺"), ("tumble-dryer", "👕"), ("dishwasher", "🍽️"), ("fridge", "🧊"),
              ("kettle", "🫖"), ("toaster", "🍞"), ("stove", "🍳"), ("pot", "🍳"), ("microwave", "🍲"), ("coffee", "☕"),
              ("air-humidifier", "💧"), ("air-conditioner", "❄️"), ("snowflake", "❄️"), ("fan", "🌀"), ("pump", "💧"),
              ("pool", "🏊"), ("water-boiler", "♨️"), ("radiator", "🔥"), ("fire", "🔥"), ("car", "🚗"),
              ("ev-station", "🚗"), ("battery", "🔋"), ("lightbulb", "💡"), ("lamp", "💡"), ("television", "📺"),
              ("satellite", "📡"), ("desktop", "💻"), ("laptop", "💻"), ("printer", "🖨️"))
NAME_SIGNS = ((r"prack|washer", "🧺"), (r"susic|dryer", "👕"), (r"myck|dishwash", "🍽️"), (r"lednic|mrazak|fridge", "🧊"),
              (r"konvic|kettle", "🫖"), (r"topink|toaster", "🍞"), (r"troub|sporak|oven|stove", "🍳"),
              (r"kavovar|coffee", "☕"), (r"odvlh|dehumid", "💧"), (r"klim", "❄️"), (r"ventil|\bfan\b", "🌀"),
              (r"bazen|pool", "🏊"), (r"cerpadl|pump", "💧"), (r"bojler|boiler", "♨️"), (r"topen|heater", "🔥"),
              (r"svetl|lamp|light", "💡"), (r"televiz|\btv\b", "📺"), (r"satelit|satellite", "📡"))


def sign(name, icon=None):
    """The picture for an appliance, a plug when nothing more fitting is known."""
    chosen = (icon or "").removeprefix("mdi:")
    for start, found in ICON_SIGNS:
        if chosen.startswith(start):
            return found
    hint = "".join(char for char in normalize("NFD", name) if not combining(char)).lower()
    return next((found for pattern, found in NAME_SIGNS if search(pattern, hint)), "🔌")


def length(seconds):
    """A duration as people say it."""
    minutes = round(seconds / 60)
    return f"{minutes // 60} h {minutes % 60} min" if minutes >= 60 else f"{minutes} min"


def amount(value):
    """Energy in kWh with a decimal comma."""
    return f"{value:.1f}".replace(".", ",") if value >= 1 else f"{value:.2f}".replace(".", ",")


def _voice(hass):
    """The text-to-speech entity used for speakers, a Czech one first."""
    voices = sorted(hass.states.async_entity_ids("tts"))
    return next((item for item in voices if "cs" in item.split(".")[1].split("_")), voices[0] if voices else None)


OUTBOX = "smart_energy_outbox"


def _joined(target, batch):
    """One title, text and data out of the notices that waited for the same output."""
    if len(batch) == 1:
        return batch[0]
    if target.startswith(("media_player.", "assist_satellite.")):
        spoken = [message if message.endswith((".", "!", "?")) else message + "." for _, message, _ in batch]
        return batch[0][0], " ".join(spoken), None
    data = {"url": "/smart-energy", "clickAction": "/smart-energy"}
    buttons = [extra["actions"] for *_, extra in batch if extra and "actions" in extra]
    # Buttons of two notices would not tell which one they answer.
    if len(buttons) == 1:
        data["actions"] = buttons[0]
    lines = [f"{title}: " + message.replace("\n", " · ") for title, message, _ in batch]
    return f"HEM · {len(batch)} upozornění", "\n".join(lines), data


class Outbox:
    """Hold notices for a while and send each output one message with all of them."""

    def __init__(self, hass, wait, spawn, failed):
        self.hass, self.wait, self.spawn, self.failed = hass, wait, spawn, failed
        self.waiting = {}
        self.voice = None  # who can say a notice in other words

    def rewording(self):
        return self.voice is not None and self.voice.rewording()

    async def _reworded(self, title, message, data):
        # Only the sentence; the figures below it stay as they are.
        head, separator, tail = message.partition("\n")
        try:
            head = await self.voice.reword(head, title)
        except Exception:  # the notice matters more than its wording
            pass
        return title, head + separator + tail, data

    def add(self, target, title, message, data):
        batch = self.waiting.get(target)
        if batch is None:
            batch = self.waiting[target] = {}
            self.spawn(self._later(target, batch))
        # The newer word on the same thing replaces the older one, as a tag does on a phone.
        key = (data or {}).get("tag") or (title, message.partition("\n")[0])
        batch.pop(key, None)
        batch[key] = (title, message, data)

    async def _later(self, target, batch):
        await asyncio.sleep(self.wait())
        # Not when these went out earlier and a new batch is waiting by now.
        if self.waiting.get(target) is batch:
            await self._send(target)

    async def _send(self, target, reword=True):
        batch = list(self.waiting.pop(target, {}).values())
        if not batch:
            return
        try:
            if reword and self.rewording():
                batch = await asyncio.gather(*(self._reworded(*notice) for notice in batch))
            async with asyncio.timeout(8):
                await _deliver(self.hass, target, *_joined(target, batch))
        except Exception:  # whatever the other integration raises, the next notices still go
            self.failed()

    async def flush(self):
        """Send what waits right away, before a restart."""
        for target in list(self.waiting):
            await self._send(target, reword=False)


async def send_notice(hass, target, title, message, data=None, now=False):
    """Queue a notice, or send an urgent one now. Return False when the target cannot be reached."""
    box = (getattr(hass, "data", None) or {}).get(OUTBOX)
    # Rewording takes a moment, so such a notice leaves from the box even without waiting: the sender goes on.
    if not now and isinstance(box, Outbox) and (box.wait() or box.rewording()):
        box.add(target, title, message, data)
        return True
    return await _deliver(hass, target, title, message, data)


async def _deliver(hass, target, title, message, data):
    domain, _, name = target.partition(".")
    if domain == "assist_satellite":
        # A voice satellite, such as a tablet with Kiosk Satellite, speaks with its own voice.
        if hass.states.get(target) is None:
            return False
        await hass.services.async_call("assist_satellite", "announce", {"entity_id": target, "message": message})
    elif domain == "media_player":
        voice = _voice(hass)
        if voice is None or hass.states.get(target) is None:
            return False
        await hass.services.async_call("tts", "speak", {
            "entity_id": voice, "media_player_entity_id": target, "message": message})
    elif hass.services.has_service("notify", name):
        payload = {"title": title, "message": message}
        # Only the companion app understands links and buttons.
        if data and name.startswith("mobile_app_"):
            payload["data"] = data
        await hass.services.async_call("notify", name, payload)
    elif hass.states.get(target) is not None:
        await hass.services.async_call("notify", "send_message", {"entity_id": target, "message": message})
    else:
        return False
    return True
