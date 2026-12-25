from hem.device_rules import fixed_decision


def test_nothing_chosen_leaves_the_boiler_alone():
    assert fixed_decision(None, None, None, True) is None


def test_solar_and_night():
    solar = fixed_decision(None, True, False, True)
    assert (solar.run, solar.solar, solar.grid) == (True, True, False)
    assert not fixed_decision(None, False, True, False).run
    assert not fixed_decision(None, False, True, None).run
    assert fixed_decision(None, False, True, True).grid
    assert fixed_decision(None, True, True, False).run
    assert not fixed_decision(None, False, False, True).run


def test_on_and_off_win():
    assert fixed_decision("on", False, False, False).grid
    assert not fixed_decision("off", True, True, True).run
