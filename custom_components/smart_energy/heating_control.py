"""How warm the heating water should be: the arithmetic of HEM's own heating thermostat, without Home Assistant.

A curve turns the outdoor temperature into a water temperature, the room corrects it, and a source that cannot burn
low enough is run in planned cycles. The idea comes from Smart Autotune Thermostat; the code and the numbers are HEM's.
"""

from collections import deque
from statistics import median

OUTSIDE_LOW = -12  # the frost the curve is set for
INSIDE = 20
# How the heat of an emitter grows with the temperature of its water.
EXPONENT = {"radiator": 1.3, "both": 1.3, "floor": 1.1}
# °C of water per °C of room for each °C the curve is above the room, seconds of the integral, of the slope and of its window.
TUNING = {"radiator": (.6, 7200, 900, 1800), "both": (.5, 9000, 1200, 2400), "floor": (.35, 18000, 1800, 3600)}
# Seconds: one cycle, the shortest run and the shortest rest.
CYCLE = {"gas": (1800, 360, 300), "electric": (1200, 240, 300), "pump": (3600, 900, 900),
         "solid": (3600, 900, 900), "district": (1200, 240, 300)}
LONGEST_REST = 3600
SETTLED = 180  # a burner needs this long before its water says anything
OVERSHOOT, UNDERSHOOT = 3, 1
WARM = .3  # °C over the target at which the heating stops until the room is back at it
WARM_REST = 1800  # seconds it then stands at least, to spare the burner starts
FROST, FROST_WATER = 6, 32
STEP_LIMIT = 120  # seconds one look may count for


def _clamp(value, low, high):
    return max(low, min(high, value))


def curve(design, target, outside, emitter):
    """The water that holds the target; design is the water needed at -12 °C outside for 20 °C inside."""
    share = max(0, target - outside) / (INSIDE - OUTSIDE_LOW)
    return target + (design - INSIDE) * share ** (1 / EXPONENT[emitter])


def ahead(outside, hours, emitter):
    """What the house will feel: the outdoor temperature moved by the coming hours; the sky has its own table.

    hours: the temperatures, the present one first. A floor answers slowly, so it looks further.
    """
    hours = hours[:{"radiator": 3, "both": 4, "floor": 6}[emitter]]
    trend = _clamp((sum(hours) / len(hours) - outside) / 2, -4, 4) if hours else 0
    return {"outside": outside + trend, "trend": trend}


def implied_design(water, target, outside, emitter):
    """The curve setting that would have given this water by itself; None in weather too mild to tell."""
    share = max(0, target - outside) / (INSIDE - OUTSIDE_LOW)
    return None if share < .25 else INSIDE + (water - target) / share ** (1 / EXPONENT[emitter])


class Room:
    """The correction of the curve by one room. Its gains follow the curve, so frost makes them stronger by itself."""

    def __init__(self, integral=0):
        self.integral = integral
        self.design = None
        self.samples = deque()
        self.at = None

    def slope(self, now, temperature, window):
        """°C per second, a straight line through the recent readings."""
        self.samples.append((now, temperature))
        while now - self.samples[0][0] > window:
            self.samples.popleft()
        if len(self.samples) < 3 or now - self.samples[0][0] < window / 2:
            return 0
        middle = sum(at for at, _ in self.samples) / len(self.samples)
        level = sum(value for _, value in self.samples) / len(self.samples)
        spread = sum((at - middle) ** 2 for at, _ in self.samples)
        return sum((at - middle) * (value - level) for at, value in self.samples) / spread

    def update(self, now, temperature, target, outside, settings, emitter, hold=False):
        design, top = settings["design"], settings["max_flow"]
        gain, integral_time, slope_time, window = TUNING[emitter]
        base = curve(design, target, outside, emitter)
        if self.design not in (None, design):
            # What moved into the curve leaves the correction, so the water does not jump.
            moved = base - curve(self.design, target, outside, emitter)
            if self.integral * moved > 0:
                self.integral -= _clamp(moved, -abs(self.integral), abs(self.integral))
        self.design = design
        passed, self.at = 0 if self.at is None else _clamp(now - self.at, 0, STEP_LIMIT), now
        lift = max(8, base - target)
        limit = .6 * lift
        self.integral = _clamp(self.integral, -limit, limit)
        if temperature is None:
            # Without the room the curve keeps the house warm, with what it has learned.
            self.samples.clear()
            return {"curve": base, "error": None, "p": 0, "i": self.integral, "d": 0, "request": min(top, base + self.integral)}
        error = target - temperature
        slope = self.slope(now, temperature, window)
        strength = gain * lift
        proportional, damping = strength * error, -strength * slope_time * slope
        request = base + proportional + self.integral + damping
        improving = error * slope > 0 and abs(slope) > .1 / 3600
        useless = request >= top and error > 0 or request < target + 3 and error < 0
        if not (hold or improving or useless):
            self.integral = _clamp(self.integral + strength * _clamp(error, -.5, .5) * passed / integral_time, -limit, limit)
        return {"curve": base, "error": error, "p": proportional, "i": self.integral, "d": damping, "request": min(top, request)}


def share(request, target, top, emitter):
    """How much of the full heat this water would give, 0 to 1; the hottest allowed water is all of it."""
    return 0 if request is None else _clamp((request - target) / max(1, top - target), 0, 1) ** EXPONENT[emitter]


class Pulse:
    """Turns a share of heat into on and off: once per cycle on, then off until the next one."""

    def __init__(self):
        self.on, self.since = False, None

    def stop(self):
        self.on, self.since = False, None
        return False

    def update(self, now, duty, period, shortest=60):
        """period, shortest: seconds. A valve or a relay gains nothing from a run or a rest shorter than that."""
        run = duty * period
        run = 0 if run < shortest else period if period - run < shortest else run
        if not run:
            return self.stop()
        if self.since is None or now - self.since >= period:
            self.on, self.since = True, now
        elif self.on and now - self.since >= run:
            self.on = False
        return self.on


class Cycling:
    """Planned runs and rests for a source whose lowest power is more than the house takes.

    Left alone it would light and go out every few minutes. HEM lets it run long enough, then rest, so that
    the average water is the one asked for.
    """

    def __init__(self, active=False, floor=None):
        self.active, self.floor = active, floor
        self.phase, self.since = "off", None
        self.lit = None  # when the present burn for heating began
        self.asked = deque()
        self.short = deque()
        self.over = self.under = self.full = None
        self.watered = None
        self.duty = None

    def _lasting(self, name, holds, now, seconds):
        if not holds:
            setattr(self, name, None)
            return False
        if getattr(self, name) is None:
            setattr(self, name, now)
        return now - getattr(self, name) >= seconds

    def _begin(self, now, water):
        self.active, self.floor = True, water
        self.phase, self.since = ("on", self.lit) if self.lit is not None else ("off", now)
        self.over = self.under = self.full = None
        self.short.clear()

    def times(self, request, room, source):
        """(share of time running, seconds of a run, seconds of a rest)."""
        period, shortest, rest = CYCLE[source]
        duty = _clamp((request - room) / max(1, self.floor - room), .01, 1)
        run, pause = period * duty, period * (1 - duty)
        if run < shortest:
            run, pause = shortest, min(LONGEST_REST, shortest / duty - shortest)
        elif pause < rest:
            run, pause = rest * duty / max(.01, 1 - duty), rest
        return duty, run, pause

    def update(self, now, request, room, supply, burning, water, top, source):
        """The water temperature to ask the source for; 0 means no heating."""
        if water:
            self.watered = now
        burn = bool(burning) and not water
        was, self.lit = self.lit, (self.lit if self.lit is not None else now) if burn else None
        self.duty = None
        if request is None:
            self.asked.clear()
            self.over = self.under = self.full = None
            if self.phase == "on":
                self.phase, self.since = "off", now
            return 0
        self.asked.append((now, request))
        while now - self.asked[0][0] > 300:
            self.asked.popleft()
        if supply is None or burning is None:
            self.active = False
            return request
        # Water left hot by the tank is no sign of a weak demand.
        calm = self.watered is None or now - self.watered > 300
        if not self.active:
            highest = max(value for _, value in self.asked)
            if self._lasting("over", burn and calm and supply >= highest + OVERSHOOT, now, 60):
                self._begin(now, supply)
            elif was is not None and not burn and calm and not water and now - was < 360 and supply >= request + 1:
                # The source went out by itself, too hot after a short burn.
                self.short.append(now)
                while now - self.short[0] > 3600:
                    self.short.popleft()
                if len(self.short) >= 2:
                    self._begin(now, supply)
            if not self.active:
                return request
        self.duty, run, pause = self.times(request, room, source)
        if self._lasting("full", self.duty >= .95, now, 300) or self._lasting(
                "under", self.lit is not None and now - self.lit >= SETTLED and supply <= request - UNDERSHOOT, now, 300):
            self.active, self.duty = False, None
            return request
        if self.phase == "off":
            if self.since is not None and now - self.since < pause:
                return 0
            self.phase, self.since = "on", self.lit
        if water:
            self.phase, self.since = "off", now - pause
            return request
        if self.lit is None:
            if self.since is not None:
                # It burned and went out: that was the run.
                self.phase, self.since = "off", now
                return 0
            return min(top, max(request, supply + 10))
        self.since = self.lit
        if now - self.lit >= SETTLED:
            self.floor += .3 * (supply - self.floor)
        if now - self.lit >= run:
            self.phase, self.since = "off", now
            return 0
        # Just under the present water: the source burns at its lowest and does not go out.
        return min(top, max(request, supply - 1))


KEPT_DAYS, DAY_SAMPLES, NEEDED_DAYS = 28, 60, 5


class Advice:
    """The curve setting the house itself shows, from calm evenings when the room keeps its target.

    Every evening has one vote, so a single windy or festive one does not decide.
    """

    def __init__(self, days=None):
        self.days = {day: list(row) for day, row in (days or {}).items()}
        self.last = self.steady = None

    def add(self, now, day, dark, steady, water, target, outside, emitter):
        if not (dark and steady):
            self.steady = None
            return
        self.steady = now if self.steady is None else self.steady
        if now - self.steady < 1800 or self.last is not None and now - self.last < 60:
            return
        value = implied_design(water, target, outside, emitter)
        if value is None:
            return
        self.last = now
        count, mean = self.days.get(day, (0, 0))
        self.days[day] = [count + 1, mean + (value - mean) / (count + 1)]
        for old in sorted(self.days)[:-KEPT_DAYS]:
            del self.days[old]

    def result(self, design):
        votes = {day: round(mean, 1) for day, (count, mean) in sorted(self.days.items()) if count >= DAY_SAMPLES}
        found = {"days": votes, "needed": NEEDED_DAYS, "suggested": None}
        if len(votes) >= NEEDED_DAYS:
            change = median(votes.values()) - design
            agree = sum((value - design) * change > 0 and abs(value - design) >= 2 for value in votes.values())
            found["suggested"] = (round(design + _clamp(change, -5, 5)) if abs(change) >= 2 and agree >= len(votes) * 2 / 3
                                  else design)
        return found


class Regulation:
    """Everything above together: one look at the house, one answer for the source."""

    def __init__(self, data=None):
        data = data or {}
        self.rooms = {key: Room(value) for key, value in (data.get("rooms") or {}).items()}
        self.cycling = Cycling(bool(data.get("cycling")) and data.get("floor") is not None, data.get("floor"))
        self.advice = Advice(data.get("days"))
        self.wanted = self.frost = self.warm = False
        self.warmed = None  # when the room got too warm
        self.running, self.stopped = False, None  # a long run, and when the last one ended
        self.hot = self.cooling = None

    def snapshot(self):
        return {"rooms": {key: round(room.integral, 3) for key, room in self.rooms.items()},
                "cycling": self.cycling.active, "floor": self.cycling.floor, "days": self.advice.days}

    def rest(self, now, room=None):
        """No heating is wanted now; timers of a running cycle still move."""
        self.wanted = False
        self.running, self.stopped = False, now if self.running else self.stopped
        self.cycling.update(now, None, room, None, False, False, 0, "gas")

    def step(self, now, settings, source, emitter, rooms, outside, supply, burning, water, *, allowed=True, day="", dark=False):
        """rooms: {key: (temperature or None, target)}, the main one first. Returns what to ask for and why."""
        top = settings["max_flow"]
        for key in [key for key in self.rooms if key not in rooms]:
            del self.rooms[key]
        # Over the target nothing is heated, however cold it is outside; every room has to be that warm.
        over = [None if temperature is None else round(temperature - target, 2) for temperature, target in rooms.values()]
        least = None if None in over else min(over)
        # Long runs, where asked for: one run up to the overshoot, then a rest at least as long as the shortest run.
        long_run = settings.get("min_run", 0) * 60 if source == "gas" else 0
        overshoot = settings.get("overshoot", WARM)
        under = settings.get("undershoot", 0)
        if least is None:
            self.warm = False
        elif not self.warm:
            if least >= overshoot:
                self.warm, self.warmed = True, now
        else:
            # It stands until the rooms fall that far under the target. A short stop is waited out, unless a room got
            # clearly colder than its target (the program raised it).
            self.warm = least > -under or least > -max(WARM, under) and now - self.warmed < max(WARM_REST, long_run)
        answers = {}
        for key, (temperature, target) in rooms.items():
            answers[key] = self.rooms.setdefault(key, Room()).update(
                now, temperature, target, outside, settings, emitter, hold=not allowed or water or self.warm)
        lead = max(answers, key=lambda key: answers[key]["request"] - rooms[key][1])
        answer, (temperature, target) = answers[lead], rooms[lead]
        measured = [value for value, _ in rooms.values() if value is not None]
        coldest = min(measured, default=None)
        self.frost = coldest is not None and coldest < FROST + (1 if self.frost else 0)
        request = answer["request"]
        # Water barely warmer than the room heats nothing.
        self.wanted = allowed and not self.warm and request >= target + (3 if self.wanted else 6)
        if long_run:
            if self.running:
                # A run once begun goes on until the rooms are that warm, however little the curve asks meanwhile.
                self.wanted = allowed and not self.warm
            elif self.wanted and self.stopped is not None and now - self.stopped < long_run:
                # Resting between runs, unless a room got clearly cold.
                self.wanted = least is not None and least <= -1
            if self.running and not self.wanted:
                self.stopped = now
        self.running = bool(long_run) and self.wanted
        state = "heating" if self.wanted else "idle"
        if self.frost and not self.wanted:
            state, request = "frost", min(top, FROST_WATER)
        asked = None if state == "idle" else request
        # The source does not obey: let it rest before the water harms a floor.
        if self.cooling is not None and now - self.cooling >= 600:
            self.cooling = None
        too_hot = bool(burning) and not water and supply is not None and supply > top + 8
        self.hot = (self.hot if self.hot is not None else now) if too_hot else None
        if self.hot is not None and now - self.hot >= 180:
            self.cooling, self.hot = now, None
        if self.cooling is not None:
            state, asked = "too_hot", None
        setpoint = self.cycling.update(now, asked, temperature if temperature is not None else target, supply, burning, water, top, source)
        if self.running and asked is not None and not water and supply is not None:
            # Just under the present water the burner stays at its lowest; not lit yet, it is asked to light.
            self.cycling.active, self.cycling.duty = False, None
            setpoint = min(top, max(asked, supply - 1 if burning else supply + 10))
        main = next(iter(rooms))
        self.advice.add(now, day, dark, state == "heating" and lead == main and not water and answers[main]["error"] is not None
                        and abs(answers[main]["error"]) <= .2, request, target, outside, emitter)
        return {"state": state, "setpoint": setpoint, "lead": lead, "warm": self.warm, "request": None if asked is None else request,
                "cycling": self.cycling.active and asked is not None, "duty": self.cycling.duty,
                **{key: answer[key] for key in ("curve", "error", "p", "i", "d")}}
