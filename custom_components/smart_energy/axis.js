// Time axes. A record says from when a value holds, until the next record; the same rules as in programs.py.
export const DAYS = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];
export const minutes = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
export const clock = (value) => [Math.floor(value / 60) % 24, value % 60].map((part) => String(part).padStart(2, "0")).join(":");
export const today = () => (new Date().getDay() + 6) % 7;

// Today's sunrise and sunset in minutes after midnight, as sun.sun tells them.
export function sunTimes(hass) {
  const found = { sunrise:360, sunset:1080 }, told = hass?.states?.["sun.sun"]?.attributes ?? {};
  for (const [event, key] of [["sunrise", "next_rising"], ["sunset", "next_setting"]]) {
    const at = new Date(told[key] ?? NaN);
    if (!Number.isNaN(at.getTime())) found[event] = at.getHours() * 60 + at.getMinutes();
  }
  return found;
}

export const recordMinute = (row, sun) => row.at in sun ? Math.min(1439, Math.max(0, sun[row.at] + (row.offset ?? 0))) : minutes(row.at);

// When a record begins, in words.
export function recordTime(row, sun) {
  if (!(row.at in sun)) return row.at;
  const word = row.at === "sunrise" ? "východ" : "západ", offset = row.offset ?? 0;
  return `${clock(recordMinute(row, sun))} (${word}${offset ? ` ${offset > 0 ? "+" : "−"} ${Math.abs(offset)} min` : ""})`;
}

// The parts of one day: [{ from, to, row, target }]; row is the record that holds there, target null means OFF.
export function dayParts(rows, day, sun) {
  if (!rows.length) return [];
  const on = (weekday) => rows.map((row, index) => ({ index, row, at:recordMinute(row, sun) }))
    .filter(({ row }) => row.days.includes(weekday)).sort((a, b) => a.at - b.at || a.index - b.index);
  // What holds at midnight is the last record of the days before.
  let held = 0;
  for (let back = 1; back <= 7; back += 1) {
    const found = on((day - back + 7) % 7).at(-1);
    if (found) { held = found.index; break; }
  }
  const parts = [{ from:0, to:1440, row:held, target:rows[held].target }];
  for (const { index, row, at } of on(day)) {
    const last = parts.at(-1);
    if (at === last.from) Object.assign(last, { row:index, target:row.target });
    else if (row.target !== last.target) {
      last.to = at;
      parts.push({ from:at, to:1440, row:index, target:row.target });
    }
  }
  return parts;
}

export const valueNow = (rows, sun) => {
  const now = new Date(), minute = now.getHours() * 60 + now.getMinutes();
  return dayParts(rows, today(), sun).find(({ from, to }) => from <= minute && minute < to)?.target;
};

const el = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

// The ON/OFF axis of an appliance: today at a glance and its records below. rows is changed in place, changed() follows.
export function switchAxis(box, rows, getStates, changed) {
  const sun = sunTimes({ states:getStates() });
  const again = () => { changed(); switchAxis(box, rows, getStates, changed); };
  const press = (text, pressed, work, props = {}) => {
    const button = el("button", { type:"button", textContent:text, ...props });
    button.setAttribute("aria-pressed", String(pressed));
    button.addEventListener("click", (event) => { event.stopPropagation(); work(); again(); });
    return button;
  };
  const field = (props, work) => {
    const input = el("input", props);
    // Kept to itself: the form around would take these fields for its own.
    input.addEventListener("input", (event) => event.stopPropagation());
    input.addEventListener("change", (event) => {
      event.stopPropagation();
      if (input.value !== "") work(input.value);
      again();
    });
    return input;
  };
  const bar = el("div", { className:"axis-bar" }, ...dayParts(rows, today(), sun).map((part) => {
    const on = part.target !== null, piece = el("span", { textContent:on ? "ON" : "OFF", title:`${clock(part.from)}–${part.to === 1440 ? "24:00" : clock(part.to)} ${on ? "ON" : "OFF"}` });
    piece.style.width = (part.to - part.from) / 14.4 + "%";
    piece.toggleAttribute("data-on", on);
    return piece;
  }));
  const records = rows.map((row, index) => {
    const days = el("span", { className:"axis-days" }, ...DAYS.map((name, day) => {
      const on = row.days.includes(day);
      return press(name, on, () => { row.days = on ? row.days.filter((item) => item !== day) : [...row.days, day].sort(); }, { disabled:on && row.days.length === 1 });
    }));
    const since = el("select", { ariaLabel:"Od kdy" }, ...[["time", "v čase"], ["sunrise", "východ slunce"], ["sunset", "západ slunce"]]
      .map(([value, textContent]) => el("option", { value, textContent, selected:value === (row.at in sun ? row.at : "time") })));
    since.addEventListener("input", (event) => event.stopPropagation());
    since.addEventListener("change", (event) => {
      event.stopPropagation();
      Object.assign(row, { at:since.value === "time" ? clock(sun[row.at] ?? 360) : since.value, offset:0 });
      again();
    });
    const when = row.at in sun
      ? el("label", {}, "posun ", field({ type:"number", min:-720, max:720, step:5, value:row.offset ?? 0, ariaLabel:"Posun v minutách, záporný je před" }, (value) => { row.offset = Math.round(Number(value)); }), ` min · ${recordTime(row, sun).slice(0, 5)}`)
      : field({ type:"time", value:row.at, ariaLabel:"Od" }, (value) => { row.at = value.slice(0, 5); });
    return el("div", { className:"axis-record" }, days, since, when, press("ON", row.target !== null, () => { row.target = 1; }), press("OFF", row.target === null, () => { row.target = null; }),
      press("✕", false, () => { rows.splice(index, 1); }, { title:"Smazat záznam", ariaLabel:"Smazat záznam" }));
  });
  const style = el("style", { textContent:`.axis-bar { display:flex; height:30px; margin:4px 0 8px; } .axis-bar span { overflow:hidden; text-align:center; line-height:30px; font-size:12px; border:1px solid var(--energy-line, #8884); border-radius:8px; opacity:.6; box-sizing:border-box; }
    .axis-bar span[data-on] { opacity:1; background:#1f8a5f; color:#fff; } .axis-record { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px; } .axis-days { display:flex; flex-wrap:wrap; gap:3px; flex-basis:100%; }
    .axis-record button { min-width:34px; min-height:30px; border:1px solid var(--energy-line, #8884); border-radius:8px; background:none; color:inherit; font:inherit; cursor:pointer; } .axis-record button[aria-pressed=true] { background:var(--primary-color, #03a9f4); color:#fff; }
    .axis-record input { width:92px; } .axis-record select { width:auto; }` });
  box.replaceChildren(style, ...rows.length ? [bar, ...records] : [el("p", { className:"hint", textContent:"Osa je prázdná: HEM podle ní nespíná." })],
    el("div", { className:"buttons" }, press("+ Přidat záznam", false, () => { rows.push({ days:[0, 1, 2, 3, 4, 5, 6], at:rows.length ? "12:00" : "00:00", offset:0, target:rows.length ? 1 : null }); }, { className:"action" })),
    el("p", { className:"hint", textContent:"Záznam platí od svého času až do dalšího. HEM přepne v tu chvíli; ruční přepnutí mezi tím nechá být." }));
}
