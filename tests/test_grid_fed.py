from hem.policy import appliances_off_inverter


def test_appliances_on_the_grid_are_left_alone_by_an_inverter_fault():
    assert appliances_off_inverter(False, True, False, 0, 5700)
    assert appliances_off_inverter(False, True, False, None, 5700)


def test_an_unsure_or_loaded_inverter_is_protected_as_before():
    assert not appliances_off_inverter(True, True, False, 0, 5700)
    assert not appliances_off_inverter(None, True, False, 0, 5700)
    assert not appliances_off_inverter(False, False, False, 0, 5700)
    assert not appliances_off_inverter(False, True, True, 300, 5700)
    assert not appliances_off_inverter(False, True, False, 6000, 5700)
