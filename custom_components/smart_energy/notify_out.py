"""Deliver one notice to a phone, a notify service or entity, or speak it on a media player."""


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
    if domain == "media_player":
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
