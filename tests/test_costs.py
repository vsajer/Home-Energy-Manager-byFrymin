"""Price list, grid flows and the billing estimate."""

from datetime import datetime, timedelta, timezone

import pytest

from hem.costs import EnergyCosts, billing, clean, flows, monthly_fee, period_for, price_history, unit_price

PERIOD = {"from": "2026-11-01", "supply_vt": 2990, "supply_nt": 2990, "dist_vt": 2252.45, "dist_nt": 116.5,
          "system": 164.24, "tax": 28.3, "supply_month": 109, "dist_month": 269, "other_month": 12.87, "vat": 21}


def test_prices_with_vat_as_on_the_bill():
    assert unit_price(PERIOD, False) == pytest.approx(6.5763)
    assert unit_price(PERIOD, True) == pytest.approx(3.9918)
    assert monthly_fee(PERIOD) == pytest.approx(472.95)


def test_price_list_valid_on_the_day():
    older = {**PERIOD, "from": "2026-05-01", "supply_vt": 2470}
    periods = clean({"periods": [PERIOD, older]})["periods"]
    assert [row["from"] for row in periods] == ["2026-05-01", "2026-11-01"]
    assert period_for(periods, "2026-10-31")["supply_vt"] == 2470
    assert period_for(periods, "2026-12-26")["supply_vt"] == 2990
    assert period_for(periods, "2025-01-01")["supply_vt"] == 2470
    assert period_for([], "2026-12-26") is None


@pytest.mark.parametrize("raw", [{"periods": [{**PERIOD, "from": "1.11."}]}, {"periods": [{**PERIOD, "vat": -1}]},
                                 {"advance": "2200"}, {"billing_from": "soon"}])
def test_bad_values_are_refused(raw):
    with pytest.raises(ValueError):
        clean(raw)


def test_flows():
    # On the inverter: it spares the grid what it delivers.
    assert flows(True, 900, None, 0, 0) == (0, 900)
    # The battery charging from the grid is paid for now and counted back later.
    assert flows(True, 900, None, 1500, 0) == (1500, -600)
    # On the grid: the house estimate, the car and the charging are all taken from the grid.
    assert flows(False, 0, 800, 500, 3000) == (4300, -500)
    assert flows(False, 0, None, 0, 0) is None
    assert flows(None, 900, 800, 0, 0) is None


def test_bill_from_meter_readings():
    prices = clean({"periods": [PERIOD], "advance": 2200, "billing_from": "2026-11-07", "start_vt": 31351,
                    "start_nt": 11622, "reading_date": "2026-12-27", "reading_vt": 31451, "reading_nt": 11672})
    bill = billing(prices, "2026-12-27")
    assert (bill["days"], bill["kwh_vt"], bill["kwh_nt"]) == (50, 100, 50)
    assert bill["energy"] == 857
    assert bill["fixed"] == 777
    assert abs(bill["advances"] - bill["total"] - bill["balance"]) <= 1
    assert billing(clean({"periods": [PERIOD]}), "2026-12-27") is None


def test_history_months_get_the_price_of_grid_energy():
    period = {"from": "2026-01-01", "supply_vt": 4000, "supply_nt": 2000, "dist_vt": 0, "dist_nt": 0,
              "system": 0, "tax": 0, "vat": 0}
    summary = {"months": [{"month": "2026-12", "solar": 5.0, "vt": 3.0, "nt": 1.0}], "total": {}}
    assert price_history([period], summary)["months"][0]["kc"] == 14
    assert "kc" not in price_history([], {"months": [{"month": "2026-12"}]})["months"][0]


def test_house_load_is_remembered():
    costs = EnergyCosts.__new__(EnergyCosts)
    costs.data = {}
    assert costs.house_base() is None
    assert costs.house_base(612.4) == 612
    assert costs.house_base() == 612


def test_cost_of_one_device():
    costs = EnergyCosts.__new__(EnergyCosts)
    costs.data, costs.next_save = {}, float("inf")
    now = datetime(2026, 12, 26, 10, 0, tzinfo=timezone.utc)
    # What was there before the first look has no known price.
    assert costs.device("ev", now, 2.0, 4.0) is None
    # 3 kWh from the grid at 4 Kč, hours apart, then 3 from the sun and 3 of unknown source.
    assert costs.device("ev", now + timedelta(hours=1), 5.0, 4.0) == 12.0
    assert costs.device("ev", now + timedelta(hours=2), 8.0, 0) == 12.0
    assert costs.device("ev", now + timedelta(hours=3), 11.0, None) == 12.0
    # No reading keeps the figure, and a restart finds it again in what was stored.
    assert costs.device("ev", now + timedelta(hours=4), None, 4.0) == 12.0
    assert costs.data["devices"]["rows"]["ev"]["kwh"] == pytest.approx(6.0)
    assert costs.device_today("ev", "2026-12-27") is None
    # A row written by 3.0.1 keeps its money and goes on from the figure it sees now.
    costs.data["devices"]["rows"]["old"] = {"kwh": 0.5, "kc": 3.0}
    assert costs.device("old", now, 4.0, 4.0) == 3.0
    assert costs.device("old", now, 4.5, 4.0) == 5.0
    assert costs.device("idle", now, 0, 4.0) is None
    # The running total behind the entity goes on across days and starts at zero.
    assert costs.device_total("ev") == 12.0 and costs.device_total("idle") == 0
    assert costs.device_total("never") is None and set(costs.priced()) == {"ev", "old", "idle"}
    # A second meter answering with less for a while must not price the same energy twice.
    costs.device("old", now, 4.0, 4.0)
    assert costs.device("old", now, 4.5, 4.0) == 5.0
    # A counter that starts over is counted from there.
    costs.device("old", now, 0, 4.0)
    assert costs.device("old", now, 0.5, 4.0) == 7.0
    # What the grid would have asked and was not paid is saved, at the price of that moment.
    day = now + timedelta(days=2)
    costs.device("tv", day, 0, 0, 6.0)
    costs.device("tv", day, 1.0, 0, 6.0)
    assert costs.device("tv", day, 2.0, 2.0, 4.0) == 2.0
    assert costs.device_today("tv", "2026-12-28", "saved") == 8.0
    assert costs.device_total("tv", "device_saved") == 8.0
    # While a meter is silent, HEM's own estimate stands in; it must not read as a counter starting over.
    costs.device("car", day, 2.0, 4.0, estimated=False)
    costs.device("car", day, 4.0, 4.0, estimated=False)
    costs.device("car", day, 0, 4.0, estimated=True)
    assert costs.device("car", day, 4.0, 4.0, estimated=False) == 8.0
    costs.device("ev", now + timedelta(days=1), 0, 4.0)
    costs.device("ev", now + timedelta(days=1, hours=1), 1.0, 4.0)
    assert costs.device_total("ev") == 16.0


def test_counting_by_tariff():
    costs = EnergyCosts.__new__(EnergyCosts)
    costs.data = {"total": {}, "months": {}, "day": {}, "since": None}
    costs.sample, costs.next_save = None, float("inf")
    start = datetime(2026, 12, 26, 22, 0, tzinfo=timezone.utc)
    for step in range(361):
        costs.record(start + timedelta(seconds=10 * step), (3600, -600), True, 4.0)
    assert costs.total("grid_nt") == pytest.approx(3.6)
    assert costs.total("grid_vt") == 0
    assert costs.total("grid_kc") == pytest.approx(14.4)
    assert costs.total("saved_kc") == pytest.approx(-2.4)
    assert costs.data["months"]["2026-12"]["grid_nt"] == pytest.approx(3.6)
    assert costs.today("2026-12-26") == {"kwh": 3.6, "kc": 14.4, "saved": -2.4}
    assert costs.today("2026-12-27") is None
    # A gap, such as a restart, is not filled in.
    costs.record(start + timedelta(hours=5), (3600, 0), True, 4.0)
    assert costs.total("grid_nt") == pytest.approx(3.6)
