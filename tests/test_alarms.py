from hem.alarms import alarm_status, code_and_text, code_name

LEVELS = ("normal", "warning", "fault")


def settings(**status):
    values = {f"alarm_{kind}_{level}": "" for kind in ("code", "status") for level in LEVELS}
    values.update({f"alarm_status_{level}": entry for level, entry in status.items()})
    values["alarm_code_normal"] = "0"
    return values


def only_status(value, config):
    return alarm_status(False, None, False, None, True, value, (), config)


def test_status_without_configured_values_is_ignored():
    assert only_status("Island", settings()) == "unconfigured"
    assert alarm_status(False, None, True, "0", True, "Island", (), settings()) == "normal"


def test_status_is_classified_ignoring_case_and_spacing():
    config = settings(normal="On Grid; Island", warning="Waiting", fault="Fault")
    assert only_status("  island ", config) == "normal"
    assert only_status("waiting", config) == "warning"
    assert only_status("FAULT", config) == "fault"


def test_unlisted_or_missing_status_is_unknown():
    config = settings(normal="Island")
    assert only_status("Standby", config) == "unknown"
    assert only_status(None, config) == "unknown"


def test_status_fault_wins_over_normal_code():
    config = settings(normal="Island", fault="Fault")
    assert alarm_status(False, None, True, "0", True, "Fault", (), config) == "fault"


def test_warning_entity_warns_for_anything_but_nothing():
    for idle in (None, "", "0", "none", "unavailable"):
        assert alarm_status(False, None, True, "0", False, None, (idle,), settings()) == "normal"
    assert alarm_status(False, None, True, "0", False, None, (None, "Fan slow"), settings()) == "warning"
    assert alarm_status(True, True, True, "0", False, None, ("Fan slow",), settings()) == "fault"

def test_zero_is_fine_and_a_comparison_catches_the_rest():
    config = {"alarm_code_normal": "0", "alarm_warn_normal": "0", "alarm_warn_warning": ">0", "alarm_code_fault": ">0",
              "alarm_status_normal": "", "alarm_status_warning": "", "alarm_status_fault": ""}
    config["alarm_code_warning"] = "302"

    def rate(code, warn):
        return alarm_status(False, None, True, code, False, None, (warn,), config, True, warn)

    assert rate("0", "0") == "normal"
    assert rate("0", "") == "normal"
    assert rate("0", "12") == "warning"
    assert rate("302", "0") == "warning"  # an exact value beats the comparison
    assert rate("401", "0") == "fault"


def test_own_text_for_a_code():
    assert code_name("302 = Low battery; 401=Fan", "302") == "Low battery"
    assert code_name("", "302") is None


def test_code_is_not_repeated_in_front_of_its_text():
    assert code_and_text("103", "103 - No grid") == ["103 - No grid"]
    assert code_and_text("0", "0") == ["0"]
    assert code_and_text("10", "103 - No grid") == ["10", "103 - No grid"]
    assert code_and_text("103", None) == ["103"]
    assert code_and_text(None, "") == []
