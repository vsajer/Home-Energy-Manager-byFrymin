def test_the_notice_is_tuned_from_the_appliance():
    from hem import learning
    rule = {"action": "notify", "learn": True, "hold": 20,
            "when": [{"kind": "device", "value": "on"}, {"kind": "power", "op": "lt", "value": 10}]}
    learned, low = {}, None

    def look(watts, clock):
        nonlocal low
        low = learning.observe(learned, low, [rule], True, watts, clock)

    for clock in range(0, 4000, 100):
        look(230, clock)
    assert learned["work"] == 230
    assert learning.below(learning.tuned(rule, learned)) == 11.5
    # A pause of 16 minutes that ends by itself makes the notice wait longer.
    look(2, 4100)
    look(230, 5060)
    assert learning.tuned(rule, learned)["hold"] == 24
    # One that outlasts the wait was told of and teaches nothing.
    look(2, 5100)
    look(230, 5100 + 3600)
    assert learned["pauses"] == [960]
    assert learning.tuned(rule | {"learn": False}, learned) == rule | {"learn": False}


def test_the_hot_oven_is_told_once_for_each_baking():
    from hem.sentences import SentenceMemory
    rules = [{"action": "notify", "text": "hot", "hold": 0, "after_w": 1000, "rearm": 20,
              "when": [{"kind": "device", "value": "on"}, {"kind": "power", "op": "lt", "value": 100}]}]
    memory, told = SentenceMemory(), []
    # Heating, the thermostat cycling, a long rest with the oven off, and the next baking.
    for minute, watts in enumerate([2000] * 5 + ([10] * 3 + [2000] * 3) * 3 + [0] * 25 + [2000] * 5 + [10] * 3):
        memory.evaluate(rules, {"device": "on", "power": watts}, {}, None, minute * 60)
        told += [minute] * len(memory.notices)
    assert told == [5, 53]


def test_the_past_is_a_first_lesson():
    from hem import learning
    rule = {"action": "notify", "learn": True, "hold": 20, "when": [{"kind": "power", "op": "lt", "value": 10}]}
    # Two hours of work with a quarter hour of rest in the middle, then switched off.
    powers = [(0, 200), (3600, 2), (4500, 200), (8100, 0)]
    learned = learning.replay([rule], powers, [(0, True), (8100, False)], 0, 10000)
    assert learned["work"] == 200 and learned["seen"] > 6000 and learned["pauses"] == [900]


def test_learning_never_lowers_the_watts():
    from hem import learning
    rule = {"action": "notify", "learn": True, "hold": 5, "when": [{"kind": "power", "op": "lt", "value": 5}]}
    assert learning.below(learning.tuned(rule, {"work": 16, "seen": 10 ** 5})) == 5
