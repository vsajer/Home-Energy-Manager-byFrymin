"""Silent entities, and notices said in other words."""

from datetime import UTC, datetime
from types import SimpleNamespace

from hem.review import sentences, sentences_question
from hem.watch import GONE_SECONDS, STALE_SECONDS, listed, relied_on, silent
from hem.wording import CAR_BATTERY, reword_question, reworded

NOW = 1_800_000_000


def state(value, kind=None, age=0):
    return SimpleNamespace(state=value, attributes={"device_class": kind}, last_reported=datetime.fromtimestamp(NOW - age, UTC))


def test_what_hem_relies_on_is_named_by_its_room_or_appliance():
    zones = [{"name": "Pokojík", "window": "binary_sensor.w", "temperature": "sensor.t", "heads": ["climate.h"],
              "quiet_with": "media_player.tv"}]
    outlets = [{"entity": "switch.washer", "enabled": True, "power_sensor": "sensor.washer_w",
                "automation": {"name": "Pračka", "sentences": [{"when": [{"entity": "binary_sensor.door"}]}]}},
               {"entity": "switch.off", "enabled": False}]
    found = relied_on(zones, outlets, [{"pv": "sensor.pv", "none": None}, {"own": "sensor.smart_energy_heating"}], lambda entity: "x " + entity)
    assert found == {"binary_sensor.w": "Pokojík – okenní čidlo", "sensor.t": "Pokojík – teploměr", "climate.h": "Pokojík – hlavice",
                     "switch.washer": "Pračka", "sensor.washer_w": "Pračka – měření",
                     "binary_sensor.door": "x binary_sensor.door", "sensor.pv": "x sensor.pv"}


def test_silence_counts_after_a_while_and_a_told_one_at_once():
    wanted = {"binary_sensor.w": "okno", "sensor.t": "teploměr", "sensor.p": "výkon", "sensor.gone": "pryč"}
    states = {"binary_sensor.w": state("unavailable"), "sensor.t": state("21", "temperature", STALE_SECONDS),
              "sensor.p": state("0", "power", STALE_SECONDS)}
    since = {}
    assert silent(wanted, states.get, NOW, since) == {"sensor.t": ("teploměr", "stuck")}
    later = silent(wanted, states.get, NOW + GONE_SECONDS, since)
    assert later["binary_sensor.w"] == ("okno", "gone") and later["sensor.gone"] == ("pryč", "gone") and "sensor.p" not in later
    assert silent(wanted, states.get, NOW, {}, {"binary_sensor.w": "okno"})["binary_sensor.w"] == ("okno", "gone")
    states["binary_sensor.w"] = state("off")
    assert "binary_sensor.w" not in silent(wanted, states.get, NOW + GONE_SECONDS, since) and "binary_sensor.w" not in since


def test_a_long_list_is_cut_and_says_each_thing_once():
    assert listed(["a", "a", "b"]) == ["a", "b"]
    assert listed(str(index) for index in range(9))[-2:] == ["5", "a dalších 3"]
    assert relied_on([{"name": "", "window": "binary_sensor.w"}], [], [], lambda entity: "Okno") == {"binary_sensor.w": "Okno"}


def test_other_words_must_keep_the_facts():
    text = "Ložnice: vlhkost 66 %. Vyvětrej 3 min, okno dokořán."
    said = "V ložnici je 66 % vlhkosti, otevři okno dokořán na 3 minuty."
    assert reworded(text, f"„{said}“", ["Ložnice"]) == said
    assert reworded(text, "V ložnici je 60 % vlhkosti, vyvětrej 3 minuty.", ["Ložnice"]) is None  # another number
    assert reworded(text, "Je tam 66 % vlhkosti, vyvětrej 3 minuty.", ["Ložnice"]) is None  # the room is gone
    assert reworded(text, "Někde je 66 % vlhkosti, vyvětrej 3 minuty v ložnici.", ["Ložnice"]) is None
    assert reworded(text, "", ["Ložnice"]) is None and reworded("A", "b" * 300) is None
    assert "Pračka" in reword_question("Dopráno.", "🧺 Pračka", "funny", ["Hotovo!"])


def test_the_battery_of_the_car_is_never_said():
    kept = ["Baterie domu je na 80 %, zapoj auto.", "Soláry dávají 3 kW, teď nabíjej auto.", "Auto je připojené a nenabíjí se."]
    dropped = ["Auto má 46 %.", "Baterie auta je na 46 %.", "Elektromobil je nabitý na 80 %.", "Dojezd vozu je 200 km."]
    assert not any(CAR_BATTERY.search(line) for line in kept) and all(CAR_BATTERY.search(line) for line in dropped)
    assert sentences("\n".join([*dropped, "V některých místnostech vyvětrej.", *kept])) == kept
    question = sentences_question({}, {}, "butler", ["Doma je klid."])
    assert "komorník" in question and "Doma je klid." in question and "elektromobilu" in question
