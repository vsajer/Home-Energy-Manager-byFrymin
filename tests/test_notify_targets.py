from hem.const import notify_targets, valid_notify_targets


def test_one_or_more_phones():
    assert notify_targets("") == []
    assert notify_targets("notify.mobile_app_a,notify.mobile_app_b") == ["notify.mobile_app_a", "notify.mobile_app_b"]
    assert valid_notify_targets("notify.mobile_app_a,notify.mobile_app_b")
    assert not valid_notify_targets("notify.mobile_app_a,light.x")