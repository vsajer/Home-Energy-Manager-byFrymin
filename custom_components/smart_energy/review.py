"""The daily review: what each day cost, what got worse, and one change worth trying.

Without Home Assistant. A day is held against what is usual in this house; a few plain rules propose a change,
and a model the person switched on may add its own. Nothing is changed here, and whoever proposes, only the
settings below can change, within their limits, after the person says so.
"""

import json
from datetime import date, timedelta
from statistics import median

KEPT_DAYS = 70
COMPARED = 14  # days before the reviewed one it is held against
NEEDED = 3  # complete days before anything is called better or worse
WATCHED = 7  # complete days before a change is proposed, and after it before it is judged
SHORT_S = 300
LATE_S = 3600  # a day first seen later than this after midnight is not a whole one
BASE_TEMP = 18  # degrees a house needs no heating at, for gas per degree day
# setting: (step, lowest, highest)
SETTINGS = {"min_run": (15, 0, 60), "overshoot": (-.2, .3, 2)}
NAMES = {"min_run": ("nejkratší běh hořáku", "min"), "overshoot": ("překmit nad cíl", "°C")}


def number(value, digits=1):
    text = f"{value:.{digits}f}"
    return (text.rstrip("0").rstrip(".") if "." in text else text).replace(".", ",")


class Review:
    def __init__(self, data=None):
        data = data or {}
        self.days = data.get("days") or {}
        self.applied = data.get("applied")  # the change being watched
        self.refused = data.get("refused") or {}  # setting: the day it was turned down
        self.ai = data.get("ai")  # the last answer of the model
        self.burn = None  # when the present burn for heating began

    def snapshot(self):
        return {"days": self.days, "applied": self.applied, "refused": self.refused, "ai": self.ai}

    # -- what is collected --

    def look(self, day, since_midnight, *, burner=None, water=False, now=0, gas=None, outside=None, over=None,
             appliances=()):
        """One look at the house. appliances: (key, name, kWh of today or None)."""
        row = self.days.get(day)
        if row is None:
            row = self.days[day] = {"whole": since_midnight <= LATE_S, "gas": None, "starts": 0, "short": 0,
                                    "out_sum": 0, "out_n": 0, "over_sum": 0, "over_n": 0, "over_max": 0,
                                    "appliances": {}}
            for old in sorted(self.days)[:-KEPT_DAYS]:
                del self.days[old]
        burning = bool(burner) and not water
        if burning and self.burn is None:
            self.burn = now
            row["starts"] += 1
        elif not burning and self.burn is not None:
            if now - self.burn < SHORT_S and not water:
                row["short"] += 1
            self.burn = None
        if gas is not None:
            row["gas"] = round(max(gas, row["gas"] or 0), 3)
        if outside is not None:
            row["out_sum"] += outside
            row["out_n"] += 1
        if over is not None:
            row["over_sum"] += max(0, over)
            row["over_n"] += 1
            row["over_max"] = round(max(row["over_max"], over), 2)
        for key, name, kwh in appliances:
            if kwh is not None:
                old = row["appliances"].get(key, [name, 0])[1]
                row["appliances"][key] = [name, round(max(old, kwh), 3)]

    # -- what it says --

    @staticmethod
    def facts(row):
        outside = row["out_sum"] / row["out_n"] if row["out_n"] else None
        gas = row["gas"]
        return {"gas": gas, "outside": outside, "starts": row["starts"],
                "short": row["short"] / row["starts"] if row["starts"] else 0,
                "per_degree": None if gas is None or outside is None else gas / max(2, BASE_TEMP - outside),
                "over": row["over_sum"] / row["over_n"] if row["over_n"] else None, "over_max": row["over_max"]}

    def whole(self, before):
        """The complete days before a date, the newest last."""
        return [(day, row) for day, row in sorted(self.days.items()) if day < before and row["whole"]]

    def findings(self, today):
        """(yesterday's date, [(kind, text)]); kind is info, better or worse."""
        yesterday = (date.fromisoformat(today) - timedelta(days=1)).isoformat()
        row = self.days.get(yesterday)
        if row is None or not row["whole"]:
            return yesterday, []
        now = self.facts(row)
        found = []
        words = []
        if now["gas"] is not None:
            words.append(f"plyn {number(now['gas'])} m³")
        if now["outside"] is not None:
            words.append(f"venku {number(now['outside'])} °C")
        words.append(f"starty hořáku {now['starts']}, z toho krátké {round(now['short'] * now['starts'])}")
        line = ", ".join(words)
        found.append(("info", line[0].upper() + line[1:] + "."))
        earlier = self.whole(yesterday)[-COMPARED:]
        if len(earlier) < NEEDED:
            found.append(("info", f"Na srovnání potřebuju aspoň {NEEDED} celé dny, zatím mám {len(earlier)}."))
            return yesterday, found
        past = [self.facts(other) for _, other in earlier]
        usual = [item["per_degree"] for item in past if item["per_degree"] is not None]
        if now["per_degree"] is not None and len(usual) >= NEEDED:
            change = now["per_degree"] / max(.001, median(usual)) - 1
            if abs(change) >= .15:
                found.append(("worse" if change > 0 else "better",
                              f"Plyn na stupeň venkovního mrazu je o {round(abs(change) * 100)} % "
                              f"{'horší' if change > 0 else 'lepší'} než obvykle."))
        starts = median(item["starts"] for item in past)
        if now["starts"] > starts * 1.5 and now["starts"] >= starts + 4:
            found.append(("worse", f"Hořák startoval {now['starts']}×, obvykle {number(starts, 0)}×."))
        overs = [item["over"] for item in past if item["over"] is not None]
        if now["over"] is not None and len(overs) >= NEEDED and now["over"] > median(overs) + .4:
            found.append(("worse", f"Doma bylo nad cílem o {number(now['over'])} °C, obvykle o {number(median(overs))} °C."))
        for key, (name, kwh) in row["appliances"].items():
            usual = [other["appliances"][key][1] for _, other in earlier if key in other["appliances"]]
            if len(usual) >= NEEDED and kwh > median(usual) * 1.5 and kwh - median(usual) >= .3:
                found.append(("worse", f"{name}: {number(kwh, 2)} kWh, obvykle {number(median(usual), 2)} kWh."))
        return yesterday, found

    def _recent(self, today, since=""):
        rows = [self.facts(row) for day, row in self.whole(today) if day > since]
        return rows[-WATCHED:]

    def _per_degree(self, rows):
        values = [item["per_degree"] for item in rows if item["per_degree"] is not None]
        return sum(values) / len(values) if values else None

    def propose(self, today, control):
        """The one change worth trying, or None. control: the present heating settings."""
        if self.applied is not None:
            after = self._recent(today, self.applied["day"])
            if len(after) < WATCHED:
                return None
            before, now = self.applied.get("before"), self._per_degree(after)
            key = self.applied["setting"]
            if before and now and now > before * 1.1 and control.get(key) == self.applied["to"]:
                return self._proposal(today, key, self.applied["to"], self.applied["from"],
                                      f"Po poslední změně stoupl plyn na stupeň o {round((now / before - 1) * 100)} %.",
                                      revert=True)
            self.applied = None
        if (proposal := self._suggested(today, control)) is not None:
            return proposal
        rows = self._recent(today)
        if len(rows) < WATCHED:
            return None
        mean = lambda key: sum(item[key] or 0 for item in rows) / len(rows)  # noqa: E731
        wanted = []
        if mean("starts") >= 8 and mean("short") > .25:
            wanted.append(("min_run", f"Za týden bylo v průměru {number(mean('starts'), 0)} startů denně a "
                                      f"{round(mean('short') * 100)} % běhů kratších než 5 minut."))
        if mean("over_max") > 1:
            wanted.append(("overshoot", f"Doma bývá až o {number(mean('over_max'))} °C víc, než je cíl."))
        for key, why in wanted:
            if self._resting(today, key):
                continue
            step, lowest, highest = SETTINGS[key]
            now = control.get(key)
            if now is None:
                continue
            new = round(min(highest, max(lowest, now + step)), 2)
            if new != now and (new - now) * step > 0:
                return self._proposal(today, key, now, new, why)
        return None

    def _resting(self, today, key):
        turned_down = self.refused.get(key)
        return bool(turned_down) and (date.fromisoformat(today) - date.fromisoformat(turned_down)).days < WATCHED

    # -- what a model adds --

    def question(self, today, control):
        """What the model is asked, or None while there is too little to tell it."""
        days = self.whole(today)[-COMPARED:]
        if len(days) < NEEDED:
            return None
        data = [{"den": day, **{key: None if value is None else round(value, 3) for key, value in self.facts(row).items()},
                 "spotrebice_kWh": dict(row["appliances"].values())} for day, row in days]
        allowed = {key: {"nazev": NAMES[key][0], "jednotka": NAMES[key][1], "ted": control.get(key),
                         "od": low, "do": high} for key, (_, low, high) in SETTINGS.items() if control.get(key) is not None}
        return ("Jsi poradce pro úsporu energie v jednom domě. Porovnej poslední den s tím, co je v tomto domě obvyklé. "
                "Do advice napiš česky nejvýš tři krátké věty: co se zhoršilo nebo zlepšilo a co zkusit, i mimo povolená "
                "nastavení. Nevymýšlej si údaje, které v datech nejsou. Navrhuješ-li změnu povoleného nastavení, vyplň "
                "setting (jeho klíč), value a why, jinak nech setting prázdný.\n"
                f"Povolená nastavení: {json.dumps(allowed, ensure_ascii=False)}\n"
                "Dny (gas v m³, outside °C, starts = starty hořáku, short = podíl běhů pod 5 minut, per_degree = plyn na "
                f"stupeň pod {BASE_TEMP} °C, over = °C nad cílem): {json.dumps(data, ensure_ascii=False)}")

    def answer(self, today, data):
        """Keep what the model said; anything of another shape is dropped."""
        data = data if isinstance(data, dict) else {}
        text = lambda key: str(data.get(key) or "").strip()[:600]  # noqa: E731
        value = data.get("value")
        self.ai = {"day": today, "advice": text("advice"), "setting": text("setting"), "why": text("why"),
                   "value": value if type(value) in (int, float) else None}

    def _suggested(self, today, control):
        """The change the model asks for, held to the allowed settings, their limits and two steps at once."""
        ai = self.ai
        if not ai or ai["day"] != today or ai["setting"] not in SETTINGS or ai["value"] is None:
            return None
        key = ai["setting"]
        step, lowest, highest = SETTINGS[key]
        now = control.get(key)
        if now is None or self._resting(today, key):
            return None
        reach = 2 * abs(step)
        new = round(min(highest, now + reach, max(lowest, now - reach, ai["value"])), 2)
        if new == now or not lowest <= new:
            return None
        return self._proposal(today, key, now, new, "AI: " + (ai["why"] or ai["advice"]))

    def _proposal(self, today, key, old, new, why, revert=False):
        name, unit = NAMES[key]
        verb = "Vrátit" if revert else "Změnit"
        return {"id": f"{today}:{key}:{new}", "setting": key, "from": old, "to": new, "why": why, "revert": revert,
                "text": f"{verb} {name} z {number(old)} na {number(new)} {unit}."}

    def accept(self, today, proposal):
        """The change is made: watch it, unless it only takes an earlier one back."""
        if proposal["revert"]:
            self.applied = None
            self.refused[proposal["setting"]] = today
            return
        self.applied = {"day": today, "setting": proposal["setting"], "from": proposal["from"], "to": proposal["to"],
                        "before": self._per_degree(self._recent(today))}

    def refuse(self, today, proposal):
        self.refused[proposal["setting"]] = today
        if proposal["revert"]:
            self.applied = None

    def report(self, today, control):
        day, found = self.findings(today)
        watching = self.applied
        proposal = self.propose(today, control)
        note = ""
        if proposal is None and watching is not None and self.applied is not None:
            note = f"Sleduju poslední změnu: {NAMES[watching['setting']][0]} na {number(watching['to'])}."
        elif proposal is None:
            whole = len(self.whole(today))
            note = ("Teď nic měnit nenavrhuju." if whole >= WATCHED
                    else f"Návrh úpravy přijde po {WATCHED} celých dnech, zatím jich mám {whole}.")
        advice = self.ai["advice"] if self.ai and self.ai["day"] == today else ""
        return {"day": day, "findings": [{"kind": kind, "text": text} for kind, text in found],
                "advice": advice, "proposal": proposal, "note": note}
