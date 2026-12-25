import json

import pytest

from hem.backup import export, merge_counters, parse

OUTLET = {"entity": "switch.pool", "watts": 600}


def ok(*args):
    return args[-1]


def document(**settings):
    options = {"outlets": [OUTLET], "interventions_active": True, "solar_max_a": 13, "boiler_solar": True,
               "charge_plan": {"start": 1}, **settings}
    saved = export({"pv": "sensor.pv"}, options, {"switch.pool": {"total_wh": 500, "day": "x"}},
                   {"runtime": {"switch.pool": 3600}, "total": {}, "session": {"wh": 1}}, "2.5.0", "now")
    return json.loads(json.dumps(saved))


def test_a_backup_reads_back_and_never_starts_switching():
    data, options = parse(document(), ok, ok)
    assert data["pv"] == "sensor.pv" and data["boiler"] is None
    assert options["outlets"] == [OUTLET]
    assert options["solar_max_a"] == 13 and options["boiler_solar"] is True
    assert options["interventions_active"] is False
    assert "charge_plan" not in options


def test_a_foreign_file_and_a_wrong_entity_are_refused():
    with pytest.raises(ValueError):
        parse({"format": "other"}, ok, ok)
    broken = document()
    broken["entities"]["pv"] = "switch.evil"
    with pytest.raises(ValueError):
        parse(broken, ok, ok)
    with pytest.raises(ValueError):
        parse(document(outlets=[{"entity": "sensor.x"}]), ok, ok)


def test_an_older_backup_does_not_turn_counters_back():
    statistics = {"switch.pool": {"total_wh": 900}}
    history = {"runtime": {"switch.pool": 100}, "total": {}}
    merge_counters(document(), statistics, history)
    assert statistics["switch.pool"]["total_wh"] == 900
    assert history["runtime"]["switch.pool"] == 3600
