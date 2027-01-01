"""Accumulate daily samples and the energy of the last complete appliance run."""

from datetime import datetime, time

from homeassistant.helpers.storage import Store

from .const import DOMAIN

MAX_INTERVAL_SECONDS = 20


class EnergyStatistics:
    def __init__(self, hass, entry_id):
        self.store = Store(hass, 1, f"{DOMAIN}.energy.{entry_id}", private=True)
        self.records = {}
        self.samples = {}
        self.next_save = 0

    async def load(self):
        self.records = (await self.store.async_load() or {}).get("records", {})

    async def flush(self):
        await self.store.async_save(self._snapshot())

    def _snapshot(self):
        return {"records": self.records}

    def retain(self, identifiers):
        self.records = {key: row for key, row in self.records.items() if key in identifiers}
        self.samples = {key: row for key, row in self.samples.items() if key in identifiers}

    def meter_today(self, identifier, now, entity, value, updated_today, daily_hint):
        """Today's energy from an assigned meter, whether it counts per day or for ever.

        A counter that was once seen to drop restarts by itself. Any other is a running total,
        so today is what it gained since the last reading of the previous day.
        """
        day = now.date().isoformat()
        row = self.records.setdefault(identifier, {})
        meter = row.get("meter")
        if meter is None or meter["entity"] != entity:
            # What record() has already counted today stays in the figure when a total counter is taken up.
            counted = row.get("wh", 0) / 1000 if row.get("day") == day else 0
            meter = row["meter"] = {"entity": entity, "day": day, "base": max(0, value - counted), "last": value,
                                    "resets": False}
        if meter["day"] != day:
            meter.update(day=day, base=meter["last"])
        if daily_hint or value < meter["last"] * 0.5:
            meter["resets"] = True
        meter["last"] = value
        if meter["resets"]:
            return value if updated_today else None
        return round(max(0, value - meter["base"]), 3)

    def today(self, identifier, day):
        """Energy in kWh and running time that record() has collected on this day."""
        row = self.records.get(identifier, {})
        if row.get("day") != day:
            return None, None
        return (round(row["wh"] / 1000, 3) if row.get("metered") else None,
                round(row["seconds"]) if row.get("timed") else None)

    def total_kwh(self, identifier):
        return round(self.records.get(identifier, {}).get("total_wh", 0) / 1000, 3)

    def record(self, identifier, now, watts, drawing, *, daily_meter=None):
        day = now.date().isoformat()
        row = self.records.setdefault(identifier, {})
        previous = self.samples.get(identifier)
        if previous is not None:
            then, prev_watts, prev_drawing = previous
            elapsed = now.timestamp() - then.timestamp()
        else:
            elapsed = 0
            prev_watts = prev_drawing = None
        if row.get("day") != day:
            row.update(day=day, wh=0, seconds=0, metered=False, timed=False)
        valid = 0 < elapsed <= MAX_INTERVAL_SECONDS
        seconds_today = elapsed
        if valid and then.date() != now.date():
            midnight = datetime.combine(now.date(), time.min, tzinfo=now.tzinfo)
            seconds_today = max(0, now.timestamp() - midnight.timestamp())
        if watts is not None:
            row["metered"] = True
        if drawing is not None:
            row["timed"] = True
        if valid and watts is not None and prev_watts is not None:
            row["wh"] += (prev_watts + watts) / 2 * seconds_today / 3600
            # Never reset: the running total behind the entity of an estimated appliance.
            row["total_wh"] = row.get("total_wh", 0) + (prev_watts + watts) / 2 * elapsed / 3600
        if valid and prev_drawing:
            row["seconds"] += seconds_today

        started = row.get("started")
        run = row.get("run")
        if drawing is True:
            if started is None:
                row.update(started=now.timestamp(), run={"seconds": 0, "wh": 0, "complete": previous is not None and prev_drawing is False, "metered": watts is not None})
                run = row["run"]
            elif not valid or prev_drawing is not True:
                run["complete"] = False
        if valid and prev_drawing and run:
            run["seconds"] += elapsed
            if watts is not None and prev_watts is not None:
                run["wh"] += (prev_watts + watts) / 2 * elapsed / 3600
            else:
                run["metered"] = False
        if drawing is False and started is not None:
            if valid and prev_drawing and run and run["complete"]:
                row["last"] = {"seconds": round(run["seconds"]),
                               "kwh": round(run["wh"] / 1000, 3) if run["metered"] else None}
            row.pop("started", None)
            row.pop("run", None)
        elif drawing is None and run:
            run["complete"] = False

        self.samples[identifier] = (now, watts, drawing)
        if now.timestamp() >= self.next_save:
            self.next_save = now.timestamp() + 60
            self.store.async_delay_save(self._snapshot, 2)
        return {
            "today_kwh": daily_meter if daily_meter is not None else round(row["wh"] / 1000, 3) if row["metered"] else None,
            "estimated": daily_meter is None,
            "today_s": round(row["seconds"]) if row["timed"] else None,
            "current_s": round(run["seconds"]) if drawing and run else None,
            "last": row.get("last"),
        }
