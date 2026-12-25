from hem.changes import changed


def test_only_differences_are_kept_and_automation_is_opened():
    old = {"priority": 1, "watts": 30, "automation": {"mode": "solar", "name": "A"}}
    new = {"priority": 2, "watts": 30, "automation": {"mode": "rules", "name": "A"}}
    assert changed(old, new) == {"priority": [1, 2], "mode": ["solar", "rules"]}
    assert changed(None, {"override": "on"}) == {"override": [None, "on"]}