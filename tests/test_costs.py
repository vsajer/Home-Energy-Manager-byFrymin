"""Price list, grid flows and the billing estimate."""

from datetime import datetime, timedelta, timezone

import pytest

from hem.costs import EnergyCosts, billing, clean, flows, monthly_fee, period_for, unit_price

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


def test_cost_of_one_device():
    costs = EnergyCosts.__new__(EnergyCosts)
    costs.data, costs.samples, costs.next_save = {}, {}, float("inf")
    start = datetime(2026, 12, 26, 10, 0, tzinfo=timezone.utc)
    # An hour from the grid at 4 Kč, then an hour from the sun, then an hour of unknown source.
    for step in range(1081):
        price = 4.0 if step < 360 else 0 if step < 720 else None
        costs.device("ev", start + timedelta(seconds=10 * step), 3000, price)
    assert costs.device_today("ev", "2026-12-27") is None
    assert costs.data["devices"]["rows"]["ev"]["kwh"] == pytest.approx(6.0)
    assert costs.data["devices"]["rows"]["ev"]["kc"] == pytest.approx(12.0)
    costs.device("idle", start, 0, 4.0)
    costs.device("idle", start + timedelta(seconds=10), 0, 4.0)
    assert costs.device_today("idle", "2026-12-26") is None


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
    assert costs.today("2026-12-26") == {"kwh": 3.6, "kc": 14.4}
    assert costs.today("2026-12-27") is None
    # A gap, such as a restart, is not filled in.
    costs.record(start + timedelta(hours=5), (3600, 0), True, 4.0)
    assert costs.total("grid_nt") == pytest.approx(3.6)
