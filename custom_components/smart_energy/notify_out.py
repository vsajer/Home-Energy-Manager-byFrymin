"""Deliver one notice to a phone, a notify service or entity, or speak it on a media player."""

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


async def send_notice(hass, target, title, message, data=None):
    """Return False when the target cannot be reached now."""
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
