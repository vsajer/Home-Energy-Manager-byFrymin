import asyncio
from types import SimpleNamespace

from hem.notify_out import OUTBOX, Outbox, send_notice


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


def queued(wait=60):
    hass, calls = fake(services={"mobile_app_a"}, states=["tts.google_cs_cz", "media_player.kuchyn"])
    jobs, failures = [], []
    box = Outbox(hass, lambda: wait, jobs.append, lambda: failures.append(True))
    hass.data = {OUTBOX: box}
    return hass, calls, box, jobs, failures


def test_notices_that_come_together_leave_as_one():
    hass, calls, box, jobs, failures = queued()

    async def run():
        await send_notice(hass, "notify.mobile_app_a", "🧺 Pračka", "Doprala.\n12:05", {"tag": "a"})
        await send_notice(hass, "notify.mobile_app_a", "💧 Větrání", "Vyvětrej.", {"tag": "b", "actions": [1]})
        await send_notice(hass, "notify.mobile_app_a", "💧 Větrání", "Vyvětráno.", {"tag": "b"})
        await send_notice(hass, "media_player.kuchyn", "x", "Doprala")
        await send_notice(hass, "media_player.kuchyn", "x", "Otevři okno.")
        assert not calls and len(jobs) == 2
        await box.flush()

    asyncio.run(run())
    assert calls[0][2]["title"] == "HEM · 2 upozornění"
    assert calls[0][2]["message"] == "🧺 Pračka: Doprala. · 12:05\n💧 Větrání: Vyvětráno."
    assert "actions" not in calls[0][2]["data"] and calls[1][2]["message"] == "Doprala. Otevři okno."
    assert len(calls) == 2 and not failures and not box.waiting
    for job in jobs:
        job.close()


def test_urgent_notice_and_no_waiting_go_at_once():
    hass, calls, box, jobs, _ = queued()
    assert asyncio.run(send_notice(hass, "notify.mobile_app_a", "T", "M", now=True))
    assert len(calls) == 1 and not jobs
    hass, calls, box, jobs, _ = queued(wait=0)
    assert asyncio.run(send_notice(hass, "notify.mobile_app_a", "T", "M")) and len(calls) == 1 and not jobs


def test_the_wait_is_over_and_the_only_notice_stays_as_it_was():
    hass, calls, box, jobs, _ = queued(wait=0.01)

    async def run():
        await send_notice(hass, "notify.mobile_app_a", "T", "M", {"tag": "a"})
        await jobs[0]

    asyncio.run(run())
    assert calls == [("notify", "mobile_app_a", {"title": "T", "message": "M", "data": {"tag": "a"}})]


def test_a_notice_is_said_in_other_words_by_the_box_and_its_figures_stay():
    class Voice:
        def rewording(self):
            return True

        async def reword(self, text, about):
            return f"{about}: {text.upper()}"

    hass, calls, box, jobs, _ = queued(0)
    box.voice = Voice()

    async def run():
        assert await send_notice(hass, "notify.mobile_app_a", "Pračka", "dopráno\n12:00") and not calls  # the sender does not wait
        for job in jobs:
            await job
        box.voice = None
        await send_notice(hass, "notify.mobile_app_a", "Pračka", "znovu", now=True)

    asyncio.run(run())
    assert [data["message"] for _, _, data in calls] == ["Pračka: DOPRÁNO\n12:00", "znovu"]
