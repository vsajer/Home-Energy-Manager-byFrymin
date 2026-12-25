import asyncio
from types import SimpleNamespace

from hem.notify_out import send_notice


def fake(services=(), states=()):
    calls = []

    async def call(domain, service, data):
        calls.append((domain, service, data))

    hass = SimpleNamespace(
        states=SimpleNamespace(get={item: item for item in states}.get,
                               async_entity_ids=lambda domain: [s for s in states if s.startswith(domain + ".")]),
        services=SimpleNamespace(async_call=call, has_service=lambda domain, name: name in services))
    return hass, calls


def send(hass, target, data=None):
    return asyncio.run(send_notice(hass, target, "T", "M", data))


def test_phone_keeps_its_buttons_and_other_services_get_plain_text():
    hass, calls = fake(services={"mobile_app_a", "alexa_media"})
    assert send(hass, "notify.mobile_app_a", {"url": "/x"}) and send(hass, "notify.alexa_media", {"url": "/x"})
    assert calls[0][2] == {"title": "T", "message": "M", "data": {"url": "/x"}}
    assert calls[1][2] == {"title": "T", "message": "M"}


def test_speaker_speaks_with_the_czech_voice():
    hass, calls = fake(states=["tts.cloud", "tts.google_cs_cz", "media_player.kuchyn"])
    assert send(hass, "media_player.kuchyn")
    assert calls == [("tts", "speak", {"entity_id": "tts.google_cs_cz", "media_player_entity_id": "media_player.kuchyn",
                                      "message": "M"})]


def test_notify_entity_and_missing_targets():
    hass, calls = fake(states=["notify.echo_speak", "media_player.tv"])
    assert send(hass, "notify.echo_speak")
    assert calls == [("notify", "send_message", {"entity_id": "notify.echo_speak", "message": "M"})]
    assert not send(hass, "media_player.tv")
    assert not send(hass, "notify.gone")
