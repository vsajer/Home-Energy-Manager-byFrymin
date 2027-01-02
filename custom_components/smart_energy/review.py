"""The daily review: what each day cost, what got worse, and one change worth trying.

Without Home Assistant. A day is held against what is usual in this house; a few plain rules propose a change
of the heating, and a model the person switched on may propose one of the heating or of the consumption.
Nothing is changed here, and whoever proposes, only the offered settings can change, within their limits,
after the person says so.
"""

import json
import re
from datetime import date, timedelta
from statistics import median

from .wording import CAR_BATTERY, CONCRETE, STYLES, VAGUE

KEPT_DAYS = 70
COMPARED = 14  # days before the reviewed one it is held against
NEEDED = 3  # complete days before anything is called better or worse
WATCHED = 7  # complete days before a change is proposed, and after it before it is judged
SHORT_S = 300
LATE_S = 3600  # a day first seen later than this after midnight is not a whole one
BASE_TEMP = 18  # degrees a house needs no heating at, for gas per degree day
# setting of the heating: (step, lowest, highest)
SETTINGS = {"min_run": (15, 0, 60), "overshoot": (-.2, .3, 2)}
NAMES = {"min_run": ("nejkratší běh hořáku", "min"), "overshoot": ("překmit nad cíl", "°C")}
ENERGY = ("house_kwh", "solar_kwh", "grid_kwh", "grid_kc")
# What a change is judged by: (how much worse counts, what it is called)
JUDGED = {"per_degree": (1.1, "stoupl plyn na stupeň"), "grid_kc": (1.25, "stoupla cena elektřiny ze sítě"),
          "grid_kwh": (1.25, "stoupl odběr ze sítě")}


def number(value, digits=1):
    text = f"{value:.{digits}f}"
    return (text.rstrip("0").rstrip(".") if "." in text else text).replace(".", ",")


def _windier(now, usual):
    """Whether it blew clearly more than usual, both in km/h."""
    return now is not None and usual is not None and now >= usual * 1.4 and now >= usual + 5


def sentences_question(state, history, style="friendly", before=()):
    """What the model is asked to say about the house for the card on the dashboard."""
    return (f"Jsi hlas chytrého domu. {STYLES[style]} {CONCRETE} Napiš česky nejvýš 8 krátkých vět, každou na vlastní řádek, bez odrážek a bez pozdravu. "
            "Nejdřív doporučení za celý dům, co teď nebo dnes udělat a proč: soláry a baterie domu (co kdy pustit ze slunce "
            "nebo v nízkém tarifu), spotřebiče, topení a teplá voda, větrání a vlhkost. Potom krátce, co se proti obvyklému "
            "zlepšilo nebo zhoršilo a jak dopadlo dřívější doporučení. O oblasti, ke které v datech nic není, nepiš. "
            "Nikdy neuváděj stav baterie ani dojezd elektromobilu. Každá věta nejvýš 110 znaků. "
            "Nevymýšlej si údaje, které v datech nejsou. Co je v datech v „neodpovida“, jmenuj a řekni zkontrolovat.\n"
            + (f"Minule zaznělo, tentokrát to řekni jinak a zmiň i jiné věci: {' | '.join(before)}\n" if before else "")
            + f"Teď: {json.dumps(state, ensure_ascii=False)}\nHistorie: {json.dumps(history, ensure_ascii=False)}")


def sentences(text):
    """The sentences of the model's answer without bullets, at most eight."""
    # One paragraph is as good as lines: a sentence ends where a capital letter or a number begins the next one.
    parts = re.split(r"\n|(?<=[.!?])\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]|\d+ )", str(text or ""))
    lines = (re.sub(r"^\s*(?:[-•*]|\d+[.)])\s+", "", part).strip() for part in parts)
    return [line[:200] for line in lines if line and not re.fullmatch(r"\d+[.)]", line)
            and not VAGUE.search(line) and not CAR_BATTERY.search(line)][:8]


def _appliance(values):
    """(name, kWh or None, times switched on or None) of a stored appliance day."""
    return (*values, None)[:3]


def _knobs(control, extra=None):
    """Everything that may be proposed now, each with its limits and the most one proposal moves it."""
    found = {key: {"name": NAMES[key][0], "unit": NAMES[key][1], "now": control[key], "low": low, "high": high,
                   "reach": 2 * abs(step)}
             for key, (step, low, high) in SETTINGS.items() if control.get(key) is not None}
    return {**found, **(extra or {})}


class Review:
    def __init__(self, data=None):
        data = data or {}
        self.days = data.get("days") or {}
        self.applied = data.get("applied")  # the change being watched
        self.refused = data.get("refused") or {}  # setting: the day it was turned down
        self.ai = data.get("ai")  # the last answer of the model
        self.burn = None  # when the present burn for heating began
        self.on = {}  # appliance: whether it was on at the last look

    def snapshot(self):
        return {"days": self.days, "applied": self.applied, "refused": self.refused, "ai": self.ai}

    # -- what is collected --

    def look(self, day, since_midnight, *, burner=None, water=False, now=0, gas=None, outside=None, over=None,
             appliances=(), energy=None, wind=None, airings=()):
        """One look at the house. appliances: (key, name, kWh of today or None, on or None), airings: (room, airing)."""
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
        if wind is not None:
            row["wind_sum"] = row.get("wind_sum", 0) + wind
            row["wind_n"] = row.get("wind_n", 0) + 1
        if over is not None:
            row["over_sum"] += max(0, over)
            row["over_n"] += 1
            row["over_max"] = round(max(row["over_max"], over), 2)
        for name, item in airings:
            # The humidity after an airing comes late, so the same airing is written again.
            row.setdefault("airings", {})[f"{name}:{item['at']}"] = [
                name, item["seconds"], item.get("planned"), item.get("before"), item.get("after")]
        for key, value in (energy or {}).items():
            if key in ENERGY and value is not None:
                row[key] = round(max(value, row.get(key) or 0), 3)
        for key, name, kwh, on in appliances:
            if kwh is None and on is None:
                continue
            _, used, times = _appliance(row["appliances"].get(key, [name, None, 0]))
            if kwh is not None:
                used = round(max(used or 0, kwh), 3)
            if on is not None:
                # Only a change seen between two looks is a start.
                times = (times or 0) + (on and self.on.get(key) is False)
                self.on[key] = bool(on)
            row["appliances"][key] = [name, used, times]

    # -- what it says --

    @staticmethod
    def facts(row):
        outside = row["out_sum"] / row["out_n"] if row["out_n"] else None
        gas = row["gas"]
        return {"gas": gas, "outside": outside, "starts": row["starts"],
                "wind": row["wind_sum"] / row["wind_n"] if row.get("wind_n") else None,
                "short": row["short"] / row["starts"] if row["starts"] else 0,
                "per_degree": None if gas is None or outside is None else gas / max(2, BASE_TEMP - outside),
                "over": row["over_sum"] / row["over_n"] if row["over_n"] else None, "over_max": row["over_max"],
                **{key: row.get(key) for key in ENERGY}}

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
        if now["wind"] is not None:
            words.append(f"vítr {number(now['wind'], 0)} km/h")
        if now["gas"] is not None or now["starts"]:
            words.append(f"starty hořáku {now['starts']}, z toho krátké {round(now['short'] * now['starts'])}")
        if line := ", ".join(words):
            found.append(("info", line[0].upper() + line[1:] + "."))
        if now["grid_kwh"] is not None:
            house = "" if now["house_kwh"] is None else f"dům {number(now['house_kwh'])} kWh, "
            cost = "" if now["grid_kc"] is None else f" za {number(now['grid_kc'], 0)} Kč"
            found.append(("info", f"Elektřina: {house}ze sítě {number(now['grid_kwh'])} kWh{cost}."))
        if aired := list(row.get("airings", {}).values()):
            found.append(("info", f"Větralo se {len(aired)}×, celkem {round(sum(item[1] for item in aired) / 60)} min."))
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
        winds = [item["wind"] for item in past if item["wind"] is not None]
        if len(winds) >= NEEDED and _windier(now["wind"], median(winds)):
            found.append(("info", f"Foukalo víc než obvykle ({number(now['wind'], 0)} místo {number(median(winds), 0)} km/h), "
                                  "plyn může být vyšší i kvůli tomu."))
        starts = median(item["starts"] for item in past)
        if now["starts"] > starts * 1.5 and now["starts"] >= starts + 4:
            found.append(("worse", f"Hořák startoval {now['starts']}×, obvykle {number(starts, 0)}×."))
        overs = [item["over"] for item in past if item["over"] is not None]
        if now["over"] is not None and len(overs) >= NEEDED and now["over"] > median(overs) + .4:
            found.append(("worse", f"Doma bylo nad cílem o {number(now['over'])} °C, obvykle o {number(median(overs))} °C."))
        costs = [item["grid_kc"] for item in past if item["grid_kc"] is not None]
        if now["grid_kc"] is not None and len(costs) >= NEEDED:
            usual_kc = median(costs)
            if now["grid_kc"] > usual_kc * 1.25 and now["grid_kc"] - usual_kc >= 5:
                found.append(("worse", f"Elektřina ze sítě stála {number(now['grid_kc'], 0)} Kč, "
                                       f"obvykle {number(usual_kc, 0)} Kč."))
        for key, values in row["appliances"].items():
            name, kwh, times = _appliance(values)
            others = [_appliance(other["appliances"][key]) for _, other in earlier if key in other["appliances"]]
            used = [item[1] for item in others if item[1] is not None]
            if kwh is not None and len(used) >= NEEDED and kwh > median(used) * 1.5 and kwh - median(used) >= .3:
                found.append(("worse", f"{name}: {number(kwh, 2)} kWh, obvykle {number(median(used), 2)} kWh."))
            starts_before = [item[2] for item in others if item[2] is not None]
            if times is not None and len(starts_before) >= NEEDED:
                usual_times = median(starts_before)
                if times > usual_times * 2 and times >= usual_times + 10:
                    found.append(("worse", f"{name}: zapnutí {times}×, obvykle {number(usual_times, 0)}×."))
        return yesterday, found

    def _recent(self, today, since=""):
        rows = [self.facts(row) for day, row in self.whole(today) if day > since]
        return rows[-WATCHED:]

    @staticmethod
    def _mean(rows, metric):
        values = [item[metric] for item in rows if item[metric] is not None]
        return sum(values) / len(values) if values else None

    def propose(self, today, control, extra=None):
        """The one change worth trying, or None. control: the heating settings, extra: the other knobs."""
        knobs = _knobs(control, extra)
        if self.applied is not None:
            after = self._recent(today, self.applied["day"])
            if len(after) < WATCHED:
                return None
            metric = self.applied.get("metric", "per_degree")
            worse, what = JUDGED[metric]
            before, now = self.applied.get("before"), self._mean(after, metric)
            key = self.applied["setting"]
            if before and now and now > before * worse and key in knobs and knobs[key]["now"] == self.applied["to"]:
                why = f"Po poslední změně {what} o {round((now / before - 1) * 100)} %."
                if metric == "per_degree" and _windier(self._mean(after, "wind"), self.applied.get("wind")):
                    why += " V té době ale víc foukalo."
                return self._proposal(today, key, knobs[key], self.applied["from"], why, revert=True)
            self.applied = None
        if (proposal := self._suggested(today, knobs)) is not None:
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
            if self._resting(today, key) or key not in knobs:
                continue
            step, lowest, highest = SETTINGS[key]
            now = knobs[key]["now"]
            new = round(min(highest, max(lowest, now + step)), 2)
            if new != now and (new - now) * step > 0:
                return self._proposal(today, key, knobs[key], new, why)
        return None

    def _resting(self, today, key):
        turned_down = self.refused.get(key)
        return bool(turned_down) and (date.fromisoformat(today) - date.fromisoformat(turned_down)).days < WATCHED

    # -- what a model adds --

    def question(self, today, control, extra=None, style="factual"):
        """What the model is asked, or None while there is too little to tell it."""
        days = self.whole(today)[-COMPARED:]
        if len(days) < NEEDED:
            return None
        data = []
        for day, row in days:
            facts = {key: None if value is None else round(value, 3) for key, value in self.facts(row).items()}
            used = {name: {"kWh": kwh, "zapnuti": times}
                    for name, kwh, times in map(_appliance, row["appliances"].values())}
            aired = [{"mistnost": name, "minuty": round(seconds / 60, 1), "doporuceno": planned, "vlhkost_pred": before,
                      "vlhkost_po": after} for name, seconds, planned, before, after in row.get("airings", {}).values()
                     ] if day >= days[-3:][0][0] else []
            data.append({"den": day, **facts, "spotrebice": used, **({"vetrani": aired} if aired else {})})
        allowed = {key: {"nazev": knob["name"], "jednotka": knob["unit"], "ted": knob["now"], "od": knob["low"],
                         "do": knob["high"]} for key, knob in _knobs(control, extra).items()}
        return (f"{STYLES[style]} {CONCRETE}\n"
                "Jsi poradce pro úsporu energie v jednom domě. Porovnej poslední den s tím, co je v tomto domě obvyklé, "
                "a najdi, kde vzniká nehospodárnost ve vytápění i ve spotřebě elektřiny. Počasí mění solár i topení, "
                "jeden den proto nepřeceňuj. Do advice napiš česky nejvýš tři krátké věty: co se zhoršilo nebo "
                "zlepšilo a co zkusit, i mimo povolená nastavení. Nevymýšlej si údaje, které v datech nejsou. "
                "Navrhuješ-li změnu povoleného nastavení, vyplň setting (jeho klíč), value a why, jinak nech setting "
                "prázdný. Navrhni nejvýš jednu změnu. U větrání (vetrani: délka a doporučená délka v minutách, vlhkost před a po) "
                "posuď, jestli délka stačí nebo je zbytečně dlouhá. U priority platí: vyšší číslo dřív dostane solární přebytek a "
                "od 0 výš se běžící spotřebič nevypne jen kvůli chybějícímu přebytku.\n"
                f"Povolená nastavení: {json.dumps(allowed, ensure_ascii=False)}\n"
                "Dny (gas v m³, outside °C, starts = starty hořáku, short = podíl běhů pod 5 minut, per_degree = plyn na "
                f"stupeň pod {BASE_TEMP} °C, wind = průměrný vítr v km/h, který potřebu tepla zvyšuje, over = °C nad cílem, house_kwh, solar_kwh, grid_kwh a grid_kc = odběr ze "
                f"sítě a jeho cena, spotrebice = kWh za den a kolikrát se zapnul): {json.dumps(data, ensure_ascii=False)}")

    def answer(self, today, data):
        """Keep what the model said; anything of another shape is dropped."""
        data = data if isinstance(data, dict) else {}
        text = lambda key: str(data.get(key) or "").strip()[:600]  # noqa: E731
        value = data.get("value")
        self.ai = {"day": today, "advice": text("advice"), "setting": text("setting"), "why": text("why"),
                   "value": value if type(value) in (int, float) else None}

    def _suggested(self, today, knobs):
        """The change the model asks for, held to the offered settings, their limits and one proposal's reach."""
        ai = self.ai
        if not ai or ai["day"] != today or ai["setting"] not in knobs or ai["value"] is None:
            return None
        key = ai["setting"]
        knob = knobs[key]
        now, reach = knob["now"], knob["reach"]
        if self._resting(today, key):
            return None
        new = round(min(knob["high"], now + reach, max(knob["low"], now - reach, ai["value"])), 2)
        if knob.get("whole"):
            new = round(new)
        # A value already outside the limits is not pulled further by clamping it.
        if new == now or (new - now) * (ai["value"] - now) < 0:
            return None
        return self._proposal(today, key, knob, new, "AI: " + (ai["why"] or ai["advice"]))

    def _proposal(self, today, key, knob, new, why, revert=False):
        old, unit = knob["now"], knob["unit"]
        verb = "Vrátit" if revert else "Změnit"
        text = f"{verb} {knob['name']} z {number(old)} na {number(new)}{' ' + unit if unit else ''}."
        return {"id": f"{today}:{key}:{new}", "setting": key, "from": old, "to": new, "why": why, "revert": revert,
                "name": knob["name"], "unit": unit, "text": text}

    def accept(self, today, proposal):
        """The change is made: watch it, unless it only takes an earlier one back."""
        if proposal["revert"]:
            self.applied = None
            self.refused[proposal["setting"]] = today
            return
        rows = self._recent(today)
        metric = "per_degree"
        if proposal["setting"] not in SETTINGS:
            metric = "grid_kc" if self._mean(rows, "grid_kc") is not None else "grid_kwh"
        self.applied = {"day": today, **{key: proposal[key] for key in ("setting", "name", "unit", "from", "to")},
                        "metric": metric, "before": self._mean(rows, metric), "wind": self._mean(rows, "wind")}

    def refuse(self, today, proposal):
        self.refused[proposal["setting"]] = today
        if proposal["revert"]:
            self.applied = None

    def report(self, today, control, extra=None):
        day, found = self.findings(today)
        watching = self.applied
        proposal = self.propose(today, control, extra)
        note = ""
        if proposal is None and watching is not None and self.applied is not None:
            name, unit = NAMES.get(watching["setting"], (watching.get("name"), watching.get("unit")))
            note = f"Sleduju poslední změnu: {name} na {number(watching['to'])}{' ' + unit if unit else ''}."
        elif proposal is None:
            whole = len(self.whole(today))
            note = ("Teď nic měnit nenavrhuju." if whole >= WATCHED
                    else f"Návrh úpravy přijde po {WATCHED} celých dnech, zatím jich mám {whole}.")
        advice = self.ai["advice"] if self.ai and self.ai["day"] == today else ""
        return {"day": day, "findings": [{"kind": kind, "text": text} for kind, text in found],
                "advice": advice, "proposal": proposal, "note": note}
