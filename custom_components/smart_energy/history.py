"""Long-term charging and heating energy by source, and the real capacity of the car battery."""

from statistics import median
from unicodedata import normalize

from homeassistant.helpers.storage import Store

from .const import DOMAIN

CATEGORIES = {"ev": ("solar", "nt", "vt", "away"), "boiler": ("solar", "nt", "vt")}
MAX_INTERVAL_SECONDS = 20
CYCLE_MIN_SECONDS = 60
CHARGING_MIN_W = 50
# Share of the energy measured at the wall that ends up in the car battery.
CHARGING_EFFICIENCY = 0.9
# A car reports its battery level late, so a session is closed some time after charging stops.
SESSION_CLOSE_SECONDS = 600
MIN_CAPACITY_DELTA = 20
MIN_AWAY_DELTA = 5
KEPT_ESTIMATES = 20
KEPT_MONTHS = 24
# Appliances that run a programme: minutes of quiet that still belong to it, a washer soaks and a dishwasher dries.
PROGRAMME_PAUSE = {"washer": 10, "tumbler": 5, "dishwasher": 15}
PROGRAMME_NAMES = (("washer", ("prack", "washer", "washing")), ("tumbler", ("susick", "dryer")),
                   ("dishwasher", ("mycka", "dishwash")))
KEPT_JOBS = 7
JOB_MIN_SECONDS = 600  # shorter runs are a rinse or a door, not a programme
# Any other appliance: from what draw it runs, how long a break ends the run and how short a run still counts.
RUN_ABOVE_W, RUN_PAUSE_S, RUN_MIN_SECONDS = 5, 120, 60


def source_category(source_solar, tariff_low, has_tariff):
    """Return solar, nt, vt, or None when the source of the energy is not known."""
    if source_solar is None:
        return None
    if source_solar:
        return "solar"
    if not has_tariff:
        return "vt"
    if tariff_low is None:
        return None
    return "nt" if tariff_low else "vt"


def run_limits(automation, entity):
    """(W above which it works, seconds of quiet that end a run, shortest run kept, whether it runs programmes)."""
    kind = automation.get("kind")
    if not kind:
        name = normalize("NFD", f"{automation.get('name', '')} {entity}").encode("ascii", "ignore").decode().lower()
        kind = next((found for found, words in PROGRAMME_NAMES if any(word in name for word in words)), None)
    if kind not in PROGRAMME_PAUSE and not automation.get("cycles"):
        states = [state["above"] for state in automation.get("power_states", [])]
        return max(1, min(states, default=RUN_ABOVE_W)), RUN_PAUSE_S, RUN_MIN_SECONDS, False
    minutes = max(PROGRAMME_PAUSE.get(kind, 0), automation.get("cycle_pause_min", 5))
    return automation.get("cycle_w", 10), minutes * 60, JOB_MIN_SECONDS, True


def counts_hours(automation):
    """Operating hours are counted only where they were turned on or a service limit needs them."""
    source = automation.get("hours_source")
    if automation.get("hours"):
        return False
    return source in ("on", "power") or (source != "off" and bool(automation.get("service_hours")))


class EnergyHistory:
    def __init__(self, hass, entry_id):
        self.store = Store(hass, 1, f"{DOMAIN}.history.{entry_id}", private=True)
        self.data = {"total": {}, "months": {}, "estimates": [], "soc": None, "seen": None, "session": None}
        self.samples = {}
        self.next_save = 0

    async def load(self):
        self.data.update(await self.store.async_load() or {})

    async def flush(self):
        await self.store.async_save(self.data)

    def add(self, device, category, wh, month):
        key = f"{device}_{category}"
        months = self.data["months"]
        row = months.setdefault(month, {})
        row[key] = row.get(key, 0) + wh
        self.data["total"][key] = self.data["total"].get(key, 0) + wh
        for old in sorted(months)[:-KEPT_MONTHS]:
            del months[old]

    def record(self, device, now, watts, category, bought=None, rate=None):
        """Integrate power between two samples; the earlier sample decides the category.

        `bought` is (tariff, share): the part of solar energy the inverter takes from the grid.
        `rate` is the grid's Kč per kWh at the moment, which the rest of the solar energy saves.
        """
        previous = self.samples.get(device)
        self.samples[device] = (now, watts, category, bought, rate)
        if previous is None:
            return
        then, prev_watts, prev_category, prev_bought, prev_rate = previous
        elapsed = now.timestamp() - then.timestamp()
        if not 0 < elapsed <= MAX_INTERVAL_SECONDS or prev_watts is None or watts is None or prev_category is None:
            return
        if max(prev_watts, watts) < CHARGING_MIN_W:
            return
        wh = (prev_watts + watts) / 2 * elapsed / 3600
        month = then.strftime("%Y-%m")
        tariff, share = prev_bought if prev_category == "solar" and prev_bought else (None, 0)
        if share:
            self.add(device, tariff, wh * share, month)
        self.add(device, prev_category, wh * (1 - share), month)
        if prev_category == "solar" and prev_rate:
            # Kept beside the Wh of the categories, but in Kč.
            self.add(device, "saved", wh * (1 - share) / 1000 * prev_rate, month)
        session = self.data["session"]
        if device == "ev" and session:
            session["wh"] += wh

    def observe_car(self, now, soc, charging, connected, climate, configured_kwh, efficiency=CHARGING_EFFICIENCY):
        """Follow the car battery level to estimate capacity and energy charged elsewhere."""
        stamp = now.timestamp()
        session = self.data["session"]
        if charging:
            if session is None and soc is not None:
                session = self.data["session"] = {"start": soc, "wh": 0, "climate": False, "idle": None}
            if session:
                session["idle"] = None
                session["climate"] = session["climate"] or climate is True
        elif session:
            if session["idle"] is None:
                session["idle"] = stamp
            if connected is False or stamp - session["idle"] >= SESSION_CLOSE_SECONDS:
                self._close_session(soc, configured_kwh, efficiency)
                return
        # Only a new reading says something: a car that is away or asleep repeats an old one.
        if soc is None or soc == self.data.get("seen"):
            return
        self.data["seen"] = soc
        baseline = self.data["soc"]
        if self.data["session"] is not None or baseline is None or soc < baseline:
            self.data["soc"] = soc
        elif soc - baseline >= MIN_AWAY_DELTA:
            capacity = self.capacity() or configured_kwh
            if capacity:
                wh = (soc - baseline) / 100 * capacity * 1000 / efficiency
                self.add("ev", "away", wh, now.strftime("%Y-%m"))
            self.data["soc"] = soc
    def _close_session(self, soc, configured_kwh, efficiency):
        session, self.data["session"] = self.data["session"], None
        if soc is not None:
            delta = soc - session["start"]
            if delta >= MIN_CAPACITY_DELTA and session["wh"] > 0 and not session["climate"]:
                estimate = session["wh"] * efficiency / 1000 / delta * 100
                self.data["estimates"] = (self.data["estimates"] + [round(estimate, 1)])[-KEPT_ESTIMATES:]
        # A level that arrives late must not count the same charge again as charged elsewhere.
        capacity = self.capacity() or configured_kwh
        expected = session["start"] + session["wh"] * efficiency / 10 / capacity if capacity else 0
        self.data["soc"] = max(min(expected, 100), soc if soc is not None else session["start"])
        self.data["seen"] = soc

    def runtime(self, entity, now, active):
        """Add up how long an appliance was working and return the total in seconds."""
        totals = self.data.setdefault("runtime", {})
        key = f"run:{entity}"
        previous = self.samples.get(key)
        self.samples[key] = (now, active)
        if previous and previous[1]:
            elapsed = now.timestamp() - previous[0].timestamp()
            if 0 < elapsed <= MAX_INTERVAL_SECONDS:
                totals[entity] = totals.get(entity, 0) + elapsed
        return totals.get(entity, 0)

    def hours(self, entity, offset=0):
        """Operating hours of an appliance since the offset it was last reset at, in seconds."""
        return round(max(0, self.data.get("runtime", {}).get(entity, 0) - offset) / 3600, 2)

    def cycle(self, entity, now, watts, above, pause):
        """Count the runs of an appliance; breaks shorter than the pause belong to the same run."""
        row = self.data.setdefault("cycles", {}).setdefault(
            entity, {"count": 0, "start": None, "quiet": None, "counted": False})
        stamp = now.timestamp()
        if watts is None:
            return row["count"]
        if watts > above:
            row["quiet"] = None
            row["start"] = stamp if row["start"] is None else row["start"]
            # A short spike, such as switching the socket on, is not a run.
            if not row["counted"] and stamp - row["start"] >= CYCLE_MIN_SECONDS:
                row["count"] += 1
                row["counted"] = True
        elif row["start"] is not None:
            row["quiet"] = stamp if row["quiet"] is None else row["quiet"]
            if not row["counted"] or stamp - row["quiet"] >= pause:
                row.update(start=None, quiet=None, counted=False)
        return row["count"]

    def job(self, entity, now, watts, limits, kwh, kc):
        """Follow one run after another: how long a programme still takes and what the last run took.

        limits: as run_limits gives them.

        kwh and kc are the running totals of the appliance, so a run is the difference between its ends.
        """
        above, pause, shortest, repeats = limits
        row = self.data.setdefault("jobs", {}).setdefault(entity, {"open": None, "done": []})
        stamp = now.timestamp()
        run = row["open"]
        # A run nobody watched, for instance over a restart of Home Assistant, is not measured.
        if run and stamp - run["seen"] > pause:
            run = row["open"] = None
        if watts is not None:
            if watts > above:
                if run is None:
                    run = row["open"] = {"start": stamp, "kwh": kwh, "kc": kc}
                run.update(quiet=None, seen=stamp)
            elif run:
                run["seen"] = stamp
                run["quiet"] = run.get("quiet") or stamp
                if stamp - run["quiet"] >= pause:
                    seconds = run["quiet"] - run["start"]
                    if seconds >= shortest:
                        row["done"] = (row["done"] + [{
                            "start": round(run["start"]), "end": round(run["quiet"]), "seconds": round(seconds),
                            "kwh": None if kwh is None or run["kwh"] is None else round(max(0, kwh - run["kwh"]), 3),
                            "kc": None if kc is None or run["kc"] is None else round(max(0, kc - run["kc"]), 1),
                        }])[-KEPT_JOBS:]
                    run = row["open"] = None
        elapsed = round(stamp - run["start"]) if run else None
        # A time left is promised only where runs repeat, as with programmes.
        usual = median(done["seconds"] for done in row["done"]) if repeats and row["done"] else None
        return {"programme": repeats, "running_s": elapsed, "remaining_s": None if elapsed is None or usual is None else max(0, round(usual - elapsed)),
                "last": row["done"][-1] if row["done"] else None}

    def capacity(self):
        return round(median(self.data["estimates"]), 1) if self.data["estimates"] else None

    def total_kwh(self, device, category):
        return round(self.data["total"].get(f"{device}_{category}", 0) / 1000, 3)

    def save_later(self, now):
        if now.timestamp() >= self.next_save:
            self.next_save = now.timestamp() + 60
            self.store.async_delay_save(lambda: self.data, 2)

    def summary(self, device):
        """Return the last twelve months, newest first, and the running totals in kWh."""
        def row(values):
            return {category: round(values.get(f"{device}_{category}", 0) / 1000, 1)
                    for category in CATEGORIES[device]}

        months = [{"month": month, **row(self.data["months"][month])}
                  for month in sorted(self.data["months"], reverse=True)[:12]]
        for item in months:
            saved = self.data["months"][item["month"]].get(f"{device}_saved")
            if saved is not None:
                item["saved"] = round(saved)
        return {"months": months, "total": row(self.data["total"])}
