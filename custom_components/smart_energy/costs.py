"""Electricity prices as they stand on the bill, and what the house pays and saves with them."""

from datetime import date, datetime
from math import isfinite

from .const import DOMAIN

# Kč per MWh without VAT, and Kč per month without VAT, as the supplier prints them.
PER_MWH = ("supply_vt", "supply_nt", "dist_vt", "dist_nt", "system", "tax")
PER_MONTH = ("supply_month", "dist_month", "other_month")
READINGS = ("start_vt", "start_nt", "reading_vt", "reading_nt")
DATES = ("billing_from", "reading_date")
COUNTERS = ("grid_vt", "grid_nt", "grid_kc", "own_kwh", "saved_kc")
MONTH_DAYS = 30.4375
MAX_GAP_SECONDS = 60
# A device's kWh of today this low, after more, means its counter has started over.
RESTARTED_KWH = 0.05


def _number(value, limit, name):
    if type(value) not in (int, float) or not isfinite(value) or not 0 <= value <= limit:
        raise ValueError(f"Neplatné číslo: {name}.")
    return value


def _day(value, name):
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError):
        raise ValueError(f"Neplatné datum: {name}.") from None


def clean(raw):
    """The price settings in their stored shape; raises ValueError."""
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise ValueError("Neplatné nastavení cen.")
    periods = raw.get("periods", [])
    if not isinstance(periods, list) or len(periods) > 100:
        raise ValueError("Neplatný seznam ceníků.")
    rows = {}
    for item in periods:
        if not isinstance(item, dict):
            raise ValueError("Neplatný ceník.")
        row = {"from": _day(item.get("from"), "platí od")}
        row.update({key: _number(item.get(key, 0), 100000, key) for key in PER_MWH + PER_MONTH})
        row["vat"] = _number(item.get("vat", 21), 100, "DPH")
        rows[row["from"]] = row
    result = {"periods": [rows[key] for key in sorted(rows)],
              "advance": _number(raw.get("advance", 0), 1000000, "záloha"),
              "vt_share": _number(raw.get("vt_share", 68), 100, "podíl VT")}
    for key in DATES:
        value = raw.get(key) or ""
        result[key] = _day(value, key) if value else ""
    for key in READINGS:
        value = raw.get(key)
        result[key] = None if value in (None, "") else _number(value, 10000000, key)
    return result


def period_for(periods, day):
    """The price list valid on the day; the oldest one for days before it."""
    if not periods:
        return None
    return next((row for row in reversed(periods) if row["from"] <= day), periods[0])


def unit_price(period, low):
    """Kč per kWh with VAT."""
    keys = ("supply_nt", "dist_nt") if low else ("supply_vt", "dist_vt")
    total = sum(period[key] for key in (*keys, "system", "tax"))
    return round(total / 1000 * (1 + period["vat"] / 100), 4)


def price_history(periods, summary):
    """Add to each month of a device's history what its energy from the grid cost, with VAT."""
    for month in summary.get("months", ()):
        period = period_for(periods, month["month"] + "-15")
        if period is not None:
            month["kc"] = round(month.get("vt", 0) * unit_price(period, False) + month.get("nt", 0) * unit_price(period, True))
    return summary


def monthly_fee(period):
    """The standing charges of a month with VAT."""
    return round(sum(period[key] for key in PER_MONTH) * (1 + period["vat"] / 100), 2)


def flows(inverter_on_house, eps_w, house_w, inverter_input_w, car_grid_w):
    """(watts taken from the grid, watts the house would otherwise have paid for), or None if unknown.

    The second figure is what the inverter delivers instead of the grid. It is negative while the
    battery is charged from the grid, and that energy is counted back when the battery gives it out.
    """
    if inverter_on_house is None:
        return None
    charge = max(0, inverter_input_w or 0)
    car = max(0, car_grid_w or 0)
    if inverter_on_house:
        return None if eps_w is None else (car + charge, eps_w - charge)
    return None if house_w is None else (house_w + car + charge, -charge)


def billing(prices, today):
    """What the meter readings cost since the start of the billing period, or None without them.

    Consumption is spread over the price lists by days, as the distributor does between readings.
    """
    if not prices["periods"] or not prices["billing_from"] or any(prices[key] is None for key in READINGS):
        return None
    start = date.fromisoformat(prices["billing_from"])
    end = date.fromisoformat(prices["reading_date"] or today)
    days = (end - start).days
    kwh_vt = prices["reading_vt"] - prices["start_vt"]
    kwh_nt = prices["reading_nt"] - prices["start_nt"]
    if days <= 0 or kwh_vt < 0 or kwh_nt < 0:
        return None
    energy = fixed = 0.0
    edges = [row["from"] for row in prices["periods"][1:]]
    for index, row in enumerate(prices["periods"]):
        first = start if index == 0 else max(start, date.fromisoformat(row["from"]))
        last = end if index == len(edges) else min(end, date.fromisoformat(edges[index]))
        span = max(0, (last - first).days)
        energy += span / days * (kwh_vt * unit_price(row, False) + kwh_nt * unit_price(row, True))
        fixed += span / MONTH_DAYS * monthly_fee(row)
    paid = prices["advance"] * days / MONTH_DAYS
    return {"days": days, "kwh_vt": round(kwh_vt, 1), "kwh_nt": round(kwh_nt, 1), "energy": round(energy),
            "fixed": round(fixed), "total": round(energy + fixed), "advances": round(paid),
            "balance": round(paid - energy - fixed),
            "year": round((energy + fixed) / days * 365) if days >= 30 else None}


class EnergyCosts:
    """Running totals of grid consumption by tariff, its price and the money the own supply saved."""

    def __init__(self, hass, entry_id):
        # Imported here, so the price arithmetic can be tested without Home Assistant.
        from homeassistant.helpers.storage import Store

        self.store = Store(hass, 1, f"{DOMAIN}.costs.{entry_id}", private=True)
        self.data = {"total": dict.fromkeys(COUNTERS, 0), "months": {}, "day": {}, "since": None}
        self.sample = None
        self.next_save = 0

    async def load(self):
        self.data.update(await self.store.async_load() or {})

    async def flush(self):
        await self.store.async_save(self.data)

    def record(self, now, found, low, price):
        """Add the energy since the last sample. `found` is what flows() said, or None."""
        previous, self.sample = self.sample, None if found is None else (now, found, low, price)
        if previous is None:
            return
        then, (grid_w, own_w), was_low, was_price = previous
        hours = (now.timestamp() - then.timestamp()) / 3600
        if not 0 < hours <= MAX_GAP_SECONDS / 3600:
            return
        grid, own = grid_w * hours / 1000, own_w * hours / 1000
        add = {"grid_nt" if was_low else "grid_vt": grid, "own_kwh": own}
        if was_price is not None:
            add.update(grid_kc=grid * was_price, saved_kc=own * was_price)
        today = now.date().isoformat()
        if self.data["day"].get("date") != today:
            self.data["day"] = {"date": today, **dict.fromkeys(COUNTERS, 0)}
        month = self.data["months"].setdefault(today[:7], dict.fromkeys(COUNTERS, 0))
        self.data["since"] = self.data["since"] or today
        for row in (self.data["total"], month, self.data["day"]):
            for key, value in add.items():
                row[key] = row.get(key, 0) + value
        self._save_later(now)

    def device(self, key, now, kwh, price, full=None, estimated=False):
        """Price what a device's kWh of today have grown by, and return the Kč it has cost today.

        `price` is Kč per kWh while the device is fed from the grid, 0 while it runs from the sun
        or the battery, and None while its source is not known. `full` is what the grid would ask
        at that moment; the difference is what the own supply saves. Pricing the growth of the figure
        that is shown, not the power, loses nothing while a power sensor is silent or HEM restarts.
        """
        today = now.date().isoformat()
        if kwh is not None:
            if self.data.get("devices", {}).get("date") != today:
                self.data["devices"] = {"date": today, "rows": {}}
            row = self.data["devices"]["rows"].setdefault(key, {"kwh": 0, "kc": 0})
            total = self.data.setdefault("device_total", {})
            total.setdefault(key, 0)
            saved = self.data.setdefault("device_saved", {})
            saved.setdefault(key, 0)
            # A device with its own meter is priced by that alone once it has spoken today.
            if estimated and row.get("metered"):
                return self.device_today(key, today)
            if not estimated:
                row["metered"] = True
            # What was there before the first look cannot be priced: nobody knows where it came from.
            seen = row.get("seen", kwh)
            # A figure that drops back to nothing has started over; a smaller dip is another meter
            # answering for a while, and what was already priced is not priced again.
            if "seen" not in row or kwh > seen or kwh <= RESTARTED_KWH < seen:
                row["seen"] = kwh
                if kwh > seen and price is not None:
                    row["kwh"] += kwh - seen
                    row["kc"] += (kwh - seen) * price
                    total[key] += (kwh - seen) * price
                    if full is not None:
                        row["saved"] = row.get("saved", 0) + (kwh - seen) * (full - price)
                        saved[key] += (kwh - seen) * (full - price)
                self._save_later(now)
        return self.device_today(key, today)

    def priced(self):
        """The devices that have a running total in Kč."""
        return list(self.data.get("device_total", {}))

    def device_total(self, key, what="device_total"):
        """All the Kč a device has cost, or with "device_saved" saved, since HEM counts them."""
        value = self.data.get(what, {}).get(key)
        return None if value is None else round(value, 2)

    def device_today(self, key, day, what="kc"):
        """Kč the device has cost, or "saved", on the day; None with nothing counted for it."""
        devices = self.data.get("devices", {})
        row = devices.get("rows", {}).get(key) if devices.get("date") == day else None
        return None if row is None or row["kwh"] < 0.005 else round(row.get(what, 0), 1)

    def _save_later(self, now):
        if now.timestamp() >= self.next_save:
            self.next_save = now.timestamp() + 60
            self.store.async_delay_save(lambda: self.data, 2)

    def house(self, watts):
        """The house estimate, or the last one known; it is learned only while on the inverter."""
        if watts is not None:
            self.data["house_w"] = round(watts)
        return self.data.get("house_w") if watts is None else watts

    def house_base(self, watts=None):
        """What the house took on its own when last seen on the inverter; it outlives a restart."""
        if watts is not None:
            self.data["house_base"] = round(watts)
        return self.data.get("house_base")

    def total(self, key):
        return round(self.data["total"].get(key, 0), 3)

    def today(self, day):
        """What was taken from the grid on the day and what it cost, or None with nothing counted."""
        row = self.data["day"]
        if row.get("date") != day:
            return None
        return {"kwh": round(row.get("grid_vt", 0) + row.get("grid_nt", 0), 2), "kc": round(row.get("grid_kc", 0), 1),
                "saved": round(row.get("saved_kc", 0), 1)}

    def merge(self, saved):
        """Take the larger of the stored and the backed-up counters."""
        if not isinstance(saved, dict):
            return
        pairs = [(self.data["total"], saved.get("total"))]
        for month, row in saved["months"].items() if isinstance(saved.get("months"), dict) else ():
            if isinstance(month, str) and len(month) == 7 and isinstance(row, dict):
                pairs.append((self.data["months"].setdefault(month, dict.fromkeys(COUNTERS, 0)), row))
        for name in ("device_total", "device_saved"):
            for key, value in saved[name].items() if isinstance(saved.get(name), dict) else ():
                if isinstance(key, str) and type(value) in (int, float) and isfinite(value):
                    total = self.data.setdefault(name, {})
                    total[key] = max(value, total.get(key, 0))
        for target, source in pairs:
            for key in COUNTERS:
                value = source.get(key) if isinstance(source, dict) else None
                if type(value) in (int, float) and isfinite(value) and abs(value) > abs(target.get(key, 0)):
                    target[key] = value
        try:
            since = datetime.fromisoformat(saved.get("since")).date().isoformat()
        except (TypeError, ValueError):
            return
        self.data["since"] = min(since, self.data["since"] or since)
