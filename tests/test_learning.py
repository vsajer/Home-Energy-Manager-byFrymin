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
