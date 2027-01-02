// The heating: its picture, the detail behind the card, the settings tab and the gas price list.
// The elements are rendered into the panel's own tree, so the panel's styles apply.

import { energyToday, gasSource, gasSources, openEnergy, readSources } from "./prices.js?v=7.7.0";
import { DAYS, clock, dayParts, recordTime, sunTimes, today, valueNow } from "./axis.js?v=7.7.0";
import { outputTargets, phoneNames, phonePicker } from "./appliance-editor.js?v=7.7.0";

const number = (value, digits = 1) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits:digits }).format(value);
const known = Number.isFinite;
const money = (value) => number(value, Math.abs(value) < 10 ? 2 : 0) + " Kč";
const czechDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("cs-CZ");
const todayIso = () => new Date().toLocaleDateString("sv-SE");

// Every written word is somewhere in the name or the id, accents aside.
export function entityMatches(id, name, query) {
  const normalize = (value) => value.toLocaleLowerCase("cs").normalize("NFD").replace(/\p{M}/gu, "");
  const searchable = normalize(id + " " + name);
  return normalize(query.trim()).split(/\s+/).every((part) => searchable.includes(part));
}

const SETUP = [
  ["source", "Zdroj tepla", [["gas", "Plynový kotel"], ["pump", "Tepelné čerpadlo"], ["electric", "Elektrokotel"],
    ["solid", "Dřevo nebo pelety"], ["district", "Dálkové teplo"], ["none", "Bez kotle"]]],
  ["water", "Teplá voda", [["none", "Neřeší"], ["flow", "Průtokem"], ["tank", "Bojler"], ["electric", "Samostatný el. bojler"]]],
  ["emitter", "Topení", [["radiator", "Radiátory"], ["floor", "Podlahové"], ["both", "Obojí"]]],
  ["coil", "El. spirála", [[false, "Ne"], [true, "Ano"]]],
];
// The sources that take electricity, and with it have an electricity meter.
export const takesPower = (source) => source === "pump" || source === "electric";
const LABELS = {
  room:"Teplota doma",
  burner:"Hořák", modulation:"Výkon hořáku", heating:"Vytápění", hot_water:"Ohřev vody", water_charging:"Nabíjení bojleru",
  water_enabled:"Příprava teplé vody povolená", pump:"Oběhové čerpadlo", supply:"Výstup", target:"Požadovaný výstup",
  return:"Zpátečka", outdoor:"Venku", pressure:"Tlak vody", water_temperature:"Teplá voda", water_target:"Cíl teplé vody", water_set:"Teplota bojleru v kotli (řízení)", water_once:"Jednorázový ohřev (řízení)",
  water_comfort:"Komfort teplé vody (řízení)", water_drop:"Kdy začít ohřívat vodu (řízení)",
  water_flow:"Průtok teplé vody", water_recharging:"Dohřívání bojleru", water_valve:"Trojcestný ventil na vodu", water_circulation:"Cirkulace teplé vody",
  water_disinfecting:"Dezinfekce bojleru", water_low:"Snížená teplota vody", water_max:"Nejvyšší teplota vody", water_starts:"Počet ohřevů vody", water_runtime:"Ohřev vody celkem", exhaust:"Spaliny", starts:"Starty hořáku", runtime:"Hořák celkem",
  supply_limit:"Nejvyšší výstup v kotli", heating_enabled:"Vytápění povolené v kotli",
  service_code:"Provozní kód", service_number:"Číslo kódu", last_error:"Poslední hlášení", heat_energy:"Teplo do topení",
  water_energy:"Teplo do vody", burner_max:"Nejvyšší výkon hořáku", burner_min:"Nejnižší výkon hořáku", burner_pause:"Nejkratší pauza mezi starty",
  hysteresis_on:"Zapnout hořák pod cílem o", hysteresis_off:"Vypnout hořák nad cílem o", pump_max:"Nejvyšší výkon čerpadla", pump_min:"Nejnižší výkon čerpadla", pump_after:"Doběh čerpadla",
  service_mode:"Plán servisu v kotli", service_date:"Datum servisu", service_hours:"Servis po hodinách", gas_meter:"Plynoměr", gas_pulse:"Jazýček na plynoměru", electricity_meter:"Elektroměr topení", power:"Příkon topení" };
const UNITS = { modulation:"%", supply:"°C", target:"°C", return:"°C", outdoor:"°C", pressure:"bar", water_temperature:"°C",
  room:"°C", water_target:"°C", water_set:"°C", water_flow:"l/min", water_energy:"kWh", exhaust:"°C", power:"W" };
// HEM's own pictures of what stands in a TH zone, as the icon set "hemth". Parts run clockwise so that they add up,
// holes the other way round.
const block = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const hole = (x, y, w, h, r) => `M${x + r} ${y}a${r} ${r} 0 0 0 ${-r} ${r}v${h - 2 * r}a${r} ${r} 0 0 0 ${r} ${r}h${w - 2 * r}a${r} ${r} 0 0 0 ${r} ${-r}v${2 * r - h}a${r} ${r} 0 0 0 ${-r} ${-r}z`;
const disc = (x, y, r, sweep = 1) => `M${x - r} ${y}a${r} ${r} 0 0 ${sweep} ${2 * r} 0a${r} ${r} 0 0 ${sweep} ${-2 * r} 0z`;
const drop = (x, y, r) => `M${x} ${y}C${x + r * .6} ${y + r} ${x + r} ${y + r * 1.6} ${x + r} ${y + r * 2.2}a${r} ${r} 0 0 1 ${-2 * r} 0C${x - r} ${y + r * 1.6} ${x - r * .6} ${y + r} ${x} ${y}z`;
// A blade of the fan, turned about the middle.
const blade = (turn) => {
  const at = (x, y) => {
    const angle = turn * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    return `${(12 + x * cos - y * sin).toFixed(2)} ${(12 + x * sin + y * cos).toFixed(2)}`;
  };
  return `M${at(0, 0)}C${at(-3.6, -3)} ${at(-2.6, -7.4)} ${at(.8, -7.2)}C${at(4, -6.6)} ${at(3, -2.6)} ${at(0, 0)}z`;
};
// Each picture in parts: [what moves, outline, drawn as a line]. A part moves only while its device runs.
const TH_PARTS = {
  // Four ribs on two rails with the thermostatic head; warmth rises from them.
  radiator:[["wave", "M5.3 6c-1.5-1.5 1.5-2.5 0-4.6", true], ["wave", "M10 6c-1.5-1.5 1.5-2.5 0-4.6", true], ["wave", "M14.7 6c-1.5-1.5 1.5-2.5 0-4.6", true],
    ["", [1.5, 5.7, 9.9, 14.1].map((x) => block(x, 8, 3.2, 12, 1.6)).join("") + block(2, 10.4, 17.5, 1.7, .6) + block(2, 16, 17.5, 1.7, .6)
      + block(2.3, 19.2, 1.6, 3, .6) + block(14.9, 19.2, 1.6, 3, .6) + block(18.2, 8.4, 5, 6, 2.2)]],
  // A cabinet on feet; the drop it takes out of the air falls.
  dryer:[["", block(4, 2, 16, 18.5, 3.2) + hole(6, 4, 12, 14.5, 1.6) + block(6, 20, 2.4, 2.4, .8) + block(15.6, 20, 2.4, 2.4, .8)], ["drip", drop(12, 6.2, 3.4)]],
  fan:[["", disc(12, 12, 10.6) + disc(12, 12, 8.9, 0)], ["rotor", blade(0) + blade(120) + blade(240) + disc(12, 12, 2)]],
  // A unit on the wall and the air it blows down.
  ac:[["", block(1.5, 3.5, 21, 9, 2.6) + hole(4, 8.8, 16, 1.6, .7)], ["air", block(5.6, 14.5, 2, 5, 1)], ["air", block(11, 14.5, 2, 7.5, 1)], ["air", block(16.4, 14.5, 2, 5, 1)]],
  // The full tank of a dehumidifier, its water moving.
  tank:[["", "M3.5 5H20.5L18.3 21.5H5.7ZM5.6 7L7 19.5H17L18.4 7Z"], ["water", "M7 12.5q2.5-1.8 5 0t5 0L16.5 19H7.5Z"]],
  // A gas boiler on the wall: the flame in its window and the pipes under it.
  boiler:[["", block(4, 1, 16, 17.5, 3) + hole(6.5, 3.4, 11, 10, 2) + disc(8.4, 16, 1.1, 0) + disc(15.6, 16, 1.1, 0)
    + "M7.2 18.5h2v4.5h-2zM14.8 18.5h2v4.5h-2z"], ["flame", "M12 4.4c.6 2.2 3.2 3.2 3.2 5.6a3.2 3.2 0 0 1-6.4 0c0-1.4.8-2.2 1.4-2.8.1.9.5 1.4 1.1 1.6-.4-1.6-.2-3.1.7-4.4z"]],
};
const TH_ICONS = Object.fromEntries(Object.entries(TH_PARTS).map(([name, parts]) => [name, parts.filter(([, , line]) => !line).map(([, path]) => path).join("")]));
// The drawing itself, for the places where it may move; run sets it going.
const thIcon = (name, run) => {
  const holder = document.createElement("template");
  holder.innerHTML = `<svg class="th-icon" viewBox="0 0 24 24" aria-hidden="true">${TH_PARTS[name].map(([kind, path, line]) =>
    `<path class="${kind}${line ? " line" : ""}" d="${path}"/>`).join("")}</svg>`;
  const icon = holder.content.firstChild;
  icon.toggleAttribute("data-run", Boolean(run));
  return icon;
};
window.customIcons = { ...window.customIcons, hemth:{ getIcon:async (name) => ({ path:TH_ICONS[name], viewBox:"0 0 24 24" }) } };
const MODE_NAMES = { off:"OFF", home:"DOMA", away:"PRYČ", hand:"RUČNĚ" };
// What may be changed on the boiler by hand.
const BOILER_CONTROLS = ["heating_enabled", "supply_limit", "burner_max", "burner_min", "burner_pause", "hysteresis_on", "hysteresis_off", "pump_max", "pump_min", "pump_after"];
// A reading in the overview is told by its icon; its name shows on hover and in the title of the chart.
const READING_ICONS = { room:"mdi:home-thermometer-outline", burner:"mdi:fire", modulation:"mdi:speedometer", heating:"hemth:radiator", hot_water:"mdi:shower-head",
  water_charging:"mdi:water-boiler", pump:"mdi:pump", supply:"mdi:thermometer-chevron-up", return:"mdi:thermometer-chevron-down", target:"mdi:target", outdoor:"mdi:sun-thermometer-outline",
  pressure:"mdi:gauge", water_temperature:"mdi:water-thermometer", water_target:"mdi:water-thermometer-outline", water_flow:"mdi:water-pump", water_recharging:"mdi:water-sync",
  water_valve:"mdi:valve", water_circulation:"mdi:rotate-right", water_disinfecting:"mdi:bacteria-outline", water_low:"mdi:thermometer-low", water_max:"mdi:thermometer-high",
  water_starts:"mdi:counter", water_runtime:"mdi:timer-outline", exhaust:"mdi:smoke", starts:"mdi:restart", runtime:"mdi:clock-outline", water_enabled:"mdi:water-check",
  service_code:"mdi:information-outline", service_number:"mdi:numeric", last_error:"mdi:alert-circle-outline", heat_energy:"mdi:home-lightning-bolt-outline", water_energy:"mdi:water-plus",
  gas_meter:"mdi:meter-gas", electricity_meter:"mdi:meter-electric", power:"mdi:flash" };
const CONTROL_DEFAULTS = { radiator:{ design:50, max_flow:60 }, both:{ design:45, max_flow:50 }, floor:{ design:35, max_flow:40 } };

// Buttons of the heating dialog: a tenth of a degree less or more; at home, where the program decides, away and off.
export function thermostatButtons(control) {
  if (!control?.enabled) return { steps:[], modes:[] };
  const call = (service, data = {}) => ({ service, data:{ entity_id:control.entity, ...data } });
  const step = (change) => call("set_temperature", { temperature:Math.max(5, Math.min(28, Math.round((control.target + change) * 10) / 10)), hvac_mode:"heat" });
  // While a window holds the heating, that is what goes on; the chosen mode comes back by itself.
  const held = Boolean(control.window) && control.on, open = control.windows ?? [];
  const window = { text:open.length > 1 ? "OKNA" : "OKNO", count:open.length, pressed:held || open.length > 0, window:true,
    label:open.length ? `Otevřeno: ${open.join(", ")}.` : "Všechna okna jsou zavřená." };
  return { steps:[{ text:"−", label:"Ubrat 0,1 °C", ...step(-.1) }, { text:"+", label:"Přidat 0,1 °C", ...step(.1) }], modes:[
    ...Object.entries(control.presets).map(([key, value]) => ({ text:MODE_NAMES[key], pressed:!held && control.mode === key,
      label:key === "away" ? `O ${number(Math.abs(value))} °C méně než DOMA` : control.program?.enabled ? "Topit podle časového programu" : `${number(value)} °C doma`,
      ...call("set_preset_mode", { preset_mode:key }) })),
    window,
    { text:"OFF", label:"Netopit, hlídat jen mráz", pressed:control.mode === "off", ...call("set_hvac_mode", { hvac_mode:"off" }) },
  ] };
}
// The small text in the boiler of the picture.
function aimText(control) {
  if (!control?.enabled) return null;
  // Open windows are told by the strip below the picture.
  return MODE_NAMES[control.mode] + (control.on ? " " + number(control.target) + "°" : "");
}

// How it is at home, for the corner of the picture.
export function homeFacts(data) {
  const { room, humidity } = data.control ?? {}, warm = known(room) ? room : data.room;
  return [known(warm) && number(warm) + " °C", known(humidity) && number(humidity, 0) + " %"].filter(Boolean);
}

const MODE_ICONS = { off:"mdi:power", home:"mdi:home-account", away:"mdi:home-export-outline", hand:"mdi:hand-back-right-outline" };
// The thermostat as the narrow strip of the card shows it: [icon, name, value, what comes later].
export function roomFacts(data) {
  const control = data.control ?? {};
  if (data.source === "none" && control.output !== "pwm") return null;
  const now = known(control.room) ? number(control.room) + " °C" : "—";
  const air = [["mdi:home-thermometer-outline", "Doma", now], ["mdi:water-percent", "Vlhkost", known(control.humidity) ? number(control.humidity, 0) + " %" : "— %"]];
  if (!control.enabled) return { off:true, parts:[...air, ["mdi:power", "Režim", "Vypnuto"]] };
  const { until, next } = control.program ?? {};
  const later = control.on && control.program?.enabled && until && known(next)
    ? "od " + new Date(until).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }) + " " + number(next) + "°" : "";
  return { off:!control.on, parts:[...air, ["mdi:target", "Zadaná", control.on ? number(control.target) + " °C" : "—"], [...control.window && control.on ? ["mdi:window-open-variant", "Režim", control.windows?.length > 1 ? "OKNA " + control.windows.length : "OKNO"] : [MODE_ICONS[control.mode], "Režim", MODE_NAMES[control.mode]], ...later ? [later] : []]] };
}

const PUMP_LABELS = { burner:"Kompresor", modulation:"Výkon čerpadla", starts:"Starty kompresoru", runtime:"Kompresor celkem" };
const ELECTRIC_LABELS = { burner:"Topné těleso", modulation:"Výkon kotle", starts:"Starty kotle", runtime:"Kotel celkem" };
const SOLID_LABELS = { burner:"Kotel hoří", modulation:"Výkon kotle", starts:"Zátopy", runtime:"Kotel celkem" };
const DISTRICT_LABELS = { burner:"Odběr tepla", modulation:"Otevření ventilu", starts:"Sepnutí", runtime:"V provozu celkem" };
const labelOf = (field, source) => ({ pump:PUMP_LABELS, electric:ELECTRIC_LABELS, solid:SOLID_LABELS, district:DISTRICT_LABELS }[source] ?? {})[field] ?? LABELS[field];
export const SOURCE_NAMES = { gas:"Kotel", pump:"Čerpadlo", electric:"Kotel", solid:"Kotel", district:"Výměník" };

// What the boiler says it is doing, by the service number of Bosch, Buderus and Junkers boilers.
const STATUS = { 200:"Kotel topí", 201:"Kotel ohřívá vodu", 202:"Pauza, kotel šetří starty hořáku", 203:"Připraven, teplo není potřeba",
  204:"Pauza, voda je teplejší, než je potřeba", 208:"Režim kominík", 265:"Pauza, stačí malý výkon", 270:"Kotel se spouští",
  283:"Hořák startuje", 284:"Hořák zapaluje", 305:"Pauza po ohřevu vody" };
function boilerStatus(data, off, heating, water) {
  if (off) return "Bez údajů z kotle";
  const plain = water ? "Ohřívá vodu" : heating ? "Topí" : "Stojí, teplo není potřeba";
  if (!["gas", "electric"].includes(data.source)) return plain;
  const code = String(data.service_number ?? "").trim();
  return STATUS[code] ?? (/^\d+$/.test(code) && code !== "0" ? `${plain} (kód ${code})` : plain);
}

function shown(field, value) {
  if (typeof value === "boolean") return value ? "Zapnuto" : "Vypnuto";
  if (field === "runtime" || field === "water_runtime") return number(value / 60, 0) + " h";
  return known(value) ? number(value) + (UNITS[field] ? " " + UNITS[field] : "") : String(value);
}

export const sceneStyles = `
  .heat-scene { display:block; width:100%; }
  .heat-scene .pipe { fill:none; stroke:#5f86a6; stroke-width:5; stroke-linecap:round; stroke-linejoin:round; }
  .heat-scene .flow { fill:none; stroke:#fff0c9; stroke-width:2.5; stroke-linecap:round; stroke-dasharray:2 10; opacity:0; }
  .heat-scene .live > .pipe { stroke:#ff9d55; }
  .heat-scene .live > .flow { opacity:1; animation:heat-flow .8s linear infinite; }
  .heat-scene .screen { fill:#d8f6ff; font:700 13px Roboto,system-ui,sans-serif; font-variant-numeric:tabular-nums; }
  .heat-scene .watts, .heat-scene .supply { fill:#ffe08a; font:700 10px Roboto,system-ui,sans-serif; font-variant-numeric:tabular-nums; }
  .heat-scene .supply { fill:#ffc48a; }
  .heat-scene .flames, .heat-scene .waves, .heat-scene .stream { opacity:0; }
  .heat-scene .on .flames, .heat-scene .on .waves, .heat-scene .on .stream { opacity:1; }
  .heat-scene .flames path { transform-box:fill-box; transform-origin:50% 100%; }
  .heat-scene .on .flames path { animation:heat-flame .7s ease-in-out infinite alternate; }
  .heat-scene .on .flames path:nth-child(even) { animation-delay:-.35s; }
  .heat-scene .led { fill:#76dbfc; } .heat-scene .on .led { fill:#c4fa8c; } .heat-scene .fault .led { fill:#ff735f; }
  .heat-scene .fan { transform-box:fill-box; transform-origin:center; }
  .heat-scene .on .fan { animation:heat-spin 1.4s linear infinite; }
  .heat-scene .heater { fill:none; stroke:#596477; stroke-linecap:round; }
  .heat-scene .on .heater { stroke:#ffa968; filter:drop-shadow(0 0 3px #ff8e4a); }
  .heat-scene .loop { fill:none; stroke:#5c7890; } .heat-scene .on .loop { stroke:#ff8a3d; }
  .heat-scene .on .stream { animation:heat-flow .6s linear infinite; }
  .heat-scene .aim { fill:#c4fa8c; font:700 10px Roboto,system-ui,sans-serif; font-variant-numeric:tabular-nums; }
  .heat-scene [data-detail] { cursor:pointer; outline:none; }
  .heat-scene [data-detail]:is(:hover,:focus-visible) .aim-box { stroke:#94dbff; }
  .heat-scene .zones-hit { fill:transparent; } .heat-scene [data-detail]:is(:hover,:focus-visible) > .zones-hit { stroke:#94dbff; }
  .heat-scene .bolt { fill:#223a50; stroke:#6f8ea8; } .heat-scene .bolt + path { fill:#8ba3b8; }
  .heat-scene .on .bolt { fill:#5b4310; stroke:#ffcf5c; } .heat-scene .on .bolt + path { fill:#ffdc72; }
  @keyframes heat-flow { to { stroke-dashoffset:-24; } }
  @keyframes heat-flame { from { transform:scaleY(.8); } to { transform:scaleY(1.08); } }
  @keyframes heat-spin { to { transform:rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .heat-scene * { animation:none !important; } }`;

let scenes = 0;
const degrees = (value) => known(value) ? Math.round(value) + "°" : "—";

// setup: source, water, emitter, coil. live: heating, water, coil (booleans), supply, tank (°C), watts, fault.
// Only numbers and fixed words get into the markup.
export function heatingScene(setup, live = {}) {
  const id = "hs" + (++scenes);
  const on = (test) => test ? "on" : "";
  const paint = (name) => `url(#${id}${name})`;
  const pipe = (d, active) => `<g class="${active ? "live" : ""}"><path class="pipe" d="${d}"/><path class="flow" d="${d}"/></g>`;
  const working = live.burning ?? Boolean(live.heating || live.water);
  const state = [on(working), live.fault ? "fault" : ""].join(" ");
  const temp = degrees(live.supply);
  const aim = live.aim ? (y, x = 52) => `<rect class="aim-box" x="${x - 34}" y="${y}" width="68" height="15" rx="5" fill="#101c2a" stroke="#5c7890"/>
    <text class="aim" x="${x}" y="${y + 11}" text-anchor="middle">${live.aim}</text>` : () => "";

  const pump = setup.source === "pump";
  const outdoorUnit = () => `<g class="${state}">
    <rect x="6" y="34" width="100" height="78" rx="11" fill="${paint("steel")}" stroke="#dcebf4"/>
    <path d="M18 112v7h14m60-7v7H78" fill="none" stroke="#7193ab" stroke-width="5" stroke-linecap="round"/>
    <circle cx="46" cy="73" r="31" fill="#101c2a" stroke="#5c7890" stroke-width="2"/>
    <g class="fan"><circle cx="46" cy="73" r="25" fill="none"/>${[0, 90, 180, 270].map((angle) =>
      `<path transform="rotate(${angle} 46 73)" d="M46 73c-9-7-8-19 1-23 7 6 7 15-1 23z" fill="#a9c3d6"/>`).join("")}</g>
    <circle cx="46" cy="73" r="5" fill="#dcebf4"/>
    <rect x="80" y="43" width="22" height="19" rx="4" fill="#101c2a"/>
    <text class="screen" style="font-size:10px" x="91" y="56" text-anchor="middle">${temp}</text>
    <path d="M83 72h16m-16 7h16m-16 7h16" stroke="#7f97ab" stroke-width="2" stroke-linecap="round"/>
    <rect class="led" x="85" y="97" width="12" height="4" rx="2"/>${aim(16, 56)}</g>`;
  const boiler = () => {
    const gas = setup.source === "gas", solid = setup.source === "solid";
    const inside = solid ? `<g class="flames" fill="${paint("wood")}">${[34, 46, 58, 70].map((x) =>
      `<path d="M${x - 6} 78c-1-9 5-11 6-22 5 9 8 14 6 22z"/>`).join("")}</g><g fill="#8a5a34" stroke="#5f3b20"><rect x="24" y="78" width="38" height="7" rx="3.5"/><rect x="42" y="80" width="38" height="7" rx="3.5"/></g>`
      : setup.source === "district" ? '<path class="heater" d="M25 80V60l9 20V60l9 20V60l9 20V60l9 20V60l9 20V60l9 20V60" stroke-width="3" stroke-linejoin="round"/>'
      : gas ? `<g class="flames" fill="${paint("fire")}">${[30, 44, 58, 72].map((x) =>
      `<path d="M${x - 6} 83c-1-9 5-12 6-24 5 9 8 16 6 24z"/>`).join("")}</g><rect x="22" y="83" width="60" height="4" rx="2" fill="#6f8598"/>`
      : '<path class="heater" d="M26 70q5-14 9 0t9 0 9 0 9 0 9 0 8 0" stroke-width="4"/>';
    return `<g class="${state}">${gas || solid ? '<rect x="45" y="1" width="14" height="18" rx="3" fill="#b9c7d2" stroke="#7f97ab"/>' : ""}
      <rect x="10" y="13" width="84" height="94" rx="13" fill="${paint("steel")}" stroke="#dcebf4"/>
      <rect x="18" y="21" width="42" height="22" rx="5" fill="#101c2a"/><text class="screen" x="39" y="37" text-anchor="middle">${temp}</text>
      <circle cx="77" cy="32" r="10" fill="#f7fbfd" stroke="#7f97ab" stroke-width="1.5"/>
      <path d="M77 32l5-5" stroke="#d2473c" stroke-width="2" stroke-linecap="round"/>
      ${live.aim ? `<g transform="translate(0 -3)">` : "<g>"}<rect x="18" y="50" width="68" height="40" rx="8" fill="#101c2a" stroke="#5c7890"/>${inside}</g>
      ${aim(89)}<rect class="led" x="${live.aim ? 64 : 43}" y="${live.aim ? 23 : 96}" width="${live.aim ? 4 : 18}" height="4" rx="2"/></g>`;
  };
  const tank = () => `<g class="${on(live.coil)}" ${live.coilAim ? `data-detail="boiler" tabindex="0" role="button" aria-label="Bojler, elektrická spirála: ${live.coilAim}"` : ""}>
    <path d="M166 118v7m32-7v7" stroke="#7193ab" stroke-width="6" stroke-linecap="round"/>
    <rect x="150" y="13" width="64" height="106" rx="25" fill="${paint("steel")}" stroke="#dcebf4"/>
    <rect x="160" y="33" width="44" height="68" rx="11" fill="${paint("water")}" stroke="#445a73" stroke-width="2"/>
    <rect x="163" y="50" width="38" height="19" rx="6" fill="#101c2acc"/>
    <text class="screen" x="182" y="64" text-anchor="middle">${degrees(live.tank)}</text>
    ${live.coilAim ? `<rect class="aim-box" x="160" y="99" width="44" height="14" rx="5" fill="#101c2a" stroke="#5c7890"/>
      <text class="aim" x="182" y="109.5" text-anchor="middle">${live.coilAim}</text>` : ""}
    ${setup.coil ? `<path class="heater" d="M167 87q4-9 7 0t7 0 7 0 8 0" stroke-width="3.5"/>
      <circle class="bolt" cx="214" cy="93" r="11" stroke-width="1.5"/><path d="M216 85l-7 9h5l-2 8 7-10h-5z"/>
      ${live.coil && known(live.watts) ? `<rect x="159" y="17" width="46" height="14" rx="5" fill="#101c2a" stroke="#ffcf5c"/>
      <text class="watts" x="182" y="27.5" text-anchor="middle">${number(live.watts / 1000)} kW</text>` : ""}` : ""}</g>`;
  const tap = () => `<g class="${on(live.water)}" transform="translate(0 8)">
    <path d="M179 60V48m-12-2h24" stroke="#c3d2dd" stroke-width="6" stroke-linecap="round"/>
    <path d="M164 70h30q14 0 14 14v4" fill="none" stroke="#dcebf4" stroke-width="13"/>
    <path d="M164 70h30q14 0 14 14v4" fill="none" stroke="#a9bccb" stroke-width="8"/>
    <path class="stream" d="M208 94v26" stroke="#ff9d55" stroke-width="5" stroke-dasharray="7 5" stroke-linecap="round"/></g>`;
  const waves = (xs, y) => `<g class="waves" fill="none" stroke="#ffb27a" stroke-width="2.5" stroke-linecap="round">${xs.map((x) =>
    `<path d="M${x} ${y}q-6-6 0-12t0-12"/>`).join("")}</g>`;
  const radiator = () => `<g class="${on(live.heating)}"><path d="M274 60h70m-70 48h70" stroke="#7f97ab" stroke-width="6"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((fin) => `<rect x="${(268 + fin * 11.8).toFixed(1)}" y="52" width="9.5" height="64" rx="4.5"
      fill="${paint(live.heating ? "warm" : "steel")}"/>`).join("")}${waves([285, 308, 331], 43)}</g>`;
  const floor = (alone) => `<g class="${on(live.heating)}">
    <path d="M256 118l24-36h72v6l-12 36h-84z" fill="#5c7488"/>
    <path d="M256 118l24-36h72l-12 36z" fill="${paint("steel")}" stroke="#dcebf4"/>
    <path class="loop" d="M306 118V112H269l5-7h66l3-7h-64l5-7h60" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${alone ? waves([292, 314, 336], 72) : ""}</g>`;
  const heats = setup.source !== "none";
  const emitters = !heats ? "" : setup.emitter === "floor" ? floor(true) : setup.emitter === "both"
    ? floor(false) + `<g transform="translate(121 4) scale(.62)">${radiator()}</g>` : radiator();

  const heaters = !live.zones || !heats ? emitters : `<g data-detail="heating-zones" tabindex="0" role="button" aria-label="TH zóny, hlavice a program"><rect class="zones-hit" x="252" y="28" width="104" height="96" rx="10"/>${emitters}</g>`;

  const middle = setup.water !== "none", radiators = setup.emitter === "radiator";
  const edge = pump ? 106 : 94, bottom = pump ? 112 : 107;
  const pipes = !heats ? "" : middle
    ? (setup.water === "electric" ? "" : pipe(`M${edge} 78H${setup.water === "tank" ? 150 : 160}`, live.water))
      + (setup.water === "tank" && live.water && known(live.supply) ? `<text class="supply" x="${(edge + 150) / 2}" y="70" text-anchor="middle">${degrees(live.supply)}</text>` : "")
      + pipe(`M54 ${bottom}V128q0 9 9 9H${radiators ? 299 : 297}q9 0 9-9V${radiators ? 116 : 122}`, live.heating)
    : pipe(radiators ? `M${edge} 84H222` : `M${edge - 4} 96H226`, live.heating);
  return `<svg class="heat-scene" viewBox="0 0 360 146" ${live.aim || live.coilAim || live.zones ? 'role="group" aria-label="Topení"' : 'aria-hidden="true"'}><defs>
      <linearGradient id="${id}steel" x2="1" y2="1"><stop stop-color="#f2f7fa"/><stop offset=".45" stop-color="#c3d2dd"/><stop offset="1" stop-color="#7f97ab"/></linearGradient>
      <linearGradient id="${id}warm" x2="0" y2="1"><stop stop-color="#ffc48a"/><stop offset="1" stop-color="#e8763a"/></linearGradient>
      <linearGradient id="${id}fire" y1="1" x2="0" y2="0"><stop stop-color="#1e5bff"/><stop offset=".55" stop-color="#4fb4ff"/><stop offset="1" stop-color="#d9f6ff"/></linearGradient>
      <linearGradient id="${id}wood" y1="1" x2="0" y2="0"><stop stop-color="#ff5a1f"/><stop offset=".55" stop-color="#ffa02e"/><stop offset="1" stop-color="#ffe9a0"/></linearGradient>
      <linearGradient id="${id}water" x2="0" y2="1"><stop stop-color="#ff9a5e"/><stop offset="1" stop-color="#2f7fb8"/></linearGradient></defs>
    <g transform="translate(${middle ? 0 : 26} 0)"><ellipse cx="${middle ? 180 : 160}" cy="128" rx="${middle ? 168 : 150}" ry="8" fill="#060d19" opacity=".5"/>
      ${pipes}${live.aim ? `<g data-detail="heating-program" tabindex="0" role="button" aria-label="Teplota a program topení: ${live.aim}">` : "<g>"}${!heats ? "" : pump ? outdoorUnit() : boiler()}</g>${["tank", "electric"].includes(setup.water) ? tank() : setup.water === "flow" ? tap() : ""}
      ${middle ? heaters : `<g transform="translate(-46 0)">${heaters}</g>`}</g></svg>`;
}

// True when the electric boiler of HEM is the coil in the tank drawn on the heating card.
export const heatsTank = (data, ev) => data?.enabled === true && data.source !== "none" && ["tank", "electric"].includes(data.water) && data.coil === true
  && ev?.devices?.has_boiler !== false;

// Everything the card says, worked out of the sensor of the heating and of the electric boiler.
export function heatingFacts(data, shared, boiler = {}, tank = {}) {
  const off = !["heating", "water", "idle"].includes(data.mode);
  const heating = data.mode === "heating", water = data.mode === "water";
  const coil = shared && (tank.hvac_action ? tank.hvac_action === "heating" : boiler.heating === true);
  const today = data.today ?? {};
  const alone = data.water === "electric";
  const waterNow = !alone && known(data.water_temperature) ? data.water_temperature
    : shared && known(tank.current_temperature) ? tank.current_temperature : null;
  const ran = (seconds) => !known(seconds) || seconds < 60 ? "" : (seconds >= 3600 ? Math.floor(seconds / 3600) + " h " : "") + Math.floor(seconds % 3600 / 60) + " min";
  // What went into the rooms and what into the water, in the unit the user has chosen, with the money it cost.
  const gas = data.source === "gas";
  const metered = gas ? data.entities?.gas_meter || data.gas_counted : takesPower(data.source) && data.entities?.electricity_meter;
  const field = !gas ? "kwh" : data.show_unit === "kwh" ? "gas_kwh" : "gas";
  const used = (part) => {
    if (!metered) return known(today[part === "water" ? "water" : "heat"]) ? number(today[part === "water" ? "water" : "heat"]) + " kWh" : "—";
    const share = (key) => part === "water" ? today[key + "_water"] ?? 0 : Math.max(0, (today[key] ?? 0) - (today[key + "_water"] ?? 0));
    return number(share(field), field === "gas" ? 2 : 1) + " " + (field === "gas" ? data.gas_unit ?? "m³" : "kWh") + (known(today.kc) ? ` (${money(share("kc"))})` : "");
  };
  const coilToday = shared && known(boiler.statistics?.today_kwh) ? number(boiler.statistics.today_kwh, 2) + " kWh" + (known(boiler.cost_today) ? ` (${money(boiler.cost_today)})` : "") : "";
  const waterName = data.water === "tank" ? "Bojler" : "Teplá voda";
  const stats = [["Topení dnes", used("heating")], ...(data.water === "none" ? [] : alone ? [["Bojler dnes", coilToday || "—"]] : [[waterName + " dnes", used("water")]])];
  const control = data.control?.enabled ? data.control : null;
  // Small figures with an icon each: [icon, what it is, value]; those without a value are left out.
  const chips = (...parts) => ({ chips:parts.filter(([, , value]) => value) });
  // Today's fuel, the heat made of it and the money.
  const spent = (part) => {
    const heat = today[part === "water" ? "water" : "heat"], own = part === "water" ? "_water" : "";
    const share = (key) => own ? today[key + own] ?? 0 : Math.max(0, (today[key] ?? 0) - (today[key + "_water"] ?? 0));
    const counts = part === "water" ? data.entities?.water_energy : data.entities?.heat_energy;
    return [[gas ? "mdi:fire" : "mdi:lightning-bolt", gas ? "Plyn dnes" : "Elektřina dnes", metered && number(share(field), field === "gas" ? 2 : 1) + " " + (field === "gas" ? data.gas_unit ?? "m³" : "kWh")],
      ["mdi:heat-wave", "Teplo dnes", (counts || known(heat)) && number(heat ?? 0) + " kWh"],
      ["mdi:clock-outline", "Doba dnes", ran(today[part + "_s"])], ["mdi:cash", "Cena dnes", metered && known(today.kc) && money(share("kc"))]];
  };
  const tiles = [[SOURCE_NAMES[data.source] ?? "Kotel", known(data.supply) ? number(data.supply, 0) + (data.target > 0 ? " → " + number(data.target, 0) : "") + " °C"
    : off ? "—" : heating ? "Topí" : water ? "Ohřívá vodu" : "Stojí",
    chips(["mdi:home-thermometer-outline", "Teplota doma", control && known(control.room) && number(control.room) + " °C"],
      ["mdi:thermometer", "Teplota venku", known(data.outdoor) && number(data.outdoor) + " °C"], ...spent("heating"),
      ["mdi:keyboard-return", "Zpátečka", known(data.return) && shown("return", data.return)], ["mdi:gauge", "Tlak vody", known(data.pressure) && shown("pressure", data.pressure)])]];
  if (alone) {
    tiles.push(["Bojler", waterNow === null ? "—" : Math.round(waterNow) + (known(tank.temperature) ? " → " + Math.round(tank.temperature) : "") + " °C",
      shared ? coil ? "ohřívá se" : "neohřívá se" : "přiřaď ho v Nastavení → Topení a bojler"]);
  } else if (data.water === "tank") {
    tiles.push(["Bojler", waterNow === null ? "—" : Math.round(waterNow) + (known(data.water_target) && data.water_target > 0
      ? " → " + Math.round(data.water_target) : "") + " °C",
    // Two sources of heat in one tank, each with its own use of today.
    ...shared ? [{ ...chips(...spent("water")), source:SOURCE_NAMES[data.source] ?? "Kotel" }, { source:"Spirála", ...chips(["mdi:lightning-bolt", "Elektřina dnes", known(boiler.statistics?.today_kwh) && number(boiler.statistics.today_kwh, 2) + " kWh"],
        ["mdi:clock-outline", "Doba dnes", ran(boiler.statistics?.today_s)], ["mdi:cash", "Cena dnes", known(boiler.cost_today) && money(boiler.cost_today)]) }]
    : [water ? "ohřívá se" : off ? "" : "neohřívá se", chips(...spent("water"))]]);
  } else if (data.water === "flow") {
    tiles.push([waterName, off ? "—" : !water ? "Neteče" : known(data.water_flow) ? shown("water_flow", data.water_flow) : "Teče", "průtokem", chips(...spent("water"))]);
  }
  if (data.source === "none") tiles.shift();
  return { off, heating, water, coil, stats, tiles, status:boilerStatus(data, off, heating, water),
    power: known(data.modulation) ? Math.max(0, Math.min(100, data.modulation)) : null,
    powerName: labelOf(known(data.modulation) ? "modulation" : "burner", data.source),
    powerText: known(data.modulation) ? number(data.modulation, 0) + " %" : typeof data.burner === "boolean" ? shown("burner", data.burner) : "—",
    live: { heating, water, coil, zones:data.enabled === true, aim:aimText(control), burning:typeof data.burner === "boolean" ? data.burner : undefined, supply:data.supply,
      tank:waterNow, watts:boiler.boiler_w, fault:off } };
}

const WEATHER = { "clear-night":"Jasno", sunny:"Slunečno", partlycloudy:"Polojasno", cloudy:"Zataženo", fog:"Mlha", rainy:"Déšť",
  pouring:"Liják", snowy:"Sněží", "snowy-rainy":"Déšť se sněhem", hail:"Kroupy", lightning:"Bouřka", "lightning-rainy":"Bouřka s deštěm",
  windy:"Větrno", "windy-variant":"Větrno", exceptional:"Výstraha" };

// The rows of the table of the weather in the thermostat's settings.
const SKIES = { sunny:"Slunečno", partly:"Polojasno", cloudy:"Zataženo", fog:"Mlha", rain:"Déšť, bouřka", snow:"Sníh", wind:"Větrno", clear_night:"Jasná noc" };

export const weatherStyles = `
  .sky { display:block; width:58px; height:42px; overflow:visible; filter:drop-shadow(0 2px 3px #02070d99); }
  .sky .rays { transform-origin:var(--sun); animation:sky-turn 24s linear infinite; }
  .sky .cloud { animation:sky-drift 7s ease-in-out infinite alternate; } .sky .back { animation:sky-drift 11s ease-in-out infinite alternate-reverse; }
  .sky .drop { animation:sky-fall var(--fall,1s) linear infinite; animation-delay:var(--wait); opacity:0; }
  .sky .flake { --fall:2.6s; }
  .sky .star { animation:sky-twinkle 2.4s ease-in-out infinite alternate; animation-delay:var(--wait); }
  .sky .bolt-light { animation:sky-flash 3.6s linear infinite; }
  .sky .gust { stroke-dasharray:26 12; animation:sky-gust 2.2s linear infinite; animation-delay:var(--wait); }
  .sky .mist { animation:sky-drift 5s ease-in-out infinite alternate; animation-delay:var(--wait); }
  @keyframes sky-turn { to { transform:rotate(360deg); } }
  @keyframes sky-drift { from { transform:translateX(-3px); } to { transform:translateX(3px); } }
  @keyframes sky-fall { 0% { transform:translate(2px,-4px); opacity:0; } 25%,70% { opacity:1; } 100% { transform:translate(-2px,11px); opacity:0; } }
  @keyframes sky-twinkle { from { opacity:.25; } to { opacity:1; } }
  @keyframes sky-flash { 0%,58%,66%,100% { opacity:.15; } 60%,64%,70% { opacity:1; } }
  @keyframes sky-gust { to { stroke-dashoffset:-38; } }
  @media (prefers-reduced-motion: reduce) { .sky * { animation:none !important; } .sky .drop { opacity:1; } }`;

// The weather in Home Assistant drawn as a small moving picture; null when there is none.
export function weatherFacts(states, outdoor, outdoorHumidity) {
  const found = Object.keys(states).filter((id) => id.startsWith("weather.")).sort().map((id) => states[id]).find((state) => state.state in WEATHER);
  if (!found) return null;
  const { temperature, temperature_unit: unit = "°C", humidity, wind_speed: wind, wind_speed_unit: speed = "km/h" } = found.attributes;
  const degrees = known(outdoor) ? number(outdoor) + " °C" : known(temperature) ? number(temperature) + " " + unit : "";
  const name = WEATHER[found.state], damp = known(outdoorHumidity) ? outdoorHumidity : humidity, air = known(damp) ? number(damp, 0) + " %" : "";
  return { entity:found.entity_id, kind:found.state, night:states["sun.sun"]?.state === "below_horizon", now:[degrees, air].filter(Boolean).join(" · "), name,
    title:[name, degrees, known(wind) && "vítr " + number(wind, 0) + " " + speed, air && "vlhkost " + air].filter(Boolean).join(" · ") };
}

export function weatherScene(kind, night) {
  const id = "sky" + (++scenes);
  const wet = { rainy:3, pouring:6, "lightning-rainy":4, "snowy-rainy":2 }[kind] ?? 0, white = { snowy:5, "snowy-rainy":3, hail:5 }[kind] ?? 0;
  const alone = kind === "sunny" || kind === "clear-night", behind = kind === "partlycloudy";
  const [x, y, r] = alone ? [32, 22, 10] : [22, 15, 8];
  const dark = kind === "clear-night" || night;
  const sun = `<g style="--sun:${x}px ${y}px"><g class="rays" stroke="#ffd35c" stroke-width="2.2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((angle) =>
    `<path transform="rotate(${angle} ${x} ${y})" d="M${x} ${y - r - 4}v-4"/>`).join("")}</g><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}sun)"/></g>`;
  const moon = `<path d="M${x + 4} ${y - r}a${r} ${r} 0 1 0 ${r - 2} ${r + 5}a${r - 1} ${r - 1} 0 0 1 ${2 - r} ${-r - 5}z" fill="#ffeeb8"/>${[[10, 8], [50, 9], [46, 30], [14, 32]].map(([a, b], index) =>
    `<circle class="star" style="--wait:-${index * .7}s" cx="${a}" cy="${b}" r="1.4" fill="#fff"/>`).join("")}`;
  const cloud = (className, move, fill) => `<g transform="${move}"><path class="${className}" fill="${fill}" d="M18 32a8 8 0 0 1 0-16 11 11 0 0 1 21-3 9.5 9.5 0 0 1 6 19z"/></g>`;
  const windy = kind.startsWith("windy"), stormy = kind.startsWith("lightning");
  const drops = Array.from({ length:wet + white }, (_, index) => {
    const at = 17 + index * 29 / Math.max(1, wet + white - 1), wait = `--wait:-${(index * .37 % 1 * (index < wet ? 1 : 2.6)).toFixed(2)}s`;
    return index < wet && !(white && index % 2) ? `<path class="drop" style="${wait}" d="M${at.toFixed(1)} 32l-2 6" stroke="#6cc8ff" stroke-width="2.2" stroke-linecap="round"/>`
      : `<circle class="drop ${kind === "hail" ? "" : "flake"}" style="${wait}" cx="${at.toFixed(1)}" cy="34" r="${kind === "hail" ? 1.9 : 2.2}" fill="#fff"/>`;
  }).join("");
  const body = alone ? (dark ? moon : sun)
    : kind === "fog" ? cloud("cloud", "translate(1 -6)", `url(#${id}cloud)`) + [30, 35, 40].map((line, index) =>
      `<path class="mist" style="--wait:-${index * 1.7}s" d="M${12 + index * 3} ${line}h32" stroke="#c9d8e2" stroke-width="2.6" stroke-linecap="round"/>`).join("")
    : windy ? cloud("cloud", "translate(4 -6)", `url(#${id}cloud)`) + ["M6 31h34q6 0 6-4t-5-3", "M12 36h38", "M8 41h26"].map((path, index) =>
      `<path class="gust" style="--wait:-${index * .6}s" d="${path}" fill="none" stroke="#a9dcff" stroke-width="2.2" stroke-linecap="round"/>`).join("")
    : (behind ? (dark ? moon : sun) : cloud("back", "translate(17 -4) scale(.8)", "#7f97ab"))
      + drops + cloud("cloud", behind ? "translate(4 5)" : wet || white || stormy ? "translate(0 -2)" : "translate(0 4)", `url(#${id}${wet || stormy ? "rain" : "cloud"})`)
      + (stormy ? '<path class="bolt-light" d="M33 24l-8 11h6l-3 9 10-13h-6l4-7z" fill="#ffe14d"/>' : "")
      + (kind === "exceptional" ? '<path d="M32 16v10m0 4v1" stroke="#ff8a3d" stroke-width="3.5" stroke-linecap="round"/>' : "");
  return `<svg class="sky" viewBox="0 0 64 46" aria-hidden="true"><defs>
    <radialGradient id="${id}sun"><stop stop-color="#fff3b0"/><stop offset="1" stop-color="#ffb52e"/></radialGradient>
    <linearGradient id="${id}cloud" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#a9bccb"/></linearGradient>
    <linearGradient id="${id}rain" x2="0" y2="1"><stop stop-color="#c3d2dd"/><stop offset="1" stop-color="#637c91"/></linearGradient></defs>${body}</svg>`;
}

// The news under the picture of the sun and of the heating: two side by side where they fit, changing by fading out and in.
export const newsBox = '<div class="news" hidden><div class="news-text"><span></span></div></div>';
export const newsStyles = `
    /* What is coming; two lines are kept for a long one where it is narrow, so nothing moves. */
    .news { container-type:inline-size; margin:8px 10px 7px; padding:3px 12px; border-radius:8px; background:#0b1b2bcc;
      border:1px solid #456581; font-size:12px; line-height:16px; color:#cfe6f7; text-align:center; }
    .news-text { display:grid; align-content:center; min-height:16px; transition:opacity .6s ease; }
    .news-text.fade { opacity:0; }
    @container (max-width:520px) { .news-text { min-height:32px; } }
    .news b { color:#fff; font-variant-numeric:tabular-nums; }
    @media (prefers-reduced-motion: reduce) { .news-text { transition:none; } }`;

const NEWS_GAP = "\u2002•\u2002";

// Two neighbours go together when one line of the box holds them both.
function newsPages(lines, box) {
  const style = getComputedStyle(box), ruler = document.createElement("canvas").getContext("2d");
  const room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 6;
  const width = (text, weight = "normal") => {
    ruler.font = `${weight} ${style.fontSize} ${style.fontFamily}`;
    return ruler.measureText(text).width;
  };
  const length = (line) => width(line.time ?? "", "bold") + width((line.time ? " " : "") + line.text);
  const pages = [];
  for (let index = 0; index < lines.length; index += 1) {
    const pair = index + 1 < lines.length && length(lines[index]) + width(NEWS_GAP) + length(lines[index + 1]) <= room;
    pages.push(pair ? [lines[index], lines[++index]] : [lines[index]]);
  }
  return pages;
}

function writeNews(box) {
  const parts = box.newsPages[box.newsAt].flatMap((line, index) => {
    const part = document.createElement("span"), time = document.createElement("b"), gap = document.createElement("span");
    part.className = "news-line";
    time.textContent = line.time ?? "";
    part.append(time, (line.time ? " " : "") + line.text);
    gap.className = "news-gap";
    gap.textContent = NEWS_GAP;
    return index ? [gap, part] : [part];
  });
  box.querySelector(".news-text > span").replaceChildren(...parts);
}

// The longer the message, the longer it stays; under the mouse or a finger it does not go away.
function turnNews(box) {
  const text = box.querySelector(".news-text");
  box.newsTimer = setTimeout(() => {
    box.newsTimer = null;
    if (!box.isConnected || box.newsPages.length < 2) return;
    if (box.matches(":hover")) {
      turnNews(box);
      return;
    }
    box.newsReplaced = false;
    text.classList.add("fade");
    box.newsTimer = setTimeout(() => {
      // A message that left during the fade has already given its place to the next one.
      if (!box.newsReplaced) box.newsAt = (box.newsAt + 1) % box.newsPages.length;
      if (box.newsPages.length) writeNews(box);
      text.classList.remove("fade");
      turnNews(box);
    }, 600);
  }, Math.max(4000, text.textContent.length * 90));
}

export function runNews(box, lines) {
  box.hidden = !lines.length;
  const key = JSON.stringify([lines, box.clientWidth]);
  if (key !== box.newsKey && lines.length) {
    // The message on show stays, also when its numbers change or others come and go.
    const same = (line) => (line?.text ?? "").replace(/\d+/g, "");
    const shown = same(box.newsPages?.[box.newsAt]?.[0]), pages = newsPages(lines, box);
    const found = box.newsPages ? pages.findIndex((page) => page.some((line) => same(line) === shown)) : -1;
    box.newsAt = found >= 0 ? found : (box.newsAt ?? 0) % pages.length;
    if (found < 0) box.newsReplaced = true;
    box.newsKey = key;
    box.newsPages = pages;
    writeNews(box);
  }
  if (!box.newsTimer && box.newsPages?.length > 1) turnNews(box);
}

const WET = { rainy:"déšť", pouring:"silný déšť", snowy:"sněžení", "snowy-rainy":"déšť se sněhem", hail:"kroupy", "lightning-rainy":"bouřka" };

// The hours and days ahead, as far as the weather in Home Assistant offers them.
export async function readWeather(hass, state) {
  const offers = state.attributes.supported_features ?? 0;
  const ask = async (type, flag) => {
    if (!(offers & flag)) return [];
    try {
      const { response } = await hass.callWS({ type:"call_service", domain:"weather", service:"get_forecasts", service_data:{ type },
        target:{ entity_id:state.entity_id }, return_response:true });
      return (response?.[state.entity_id]?.forecast ?? []).map((item) => ({ ...item, at:Date.parse(item.datetime) })).filter((item) => known(item.at));
    } catch { return []; }
  };
  const [daily, hourly] = await Promise.all([ask("daily", 1), ask("hourly", 2)]);
  return { daily, hourly };
}

// What the heating and the weather are about to do: warnings, then what has a time, and at the end how things stand.
export function heatingNews(data, facts, ev, weather, forecast, now = Date.now()) {
  const day = (at) => new Date(at).toDateString(), tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const events = [], state = [], control = data.control ?? {}, unit = weather?.attributes.temperature_unit ?? "°C";
  const event = (at, text) => {
    if (!(at > now && at - now < 86400000)) return;
    events.push({ at, text, time:(day(at) === day(now) ? "" : "zítra ") + new Date(at).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }) });
  };
  const hours = (forecast?.hourly ?? []).filter((item) => item.at > now - 3600000 && item.at < now + 86400000);
  const coldest = hours.filter((item) => known(item.temperature)).reduce((low, item) => !low || item.temperature < low.temperature ? item : low, null);
  if (coldest) event(coldest.at, `bude venku nejchladněji, ${number(coldest.temperature, 0)} ${unit}`);
  if (weather && hours.length) {
    const wet = WET[weather.state], change = hours.find((item) => item.at > now && Boolean(WET[item.condition]) !== Boolean(wet));
    if (change) event(change.at, wet ? `skončí ${wet}` : `začne ${WET[change.condition]}`);
  }
  if (control.enabled && control.on && control.program?.until && known(control.program.next)) event(Date.parse(control.program.until), `doma bude cíl ${number(control.program.next)} °C`);
  const low = ev?.tariff_plan?.next_low_start;
  if (data.coil && ev?.boiler_night === true && !ev.boiler_override && !data.coil_waits && low) event(low * 1000, "začne nízký tarif, spirála může ohřát vodu");
  const [here, next] = [now, tomorrow].map((at) => (forecast?.daily ?? []).find((item) => day(item.at) === day(at)));
  const middle = (item) => known(item?.temperature) && known(item.templow) ? (item.temperature + item.templow) / 2 : null;
  if (known(next?.temperature)) {
    state.push("Zítra " + (WEATHER[next.condition]?.toLowerCase() ?? "") + ", " + (known(next.templow) ? number(next.templow, 0) + " až " : "") + number(next.temperature, 0) + " " + unit);
    const change = middle(here) === null || middle(next) === null ? 0 : middle(next) - middle(here);
    if (Math.abs(change) >= 2) state.push(change < 0 ? `Zítra bude chladněji o ${number(-change, 0)} °, na topení půjde víc tepla` : `Zítra bude tepleji o ${number(change, 0)} °, na topení půjde méně tepla`);
  }
  if (data.source !== "none") {
    if (!control.enabled) state.push("Regulace topení je vypnutá, HEM topení neřídí");
    else state.push(known(control.room) ? `Doma ${number(control.room)} °C${control.on ? `, cíl ${number(control.target)} °C` : ", topení je vypnuté"}` : control.text ?? "");
    state.push(facts.status);
  }
  for (const [name, value] of facts.stats) if (value !== "—") state.push(name + " " + value);
  const service = data.service_plan?.due && Date.parse(data.service_plan.due + "T12:00:00");
  if (service && service - now < 30 * 86400000) state.push("Servis podle kotle " + czechDate(data.service_plan.due));
  const open = data.windows?.open ?? [];
  const windows = open.length ? [{ text:(open.length > 1 ? "Otevřená okna: " : "Otevřené okno: ") + open.join(", ") }] : [];
  return [...(data.warnings ?? []).map((text) => ({ text:"⚠ " + text })), ...windows, ...events.sort((a, b) => a.at - b.at).map(({ time, text }) => ({ time, text })),
    ...state.filter(Boolean).map((text) => ({ text }))];
}

// A small gas meter with its number wheels and a hand.
export function gasMeter(total) {
  const text = known(total) ? total.toFixed(1).padStart(7, "0").slice(-7) : "-----.-";
  const angle = known(total) ? Math.round(total * 10 % 1 * 360) : 0;
  return `<svg class="gas-meter" viewBox="0 0 64 44" aria-hidden="true"><path d="M17 8V1m30 7V1" stroke="#9fb4c4" stroke-width="5"/>
    <rect x="4" y="6" width="56" height="36" rx="8" fill="#dfe8ee" stroke="#8ba3b8"/><rect x="8" y="11" width="48" height="13" rx="3" fill="#101c2a"/>
    <text x="11" y="21" fill="#fff" font-size="10" font-weight="700" font-family="ui-monospace,monospace" textLength="33" lengthAdjust="spacingAndGlyphs">${text.slice(0, 5)}</text>
    <text x="47" y="21" fill="#ff8a70" font-size="10" font-weight="700" font-family="ui-monospace,monospace" textLength="6" lengthAdjust="spacingAndGlyphs">${text.slice(6)}</text>
    <circle cx="32" cy="33" r="7" fill="#fff" stroke="#6f8598"/><path d="M32 34v-6" stroke="#d2473c" stroke-width="1.8" stroke-linecap="round" transform="rotate(${angle} 32 33)"/></svg>`;
}

const icon = (name) => make("ha-icon", { icon:name });
const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};


const weekStyles = `.heat-window { display:grid; grid-template-columns:minmax(0,1fr) 96px 96px 72px auto; gap:6px; align-items:center; margin-top:8px; }
        .heat-window input { width:100%; box-sizing:border-box; min-width:0; }
        .heat-days { display:flex; flex-wrap:wrap; gap:3px; } .heat-days button { min-width:31px; padding:5px 3px; font-size:12px; }
        @media (max-width:560px) { .heat-window { grid-template-columns:1fr 1fr 62px auto; } .heat-window input { padding-inline:7px; }
          .heat-window input::-webkit-calendar-picker-indicator { display:none; } .heat-days { grid-column:1/-1; } }`;

// The programs as bands of a day, one under another on the same scale.
const planStyles = `.plans { --plan-line:color-mix(in srgb,currentColor 16%,transparent); --plan-accent:var(--primary-color,#03a9f4); }
        .plan-scale, .plan { padding-inline:16px; } .plan-scale { container-type:inline-size; height:34px; border-bottom:1px solid var(--plan-line); }
        .plan-hours { position:relative; height:100%; } .plan-hours span { position:absolute; translate:-50% 0; display:grid; justify-items:center; font-size:11px; line-height:16px; font-variant-numeric:tabular-nums; }
        .plan-hours span::after { content:""; width:1px; height:14px; margin-top:4px; background:color-mix(in srgb,currentColor 35%,transparent); }
        @container (max-width:780px) { .plan-hours span:not(:nth-child(2n+1)) { display:none; } }
        @container (max-width:390px) { .plan-hours span:not(:nth-child(4n+1)) { display:none; } }
        @container (max-width:250px) { .plan-hours span:not(:nth-child(8n+1)) { display:none; } }
        @media (max-width:560px) { .heat-power span { font-size:9px; letter-spacing:0; } }
        .plan { position:relative; padding-block:12px; } .plan + .plan { border-top:1px solid var(--plan-line); }
        .plan-head { display:flex; align-items:center; gap:8px 12px; margin-bottom:12px; font-size:12px; } .plan-head > b { font-weight:500; opacity:.75; overflow-wrap:anywhere; }
        .plan-chip { padding:3px 9px; border:1px solid var(--plan-line); border-radius:12px; background:color-mix(in srgb,currentColor 7%,transparent); font-size:12px; line-height:16px; white-space:nowrap; font-variant-numeric:tabular-nums; }
        .plan-chip:empty { display:none; } .plan-chip i { font-style:normal; } @media (max-width:560px) { .plan-word { display:none; } } .plan-head span:has(+ button) { margin-inline-end:auto; }
        .plan-round { flex:none; display:grid; place-items:center; width:26px; height:26px; padding:0; border:0; border-radius:50%; color:#fff; background:var(--plan-accent); cursor:pointer; --mdc-icon-size:18px; }
        .plan-bar { position:relative; display:flex; height:52px; } .plan[data-off] .plan-bar { opacity:.45; }
        .plan-bar button { container-type:inline-size; flex:0 0 auto; min-width:0; height:100%; padding:0; overflow:hidden; text-align:start; color:inherit; font:inherit; cursor:pointer;
          border:1px solid var(--plan-line); border-radius:9px; background:color-mix(in srgb,currentColor 7%,transparent); }
        .plan-bar button[data-off] { background:repeating-linear-gradient(135deg,color-mix(in srgb,currentColor 9%,transparent) 0 6px,transparent 6px 12px); }
        .plan-bar button[aria-pressed=true] { border-color:var(--plan-accent); box-shadow:inset 0 0 0 1px var(--plan-accent); }
        .plan :is(.plan-bar button, .plan-round):focus-visible { outline:2px solid var(--plan-accent); outline-offset:2px; }
        .plan-bar .plan-chip { display:inline-block; margin-inline-start:9px; }
        @container (max-width:58px) { .plan-bar .plan-chip { display:block; margin:0; padding:0; border:0; background:none; text-align:center; } .plan-chip i { display:none; } }
        @container (max-width:22px) { .plan-bar .plan-chip { font-size:10px; writing-mode:vertical-rl; margin:auto; } }
        @container (max-width:13px) { .plan-bar .plan-chip { display:none; } }
        .plan-bar button[data-off] .plan-chip { opacity:.6; }
        .plan-now { position:absolute; z-index:1; top:-14px; bottom:-8px; width:2px; translate:-50% 0; background:var(--plan-accent); pointer-events:none; }
        .plan-edit { margin-top:14px; } .plan-edit > p { margin:10px 0 0; }
        .plan-record { display:flex; flex-wrap:wrap; align-items:center; gap:6px 8px; margin-top:8px; } .plan-record .heat-days { flex-basis:100%; margin:0; }
        .plan-record input { width:92px; box-sizing:border-box; min-width:0; } .plan-record select { width:auto; max-width:100%; } .plan-record label { display:flex; align-items:center; gap:4px; font-size:12px; }
        .plan-record .action[aria-pressed=true] { background:var(--plan-accent); } .plan-record .remove { margin-inline-start:auto; }
        .plan-day { display:flex; flex-wrap:wrap; align-items:center; gap:5px 4px; } .plan-day > span, .plan-edit h4 { font-size:12px; font-weight:400; opacity:.75; } .plan-edit h4 { margin:14px 0 0; }
        .plan-day .action[aria-pressed=true] { background:var(--plan-accent); }
        .plans { isolation:isolate; } .plans[data-zoned] .plan-scale { padding-inline:122px 82px; }
        .plan-zone { margin-top:14px; padding:12px 0; border:1px solid var(--plan-line); border-radius:14px; overflow:hidden; background:color-mix(in srgb,currentColor 3%,transparent); } .plan-zone:first-child { margin-top:0; }
        .plan-zone > .plan-scale { margin-bottom:4px; } .plan-zone-head { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:0 16px 6px; } .plan-zone-head > b { font-size:16px; }
        .plan-zone .plan { display:grid; grid-template-columns:98px minmax(0,1fr) 58px; column-gap:8px; align-items:center; padding-block:4px; border:0; }
        .plan-zone .plan-head { display:contents; } .plan-zone .plan-head > b { grid-area:1/1; font-size:12.5px; } .plan-zone .plan-bar { grid-area:1/2; height:38px; }
        .plan-zone .plan-tools { grid-area:1/3; display:flex; justify-content:flex-end; gap:6px; } .plan-zone .plan-edit { grid-column:1/-1; } .plan-zone .plan-now { top:-4px; bottom:-4px; }
        .plan-state:empty, .plan-facts:empty { display:none; } .plan-state { border-color:#ffdd33; background:#6b5200; color:#fff; }
        .plan-zone:not([data-open]) > :is(.plan-devices, .plan-power) { display:none; }
        .plan-devices { display:block; padding:0 16px; } .plan-devices:empty { display:none; } .plan-devices h4, .plan-power h4 { margin:10px 0 6px; font-size:12px; text-transform:uppercase; opacity:.7; }
        .plan-device { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-top:6px; font-size:12.5px; } .plan-device > b { width:98px; font-size:13px; }
        .plan-device .heat-modes { display:flex; flex-wrap:wrap; gap:4px; } .plan-device .action { min-height:30px; padding-block:2px; } .plan-device p { margin:0; opacity:.75; } .plan-device .heat-aim { margin:0; gap:8px; } .plan-device .heat-aim button { width:32px; min-height:30px; padding:0; }
        .plan-power { display:grid; grid-template-columns:98px repeat(3,minmax(0,1fr)); gap:5px; align-items:center; margin:0 16px; font-size:12.5px; } .plan-power h4 { grid-column:1/-1; margin-bottom:0; }
        .plan-power > i { font-style:normal; font-weight:700; text-align:center; color:#fff; border-radius:7px; padding:3px; background:#b98a00; } .plan-power > i[data-kind=nt] { background:#1f6f96; } .plan-power > i[data-kind=vt] { background:#7a3326; }
        .plan-power > span { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:4px; min-height:32px; padding:2px 4px; border:1px solid var(--plan-line); border-radius:9px; text-align:center; } .plan-power input { width:54px; min-height:26px; padding:2px 4px; box-sizing:border-box; }
        .plan-power > p { grid-column:1/-1; margin:2px 0 0; font-size:11.5px; opacity:.7; }
        @media (max-width:560px) { .plans[data-zoned] .plan-scale { padding-inline:88px 82px; } .plan-zone .plan { grid-template-columns:64px minmax(0,1fr) 58px; } .plan-power { grid-template-columns:64px repeat(3,minmax(0,1fr)); font-size:11.5px; } .plan-device > b { width:auto; } }`;

// What a time axis sets: the temperature of a room or the humidity its dehumidifier aims at.
const PLAN_KINDS = {
  heat:{ away:"offset", shift:{ min:-10, max:10, step:.1 }, unit:"°C", word:"teplota", one:"Teplota", usual:21, limits:{ min:5, max:28, step:.1 } },
  dry:{ away:"offset", shift:{ min:-20, max:20, step:1 }, unit:"%", word:"vlhkost", one:"Vlhkost", usual:60, limits:{ min:35, max:80, step:1 } },
  cool:{ away:"offset", shift:{ min:-10, max:10, step:.1 }, idle:"nechladí", unit:"°C", word:"teplota", one:"Chlazení", usual:26, limits:{ min:18, max:30, step:.1 } } };

const axisText = (value, unit) => value === null ? "OFF" : `${number(value)} ${unit}`;

class HeatingPart extends HTMLElement {
  async open(hass, call) {
    this.hass = hass;
    this.call = call;
    if (this.loading) return;
    this.loading = true;
    try {
      this.take(await call("smart_energy/heating"));
    } catch (err) {
      this.report(err.message || "Topení se nepodařilo načíst.", true);
    } finally {
      this.loading = false;
    }
  }

  take(state) {
    this.state = state;
    this.show();
  }

  // The settings hold the fold of the hot water, whose parts are not theirs.
  all(selector) {
    return [...this.querySelectorAll(selector)].filter((element) => this.owns(element));
  }

  owns(element) {
    return element.closest(".water-fold > *") === this.closest(".water-fold > *");
  }

  find(selector) {
    return this.all(selector)[0] ?? null;
  }

  report(text, error = false) {
    const message = this.find(".heat-message");
    if (!message) return;
    message.textContent = text;
    message.toggleAttribute("data-error", error);
    if (error) message.scrollIntoView({ block:"nearest" });
  }

  roomNow(id) {
    const now = this.hass.states["sensor.smart_energy_heating"]?.attributes.rooms?.find((room) => room.id === id)?.heating;
    if (!now) return "";
    const told = now.setpoints?.length ? `hlavicím posílá ${[...new Set(now.setpoints)].map((value) => number(value)).join(" a ")} °C` : now.share ? `výkon ${now.share} %` : "";
    return `Teď: má být ${number(now.target)} °C${known(now.temperature) ? `, je ${number(now.temperature)} °C` : ""}. ${now.text}${told ? ` HEM ${told}.` : ""}`;
  }

  // One save after another, each on top of what the server has confirmed.
  save(change) {
    this.saving = (this.saving ?? Promise.resolve()).then(async () => {
      const settings = structuredClone(this.state.settings), plan = ({ control }) => JSON.stringify([control?.program, control?.home]);
      change(settings);
      this.report("Ukládám…");
      const told = this.hass?.states["sensor.smart_energy_heating"]?.attributes.control;
      const home = told?.mode === "home" && plan(settings) !== plan(this.state.settings);
      try {
        this.take(await this.call("smart_energy/heating/save", { expected:this.state.settings, settings }));
        // At home the thermostat goes on by the changed program, not by what it held before.
        if (home) await this.hass.callService("climate", "set_preset_mode", { entity_id:told.entity, preset_mode:"home" });
        this.report("Uloženo.");
        // Another part on the same page would otherwise save over an older state.
        for (const part of this.getRootNode().querySelectorAll("smart-energy-heating-settings, smart-energy-heating-review, smart-energy-heating-tank, smart-energy-heating-program, smart-energy-heating-detail, smart-energy-zone-rule")) {
          if (part !== this && part.state) part.take(this.state);
        }
      } catch (err) {
        const text = err.message || "Uložení se nepovedlo.";
        try { this.take(await this.call("smart_energy/heating")); } catch { /* The first error says enough. */ }
        this.report(text, true);
      }
    });
    return this.saving;
  }

  // What silences the noisy devices of a zone while it runs, a TV for one; hours of rest are OFF records on the axes.
  quietWith(zone, index) {
    const row = this.entityRow({ label:"Ticho, když běží", id:zone.quiet_with, clear:zone.quiet_with && "Bez entity",
      fits:(state) => /^(media_player|remote|switch|input_boolean|binary_sensor)\./.test(state.entity_id),
      choose:(entity) => this.save((settings) => { Object.assign(settings.control.zones[index], { quiet_with:entity ?? "", quiet_when:[] }); }) });
    if (!zone.quiet_with) return [row];
    // Which states of the entity mean quiet; until chosen, those in which it is doing something.
    const media = zone.quiet_with.startsWith("media_player."), words = { playing:"přehrává", paused:"pozastaveno", buffering:"načítá", on:"zapnuto", idle:"nečinné", standby:"pohotovost", off:"vypnuto" };
    const offered = media ? Object.keys(words) : ["on", "off"], now = this.hass.states[zone.quiet_with]?.state;
    if (now && !offered.includes(now) && /^[a-z0-9_]{1,30}$/.test(now) && !["unavailable", "unknown"].includes(now)) offered.push(now);
    const chosen = zone.quiet_when?.length ? zone.quiet_when : offered.filter((state) => !["off", "standby", "idle"].includes(state));
    const buttons = offered.map((state) => {
      const on = chosen.includes(state);
      const button = make("button", { type:"button", className:"action", textContent:words[state] ?? state, disabled:on && chosen.length === 1 });
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => this.save((settings) => { settings.control.zones[index].quiet_when = on ? chosen.filter((item) => item !== state) : [...chosen, state]; }));
      return button;
    });
    return [row, make("div", { className:"plan-record plan-quiet-when" }, make("span", { textContent:"Ticho platí, když je:" }), ...buttons)];
  }

  // What the ventilation of a zone is: a fan in the list of appliances is not a heat recovery unit.
  ventName(zone) {
    return this.data?.rooms?.find((room) => room.id === zone.id)?.dryer?.fan ? "Ventilátor" : "Rekuperace";
  }

  // When the devices of a zone may run by the price of power; the numbers are edited in place.
  powerTable(zone, index, name) {
    const dries = zone.dryer && zone.dry, cools = zone.ac && zone.ac_auto && zone.ac_cooling;
    if (!dries && !cools) return [];
    const field = (key, before, after, props) => {
      const input = make("input", { type:"number", ...props, value:zone[key], ariaLabel:`${name}: ${before}` });
      input.dataset.room = index + ":" + key;
      return make("span", {}, before, input, after);
    };
    const cell = (text) => make("span", { textContent:text });
    const head = (text, kind) => {
      const element = make("i", { textContent:text });
      element.dataset.kind = kind;
      return element;
    };
    return [make("div", { className:"plan-power" }, make("h4", { textContent:"Kdy a jak smí běžet podle proudu" }), make("b"), head("☀ SOLAR", "solar"), head("NT", "nt"), head("VT", "vt"),
      ...dries ? [make("b", { textContent:zone.vent ? this.ventName(zone) : "Odvlhčovač" }), field("dry_solar", zone.vent ? "větrá do" : "suší do", "%", { min:35, max:80, step:1 }), cell("drží program"),
        zone.vent ? cell("drží program") : field("dry_vt", "jen nad", "%", { min:35, max:90, step:1 })] : [],
      ...cools ? [make("b", { textContent:"Klima chladí" }), field("ac_solar", "na", "°C", { min:18, max:30, step:.1 }), cell("drží program"), cell("jen od 28 °C")] : [],
      ...dries && zone.dry_mould ? [make("p", { textContent:`Od ${zone.dry_mould} % ${zone.vent ? "větrá" : "suší"} vždy, i ve VT, kvůli plísni.` })] : [])];
  }

  // prefix tells the rows of one room from those of another.
  // The fields of one record of an axis: its days, from when and what.
  recordRow(rows, index, pick, { one, unit, usual, limits, away, shift, idle }) {
    const row = rows[index], sun = sunTimes(this.hass);
    const change = (handle) => this.save((settings) => { handle(pick(settings).rows[index]); });
    // clear: what an emptied field means, where it may be left empty.
    const field = (props, handle, clear) => {
      const element = make("input", props);
      element.addEventListener("change", (event) => {
        event.stopPropagation();
        if (element.value === "" && clear) change(clear);
        else if (element.value === "") element.value = props.value;
        else change((target) => handle(target, element.value));
      });
      return element;
    };
    const days = make("div", { className:"heat-days" }, ...DAYS.map((name, day) => {
      const on = row.days.includes(day);
      const button = make("button", { type:"button", className:"action", textContent:name, disabled:on && row.days.length === 1 });
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => change((target) => { target.days = on ? target.days.filter((item) => item !== day) : [...target.days, day]; }));
      return button;
    }));
    const since = make("select", { ariaLabel:"Od kdy" }, ...[["time", "v čase"], ["sunrise", "východ slunce"], ["sunset", "západ slunce"]]
      .map(([value, textContent]) => make("option", { value, textContent, selected:value === (row.at in sun ? row.at : "time") })));
    since.addEventListener("change", (event) => {
      event.stopPropagation();
      change((target) => Object.assign(target, { at:since.value === "time" ? clock(sun[target.at] ?? 360) : since.value, offset:0 }));
    });
    const when = row.at in sun
      ? make("label", {}, "posun ", field({ type:"number", min:-720, max:720, step:5, value:row.offset ?? 0, ariaLabel:"Posun v minutách, záporný je před" }, (target, value) => { target.offset = Math.round(Number(value)); }), ` min · ${recordTime(row, sun).slice(0, 5)}`)
      : field({ type:"time", value:row.at, ariaLabel:"Od" }, (target, value) => { target.at = value.slice(0, 5); });
    const press = (text, pressed, target) => {
      const button = make("button", { type:"button", className:"action", textContent:text });
      button.setAttribute("aria-pressed", String(pressed));
      button.addEventListener("click", () => change((record) => { record.target = target; }));
      return button;
    };
    const value = unit ? [press("OFF", row.target === null, row.target === null ? usual : null),
      ...row.target === null ? [] : [make("label", {}, field({ type:"number", ...limits, value:row.target, ariaLabel:`${one} ${unit}` }, (target, text) => { target.target = Number(text); }), unit)]]
      : [press("ON", row.target !== null, 1), press("OFF", row.target === null, null)];
    if (away) {
      const allowed = row.away !== false;
      const button = make("button", { type:"button", className:"action", textContent:allowed ? "PRYČ povoleno" : "PRYČ zakázáno",
        title:"Smí se v tomto úseku snížit teplota, když nikdo není doma nebo v místnosti?" });
      button.setAttribute("aria-pressed", String(allowed));
      button.addEventListener("click", () => change((record) => { if (allowed) record.away = false; else delete record.away; }));
      value.push(button);
      // Minus lowers, plus raises; humidity stays where it is until told.
      // Where the device rests in Away unless told a step, the field starts empty and may be emptied again.
      if (away === "offset" && allowed) value.push(make("label", {}, "posun v PRYČ ", field({ type:"number", ...shift,
        ...idle ? { placeholder:idle } : {}, value:row.away_offset ?? (idle ? "" : unit === "%" ? 0 : this.state.settings.control.away_offset),
        ariaLabel:"Posun hodnoty v PRYČ" }, (target, text) => { target.away_offset = Number(text); },
        idle ? (target) => { delete target.away_offset; } : undefined), unit));
    }
    const remove = make("button", { type:"button", className:"action remove", textContent:"✕", title:"Smazat záznam", disabled:rows.length === 1 });
    remove.setAttribute("aria-label", "Smazat záznam");
    remove.addEventListener("click", () => this.save((settings) => { pick(settings).rows.splice(index, 1); }));
    return make("div", { className:"plan-record" }, days, make("span", { textContent:"Od" }), since, when, ...value, remove);
  }

  // plans: [{ key, title, room, rows, pick, kind, extra }]; a click on a part of the day opens the record that holds there.
  // Above the axis of the zones: when power is cheap today.
  drawPower() {
    const host = this.find(".heat-power"), strip = this.powerStrip();
    if (!host) return;
    host.hidden = !strip.length;
    host.replaceChildren(...strip);
  }

  powerStrip() {
    const day = this.hass.states["sensor.smart_energy_heating"]?.attributes.power_day ?? [];
    return day.length ? [make("b", { textContent:"Proud" }), make("div", {}, ...day.map(([from, to, kind]) => {
      const part = make("span", { textContent:to - from >= 90 ? kind.toUpperCase() : "", title:`${clock(from)}–${to === 1440 ? "24:00" : clock(to)} ${kind.toUpperCase()}` });
      part.dataset.kind = kind;
      part.style.left = from / 14.4 + "%";
      part.style.width = (to - from) / 14.4 + "%";
      return part;
    }))] : [];
  }

  drawPlans(host, plans) {
    this.plans ??= new Map();
    const typing = this.getRootNode().activeElement, scope = host.closest(".heat-rooms") ?? host;
    const busy = scope.contains(typing) && typing.matches("input") && scope.querySelectorAll(".plan").length === plans.length;
    this.planRooms = Object.fromEntries(plans.map(({ key, room }) => [key, room]));
    this.planKinds = Object.fromEntries(plans.map(({ key, kind }) => [key, PLAN_KINDS[kind ?? "heat"]]));
    const redraw = () => { typing?.blur?.(); this.drawPlans(host, plans); };
    const round = (icon, label, press) => {
      const button = make("button", { type:"button", className:"plan-round", title:label }, make("ha-icon"));
      button.firstChild.setAttribute("icon", icon);
      button.setAttribute("aria-label", label);
      button.addEventListener("click", press);
      return button;
    };
    const boxes = plans.map((plan) => {
      const { key, title, rows, pick } = plan;
      const axis = PLAN_KINDS[plan.kind ?? "heat"], { unit, one } = axis, sun = sunTimes(this.hass);
      const view = this.plans.get(key) ?? { open:false, day:null, part:null };
      this.plans.set(key, view);
      if (view.part !== null && view.part >= rows.length) view.part = null;
      const day = view.open ? view.day ?? today() : today();
      const parts = dayParts(rows, day, sun);
      const bar = make("div", { className:"plan-bar" }, ...parts.map((part) => {
        const text = `${clock(part.from)}–${part.to === 1440 ? "24:00" : clock(part.to)}, ${axisText(part.target, unit)}`;
        const button = make("button", { type:"button", title:text }, make("span", { className:"plan-chip" }, ...part.target === null ? ["OFF"] : [number(part.target), make("i", { textContent:" " + unit })]));
        button.style.width = (part.to - part.from) / 14.4 + "%";
        button.toggleAttribute("data-off", part.target === null);
        button.setAttribute("aria-label", `${title}, ${DAYS[day]} ${text}`);
        button.setAttribute("aria-pressed", String(view.open && view.part === part.row));
        button.addEventListener("click", () => { Object.assign(view, { open:true, day, part:part.row }); redraw(); });
        return button;
      }));
      if (day === today()) bar.append(make("div", { className:"plan-now" }));
      const chip = make("span", { className:"plan-chip" });
      chip.dataset.planRoom = key;
      const tools = [round(view.open ? "mdi:chevron-down" : "mdi:chevron-left", view.open ? "Zavřít úpravy" : "Upravit záznamy", () => { Object.assign(view, { open:!view.open, day:null, part:null }); redraw(); })];
      // Inside the block of a zone the row says only what it sets.
      const head = make("div", { className:"plan-head" }, ...plan.zone ? [make("b", { textContent:one }), make("span", { className:"plan-tools" }, ...tools)]
        : [make("b", { textContent:title }), chip, ...tools]);
      const box = make("div", { className:"plan" }, head, bar);
      box.dataset.key = key;
      box.dataset.kind = plan.kind ?? "heat";
      if (view.open) {
        const days = make("div", { className:"heat-days plan-day" }, make("span", { textContent:"Na ose je" }), ...DAYS.map((name, index) => {
          const button = make("button", { type:"button", className:"action", textContent:name, title:"Ukázat den" });
          button.setAttribute("aria-pressed", String(index === day));
          button.addEventListener("click", () => { Object.assign(view, { day:index, part:null }); redraw(); });
          return button;
        }));
        const edit = make("div", { className:"plan-edit" }, days);
        // All records of the axis, or the one that was clicked.
        const shown = view.part === null ? rows.map((_row, index) => index) : [view.part];
        edit.append(...shown.map((index) => this.recordRow(rows, index, pick, axis)));
        const add = make("button", { type:"button", className:"action", textContent:"+ Přidat záznam" });
        add.addEventListener("click", () => {
          view.part = rows.length;
          this.save((settings) => { pick(settings).rows.push({ days:[0, 1, 2, 3, 4, 5, 6], at:"12:00", offset:0, target:axis.usual }); });
        });
        const all = make("button", { type:"button", className:"action", textContent:"Všechny záznamy" });
        all.addEventListener("click", () => { view.part = null; redraw(); });
        edit.append(make("div", { className:"buttons" }, add, ...view.part === null ? [] : [all]),
          make("p", { className:"hint", textContent:"Záznam platí od svého času až do dalšího záznamu, i přes půlnoc." }), ...plan.extra?.() ?? []);
        box.append(edit);
      }
      return box;
    });
    // A field that is being typed in stays; only the bands around it change.
    if (busy) boxes.forEach((box) => scope.querySelector(`.plan[data-key="${box.dataset.key}"] .plan-bar`)?.replaceWith(box.querySelector(".plan-bar")));
    else {
      const zoned = plans.some((plan) => plan.zone);
      // A zone with its own fold in the list has its axis in there.
      const holders = new Map([...scope.querySelectorAll(".zone-axis")].map((holder) => [holder.dataset.axis, holder]));
      holders.forEach((holder) => holder.replaceChildren());
      const blocks = this.zoneBlocks(plans, boxes).filter((block) => {
        const holder = holders.get(block.dataset.block);
        holder?.append(block);
        return !holder;
      });
      host.replaceChildren(...zoned ? [] : [this.hourScale()], ...blocks);
      host.toggleAttribute("data-zoned", zoned);
    }
    host.classList.add("plans");
    this.livePlans();
  }

  hourScale() {
    return make("div", { className:"plan-scale" }, make("div", { className:"plan-hours" }, ...Array.from({ length:25 }, (_item, hour) => {
      const label = make("span", { textContent:String(hour % 24).padStart(2, "0") + ":00" });
      label.style.left = hour / .24 + "%";
      return label;
    })));
  }

  // Each zone is a card of its own: name and readings, its own time axis, its devices below.
  zoneBlocks(plans, boxes) {
    const blocks = [];
    let last = null;
    plans.forEach(({ zone }, index) => {
      if (!zone) {
        blocks.push(boxes[index]);
        return;
      }
      if (last?.zone.id !== zone.id) {
        const part = (className) => {
          const element = make("span", { className });
          element.dataset.planZone = zone.id;
          return element;
        };
        const element = make("div", { className:"plan-zone" }, make("div", { className:"plan-zone-head" }, make("b", { textContent:zone.name }), part("plan-chip plan-facts"), part("plan-chip plan-state")));
        const strip = this.powerStrip();
        if (strip.length) element.append(make("div", { className:"heat-power" }, ...strip));
        element.append(this.hourScale());
        element.dataset.block = zone.id;
        last = { zone, element };
        blocks.push(element);
      }
      last.element.append(boxes[index]);
      // What the zone has and when it may run unfolds with an axis of the zone.
      if (this.plans.get(plans[index].key)?.open) last.element.setAttribute("data-open", "");
      if (plans[index + 1]?.zone?.id !== zone.id) last.element.append(...zone.foot());
    });
    this.planZones = Object.fromEntries(plans.flatMap(({ zone }) => zone ? [[zone.id, zone]] : []));
    return blocks;
  }

  livePlans() {
    this.all("[data-plan-zone]").forEach((element) => this.planZones?.[element.dataset.planZone]?.live(element));
    const now = new Date(), left = (now.getHours() * 60 + now.getMinutes()) / 14.4 + "%";
    this.all(".plan-now").forEach((line) => { line.style.left = left; });
    this.all("[data-plan-room]").forEach((chip) => {
      const found = this.planKinds?.[chip.dataset.planRoom], value = this.planRooms?.[chip.dataset.planRoom]?.();
      const text = known(value) ? number(value) + " " + found.unit : "";
      if (chip.dataset.now === text) return;
      chip.dataset.now = text;
      chip.replaceChildren(...text ? [make("span", { className:"plan-word", textContent:`Aktuální ${found.word}: ` }), text] : []);
    });
  }

  // The panel listens to every field around; these belong here only.
  own(handle) {
    for (const type of ["input", "change"]) {
      this.addEventListener(type, (event) => {
        if (!this.owns(event.target)) return;
        event.stopPropagation();
        if (type === "change") handle(event.target);
      });
    }
  }
}

// Buttons drawn anew keep the focus of the keyboard.
const redrawn = (host, draw) => {
  const focused = [...host.querySelectorAll("button")].indexOf(host.getRootNode().activeElement);
  draw();
  if (focused >= 0) host.querySelectorAll("button")[focused]?.focus();
};

const onOff = (ariaLabel, on, run) => {
  const button = make("button", { type:"button", className:"hem-switch", ariaLabel }, make("span", { className:"hem-switch-state", ariaHidden:"true", textContent:on ? "ON" : "OFF" }));
  button.setAttribute("role", "switch");
  button.setAttribute("aria-checked", String(on));
  button.addEventListener("click", run);
  return button;
};

class SmartEnergyHeatingSettings extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.openRooms = new Set();
    const field = (label, control) => `<label class="form-row"><span>${label}</span> ${control}</label>`;
    const amount = (key, min, max, step) => `<input type="number" min="${min}" max="${max}" step="${step}" data-number="${key}">`;
    const tick = (key, label) => field(label, `<input type="checkbox" data-flag="${key}">`);
    this.innerHTML = `<style>
        smart-energy-heating-settings { display:block; }
        smart-energy-heating-settings[hidden] { display:none; }
        /* The rooms have a page of their own; the element is the same one, so both pages share what was loaded. */
        smart-energy-heating-settings:not([data-rooms]) .heat-rooms, [data-rooms] > .heat-intro, [data-rooms] > .heat-body > :not(.heat-more), [data-rooms] .heat-more > :not(.heat-rooms),
        smart-energy-heating-settings:not([data-rooms]) > .heat-rooms-off, .heat-rooms-off[hidden] { display:none; }
        smart-energy-heating-settings input[type=checkbox] { width:20px; height:20px; justify-self:end; }
        .heat-choice { display:grid; grid-template-columns:100px minmax(0,1fr); align-items:center; gap:10px; margin-top:8px; font-size:13px; }
        .heat-sky { overflow-wrap:anywhere; margin-top:14px; padding:10px 12px; border:1px solid var(--energy-line); border-radius:10px; } .heat-sky h3 { margin:0 0 4px; font-size:14px; }
        .heat-sky-table { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:6px 14px; margin:8px 0; }
        .heat-sky-table label { display:grid; grid-template-columns:minmax(0,1fr) 76px auto; align-items:center; gap:8px; padding:3px 8px; border-radius:8px; border:1px solid transparent; font-size:13px; }
        .heat-sky-table label.now { border-color:#4caf7d; } .heat-sky-table input { width:100%; box-sizing:border-box; min-width:0; }
        .heat-room > summary small { margin-inline-start:auto; padding-inline:10px; font-weight:400; color:var(--secondary-text-color); text-align:end; }
        ${weekStyles}
        ${planStyles}
        .heat-plans-box { margin-top:16px; padding:12px 0 0; border:1px solid var(--energy-line); border-radius:10px; overflow:hidden; } .heat-plans-box[hidden] { display:none; } .heat-plans-box h3 { margin:0 16px 10px; font-size:15px; }
        .heat-power { display:grid; grid-template-columns:auto 1fr; gap:8px; align-items:center; margin:0 14px 8px; font-size:12px; } .heat-power[hidden] { display:none; }
        .heat-power > div { position:relative; height:18px; } .heat-power span { position:absolute; top:0; bottom:0; display:flex; align-items:center; justify-content:center; overflow:hidden; font-weight:700; color:#fff; border-radius:4px; }
        .heat-power span[data-kind=nt] { background:#1f6f96; } .heat-power span[data-kind=vt] { background:#7a3326; }
        .heat-plans-box:has(.plans[data-zoned]) { padding:0; border:0 !important; overflow:visible; background:none !important; box-shadow:none !important; backdrop-filter:none !important; } .heat-plans-box:has(.plans[data-zoned]) > h3 { margin-inline:4px; } .heat-plans-box:has(.plans[data-zoned]) > .heat-power { display:none; }
        .heat-plans-box:has(.plans[data-zoned]) .heat-power { grid-template-columns:98px 1fr; margin:0 82px 4px 16px; }
        @media (max-width:560px) { .heat-plans-box:has(.plans[data-zoned]) .heat-power { grid-template-columns:64px 1fr; } }
        .plans .plan[data-kind=dry] { --plan-accent:#19b5e0; } .plans .plan[data-kind=cool] { --plan-accent:#7fa8ff; }
        .zone-axis:empty { display:none; } .zone-axis { margin-top:8px; } .zone-axis .plan-zone-head > b { display:none; }
        .zone-axis .heat-power { grid-template-columns:98px 1fr; margin:0 82px 4px 16px; } @media (max-width:560px) { .zone-axis .heat-power { grid-template-columns:64px 1fr; } }
        .heat-room-heat { margin-top:14px; padding:10px 12px; border:1px solid var(--energy-line); border-radius:10px; } .heat-room-heat h3 { margin:0 0 4px; font-size:14px; }
        .heat-room-heat[data-off] > :not(h3, .heat-room-output) { display:none; } .heat-room-now { font-weight:650; } .heat-room-now:empty { display:none; }
        .heat-house-windows { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; margin-top:14px; padding:10px 12px; border:1px solid var(--energy-line); border-radius:10px; }
        summary.heat-house-windows { list-style:none; cursor:pointer; } summary.heat-house-windows::-webkit-details-marker { display:none; }
        summary.heat-house-windows::after { content:"▸"; opacity:.7; } .heat-house[open] > summary::after { content:"▾"; }
        .heat-house-windows span { margin-inline-start:auto; text-align:end; } .heat-house-windows[data-open] :is(ha-icon, span) { color:#ffc45e; }
        .heat-room-list { margin-bottom:12px; } .heat-rule > summary small { margin-inline-start:8px; opacity:.8; } .heat-notify { min-width:0; }
        .zone-device b { flex:1; }
        .zone-device { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid var(--energy-line); }
        .zone-part { margin-top:8px; padding:9px 12px; border:1px solid var(--energy-line); border-radius:10px; }
        .zone-part > summary { display:flex; gap:10px; align-items:center; cursor:pointer; } .zone-part > summary small { margin-inline-start:auto; color:var(--secondary-text-color); text-align:end; }
        .zone-part .heat-room-heat { margin-top:8px; padding:0; border:0; } .zone-part .heat-room-heat h3 { display:none; }
        .heat-choice > div { display:flex; flex-wrap:wrap; gap:6px; }
        .heat-preview { max-width:420px; margin:12px auto 4px; padding:10px 14px 4px; border:1px solid #456581; border-radius:14px;
          background:radial-gradient(ellipse at 60% 60%,#243f56,#121f30 76%); }
        .entity-value[data-lost] { color:#ffc45e; font-weight:400; font-size:12px; }
        .heat-use[hidden], .heat-preview[hidden] { display:none; }
        .heat-setup small { margin-inline-start:8px; font-weight:400; opacity:.75; }
        .heat-task { display:grid; grid-template-columns:minmax(0,2fr) minmax(0,1.2fr) minmax(0,1fr) auto; gap:6px; margin-top:6px; }
        @media (max-width:560px) { .heat-task { grid-template-columns:minmax(0,1fr) minmax(0,1fr); } .heat-choice { grid-template-columns:minmax(0,1fr); gap:4px; } }
        ${sceneStyles}
      </style>
      <p class="hint heat-intro"></p>
      <p class="hint heat-rooms-off" hidden>Nejdřív vyber, čím topíš: <a href="/smart-energy/nastaveni/topeni">Topení a bojler → Sestava</a>.</p>
      <div class="heat-body" hidden>
        <details class="fold heat-choose"><summary class="heat-setup">Sestava</summary><div class="heat-preview"></div><div class="heat-choices"></div>
          <p class="hint heat-use" hidden></p>
          <div class="buttons heat-use" hidden><button type="button" class="action heat-setup-save">Použít tuto sestavu</button><button type="button" class="action heat-setup-back">Vrátit</button></div></details>
        <div class="heat-water"></div>
        <div class="heat-more">
        <details class="fold heat-control"><summary class="heat-setup heat-control-title">Regulace topení</summary>
          <div class="form-row hem-switch-row heat-control-on"></div>
          <p class="hint">HEM podle počasí a teploty doma sám počítá, jak teplou vodu má kotel posílat. Do kotle zapisuje jen tuto teplotu.
            Funguje jen se zapnutým Řízením HEM. Termostat na zdi, který kotel také řídí, by se s HEM přetahoval.</p>
          <p class="hint heat-control-now"></p>
          <p class="hint"><span class="heat-home-now"></span> <a href="/smart-energy/nastaveni/mistnosti">Upravit TH zóny</a></p>
          <div class="entity-lines heat-control-fields"></div>
          <div class="form-grid">
            ${field("Teplota vody při −12 °C venku", '<input type="number" min="25" max="80" step="0.5" data-control="design">')}
            ${field("Nejvyšší teplota vody (°C)", '<input type="number" min="25" max="80" step="1" data-control="max_flow">')}
            ${field("Plyn: nejkratší běh a pauza (min, 0 = neurčovat)", '<input type="number" min="0" max="120" step="5" data-control="min_run">')}
            ${field("Topit až do překmitu nad cíl (°C)", '<input type="number" min="0.3" max="2" step="0.1" data-control="overshoot">')}
            ${field("Pak znovu topit, až klesne pod cíl o (°C)", '<input type="number" min="0" max="1" step="0.1" data-control="undershoot">')}
            ${field("PRYČ: o kolik méně než DOMA (°C)", '<input type="number" min="-10" max="0" step="0.1" data-control="away_offset">')}
            ${field("Teplota při otevřeném okně (°C)", '<input type="number" min="5" max="25" step="0.1" data-control="window_target">')}
          </div>
          <p class="hint"><span class="heat-day-now"></span> <a class="heat-day-edit" href="/smart-energy/nastaveni/mistnosti">Upravit časovou osu</a></p>
          <div class="heat-sky heat-output"><h3>Výstup termostatu</h3>
            <div class="form-grid">${field("Co řídit", '<select data-control="output"><option value="water">Vodu v kotli</option><option value="pwm">Jen PWM výstup</option></select>')}
            ${field("Délka cyklu PWM (min)", '<input type="number" min="5" max="60" step="1" data-control="period">')}</div>
            <p class="hint heat-output-now"></p>
            <p class="hint">Termostat vytvoří v Home Assistantu <b>climate.smart_energy_heating</b>, spínaný výstup <b>binary_sensor.smart_energy_heating_pwm</b> a výkon v procentech <b>sensor.smart_energy_heating_demand</b>. Použiješ je v automatizaci třeba pro relé, ventil nebo přímotop. S volbou Jen PWM výstup HEM do kotle nezapisuje.</p></div>
          <div class="heat-sky"><h3>Koeficient podle počasí</h3><p class="hint heat-sky-now"></p>
            <div class="heat-sky-table">${Object.entries(SKIES).map(([key, name]) =>
              `<label data-kind="${key}"><span>${name}</span><input type="number" min="-2" max="2" step="0.1" data-sky="${key}"><span>°C</span></label>`).join("")}</div>
            <p class="hint">Plus topí víc, minus míň. HEM hodnotu připočte k požadované teplotě doma, skutečný průměr nechá, jak je. Oteplení a ochlazení hlídá sám podle předpovědi.</p></div>
        </details>
        <div class="heat-rooms">
          <p class="hint">TH zóna je teploměr s vlhkoměrem, k němu okno a hlavice na radiátorech. Vyplnit stačí jen to, co máš. Ze zón se zaškrtnutým <b>TH řídí kotel</b> počítá HEM průměrnou teplotu doma; tu, kde je otevřené okno, vynechá. Zóna s hlavicemi nebo vlastním termostatem má svůj cíl a kotel topí, i když teplo potřebuje jen ona.</p>
          <p class="hint heat-rooms-now"></p>
          <section class="heat-plans-box" hidden><h3>Časová osa domu</h3><div class="heat-power" hidden></div><div class="heat-plans"></div></section>
          <div class="heat-room-list"></div>
          <div class="buttons"><button type="button" class="action heat-room-add">Přidat TH zónu</button></div>
          <details class="heat-house"><summary class="heat-house-windows"><ha-icon></ha-icon><b>Okna celého domu</b><span></span></summary>
          <p class="hint">Stav počítá HEM sám z oken všech TH zón. V Home Assistantu ho najdeš jako <b>binary_sensor.smart_energy_windows</b>.</p>
          <div class="form-grid">${field("Otevřené okno počítat až po (min)", '<input type="number" min="0" max="120" step="0.5" data-control="window_open">')}
            ${field("Zavřené okno počítat až po (min)", '<input type="number" min="0" max="120" step="0.5" data-control="window_closed">')}</div>
          <p class="hint">Prodlevy platí pro topení i pro spotřebiče. Teplotu, vlhkost a okno zóny použiješ v pravidlech spotřebiče: + podmínka → TH zóna.</p>
          </details>
          <details class="heat-house"><summary class="heat-house-windows heat-house-motion"><ha-icon></ha-icon><b>Pohyb v domě</b><span></span></summary>
          <div class="entity-lines heat-house-sensor"></div>
          <div class="form-grid">${field("Dům je prázdný po době bez pohybu (min)", '<input type="number" min="5" max="720" step="5" data-control="house_motion_delay">')}</div>
          <p class="hint">Bez vlastního čidla bere HEM dům jako prázdný, až když se nehýbe nic v žádné TH zóně. V noci (nejnižší hodnota na ose) se pohyb nepočítá. Prázdný dům sníží teplotu jen v úseku, kde to osa povoluje (PRYČ povoleno); pohyb po návratu zase zapne DOMA.</p></details>
          <details class="heat-house"><summary class="heat-house-windows heat-house-notices"><ha-icon icon="mdi:bell-cog-outline"></ha-icon><b>Pravidla upozornění</b><span></span></summary>
          <p class="hint">Větrání a plná nádobka u zón se zapnutým upozorněním. Platí první pravidlo shora, které se hodí na zónu, čas a situaci. Pravidlo bez zařízení znamená mlčet; když se nehodí žádné, HEM mlčí také.</p>
          <div class="heat-rules"></div>
          <div class="buttons"><button type="button" class="action heat-rule-add">Přidat pravidlo</button></div>
          <div class="entity-lines heat-voice-when"></div>
          <p class="hint">Hlas mluví jednou větou za všechny místnosti, k větrání vyzve nejvýš třikrát denně a aspoň po dvou hodinách, po dvou nevyslyšených výzvách ten den mlčí.</p>
          </details></div>
        <details class="fold heat-meter"><summary>Plynoměr</summary>
          <p class="hint">Máš-li v Home Assistantu stav plynoměru, vyber ho. Když ho nemáš, stačí jazýčkový kontakt na plynoměru: HEM počítá jeho sepnutí sám
            a vytvoří čidlo <b>HEM Gas Meter</b>, které jde použít i v panelu Energie.</p>
          <div class="entity-lines heat-meter-fields"></div>
          <div class="form-grid">
            ${field("m³ na jedno sepnutí", '<input type="number" min="0.0001" max="10" step="any" class="heat-pulse">')}
            ${field("Stav na plynoměru teď (m³)", '<input type="number" min="0" step="any" class="heat-reading">')}
            ${field("Na kartě ukazovat", '<select data-text="show_unit"><option value="m3">m³</option><option value="kwh">kWh</option></select>')}
          </div>
          <p class="hint heat-meter-note"></p></details>
        <details class="fold"><summary>Účinnost</summary><div class="form-grid">
          ${field("Účinnost kotle (%)", amount("efficiency", 50, 110, 1))}
          ${field("Topný faktor čerpadla (COP)", amount("cop", 1, 8, .1))}</div>
          <p class="hint heat-efficiency"></p></details>
        <details class="fold heat-entities"><summary>Odkud se berou údaje</summary>
          <p class="hint">Entity z EMS‑ESP najde HEM sám. Jiný kotel, čerpadlo nebo čidlo přiřaď ručně.</p>
          <div class="form-grid">
            ${field("Název", '<input type="text" maxlength="80" data-text="model" placeholder="například Bosch Condens">')}
            ${field("Základ MQTT v EMS‑ESP", '<input type="text" maxlength="100" data-text="mqtt_base">')}
          </div><div class="entity-lines heat-fields"></div></details>
        <details class="fold heat-notices"><summary>Upozornění</summary>
          <div class="form-grid"><div class="form-row"><span>Kam posílat</span><div class="heat-notify"></div></div></div>
          <p class="hint heat-notify-now"></p>
          <div class="form-grid">${tick("notify_fault", "Porucha kotle nebo čerpadla")}${tick("notify_offline", "Topení neposílá údaje")}
            ${tick("notify_pressure", "Tlak vody mimo meze")}${tick("notify_task", "Údržba a denní vyhodnocení")}
            ${tick("notify_entities", "Čidlo nebo zařízení neodpovídá")}
            ${field("Nejnižší tlak (bar, 0 = nehlídat)", amount("low_pressure", 0, 10, .1))}
            ${field("Nejvyšší tlak (bar, 0 = nehlídat)", amount("high_pressure", 0, 10, .1))}</div></details>
        <details class="fold"><summary>Údržba</summary>
          <p class="hint">Název, termín a po kolika měsících se opakuje (0 = jednou).</p>
          <p class="heat-service"></p>
          <div class="heat-tasks"></div>
          <div class="buttons"><button type="button" class="action heat-task-add">Přidat údržbu</button></div></details>
        </div>
      </div>
      <p class="message heat-message" role="status"></p>`;
    this.own((input) => this.changed(input));
    this.find(".heat-setup-save").addEventListener("click", () => {
      const wanted = this.setup(this.state.settings);
      const { suggestion } = this.state, electric = wanted.coil !== this.used(this.state.settings).coil;
      this.draft = {};
      this.save((settings) => {
        // The first time it takes over what was found.
        if (!settings.enabled && suggestion) Object.assign(settings, structuredClone(suggestion.settings));
        // Water for radiators would harm a floor, so another emitter starts from its own numbers.
        if (wanted.emitter !== settings.emitter) Object.assign(settings.control, CONTROL_DEFAULTS[wanted.emitter]);
        for (const [key] of SETUP) settings[key] = wanted[key];
        settings.enabled = wanted.source !== "none" || wanted.water !== "none";
      }).then(() => {
        // The setup says as well whether HEM has an electric boiler to control.
        if (!electric || this.state.settings.coil !== wanted.coil) return;
        this.dispatchEvent(new CustomEvent("hem-electric-boiler", { detail:wanted.coil }));
        this.state.has_boiler = wanted.coil;
        this.show();
      });
    });
    this.find(".heat-setup-back").addEventListener("click", () => { this.draft = {}; this.show(); });
    this.find(".heat-room-add").addEventListener("click", () => {
      this.openRooms.add(this.state.settings.control.zones.length);
      this.save(({ control }) => { control.zones.push({ id:Date.now().toString(36), name:"", drives:false, temperature:"", humidity:"", window:"", motion:"", motion_delay:30, motion_boiler:true, window_heads:true, window_boiler:false, output:"", heads:[], target:21, period:20, program:{ rows:[] } }); });
    });
    this.find(".heat-task-add").addEventListener("click", () => this.save((settings) => {
      settings.tasks.push({ label:"Roční prohlídka", due:todayIso().replace(/^\d+/, (year) => Number(year) + 1).replace("-02-29", "-02-28"), months:12 });
    }));
  }

  changed(input) {
    if (!this.state) return;
    const { flag, text, task, control, sky, room } = input.dataset;
    if (room) {
      const [index, key] = room.split(":");
      if (input.type === "number" && input.value === "") return this.show();
      return this.save((settings) => {
        const zone = settings.control.zones[index], relay = (output) => ["pwm", "switch"].includes(output);
        // Another kind of a head is another entity.
        if (key === "output" && relay(zone.output) !== relay(input.value)) zone.heads = [];
        zone[key] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
      });
    }
    const amount = input.dataset.number;
    if (input.classList.contains("heat-pulse")) return Number(input.value) > 0 ? this.save((settings) => { settings.gas.pulse_m3 = Number(input.value); }) : this.show();
    if (input.classList.contains("heat-reading")) return input.value === "" ? this.show() : this.readMeter(Number(input.value));
    if (flag) return this.save((settings) => { settings[flag] = input.checked; });
    if (control) {
      if (input.type === "number" && input.value === "") return this.show();
      return this.save((settings) => {
        settings.control[control] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
      });
    }
    if (sky) return input.value === "" ? this.show() : this.save((settings) => { settings.control.sky[sky] = Number(input.value); });
    if (amount) return this.save((settings) => { settings[amount] = Number(input.value || 0); });
    if (text) return this.save((settings) => { settings[text] = input.value; });
    if (task !== undefined && input.value !== "") {
      const [index, key] = task.split(":");
      return this.save((settings) => { settings.tasks[index][key] = key === "months" ? Number(input.value) : input.value; });
    }
  }

  async readMeter(value) {
    try {
      this.take(await this.call("smart_energy/heating/meter", { value }));
      this.report("Stav plynoměru je nastavený.");
    } catch (err) {
      this.report(err.message || "Uložení se nepovedlo.", true);
    }
  }

  // The panel tells about every change of states; an open list shows it.
  update(hass) {
    this.hass = hass;
    if (this.state && this.offsetParent !== null) this.showValues();
  }

  showValues() {
    this.liveRooms?.();
    for (const small of this.all(".entity-value")) {
      const state = this.hass.states[small.dataset.entity];
      const lost = !state || ["unavailable", "unknown"].includes(state.state);
      const opens = ["window", "door", "opening", "garage_door"].includes(state?.attributes.device_class);
      const inside = small.dataset.entity.startsWith("climate.") ? state?.attributes.current_temperature : undefined;
      const { temperature:degrees, temperature_unit:unit = "°C", humidity } = state?.attributes ?? {}, warm = known(degrees) ? number(degrees) + " " + unit : "";
      const weather = !small.dataset.entity.startsWith("weather.") ? undefined : small.dataset.attribute === "humidity" ? known(humidity) ? number(humidity, 0) + " %" : "—"
        : small.dataset.attribute ? warm || "—" : [WEATHER[state?.state] ?? state?.state, warm].filter(Boolean).join("\n");
      const word = weather ?? (known(inside) ? number(inside) + " °C" : (opens ? { on:"Otevřené", off:"Zavřené" } : { on:"Zapnuto", off:"Vypnuto" })[state?.state]);
      const plain = state && state.state !== "" && known(Number(state.state));
      const text = !small.dataset.entity ? "—" : !state ? "entita neexistuje" : lost ? "teď bez hodnoty"
        : word ?? (plain ? number(Number(state.state), 2) : state.state) + (state.attributes.unit_of_measurement ? " " + state.attributes.unit_of_measurement : "");
      if (small.textContent !== text) small.textContent = text;
      small.toggleAttribute("data-lost", lost && small.dataset.entity !== "");
    }
    const { settings, gas_total } = this.state;
    const now = this.hass.states["sensor.smart_energy_heating"]?.attributes;
    const reading = this.find(".heat-reading");
    if (reading !== this.getRootNode().activeElement) reading.value = known(now?.gas_total) ? Number(now.gas_total.toFixed(3)) : gas_total ?? "";
  }

  // What HEM goes by: before anything is chosen, there is at most the electric boiler.
  used(settings) {
    const electric = this.state.has_boiler;
    return settings.enabled ? settings : { ...settings, source:"none", water:electric ? "electric" : "none", coil:electric };
  }

  // The setup being looked at: the saved one with the choices not used yet.
  setup(settings) {
    const setup = { ...this.used(settings), ...this.draft };
    if (setup.source === "none") setup.water = { tank:"electric", flow:"none" }[setup.water] ?? setup.water;
    if (setup.water !== "tank") setup.coil = setup.water === "electric";
    return setup;
  }

  // A row like those of the wallbox: the name with the id, the picker and the value now.
  entityRow({ label, id = "", fits, clear, choose, weather, attribute }) {
    const name = (entity) => this.hass.states[entity]?.attributes.friendly_name ?? entity;
    const current = id ? name(id) : "";
    const input = make("input", { type:"search", value:current, placeholder:current || (weather ? "Z počasí, nebo vyber čidlo" : "Vyber nebo napiš název"), ariaLabel:label });
    const list = make("div", { className:"combo-list", hidden:true });
    const box = make("div", { className:"combo" }, input, list);
    const pick = (entity) => {
      input.value = entity === null ? "" : name(entity);
      list.hidden = true;
      input.blur();
      this.getRootNode().activeElement?.blur();
      if (entity !== id) choose(entity);
    };
    const option = (text, entity) => {
      const button = make("button", { type:"button", textContent:text });
      button.setAttribute("aria-pressed", String(entity === id));
      button.addEventListener("click", () => pick(entity));
      return button;
    };
    const render = (query) => {
      const found = Object.values(this.hass.states).filter((state) => fits(state) && entityMatches(state.entity_id, name(state.entity_id), query))
        .map(({ entity_id }) => [name(entity_id), entity_id]).sort(([a, x], [b, y]) => a.localeCompare(b, "cs") || x.localeCompare(y));
      list.replaceChildren(...clear ? [option(clear, null)] : [],
        ...found.length ? found.map(([text, entity]) => option(text === entity ? entity : text + " · " + entity, entity))
          : [make("span", { textContent:query.trim() ? "Nic nenalezeno, zkus jiný výraz" : "Žádné odpovídající entity" })]);
      list.hidden = false;
    };
    input.addEventListener("focus", () => { input.value = ""; render(""); });
    input.addEventListener("click", () => { if (list.hidden) render(input.value); });
    input.addEventListener("input", () => render(input.value));
    list.addEventListener("mousedown", (event) => event.preventDefault());
    box.addEventListener("focusout", (event) => {
      if (box.contains(event.relatedTarget)) return;
      list.hidden = true;
      input.value = current;
    });
    box.addEventListener("keydown", (event) => { if (event.key === "Escape") input.blur(); });
    const value = make("span", { className:"entity-value" });
    value.dataset.entity = id || weather || "";
    if (!id && weather) value.dataset.attribute = attribute;
    return make("div", { className:"entity-line" }, make("div", {}, make("strong", { textContent:label }),
      make("span", { className:"entity-state", textContent:id || (weather ? "z počasí" : "Nepřiřazeno") })), box, value);
  }

  show() {
    const { settings, suggestion, efficiency } = this.state;
    const typing = this.getRootNode().activeElement;
    this.find(".heat-intro").textContent = settings.enabled ? settings.source === "none" ? "HEM se stará jen o teplou vodu." : settings.control.enabled ? "HEM topení řídí: nastavuje teplotu topné vody." : "HEM kotel nebo čerpadlo jen sleduje. Řídit ho začne, až zapneš Regulaci topení."
      : suggestion?.imported ? "Našel jsem integraci Přehled topení. Potvrď sestavu a převezmu její nastavení."
        : Object.keys(suggestion?.found ?? {}).length ? "Našel jsem kotel připojený přes EMS‑ESP. Potvrď sestavu a přidám ho do přehledu."
          : "Vyber, čím topíš a čím ohříváš vodu.";
    this.find(".heat-body").hidden = false;
    this.find(".heat-more").hidden = !settings.enabled;
    this.find(".heat-rooms-off").hidden = settings.enabled;
    if (!settings.enabled && !this.draft) {
      // Offered straight away, used only when confirmed.
      this.draft = suggestion?.imported || Object.keys(suggestion?.found ?? {}).length ? Object.fromEntries(SETUP.map(([key]) => [key, suggestion.settings[key]])) : {};
      this.find(".heat-choose").open = true;
    }
    this.all("[data-flag]").forEach((input) => { input.checked = settings[input.dataset.flag]; });
    for (const kind of ["number", "text"]) {
      this.all(`[data-${kind}]`).forEach((input) => { if (input !== typing) input.value = settings[input.dataset[kind]]; });
    }
    const choice = (text, pressed, run, disabled = false) => {
      const button = make("button", { type:"button", className:"action", textContent:text, disabled });
      button.setAttribute("aria-pressed", String(pressed));
      button.addEventListener("click", run);
      return button;
    };
    const setup = this.setup(settings), used = this.used(settings), changed = SETUP.some(([key]) => setup[key] !== used[key]) || !settings.enabled && setup.water !== "none";
    this.all(".heat-use").forEach((element) => { element.hidden = !changed; });
    this.find("p.heat-use").textContent = ["Zatím je to jen náhled, HEM počítá podle uložené sestavy.",
      !settings.enabled && setup.source === "none" && setup.water === "electric" && "Potvrzením přidáš pravidla pro teplou vodu.",
      setup.source === "none" && settings.enabled && settings.source !== "none" && "Bez kotle HEM přestane řídit topení a počítat jeho spotřebu.",
      used.coil && !setup.coil && "Bez spirály přestane HEM po uložení řídit elektrický bojler. Až ji vrátíš, zvol znovu SOLAR nebo NT."].filter(Boolean).join(" ");
    this.find(".heat-choices").replaceChildren(...SETUP.filter(([key]) => key === "coil" ? setup.water === "tank" : key !== "emitter" || setup.source !== "none").map(([key, title, options]) => make("div", { className:"heat-choice" },
      make("span", { textContent:title }), make("div", {}, ...options.filter(([value]) => key !== "water" || setup.source !== "none" || ["none", "electric"].includes(value)).map(([value, label]) => choice(label, setup[key] === value,
        () => { this.draft = { ...this.draft, [key]:value }; this.show(); }))))));
    this.find(".heat-setup").replaceChildren("Sestava", make("small", { textContent:SETUP.filter(([key]) => key !== "coil" && !(key === "water" && used.water === "none") && !(key === "emitter" && used.source === "none"))
      .map(([key, , options]) => options.find(([value]) => value === used[key])[1]).concat(used.coil && used.water === "tank" ? "spirála" : []).join(" · ") }));
    this.find(".heat-preview").hidden = setup.source === "none" && setup.water === "none";
    this.find(".heat-preview").innerHTML = heatingScene(setup);
    for (const name of ["entities", "notices"]) this.find(".heat-" + name).hidden = settings.source === "none";
    // The hot water comes right after the setup.
    const water = this.getRootNode().querySelector(".water-fold"), slot = this.find(".heat-water");
    if (water && water.parentNode !== slot) slot.append(water);
    this.find('[data-number="efficiency"]').closest("label").hidden = settings.source !== "gas";
    this.find('[data-number="cop"]').closest("label").hidden = settings.source !== "pump";
    this.find('[data-number="cop"]').closest("details").hidden = !["gas", "pump"].includes(settings.source);
    this.find(".heat-efficiency").textContent = settings.source === "gas" && known(efficiency)
      ? `Podle plynoměru a tepla z kotle vychází ${efficiency} %.` : "Používá se pro cenu tepla.";
    this.showControl(typing);
    this.showRooms(typing);
    this.showNotify(); this.showVoice(); this.showRules();
    this.showFields(typing);
    this.showTasks();
  }

  showControl(typing) {
    const { control } = this.state.settings;
    const states = Object.values(this.hass.states);
    const name = (id) => this.hass.states[id]?.attributes.friendly_name ?? id;
    this.all("[data-control]").forEach((input) => {
      if (input.type === "checkbox") input.checked = control[input.dataset.control];
      else if (input !== typing) input.value = control[input.dataset.control];
    });
    this.find(".heat-control-title").replaceChildren("Regulace topení", make("small", { textContent:control.enabled ? "HEM topení řídí" : "Vypnuto" }));
    const { program } = control, sun = sunTimes(this.hass);
    this.find(".heat-day-now").textContent = !control.enabled ? "Teplotu DOMA nastavíš na časové ose, jakmile zapneš Řídit topení."
      : `Režim DOMA jede podle časové osy, dnes: ${dayParts(program.rows, today(), sun).map((part) => `${clock(part.from)}–${part.to === 1440 ? "24:00" : clock(part.to)} ${axisText(part.target, "°C")}`).join(", ")}.`;
    this.find(".heat-day-edit").hidden = !control.enabled;
    const main = this.find(".heat-control-on");
    redrawn(main, () => main.replaceChildren(make("span", { textContent:"Řídit topení" }),
      onOff("Řídit topení", control.enabled, () => this.save((settings) => { settings.control.enabled = !control.enabled; }))));
    const degrees = (state) => ["°C", "°F"].includes(state.attributes.unit_of_measurement);
    const of = (domain) => (state) => state.entity_id.startsWith(domain + ".") && state.entity_id !== "climate.smart_energy_heating";
    if (!this.find(".heat-control-fields").contains(typing)) {
      this.find(".heat-control-fields").replaceChildren(...[["weather", "Počasí a předpověď", of("weather")], ["outside", "Teplota venku", (state) => of("sensor")(state) && degrees(state), "temperature"],
        ["outside_humidity", "Vlhkost venku", (state) => of("sensor")(state) && state.attributes.device_class === "humidity", "humidity"]].map(([key, label, fits, attribute]) =>
        // The weather tells both, until a sensor of the house is chosen.
        this.entityRow({ label, id:control[key], fits, clear:control[key] && (attribute && control.weather ? "Brát z počasí" : "Bez entity"), weather:attribute && control.weather, attribute,
          choose:(entity) => this.save((settings) => { settings.control[key] = entity ?? ""; }) })));
    }
    const now = this.hass.states["sensor.smart_energy_heating"]?.attributes.control;
    this.find(".heat-output-now").textContent = control.enabled && known(now?.demand) ? `Teď: výkon ${now.demand} %, výstup ${now.pwm ? "zapnutý" : "vypnutý"}.` : "Výstup začne pracovat, až zapneš Řídit topení.";
    const outdoors = this.hass.states[control.weather]?.state;
    const kind = control.enabled ? now?.sky?.kind : undefined;
    this.all("[data-sky]").forEach((input) => {
      if (input !== typing) input.value = control.sky[input.dataset.sky];
      input.parentNode.classList.toggle("now", input.dataset.sky === kind);
    });
    this.find(".heat-sky-now").textContent = !control.weather ? "Nejdřív nahoře vyber Počasí a předpověď, bez něj se tabulka nepoužije."
      : `Teď je venku: ${(WEATHER[outdoors] ?? "neznámo").toLowerCase()}` + (kind ? `, ${control.sky[kind] > 0 ? "+" : ""}${number(control.sky[kind])} °C.` : control.enabled ? "." : ". Použije se, až zapneš Řídit topení.");
    this.find(".heat-control-now").textContent = control.enabled && now?.text ? "Teď: " + now.text : "";
  }

  // Where the notices go; the picker is redrawn only when the choice comes from elsewhere.
  showNotify() {
    const chosen = this.state.settings.notify, targets = outputTargets(this.hass);
    const drawn = JSON.stringify([chosen, targets]);
    if (drawn !== this.notifyDrawn) {
      this.notifyDrawn = drawn;
      this.find(".heat-notify").replaceChildren(phonePicker(targets, chosen, (value) => {
        this.notifyDrawn = JSON.stringify([value, targets]);
        this.save((settings) => { settings.notify = value; });
      }));
    }
    const shared = phoneNames(this.state.notify_shared);
    this.find(".heat-notify-now").textContent = chosen ? "Upozornění topení chodí jen sem."
      : shared ? `Dokud nic nevybereš, chodí tam, co oznámení auta: ${shared}.` : "Zatím není vybrané žádné zařízení, upozornění se nikam neposílají.";
  }

  // Who has to be there for anything to be said aloud.
  showVoice() {
    const { voice_presence:presence = "" } = this.state.settings;
    const drawn = JSON.stringify([presence, this.hass.states[presence]?.state]);
    if (drawn === this.voiceDrawn) return;
    this.voiceDrawn = drawn;
    this.find(".heat-voice-when").replaceChildren(this.entityRow({ label:"Mluvit, jen když je někdo tady", id:presence,
      fits:(entity) => entity.startsWith("binary_sensor."), clear:presence && "Bez entity",
      choose:(entity) => this.save((settings) => { settings.voice_presence = entity ?? ""; }) }));
  }

  // The zones of a rule: the chosen ones with a cross each and a plus below; none chosen means all of them.
  zoneList(zones, value, change) {
    const names = new Map(zones.map((zone, at) => [zone.id, zone.name || `TH zóna ${at + 1}`]));
    const chosen = value.split(",").filter((id) => names.has(id));
    const rows = chosen.map((id) => {
      const remove = make("button", { type:"button", className:"phone-remove", textContent:"✕" });
      remove.setAttribute("aria-label", "Odebrat " + names.get(id));
      remove.addEventListener("click", () => change(chosen.filter((item) => item !== id).join(",")));
      return make("span", { className:"phone-row" }, make("span", { textContent:names.get(id) }), remove);
    });
    const left = [...names].filter(([id]) => !chosen.includes(id));
    const add = make("select", { className:"phone-add" }, make("option", { value:"", textContent:chosen.length ? "＋ Přidat zónu" : "všechny · ＋ vybrat zónu" }),
      ...left.map(([id, textContent]) => make("option", { value:id, textContent })));
    add.setAttribute("aria-label", "Přidat TH zónu");
    add.addEventListener("change", (event) => {
      event.stopPropagation();
      if (add.value) change([...chosen, add.value].join(","));
    });
    return make("span", { className:"phone-picker" }, ...rows, ...left.length ? [add] : []);
  }

  // The user's rules of the notices: when, in what situation, what and to whom.
  showRules() {
    const rules = this.state.settings.notice_rules ?? [], zones = this.state.settings.control.zones ?? [];
    const targets = outputTargets(this.hass);
    const voices = targets.filter((id) => /^(media_player|assist_satellite)\.|^notify\.mobile_app_/.test(id));
    const screens = targets.filter((id) => id.startsWith("notify."));
    this.find(".heat-house-notices span").textContent = "pravidel: " + rules.length;
    const add = this.find(".heat-rule-add");
    add.onclick = () => {
      (this.openRules ??= new Set()).add(rules.length);
      this.save((settings) => { (settings.notice_rules ??= []).push({ name:"", zone:"", days:"all", from:"00:00", to:"00:00",
        entity:"", state:"on", value:"", what:["air"], screens:"", voices:"" }); });
    };
    add.disabled = rules.length >= 20;
    const drawn = JSON.stringify([rules, targets, zones.map((zone) => [zone.id, zone.name]), rules.map((rule) => this.hass.states[rule.entity]?.state)]);
    const host = this.find(".heat-rules");
    // A field being typed in is not drawn over.
    if (drawn === this.rulesDrawn || host.contains(this.getRootNode().activeElement) && this.getRootNode().activeElement.matches("input[type=text], input[type=time]")) return;
    this.rulesDrawn = drawn;
    this.openRules ??= new Set();
    const kinds = { air:"Výzva k větrání", aired:"Vyvětráno", tank:"Plná nádobka" };
    host.replaceChildren(...rules.map((rule, index) => {
      const change = (apply) => this.save((settings) => { apply(settings.notice_rules[index]); });
      // A dehumidifier of a zone with notices on sends the third kind, from its tank sensor or by its power.
      const chosen = rule.zone.split(",").filter(Boolean);
      const tanks = zones.filter((zone) => zone.air_notify && zone.dryer && !zone.vent && (!chosen.length || chosen.includes(zone.id))
        && !this.data?.rooms?.find((room) => room.id === zone.id)?.dryer?.fan)
        .map((zone) => (this.hass.states[zone.dryer]?.attributes.friendly_name ?? zone.dryer) + (zone.dry_tank ? "" : " (podle příkonu)"));
      const field = (label, input) => make("label", { className:"form-row" }, make("span", { textContent:label }), input);
      const bind = (input, apply) => {
        input.addEventListener("change", (event) => { event.stopPropagation(); change((target) => apply(target, input)); });
        return input;
      };
      const pick = (key, options) => bind(make("select", {}, ...options.map(([value, textContent]) =>
        make("option", { value, textContent, selected:value === rule[key] }))), (target, input) => { target[key] = input.value; });
      const time = (key) => bind(make("input", { type:"time", value:rule[key] }), (target, input) => { target[key] = input.value.slice(0, 5) || "00:00"; });
      const name = bind(make("input", { type:"text", maxLength:60, value:rule.name, placeholder:"například Noc nebo Film" }),
        (target, input) => { target.name = input.value; });
      const named = { ...kinds, tank:`${kinds.tank}: ${tanks.length ? tanks.join(", ") : "žádný odvlhčovač ji nehlásí"}` };
      const what = Object.entries(named).map(([kind, label]) => field(label,
        bind(make("input", { type:"checkbox", checked:rule.what.includes(kind) }), (target, input) => {
          target.what = input.checked ? [...target.what, kind] : target.what.filter((item) => item !== kind);
        })));
      const entity = this.entityRow({ label:"Jen v situaci (nepovinné)", id:rule.entity, clear:rule.entity && "Bez entity",
        fits:(id) => /^(binary_sensor|switch|input_boolean|media_player|remote|person|device_tracker|sensor|input_select|select|climate|fan|light|vacuum|lock|cover|timer|schedule|calendar|sun|zone|alarm_control_panel)\./.test(id),
        choose:(found) => change((target) => { target.entity = found ?? ""; }) });
      const button = (textContent, disabled, run) => {
        const element = make("button", { type:"button", className:"action", textContent, disabled });
        element.addEventListener("click", run);
        return element;
      };
      const silent = !rule.screens && !rule.voices;
      const summary = [rule.from === rule.to ? "celý den" : `${rule.from}–${rule.to}`, rule.what.map((kind) => kinds[kind].toLowerCase()).join(", "),
        silent ? "mlčet" : ""].filter(Boolean).join(" · ");
      const box = make("details", { className:"fold heat-rule", open:this.openRules.has(index) },
        make("summary", {}, make("b", { textContent:rule.name || `Pravidlo ${index + 1}` }), make("small", { textContent:summary })),
        make("div", { className:"form-grid" }, field("Název", name),
          make("div", { className:"form-row" }, make("span", { textContent:"TH zóny" }), this.zoneList(zones, rule.zone, (value) => change((target) => { target.zone = value; }))),
          field("Dny", pick("days", [["all", "každý den"], ["work", "pracovní"], ["weekend", "víkend"]])),
          field("Od", time("from")), field("Do (stejné jako Od = celý den)", time("to"))),
        make("div", { className:"entity-lines" }, entity),
        ...rule.entity ? [make("div", { className:"form-grid" }, field("Platí, když",
          pick("state", [["on", "je zapnuto, hraje nebo je doma"], ["off", "není zapnuto, nehraje, není doma"], ["is", "má hodnotu"]])),
          ...rule.state === "is" ? [field(`Hodnota (teď ${this.hass.states[rule.entity]?.state ?? "—"})`,
            bind(make("input", { type:"text", maxLength:64, value:rule.value ?? "" }), (target, input) => { target.value = input.value; }))] : [])] : [],
        make("div", { className:"form-grid" }, ...what),
        make("div", { className:"form-grid" },
          make("div", { className:"form-row" }, make("span", { textContent:"Poslat na" }), phonePicker(screens, rule.screens, (value) => change((target) => { target.screens = value; }))),
          make("div", { className:"form-row" }, make("span", { textContent:"Říct nahlas na" }), phonePicker(voices, rule.voices, (value) => change((target) => { target.voices = value; })))),
        make("div", { className:"buttons" },
          button("Posunout výš", index === 0, () => this.save((settings) => {
            const list = settings.notice_rules;
            [list[index - 1], list[index]] = [list[index], list[index - 1]];
          })),
          button("Smazat pravidlo", rules.length === 1, () => {
            this.openRules.clear();
            this.save((settings) => { settings.notice_rules.splice(index, 1); });
          })));
      box.addEventListener("toggle", () => { if (box.isConnected) this.openRules[box.open ? "add" : "delete"](index); });
      return box;
    }));
  }

  zoneTick(zone, index) {
    return (key, label) => {
      const input = make("input", { type:"checkbox", checked:Boolean(zone[key]) });
      input.dataset.room = index + ":" + key;
      return make("label", { className:"form-row" }, make("span", { textContent:label }), input);
    };
  }

  // The settings of a zone come in parts that open one by one.
  zonePart(index, key, title, told, ...children) {
    this.openParts ??= new Set();
    const id = index + ":" + key;
    const part = make("details", { className:"zone-part", open:this.openParts.has(id) }, make("summary", {}, make("b", { textContent:title }), make("small", { textContent:told })), ...children);
    part.addEventListener("toggle", () => { if (part.isConnected) this.openParts[part.open ? "add" : "delete"](id); });
    return part;
  }

  // The air conditioner of a zone; it does what it is able to, and HEM uses of that what is ticked.
  roomAc(zone, index) {
    const tick = this.zoneTick(zone, index);
    const box = make("div", {});
    box.append(make("div", { className:"form-grid" }, tick("ac_cooling", "Smí chladit"), tick("ac_drying", "Smí sušit, když zóna nemá spínaný odvlhčovač")),
      make("p", { className:"hint", textContent:"Teplotu a chování podle proudu nastavíš nahoře na časové ose. Při otevřeném okně zóny se vypne. Co zapneš ručně, HEM nevypíná. Topení klimatizací HEM sám neřídí." }));
    return box;
  }

  // The dehumidifier of one zone: the zone alone says when it runs.
  roomDry(zone, index) {
    const tick = this.zoneTick(zone, index);
    const amount = (key, label, min, max) => {
      const input = make("input", { type:"number", min, max, step:1, value:zone[key] });
      input.dataset.room = index + ":" + key;
      return make("label", { className:"form-row" }, make("span", { textContent:label }), input);
    };
    const box = make("div", { className:"heat-room-heat" });
    box.append(make("div", { className:"form-grid" }, tick("dry_window", zone.vent ? "Nevětrat při otevřeném okně" : "Nesušit při otevřeném okně"),
        ...zone.vent ? [] : [amount("dry_outdoor", "Nesušit, když je venku aspoň (°C, 0 = vždy)", 0, 30)],
        amount("dry_mould", zone.vent ? "Proti plísni větrat vždy od (%, 0 = vypnuto)" : "Proti plísni sušit vždy od (%, 0 = vypnuto)", 0, 90)),
      make("p", { className:"hint", textContent:zone.vent
        ? this.ventName(zone) + " běží, jen když je vlhkost nad cílem a venku je sušší vzduch, jinak stojí. Cílovou vlhkost nastavíš nahoře na časové ose."
        : "Cílovou vlhkost a chování ze slunce a ve VT nastavíš nahoře na časové ose. Pravidla spotřebiče pro odvlhčovač neplatí, jiný jeho regulátor v Home Assistantu vypni." }));
    return box;
  }

  // What a zone on the time axis has besides its rows: readings, what runs now, the devices and the rules by the price of power.
  planZone(zone, index, name, read) {
    const found = () => this.hass.states["sensor.smart_energy_heating"]?.attributes.rooms?.find((room) => room.id === zone.id) ?? {};
    const facts = () => [["temperature", " °C", 1], ["humidity", " %", 0]].flatMap(([key, unit, digits]) => zone[key] && known(read[key]()) ? [number(read[key](), digits) + unit] : []).join(" · ");
    const running = () => {
      const { dryer, ac, heating } = found(), mode = ac && this.hass.states[ac.entity]?.state;
      return [drawing(dryer ?? {}) ? dryer.vent ? "větrá" : "suší" : "", { cool:"chladí", dry:"suší", heat:"topí" }[mode] ?? "", heating?.share ? "topí" : ""].filter(Boolean).join(" · ");
    };
    const devices = () => {
      const { dryer, ac } = found(), lines = [];
      if (zone.dryer && dryer) {
        const buttons = [["on", "ON"], ["", "AUTO"], ["off", "OFF"]].map(([hand, text]) => {
          const button = make("button", { type:"button", className:"action", textContent:text, disabled:!dryer.controlled });
          button.setAttribute("aria-pressed", String((zone.dry_hand || dryer.hand) === hand));
          button.addEventListener("click", () => {
            // Pressed at once; what the device does follows in a moment.
            for (const other of button.parentNode.children) other.setAttribute("aria-pressed", String(other === button));
            this.save(({ control }) => { control.zones[index].dry_hand = hand; });
          });
          return button;
        });
        lines.push(make("div", { className:"plan-device" }, make("b", { textContent:dryer.fan ? "Ventilátor" : dryer.vent ? "Rekuperace" : "Odvlhčovač" }), make("div", { className:"heat-modes", role:"group" }, ...buttons),
          make("p", { textContent:[known(dryer.watts) ? number(dryer.watts, 0) + " W" : "", dryer.reason].filter(Boolean).join(" · ") })));
      }
      if (zone.ac && ac) lines.push(make("div", { className:"plan-device" }, make("b", { textContent:"Klimatizace" }), ...SmartEnergyHeatingZones.prototype.acControls.call(this, ac)));
      return lines.length ? [make("h4", { textContent:"Zařízení v zóně" }), ...lines] : [];
    };
    return { id:zone.id, name, foot:() => {
      const box = make("span", { className:"plan-devices" });
      box.dataset.planZone = zone.id;
      return [box, ...this.powerTable(zone, index, name)];
    }, live:(element) => {
      const { dryer, ac } = found();
      const key = element.classList.contains("plan-facts") ? facts() : element.classList.contains("plan-state") ? running()
        : JSON.stringify([dryer, ac, ac && this.hass.states[ac.entity]]);
      if (element.dataset.now === key) return;
      element.dataset.now = key;
      if (element.classList.contains("plan-devices")) redrawn(element, () => element.replaceChildren(...devices()));
      else element.textContent = key;
    } };
  }

  showMotion() {
    const box = this.find(".heat-house-motion"), house = this.hass.states["sensor.smart_energy_heating"]?.attributes.control?.house;
    const empty = house === "empty";
    box.querySelector("ha-icon").setAttribute("icon", empty ? "mdi:motion-sensor-off" : "mdi:motion-sensor");
    const text = !house ? "žádné čidlo pohybu neodpovídá" : empty ? "nikde se nehýbe" : "někdo doma";
    if (box.querySelector("span").textContent !== text) box.querySelector("span").textContent = text;
    const { control } = this.state.settings, id = control.house_motion, state = this.hass.states[id];
    const key = JSON.stringify([id, state?.state]), holder = this.find(".heat-house-sensor");
    if (key === this.houseSensor) return;
    this.houseSensor = key;
    holder.replaceChildren(this.entityRow({ label:"Čidlo pohybu celého domu", id, clear:id && "Brát ze zón",
      fits:(found) => this.hass.entities?.[found.entity_id]?.platform !== "smart_energy" && found.entity_id.startsWith("binary_sensor.")
        && ["motion", "occupancy", "presence", "moving"].includes(found.attributes.device_class),
      choose:(entity) => this.save((settings) => { settings.control.house_motion = entity ?? ""; }) }));
  }

  showWindows() {
    const found = this.hass.states["sensor.smart_energy_heating"]?.attributes.windows, box = this.find(".heat-house-windows");
    const open = found?.open ?? [], blocking = found?.blocking ?? [];
    box.toggleAttribute("data-open", open.length > 0);
    box.querySelector("ha-icon").setAttribute("icon", open.length ? "mdi:window-open-variant" : "mdi:window-closed-variant");
    const text = !found ? "v zónách není žádné okno" : !open.length ? "zavřená"
      : `otevřené: ${open.join(", ")}` + (blocking.length ? ` · kotel blokuje: ${blocking.join(", ")}` : "");
    if (box.querySelector("span").textContent !== text) box.querySelector("span").textContent = text;
  }

  showRooms(typing) {
    const { control } = this.state.settings, { zones } = control, states = this.hass.states;
    const name = (id) => states[id]?.attributes.friendly_name ?? id;
    const gone = (state) => ["unavailable", "unknown"].includes(state.state);
    const degrees = (state) => ["°C", "°F"].includes(state.attributes.unit_of_measurement);
    const opening = (state) => this.hass.entities?.[state.entity_id]?.platform !== "smart_energy" && state.entity_id.startsWith("binary_sensor.") && ["window", "door", "opening", "garage_door"].includes(state.attributes.device_class);
    const fits = {
      motion: (state) => this.hass.entities?.[state.entity_id]?.platform !== "smart_energy" && state.entity_id.startsWith("binary_sensor.")
        && ["motion", "occupancy", "presence", "moving"].includes(state.attributes.device_class),
      // The thermostat of the hot water, water, flue gas and the freezer are no rooms.
      temperature: (state) => state.entity_id.startsWith("climate.") ? !["climate.smart_energy_heating", this.state.coil].includes(state.entity_id) && (gone(state) || known(state.attributes.current_temperature))
        : state.entity_id.startsWith("sensor.") && degrees(state) && (gone(state) || state.attributes.unit_of_measurement === "°F" || Number(state.state) > 5 && Number(state.state) < 35),
      humidity: (state) => state.entity_id.startsWith("sensor.") && state.attributes.device_class === "humidity",
      window: opening };
    const reading = (id) => {
      const state = states[id];
      return !state || gone(state) ? null : id.startsWith("climate.") ? state.attributes.current_temperature : Number(state.state);
    };
    const percent = (id) => id && states[id] && !gone(states[id]) ? Number(states[id].state) : null;
    const title = (zone, index) => zone.name || (zone.temperature ? name(zone.temperature) : zone.window ? name(zone.window) : `TH zóna ${index + 1}`);
    const facts = (zone) => [zone.temperature && (known(reading(zone.temperature)) ? number(reading(zone.temperature)) + " °C" : "teplota chybí"),
      zone.humidity && known(reading(zone.humidity)) && number(reading(zone.humidity), 0) + " %",
      zone.window && states[zone.window] && !gone(states[zone.window]) && (states[zone.window].state === "on" ? "okno otevřené" : "okno zavřené"),
      zone.window && zone.window_boiler && "okno blokuje kotel",
      zone.motion && states[zone.motion] && !gone(states[zone.motion]) && (states[zone.motion].state === "on" ? "pohyb" : "bez pohybu"),
      zone.output && (zone.heads.length ? zone.heads.length === 1 ? "1 hlavice" : zone.heads.length + " hlavice" : "vyber hlavici"),
      zone.drives && (zone.temperature ? "TH řídí kotel" : "vyber teplotu, bez ní kotel neřídí")].filter(Boolean).join(" · ");
    const host = this.find(".heat-room-list");
    const works = (zone) => zone.heat !== false && zone.output && zone.heads.length && zone.temperature.startsWith("sensor.");
    const drivers = zones.filter((zone) => zone.drives && zone.temperature.startsWith("sensor.")), plain = drivers.filter((zone) => !works(zone));
    // A room with heads has its own target, so it is averaged only when nothing else tells the temperature at home.
    const driving = plain.length || control.room ? plain : drivers;
    const home = driving.length ? `Teplotu doma počítá HEM ze zón: ${driving.map((zone) => title(zone, zones.indexOf(zone))).join(", ")}.`
      : `${control.room ? `Teplotu doma určuje ${name(control.room)}` : "Teplotu doma HEM nezná"}. Zaškrtni TH řídí kotel u zón, ze kterých se má počítat průměr.`;
    this.find(".heat-rooms-now").textContent = zones.length ? home : "";
    this.find(".heat-home-now").textContent = home;
    // A field that is being filled in must not be replaced under the hand.
    const told = () => this.hass.states["sensor.smart_energy_heating"]?.attributes;
    const plans = [...control.enabled ? [{ key:"home", title:"Dům", zone:{ id:"home", name:"Dům", foot:() => [], live:(element) => {
        const value = told()?.control?.room;
        element.textContent = element.classList.contains("plan-facts") && known(value) ? number(value) + " °C" : "";
      } }, rows:control.program.rows, pick:(settings) => settings.control.program }] : [],
    ...zones.map((zone, index) => ({ zone, index, name:title(zone, index) })).sort((a, b) => a.name.localeCompare(b.name, "cs")).flatMap(({ zone, index, name }) => {
      const block = this.planZone(zone, index, name, { temperature:() => reading(zone.temperature), humidity:() => percent(zone.humidity) });
      // The dry axis also serves an air conditioner that may dry.
      const dries = zone.dryer || zone.ac && zone.ac_auto && zone.ac_drying, cools = zone.ac && zone.ac_auto && zone.ac_cooling;
      const quiet = () => this.quietWith(zone, index);
      return [...zone.output && zone.heat !== false && zone.heads.length ? [{ zone:block, key:zone.id, title:name, rows:zone.program.rows,
        pick:(settings) => settings.control.zones[index].program }] : [],
      ...dries ? [{ zone:block, key:zone.id + "-h", kind:"dry", title:name + " · vlhkost", rows:zone.dry_program.rows,
        pick:(settings) => settings.control.zones[index].dry_program, extra:quiet }] : [],
      ...cools ? [{ zone:block, key:zone.id + "-c", kind:"cool", title:name + " · chlazení", rows:zone.ac_program.rows,
        pick:(settings) => settings.control.zones[index].ac_program, extra:dries ? undefined : quiet }] : []];
    })];
    this.drawPower();
    this.liveRooms = () => {
      this.livePlans();
      this.all(".heat-room-now").forEach((line) => { line.textContent = this.roomNow(line.dataset.zone); });
      this.showWindows(); this.showMotion();
    };
    this.showWindows(); this.showMotion();
    if (host.contains(typing) && typing.matches("input:not([type=checkbox])")) {
      zones.forEach((zone, index) => { const small = host.children[index]?.querySelector("summary small"); if (small) small.textContent = facts(zone); });
    } else {
      host.replaceChildren(...zones.map((zone, index) => {
        const box = make("details", { className:"fold heat-room", open:this.openRooms.has(index) },
          make("summary", {}, title(zone, index), make("small", { textContent:facts(zone) })));
        box.addEventListener("toggle", () => { if (box.isConnected) this.openRooms[box.open ? "add" : "delete"](index); });
        const axis = make("div", { className:"zone-axis plans" });
        axis.dataset.axis = zone.id;
        axis.toggleAttribute("data-zoned", true);
        box.append(axis);
        const label = make("input", { type:"text", maxLength:60, value:zone.name, placeholder:title(zone, index) });
        label.dataset.room = index + ":name";
        const tick = (key, text) => {
          const input = make("input", { type:"checkbox", checked:zone[key] });
          input.dataset.room = index + ":" + key;
          return make("div", { className:"form-grid" }, make("label", { className:"form-row" }, make("span", { textContent:text }), input));
        };
        const amount = (key, min, max, step) => {
          const input = make("input", { type:"number", min, max, step, value:zone[key] });
          input.dataset.room = index + ":" + key;
          return input;
        };
        const row = (key, text) => this.entityRow({ label:text, id:zone[key], fits:fits[key], clear:zone[key] && "Bez entity", choose:(entity) => this.save((settings) => {
          const own = settings.control.zones[index];
          own[key] = entity ?? "";
          // A thermometer usually brings its own hygrometer.
          const twin = key === "temperature" && entity?.replace(/_(temperature|teplota)$/, (_all, word) => word === "teplota" ? "_vlhkost" : "_humidity");
          if (twin && twin !== entity && !own.humidity && states[twin] && fits.humidity(states[twin])) own.humidity = twin;
        }) });
        const remove = make("button", { type:"button", className:"action remove", textContent:"Smazat TH zónu" });
        remove.addEventListener("click", () => {
          this.openRooms = new Set([...this.openRooms].filter((item) => item !== index).map((item) => item > index ? item - 1 : item));
          this.save((settings) => { settings.control.zones.splice(index, 1); });
        });
        const lines = (...rows) => make("div", { className:"entity-lines" }, ...rows);
        const sensors = [lines(row("temperature", "Teplota"), row("humidity", "Vlhkost")), lines(row("window", "Okno"), row("motion", "Pohyb v místnosti")),
          ...zone.motion ? [make("div", { className:"form-grid" }, make("label", { className:"form-row" }, make("span", { textContent:"PRYČ po době bez pohybu (min)" }), amount("motion_delay", 1, 240, 1)))] : []];
        const heat = [tick("drives", "TH řídí kotel"),
          ...zone.motion ? [tick("motion_boiler", "Pohyb ovlivní i kotel"),
            make("p", { className:"hint", textContent:zone.motion_boiler === false
              ? zone.output ? "Bez pohybu se ztlumí jen hlavice v této zóně, kotel topí dál na plnou teplotu." : "Zóna nemá hlavice, takže pohyb teď nic neovlivní."
              : "Bez pohybu se ztlumí hlavice v této zóně a svým dílem i kotel." }),
            make("p", { className:"hint", textContent:"V noci, když program drží základní teplotu, se pohyb nepočítá." })] : [],
          ...zone.window ? [...zone.heads.length ? [tick("window_heads", "Okno zavře hlavice v této zóně")] : [], tick("window_boiler", "Okno blokuje kotel")] : [],
          ];
        const found = [zone.temperature && "teplota", zone.humidity && "vlhkost", zone.window && "okno", zone.motion && "pohyb"].filter(Boolean);
        box.append(make("div", { className:"form-grid" }, make("label", { className:"form-row" }, make("span", { textContent:"Název" }), label)),
          this.zonePart(index, "sensors", "Čidla", found.join(", ") || "nepřiřazena", ...sensors),
          this.zonePart(index, "heat", "Topení", zone.heads.length ? zone.heat === false ? "vypnuto" : `spotřebiče: ${zone.heads.length}` : zone.drives ? "řídí kotel" : "bez spotřebiče", ...heat),
          ...zone.dry && zone.dryer ? [this.zonePart(index, "dry", "Vlhkost", `spíná HEM · teď ${axisText(valueNow(zone.dry_program.rows, sunTimes(this.hass)) ?? null, "%")}`, this.roomDry(zone, index))] : [],
          ...zone.ac_auto && zone.ac ? [this.zonePart(index, "ac", "Klimatizace", "spíná HEM", this.roomAc(zone, index))] : [],
          this.zonePart(index, "air", "Větrání", zone.air_notify ? "posílá upozornění" : "jen rada na dlaždici", make("div", { className:"form-grid" }, tick("air_notify", "Posílat upozornění")),
            make("p", { className:"hint", textContent:"Rada se ukazuje na dlaždici, když má zóna vlhkoměr a okno a venku je sušší vzduch. Kdy, komu a jestli nahlas se upozornění posílá, určují Pravidla upozornění níž. Na telefonu jde výzvu odložit o hodinu nebo pro ten den vypnout." })),
          make("div", { className:"buttons" }, remove));
        return box;
      }));
    }
    this.find(".heat-plans-box").hidden = !plans.some((plan) => plan.zone?.id === "home" || !zones.some((zone) => zone.id === plan.zone?.id));
    this.drawPlans(this.find(".heat-plans"), plans);
  }

  showFields(typing) {
    const { settings, fields, entities } = this.state;
    const hosts = [this.find(".heat-fields"), this.find(".heat-meter-fields")];
    const gas = settings.source === "gas", counted = gas && !settings.entities.gas_meter && Boolean(settings.entities.gas_pulse);
    this.find(".heat-meter").hidden = !gas;
    this.find(".heat-pulse").closest("label").hidden = this.find(".heat-reading").closest("label").hidden = !counted;
    if (this.find(".heat-pulse") !== typing) this.find(".heat-pulse").value = settings.gas.pulse_m3;
    this.find(".heat-meter-note").textContent = counted ? "Plyn počítá HEM. Opiš stav z plynoměru a občas ho porovnej."
      : settings.entities.gas_meter && settings.entities.gas_pulse ? "Počítá se podle plynoměru. Jazýček HEM použije, až pole Plynoměr vyprázdníš; naváže na jeho poslední stav." : "";
    if (hosts.some((host) => host.contains(typing))) return this.showValues();
    const units = { "°C":["°C", "°F"], "%":["%"], W:["W", "kW"], bar:["bar", "mbar", "kPa", "hPa", "psi"], kWh:["kWh", "Wh", "MWh"], gas:["m³", "L", "kWh", "MWh"] };
    const row = ([key, { domains, kind }]) => {
      // The regulation has its own outdoor sensor.
      const own = settings.entities[key], used = own ?? entities[key] ?? (key === "outdoor" && settings.control.enabled ? settings.control.outside || settings.control.weather : "");
      return this.entityRow({ label:labelOf(key, settings.source), id:used || "", clear:own && "Najít automaticky",
        fits:(state) => domains.includes(state.entity_id.split(".")[0]) && (!units[kind] || units[kind].includes(state.attributes.unit_of_measurement)),
        choose:(entity) => this.save((settings) => {
          if (entity) settings.entities[key] = entity;
          else delete settings.entities[key];
        }) });
    };
    const meters = ["gas_meter", "gas_pulse"], electric = ["electricity_meter", "power"];
    // Only what this setup can have.
    const boiler = ["gas", "solid"].includes(settings.source), tank = settings.water === "tank";
    // What the boiler reports about the water is shown even when the tank is not its own in the setup.
    const water = Object.keys(fields).filter((key) => (key.startsWith("water_") || key === "hot_water") && !entities[key]);
    const spare = new Set([...takesPower(settings.source) ? [] : electric, ...boiler ? [] : ["exhaust"], ...settings.source === "district" ? ["burner", "modulation", "starts", "runtime"] : [],
      ...tank ? [] : settings.water === "flow" ? water.filter((key) => ["water_charging", "water_recharging", "water_drop", "water_low"].includes(key)) : water]);
    const entries = Object.entries(fields).filter(([key]) => !spare.has(key) || settings.entities[key]);
    hosts[1].replaceChildren(...entries.filter(([key]) => meters.includes(key)).map(row));
    hosts[0].replaceChildren(...entries.filter(([key]) => !meters.includes(key)).map(row));
    this.showValues();
  }

  showTasks() {
    const plan = this.state.service_plan;
    this.find(".heat-service").textContent = plan?.due ? `Servis podle kotle: ${czechDate(plan.due)}. Načteno z EMS, termín se mění v kotli.`
      : plan?.hours ? `Servis podle kotle: po ${number(plan.hours, 0)} hodinách provozu. Načteno z EMS.` : "";
    this.find(".heat-tasks").replaceChildren(...this.state.settings.tasks.map((task, index) => {
      const input = (key, type, label) => {
        const element = make("input", { type, value:task[key], ariaLabel:label });
        if (type === "number") Object.assign(element, { min:0, max:120 });
        element.dataset.task = index + ":" + key;
        return element;
      };
      const remove = make("button", { type:"button", className:"action remove", textContent:"Smazat" });
      remove.addEventListener("click", () => this.save((settings) => { settings.tasks.splice(index, 1); }));
      return make("div", { className:"heat-task" }, input("label", "text", "Název údržby"), input("due", "date", "Termín"),
        input("months", "number", "Opakovat po měsících"), remove);
    }));
  }
}

const GAS_FIELDS = [["supply", "Plyn od dodavatele (Kč/MWh)"], ["dist", "Distribuce (Kč/MWh)"], ["other", "Ostatní a daň (Kč/MWh)"],
  ["supply_month", "Měsíční plat dodavatele (Kč/měsíc)"], ["dist_month", "Stálý plat distribuce (Kč/měsíc)"], ["vat", "DPH (%)"]];

const GAS_BILL = [["billing_from", "Začátek období", "date"], ["advance", "Záloha (Kč/měsíc)", "number"],
  ["start", "Plynoměr na začátku (m³)", "number"], ["reading_date", "Datum posledního odečtu", "date"],
  ["reading", "Odečet (m³)", "number"]];

// Rows of the table of months: [month, m³, kWh, Kč for the gas, Kč with the standing charges]. `counted` are m³ by month.
export function gasMonths(counted, { periods, kwh_per_m3 }) {
  return Object.keys(counted).sort().reverse().map((month) => {
    const row = [...periods].reverse().find((item) => item.from <= month + "-15") ?? periods[0];
    const vat = row && 1 + row.vat / 100, kwh = counted[month] * kwh_per_m3;
    const energy = row ? kwh * (row.supply + row.dist + row.other) / 1000 * vat : null;
    return [month, counted[month], kwh, energy, row ? energy + (row.supply_month + row.dist_month) * vat : null];
  });
}

class SmartEnergyGasPrices extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.innerHTML = `<style>smart-energy-gas-prices { display:block; margin-top:16px; } smart-energy-gas-prices[hidden] { display:none; }
        smart-energy-gas-prices table { font-size:13px; font-variant-numeric:tabular-nums; }
        smart-energy-gas-prices th, smart-energy-gas-prices td { padding:4px 10px 4px 0; white-space:nowrap; }</style>
      <section class="price-part heat-gas" style="--part:#4fa8ff" aria-labelledby="price-gas" hidden>
      <h3 id="price-gas"><ha-icon icon="mdi:fire"></ha-icon>Plyn</h3>
      <p class="price-now heat-gas-now"></p><p class="hint heat-gas-note"></p>
      <details class="fold"><summary>Ceny podle faktury</summary>
        <p class="hint">Zadávej bez DPH, jak jsou ceny na faktuře. Kolik kWh je v m³, najdeš na faktuře jako přepočet (spalné teplo krát objemový koeficient).</p>
        <div class="form-grid">
          <label class="form-row"><span>Ceník</span> <select class="gas-period"></select></label>
          <label class="form-row"><span>Platí od</span> <input type="date" data-gas="from"></label>
          ${GAS_FIELDS.map(([key, label]) => `<label class="form-row"><span>${label}</span> <input type="number" min="0" step="0.01" data-gas="${key}"></label>`).join("")}
          <label class="form-row"><span>kWh v 1 m³</span> <input type="number" min="5" max="15" step="0.001" class="gas-kwh"></label>
        </div>
        <div class="buttons"><button type="button" class="action gas-add">Nový ceník (změna cen)</button>
          <button type="button" class="action gas-remove">Smazat tento ceník</button></div>
      </details>
      <details class="fold"><summary>Vyúčtování a zálohy</summary>
        <p class="hint">Opiš z faktury začátek období, stav plynoměru a zálohu. Dokud nezadáš odečet, HEM bere, co plynoměr ukazuje teď.</p>
        <div class="form-grid">${GAS_BILL.map(([key, label, type]) =>
          `<label class="form-row"><span>${label}</span> <input type="${type}" min="0" step="any" data-gas-bill="${key}"></label>`).join("")}
        </div>
        <p class="gas-billing"></p>
      </details>
      <details class="fold"><summary>Spotřeba po měsících</summary>
        <div class="table-wrap"><table><thead><tr><th>Měsíc</th><th>Plyn</th><th>Energie</th><th>Za plyn</th>
          <th>Za plyn a stálé platby</th></tr></thead><tbody class="gas-months"></tbody></table></div>
        <p class="hint gas-months-note"></p>
      </details>
      <details class="fold"><summary>Energie Home Assistantu</summary>
        <p class="hint">HEM dá Energii svoji cenu plynu za m³. Když tady cenu změníš, Energie ji převezme sama.</p>
        <p class="gas-energy"></p>
        <div class="buttons"><button type="button" class="action primary gas-apply">Propsat do Energie</button>
          <a class="action gas-open" href="/energy">Otevřít Energii</a></div>
      </details>
      <p class="message heat-message" role="status"></p>
      </section>`;
    this.own((input) => this.changed(input));
    this.find(".gas-add").addEventListener("click", () => {
      const { periods } = this.state.settings.gas;
      const day = new Date(todayIso() + "T12:00:00");
      while (periods.some((row) => row.from === day.toLocaleDateString("sv-SE"))) day.setDate(day.getDate() + 1);
      const from = day.toLocaleDateString("sv-SE");
      const last = periods.find((row) => row.from === this.selected);
      this.selected = from;
      this.save((settings) => settings.gas.periods.push({ ...(last ?? this.blank(from)), from }));
    });
    this.find(".gas-apply").addEventListener("click", () => this.applyEnergy());
    this.find(".gas-open").addEventListener("click", openEnergy);
    this.find(".gas-remove").addEventListener("click", () => {
      const from = this.selected;
      if (!confirm("Smazat ceník plynu od " + czechDate(from) + "?")) return;
      this.save((settings) => { settings.gas.periods = settings.gas.periods.filter((row) => row.from !== from); });
    });
  }

  async open(hass, call) {
    await super.open(hass, call);
    if (this.state) await this.loadEnergy().catch((err) => this.report(err.message || "Energii se nepodařilo načíst.", true));
  }

  async loadEnergy() {
    this.sources = await readSources(this.hass);
    const row = gasSource(this.sources, this.state.energy.meter);
    this.meterMonths = await this.readMonths(row?.stat_energy_from ?? this.state.energy.meter).catch(() => ({}));
    this.today = row ? await energyToday(this.hass, [["plyn", row.stat_energy_from, this.meterUnit(row)]]).catch(() => "") : "";
    this.show();
  }

  // m³ by month out of the statistics Home Assistant keeps for the meter, a year back.
  async readMonths(meter) {
    if (!meter) return {};
    const start = new Date();
    start.setFullYear(start.getFullYear() - 1, start.getMonth() + 1, 1);
    start.setHours(0, 0, 0, 0);
    const rows = await this.hass.callWS({ type:"recorder/statistics_during_period", start_time:start.toISOString(),
      statistic_ids:[meter], period:"month", types:["change"], units:{ volume:"m³", energy:"kWh" } });
    const factor = /Wh$/.test(this.meterUnit({ stat_energy_from:meter })) ? 1 / this.state.settings.gas.kwh_per_m3 : 1;
    // The middle of the first day names the month in any time zone.
    return Object.fromEntries((rows[meter] ?? []).filter((row) => known(row.change))
      .map((row) => [new Date(new Date(row.start).getTime() + 43200000).toISOString().slice(0, 7), row.change * factor]));
  }

  showBilling() {
    const bill = this.state.gas_billing;
    this.find(".gas-billing").textContent = !bill
      ? "Po doplnění začátku období a stavu plynoměru tu bude spotřeba, cena a přeplatek nebo nedoplatek."
      : `Za ${bill.days} dní${bill.live ? " do dneška" : ""}: ${number(bill.m3)} m³, ${number(bill.kwh, 0)} kWh. Plyn ${number(bill.energy, 0)} Kč, stálé platby ${number(bill.fixed, 0)} Kč, celkem ${number(bill.total, 0)} Kč. `
        + `Zálohy za stejnou dobu ${number(bill.advances, 0)} Kč, ${bill.balance >= 0 ? "přeplatek" : "nedoplatek"} ${number(Math.abs(bill.balance), 0)} Kč.`;
  }

  showMonths() {
    const { settings, months } = this.state;
    const own = Object.fromEntries(months.filter((row) => known(row.gas_kwh)).map((row) => [row.month, row.gas_kwh / settings.gas.kwh_per_m3]));
    const rows = gasMonths({ ...own, ...this.meterMonths }, settings.gas);
    const sum = (index) => rows.reduce((total, row) => total + (row[index] ?? 0), 0);
    const crowns = (value) => known(value) ? number(value, 0) + " Kč" : "—";
    const cells = rows.map(([month, m3, kwh, energy, total]) => [new Date(month + "-15T12:00:00").toLocaleDateString("cs-CZ", { month:"long", year:"numeric" }),
      number(m3) + " m³", number(kwh, 0) + " kWh", crowns(energy), crowns(total)]);
    const priced = settings.gas.periods.length > 0;
    if (cells.length > 1) cells.push(["Celkem", number(sum(1)) + " m³", number(sum(2), 0) + " kWh", crowns(priced ? sum(3) : null), crowns(priced ? sum(4) : null)]);
    this.find(".gas-months").replaceChildren(...cells.map((line) => make("tr", {}, ...line.map((textContent) => make("td", { textContent })))));
    this.find(".gas-months-note").textContent = rows.length ? "Spotřeba je z plynoměru, cena z ceníku platného v daném měsíci."
      : "Zatím není žádná spotřeba plynu.";
  }

  meterUnit(row) {
    return this.hass.states[row.stat_energy_from]?.attributes.unit_of_measurement ?? "m³";
  }

  showEnergy() {
    const { price, meter } = this.state.energy, sources = this.sources;
    const row = sources && gasSource(sources, meter), unit = row && this.meterUnit(row);
    const done = Boolean(row && price && row.entity_energy_price === price);
    // A price per m³ is no use for a meter that counts kWh.
    const energy = row && /Wh$/.test(unit);
    const several = sources && !row && sources.some((source) => source.type === "gas");
    this.find(".gas-energy").textContent = !sources ? ""
      : !price ? "Nejdřív vyplň Ceny podle faktury."
      : done ? ["✓ Hotovo, Energie používá cenu z HEM.", this.today].filter(Boolean).join(" ")
      : several ? "Energie má víc plynoměrů a žádný není ten z HEM. Cenu nastav přímo v Energii."
      : energy ? "Plynoměr v Energii počítá v kWh, cenu za m³ mu dát nejde."
      : !row && !meter ? "HEM ani Energie nemají plynoměr. Vyber ho v Topení a bojler → Plynoměr."
      : row && known(row.number_energy_price) ? `Energie počítá s pevnou cenou ${money(row.number_energy_price)}/m³, cenu z HEM nepoužívá.`
      : "Energie zatím cenu z HEM nepoužívá.";
    this.find(".gas-apply").hidden = !sources || !price || done || Boolean(several || energy) || !row && !meter;
  }

  async applyEnergy() {
    try {
      // The dashboard may have changed since the page was opened, and saving replaces all its sources.
      this.sources = await readSources(this.hass);
      this.show();
      if (this.find(".gas-apply").hidden) return;
      const { energy } = this.state, row = gasSource(this.sources, energy.meter);
      if (!confirm((row ? `Nastavit v Energii plynoměru ${row.stat_energy_from} cenu z HEM?` : `Přidat do Energie plynoměr ${energy.meter} s cenou z HEM?`)
        + " Elektřina, solár a baterie zůstanou.")) return;
      await this.hass.callWS({ type:"energy/save_prefs", energy_sources:gasSources(this.sources, energy) });
      await this.loadEnergy();
      this.report("Propsáno do Energie.");
    } catch (err) {
      this.report(err.message || "Zápis do Energie se nepovedl.", true);
    }
  }

  blank(from) {
    return { from, ...Object.fromEntries(GAS_FIELDS.map(([key]) => [key, key === "vat" ? 21 : 0])) };
  }

  changed(input) {
    if (!this.state) return;
    if (input.classList.contains("gas-period")) {
      this.selected = input.value;
      return this.show();
    }
    if (input.classList.contains("gas-kwh")) return this.save((settings) => { settings.gas.kwh_per_m3 = Number(input.value); });
    const bill = input.dataset.gasBill;
    if (bill) {
      if (input.type === "date" && input.value && input.value < "2000") return;
      return this.save((settings) => {
        settings.gas[bill] = input.type === "date" ? input.value : input.value === "" ? (bill === "advance" ? 0 : null) : Number(input.value);
      });
    }
    const key = input.dataset.gas;
    if (!key || key === "from" && (!input.value || input.value < "2000")) return;
    const selected = this.selected;
    const from = key === "from" ? input.value : selected ?? (this.find('[data-gas="from"]').value || todayIso());
    if (key === "from" && from !== selected && this.state.settings.gas.periods.some((row) => row.from === from)) {
      this.show();
      return this.report("Ceník od tohoto data už existuje.", true);
    }
    this.selected = from;
    this.save((settings) => {
      let row = settings.gas.periods.find((item) => item.from === selected);
      if (!row) settings.gas.periods.push(row = this.blank(from));
      row[key] = key === "from" ? from : Number(input.value || 0);
    });
  }

  show() {
    const { settings, prices } = this.state;
    const { periods, kwh_per_m3 } = settings.gas;
    // A price list once filled in stays in sight even when the heating burns something else now.
    const burns = settings.source === "gas";
    this.find(".heat-gas").hidden = !settings.enabled || !burns && !periods.length;
    if (!periods.some((row) => row.from === this.selected)) {
      this.selected = ([...periods].reverse().find((row) => row.from <= todayIso()) ?? periods[0])?.from ?? null;
    }
    this.find(".heat-gas-now").textContent = known(prices.gas)
      ? `Dnes: ${money(prices.gas)}/kWh · ${money(prices.gas * kwh_per_m3)}/m³${known(prices.gas_month) ? ` · stálé platby ${money(prices.gas_month)}/měsíc (s DPH)` : ""}`
      : "Zatím není zadaný žádný ceník plynu.";
    this.find(".heat-gas-note").textContent = [!burns && `HEM teď plyn nepočítá: v Topení a bojler → Sestava je zdroj „${SETUP[0][2].find(([value]) => value === settings.source)[1]}“. Vrať tam Plynový kotel.`,
      burns && known(prices.heat_vt) && `Teplo z kotle vyjde na ${money(prices.heat_vt)}/kWh.`,
      prices.gas_from_energy && "Cena je z panelu Energie. Stálé platby v ní nejsou, doplníš je v ceníku níže."].filter(Boolean).join(" ");
    this.find(".gas-period").replaceChildren(...periods.map((row) => new Option("od " + czechDate(row.from), row.from, false, row.from === this.selected)));
    const period = periods.find((row) => row.from === this.selected);
    const typing = this.getRootNode().activeElement;
    this.all("[data-gas]").forEach((input) => {
      if (input !== typing || this.drawn !== this.selected) input.value = period?.[input.dataset.gas] ?? (input.dataset.gas === "from" ? todayIso() : "");
    });
    this.drawn = this.selected;
    if (this.find(".gas-kwh") !== typing) this.find(".gas-kwh").value = kwh_per_m3;
    this.find(".gas-remove").disabled = !period;
    this.all("[data-gas-bill]").forEach((input) => {
      if (input !== typing) input.value = settings.gas[input.dataset.gasBill] ?? "";
    });
    this.showBilling();
    this.showMonths();
    this.showEnergy();
  }
}

const RANGES = [[6, "6 h"], [24, "24 h"], [72, "3 dny"]];

const chartBox = `<div class="heat-box"><h3 class="heat-chart-title"></h3><div class="buttons heat-ranges"></div>
        <div class="heat-plot"><div class="heat-ticks" aria-hidden="true"></div>
          <svg class="heat-chart" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Průběh hodnoty"><path/><polyline/><polyline class="second"/></svg>
          <div class="heat-ticks second" aria-hidden="true" hidden></div>
          <div class="heat-times" aria-hidden="true"></div></div>
        <p class="hint heat-chart-note"></p></div>`;

// Grams of water in a cubic metre of air (Magnus formula, the same as in drying.py).
const waterInAir = (temperature, humidity) => 216.7 * 6.112 * Math.exp(17.62 * temperature / (243.12 + temperature)) * humidity / 100 / (273.15 + temperature);

// What a kWh costs from each source of the heat.
function priceText({ settings, prices }, main = true) {
  return [main && known(prices.heat_vt) && settings.source === "gas" ? "plynový kotel " + money(prices.heat_vt) : "",
    main && takesPower(settings.source) && known(prices.heat_vt) ? (settings.source === "pump" ? "čerpadlo" : "elektrokotel") + ` ${money(prices.heat_vt)} ve VT a ${money(prices.heat_nt)} v NT` : "",
    settings.coil && known(prices.nt) ? `elektrická spirála ${money(prices.vt)} ve VT, ${money(prices.nt)} v NT a zdarma ze slunce` : ""].filter(Boolean).join(" · ");
}

// Round values from below the lowest to above the highest, for the lines across a chart.
function chartTicks(low, high) {
  const rough = (high - low || Math.max(Math.abs(high) * .1, 1)) / 4, size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].find((factor) => factor * size >= rough) * size;
  const first = Math.floor(low / step), last = Math.max(Math.ceil(high / step), first + 1);
  return Array.from({ length:last - first + 1 }, (_item, index) => Number(((first + index) * step).toPrecision(12)));
}

// Whole hours in the time shown, or midnights when it is several days.
function chartTimes(start, end, hours) {
  const step = hours <= 6 ? 1 : hours <= 24 ? 4 : 24, found = [], at = new Date(start);
  at.setMinutes(0, 0, 0);
  for (at.setHours(at.getHours() + 1); at < end; at.setHours(at.getHours() + 1)) {
    if (at.getHours() % step === 0) found.push({ at:at.getTime(), text:step === 24 ? at.toLocaleDateString("cs-CZ", { weekday:"short", day:"numeric", month:"numeric" })
      : at.toLocaleTimeString("cs-CZ", { hour:"numeric", minute:"2-digit" }) });
  }
  return found;
}

// Readings of which the chosen one is drawn as a line.
class ChartPart extends HeatingPart {
  addRanges() {
    this.find(".heat-ranges").append(...RANGES.map(([hours, label]) => {
      const button = make("button", { type:"button", className:"action", textContent:label });
      button.dataset.hours = hours;
      button.addEventListener("click", () => { this.hours = hours; this.chart(); });
      return button;
    }));
  }

  fillReadings(items) {
    const key = JSON.stringify([this.field, items]);
    if (key === this.drawn) return;
    this.drawn = key;
    const focused = this.getRootNode().activeElement?.dataset?.reading;
    this.find(".heat-readings").replaceChildren(...items.map((item) => {
      const button = make("button", { type:"button", className:item.long ? "long" : "", disabled:item.fixed, title:`${item.name}: ${item.value}` },
        item.icon ? icon(item.icon) : make("span", { textContent:item.name }), make("b", { textContent:item.value }));
      if (item.icon) button.setAttribute("aria-label", `${item.name}: ${item.value}`);
      button.dataset.reading = item.key;
      button.setAttribute("aria-pressed", String(item.key === this.field));
      button.addEventListener("click", () => { this.field = item.key; this.live(); this.chart(); });
      return button;
    }));
    if (focused) this.find(`[data-reading="${focused}"]`)?.focus();
  }

  async past(entity, start, end, attributes = false) {
    const found = await this.hass.callWS({ type:"history/history_during_period", start_time:new Date(start).toISOString(),
      end_time:new Date(end).toISOString(), entity_ids:[entity], minimal_response:!attributes, no_attributes:!attributes });
    // With attributes the time of the last update counts, the state itself may be hours old.
    return (found[entity] ?? []).map((row) => ({ ...row, at:Math.max(start, (attributes ? row.lu : row.lc ?? row.lu) * 1000) }));
  }

  // One measurement over time; a thermostat or the weather tells it among its attributes.
  async measured(entity, name, start, end) {
    const [domain] = entity.split("."), own = this.hass.states[entity]?.attributes ?? {};
    const key = domain === "weather" ? name : domain === "climate" ? "current_" + name : "";
    const fahrenheit = name === "temperature" && (domain === "weather" ? own.temperature_unit : own.unit_of_measurement) === "°F";
    const rows = await this.past(entity, start, end, Boolean(key));
    return rows.map((row) => {
      const value = key ? Number(row.a?.[key] ?? NaN) : row.s === "" ? NaN : Number(row.s);
      return { at:row.at, name, value:fahrenheit ? (value - 32) / 1.8 : value };
    });
  }

  // Water in the air over time, counted from a thermometer and a hygrometer; nothing without both.
  async water(sensors, start, end) {
    if (!sensors) return [];
    const lists = await Promise.all([this.measured(sensors[0], "temperature", start, end), this.measured(sensors[1], "humidity", start, end)]);
    const last = {}, rows = [];
    for (const row of lists.flat().sort((a, b) => a.at - b.at)) {
      last[row.name] = row.value;
      if (!known(last.temperature) || !known(last.humidity)) continue;
      const value = Math.round(waterInAir(last.temperature, last.humidity) * 10) / 10;
      // Of readings from one moment the last one counts.
      if (rows.at(-1)?.at === row.at) rows.pop();
      if (rows.at(-1)?.value !== value) rows.push({ at:row.at, value });
    }
    return rows;
  }

  // read takes the value out of a row with attributes; without it the state is the value.
  // second: a share in percent drawn over the same time, with its own marks on the right.
  // water: [[thermometer, hygrometer] inside, the same outside or null]: two lines of water in the air on one scale.
  async plot({ title, entity, read, text, boolean = false, second, water }) {
    const line = this.find("polyline"), note = this.find(".heat-chart-note");
    const asked = this.asked = {};
    this.find(".heat-chart-title").textContent = title;
    for (const button of this.find(".heat-ranges").children) button.setAttribute("aria-pressed", String(Number(button.dataset.hours) === this.hours));
    const grid = this.find(".heat-plot path"), scale = this.find(".heat-ticks"), times = this.find(".heat-times");
    const over = this.find("polyline.second"), share = this.find(".heat-ticks.second");
    line.removeAttribute("points");
    over.removeAttribute("points");
    share.replaceChildren();
    share.hidden = true;
    grid.removeAttribute("d");
    scale.replaceChildren();
    times.replaceChildren();
    if (!entity) {
      note.textContent = "Pro tento údaj není entita.";
      return;
    }
    note.textContent = "Načítám…";
    const end = Date.now(), start = end - this.hours * 3600000;
    const plain = (row) => row.s === "on" ? 1 : row.s === "off" ? 0 : row.s === "" ? NaN : Number(row.s);
    try {
      const [found, other] = await Promise.all(water ? water.map((sensors) => this.water(sensors, start, end))
        : [this.past(entity, start, end, Boolean(read)), second ? this.past(second, start, end) : []]);
      if (this.asked !== asked) return;
      const rows = water ? found : found.map((row) => ({ at:row.at, value:(read ?? plain)(row) })).filter((row) => known(row.value));
      if (!rows.length) {
        note.textContent = "Historie za tuto dobu chybí.";
        return;
      }
      const values = (water ? rows.concat(other) : rows).map((row) => row.value);
      const low = values.reduce((a, b) => Math.min(a, b)), high = values.reduce((a, b) => Math.max(a, b));
      const x = (at) => ((at - start) / (end - start) * 600).toFixed(1);
      const ticks = boolean ? [0, 1] : chartTicks(low, high), bottom = ticks[0], top = ticks.at(-1);
      const y = (value) => (140 - (value - bottom) / (top - bottom) * 130).toFixed(1);
      const hours = chartTimes(start, end, this.hours);
      grid.setAttribute("d", ticks.map((value) => `M0 ${y(value)}H600`).concat(hours.map(({ at }) => `M${x(at)} 10V140`)).join(""));
      // Two marks that read the same after rounding would only confuse.
      const words = ticks.map((value) => boolean ? value ? "zapnuto" : "vypnuto" : text(value));
      scale.append(...ticks.map((value, index) => {
        const mark = make("span", { textContent:words[index] === words[index - 1] ? "" : words[index] });
        mark.style.top = y(value) + "px";
        return mark;
      }));
      times.append(...hours.filter(({ at }) => x(at) > 18 && x(at) < 582).map(({ at, text:textContent }) => {
        const mark = make("span", { textContent });
        mark.style.left = x(at) / 6 + "%";
        return mark;
      }));
      // A value holds until the next one, so the line goes in steps.
      const steps = (list, height) => list.map((row, index) => (index ? `${x(row.at)},${height(list[index - 1].value)} ` : "") + `${x(row.at)},${height(row.value)}`)
        .concat(`600,${height(list.at(-1).value)}`).join(" ");
      line.setAttribute("points", steps(rows, y));
      note.textContent = boolean ? "" : `Nejméně ${text(low)}, nejvíc ${text(high)}.`;
      if (water) {
        if (!other.length) return;
        over.setAttribute("points", steps(other, y));
        const span = (list) => `${number(list.reduce((least, row) => Math.min(least, row.value), Infinity))} až ${number(list.reduce((most, row) => Math.max(most, row.value), -Infinity))}`;
        note.textContent = `Gramy vody v m³: oranžově doma ${span(rows)}, modře venku ${span(other)}.`;
        return;
      }
      const shares = other.map((row) => ({ at:row.at, value:plain(row) })).filter((row) => known(row.value));
      if (!shares.length) return;
      const percent = (value) => (140 - Math.max(0, Math.min(100, value)) * 1.3).toFixed(1);
      over.setAttribute("points", steps(shares, percent));
      share.hidden = false;
      share.append(...[0, 50, 100].map((value) => {
        const mark = make("span", { textContent:value + " %" });
        mark.style.top = percent(value) + "px";
        return mark;
      }));
      note.textContent = `Oranžově teplota ${text(low)} až ${text(high)}, modře výkon hořáku nejvíc ${number(shares.reduce((top, row) => Math.max(top, row.value), 0), 0)} %.`;
    } catch {
      if (this.asked === asked) note.textContent = "Historii se nepodařilo načíst.";
    }
  }
}

class SmartEnergyHeatingDetail extends ChartPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.field = "supply";
    this.hours = 24;
    this.innerHTML = `<style>
        smart-energy-heating-detail { display:block; }
        .heat-readings { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,104px),1fr)); gap:5px; margin-top:8px; }
        .heat-readings button { display:flex; align-items:center; gap:7px; min-height:36px; padding:4px 8px; border-radius:12px; border:1px solid #6d94b544; background:linear-gradient(150deg,#22405a,#0e1f2f 70%);
          color:#eaf5ff; text-align:start; cursor:pointer; overflow-wrap:anywhere; }
        .heat-readings button[aria-pressed=true] { border-color:#94dbff; }
        .heat-readings button:disabled { cursor:default; opacity:1; }
        .heat-readings ha-icon, .heat-terms ha-icon { --mdc-icon-size:18px; flex:none; color:#94c9ee; } .heat-readings span { font-size:11px; color:#b8cbdc; } .heat-readings b { font-size:13px; min-width:0; }
        .heat-readings .long { grid-column:1/-1; } .heat-readings .long b { font-size:13px; font-weight:500; }
        .heat-warning { margin:10px 0 0; color:#ffc45e; font-weight:650; }
        .heat-box { margin-top:12px; padding:10px 12px; border-radius:14px; border:1px solid #456581; background:#0b1b2b80; }
        .heat-box h3 { margin:0 0 6px; } .heat-box .buttons { margin:0 0 6px; }
        .heat-plot { display:grid; grid-template-columns:auto minmax(0,1fr); column-gap:8px; margin-top:8px; font-size:11px; color:#b8cbdc; font-variant-numeric:tabular-nums; }
        .heat-ticks { display:grid; height:0; } .heat-ticks span { grid-area:1/1; position:relative; justify-self:end; translate:0 -50%; white-space:nowrap; }
        .heat-times { grid-column:2; position:relative; height:16px; } .heat-times span { position:absolute; translate:-50% 0; white-space:nowrap; }
        .heat-plot path { fill:none; stroke:#45658170; stroke-width:1; vector-effect:non-scaling-stroke; }
        .heat-chart { display:block; width:100%; height:150px; } .heat-chart polyline { fill:none; stroke:#ff9d55; stroke-width:2; vector-effect:non-scaling-stroke; }
        .heat-chart polyline.second { stroke:#62c6ff; stroke-width:1.5; }
        .heat-ticks.second { grid-column:3; grid-row:1; } .heat-ticks.second span { justify-self:start; }
        .heat-ticks[hidden] { display:none; }
        .heat-scroll { overflow-x:auto; } .heat-scroll table { font-size:13px; font-variant-numeric:tabular-nums; }
        .heat-scroll :is(th,td) { padding:4px 12px 4px 0; white-space:nowrap; text-align:start; }
        .heat-log { margin:0; padding:0; list-style:none; max-height:220px; overflow:auto; font-size:13px; } .heat-log li { padding:4px 0; }
        .heat-log time { color:#b8cbdc; margin-inline-end:8px; }
        .heat-scale { position:relative; height:12px; margin:26px 6px 22px; border-radius:6px; background:linear-gradient(90deg,#3d7fb5,#e8b04b 55%,#e2573b); }
        .heat-scale i { position:absolute; top:-5px; width:3px; height:22px; margin-inline-start:-1px; border-radius:2px; background:#fff; transition:inset-inline-start .4s; }
        .heat-scale i::before { content:attr(data-text); position:absolute; bottom:23px; inset-inline-start:50%; transform:translateX(-50%); font:600 11px Roboto,system-ui,sans-serif; white-space:nowrap; }
        .heat-scale i.curve { background:#9fe3ff; } .heat-scale i.curve::before { bottom:auto; top:23px; color:#9fe3ff; }
        .heat-box dl.heat-terms { display:flex; flex-wrap:wrap; gap:5px; margin:0; }
        .heat-box dl.heat-terms > div { display:flex; align-items:center; gap:6px; min-height:30px; padding:2px 9px; }
        .heat-terms dt { display:flex; } .heat-terms dd { margin:0; font-size:13px; font-weight:650; font-variant-numeric:tabular-nums; }
        .heat-boiler summary { cursor:pointer; font-weight:650; }
        .heat-boiler-rows { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr)); gap:6px 14px; margin-top:8px; }
        .heat-boiler-rows label { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:36px; font-size:13px; }
        .heat-boiler-rows input[type=number] { width:84px; }
        .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
        .heat-due { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:4px 0; font-size:13px; }
      </style>
      <div class="heat-warnings"></div>
      <div class="heat-box heat-regulation" hidden><h3>Regulace</h3><p class="heat-regulation-text"></p><div class="heat-scale" role="img"></div>
        <dl class="heat-terms"></dl><div class="heat-advice"></div></div>
      <div class="heat-readings"></div>
      <details class="heat-box heat-boiler" hidden><summary>Ovládání kotle</summary><div class="heat-boiler-rows"></div>
        <p class="hint">Mění nastavení přímo v kotli. Co si nejsi jistý, neměň.</p></details>
      ${chartBox}
      <div class="heat-box heat-prices"><h3>Kolik stojí kWh tepla</h3><p class="hint"></p></div>
      <div class="heat-box"><h3>Po měsících</h3><div class="heat-scroll"></div></div>
      <div class="heat-box heat-care"><h3>Údržba</h3><div></div></div>
      <div class="heat-box"><h3>Události</h3><ul class="heat-log"></ul></div>
      <p class="message heat-message" role="status"></p>`;
    this.addRanges();
    this.find(".heat-boiler-rows").addEventListener("change", ({ target:input }) => this.setBoiler(input));
  }

  // The settings of the boiler with their own limits, as its entities tell them.
  boilerRows() {
    const { entities = {} } = this.data ?? {};
    const found = BOILER_CONTROLS.map((field) => [field, this.hass.states[entities[field]]])
      .filter(([, state]) => state && /^(number|switch)\./.test(state.entity_id) && !["unavailable", "unknown"].includes(state.state));
    this.find(".heat-boiler").hidden = !found.length;
    const rows = this.find(".heat-boiler-rows"), key = JSON.stringify(found.map(([field, state]) => [field, state.state, state.attributes.min, state.attributes.max]));
    if (key === this.boilerDrawn || rows.contains(this.getRootNode().activeElement)) return;
    this.boilerDrawn = key;
    rows.replaceChildren(...found.map(([field, state]) => {
      const { min, max, step, unit_of_measurement:unit } = state.attributes;
      const input = state.entity_id.startsWith("switch.") ? make("input", { type:"checkbox", checked:state.state === "on" })
        : make("input", { type:"number", min, max, step, value:state.state });
      input.dataset.boiler = field;
      return make("label", {}, make("span", { textContent:LABELS[field] + (unit ? ` (${unit})` : "") }), input);
    }));
  }

  async setBoiler(input) {
    const field = input.dataset.boiler, entity = this.data.entities[field];
    this.boilerDrawn = null;
    const [domain, service, data] = input.type === "checkbox" ? ["switch", input.checked ? "turn_on" : "turn_off", {}]
      : ["number", "set_value", { value:Number(input.value) }];
    // A value outside the limits of the boiler is not sent.
    if (input.type === "number" && (input.value === "" || !input.checkValidity())) return this.report("Kotel tuhle hodnotu nepřijme.", true);
    input.blur();
    try {
      await this.hass.callService(domain, service, { entity_id:entity, ...data });
      this.report("");
    } catch (err) { this.report(err.message || "Kotel povel nepřijal.", true); }
  }

  // Called with every change of states; only an open detail draws.
  update(hass, data) {
    this.hass = hass;
    this.data = data;
    if (this.state && this.closest("dialog")?.open) this.live();
  }

  live() {
    const data = { ...this.data, ...(this.data?.control?.enabled && known(this.data.control.room) ? { room:this.data.control.room } : {}) };
    this.regulation(data.control);
    this.boilerRows();
    this.find(".heat-warnings").replaceChildren(...(data.warnings ?? []).map((text) => make("p", { className:"heat-warning", textContent:"⚠ " + text })));
    const fields = Object.keys(LABELS).filter((key) => data[key] !== undefined && typeof data[key] !== "object" && !(key === "target" && data[key] === 0)
      && !(key === "water_target" && data[key] === 0));
    this.fillReadings(fields.map((field) => ({ key:field, name:labelOf(field, data.source), value:shown(field, data[field]), icon:READING_ICONS[field], long:field === "last_error", fixed:typeof data[field] === "string" })));
  }

  show() {
    this.live();
    this.advise();
    const { settings, months, messages } = this.state;
    const gas = settings.source === "gas";
    this.find(".heat-prices p").textContent = priceText(this.state) || (!gas && !takesPower(settings.source) ? "Cenu tepla z tohoto zdroje HEM nepočítá." : "Doplň ceník v Nastavení → Ceny.");
    const cell = (value, unit, digits = 0) => known(value) ? number(value, digits) + " " + unit : "—";
    const table = make("table", {}, make("thead", {}, make("tr", {}, ...["Měsíc", gas ? "Plyn" : "Elektřina", "Do topení", "Do vody", "Cena bez stálých plateb"]
      .map((textContent) => make("th", { textContent })))), make("tbody", {}, ...months.map((row) => make("tr", {}, ...[
      new Date(row.month + "-15").toLocaleDateString("cs-CZ", { month:"long", year:"numeric" }),
      gas ? cell(row.gas, this.data?.gas_unit ?? "m³", 1) : cell(row.kwh, "kWh"), cell(row.heat, "kWh"), cell(row.water, "kWh"),
      known(row.kc) ? "≈ " + money(row.kc) : "—"].map((textContent) => make("td", { textContent }))))));
    this.find(".heat-scroll").replaceChildren(months.length ? table : make("p", { className:"hint", textContent:"HEM začne počítat od zapnutí topení." }));
    const plan = this.state.service_plan;
    this.find(".heat-care").hidden = !settings.tasks.length && !plan;
    this.find(".heat-care > div").replaceChildren(...plan ? [make("div", { className:"heat-due" }, make("span", { textContent:"Servis podle kotle · "
      + (plan.due ? czechDate(plan.due) : "po " + number(plan.hours, 0) + " h provozu") }))] : [], ...settings.tasks.map((task) => {
      const done = make("button", { type:"button", className:"action", textContent:"Hotovo" });
      done.addEventListener("click", async () => {
        done.disabled = true;
        try {
          this.take(await this.call("smart_energy/heating/task_done", { label:task.label, due:task.due }));
        } catch (err) {
          done.disabled = false;
          this.report(err.message || "Uložení se nepovedlo.", true);
        }
      });
      return make("div", { className:"heat-due" }, make("span", { textContent:task.label + " · " + czechDate(task.due) }), done);
    }));
    this.find(".heat-log").replaceChildren(...(messages.length ? messages.map((item) => make("li", {},
      make("time", { textContent:new Date(item.time).toLocaleString("cs-CZ", { day:"numeric", month:"numeric", hour:"2-digit", minute:"2-digit" }) }),
      item.text)) : [make("li", { textContent:"Zatím žádné." })]));
    this.chart();
  }

  // Where the water is on the way from cold to the limit, and what the request is made of.
  regulation(control) {
    this.find(".heat-regulation").hidden = !control?.enabled;
    if (!control?.enabled) return;
    const key = JSON.stringify([control, this.data.supply]);
    if (key === this.regulated) return;
    this.regulated = key;
    this.find(".heat-regulation-text").textContent = control.text + (control.lead ? ` Rozhoduje ${control.lead}.` : "");
    const place = (value) => Math.max(0, Math.min(100, (value - 20) / (control.max_flow - 20) * 100)) + "%";
    const marks = [["curve", "křivka", control.curve], ["", "voda", this.data.supply]].filter(([, , value]) => known(value));
    this.find(".heat-scale").hidden = !known(control.curve);
    this.find(".heat-scale").setAttribute("aria-label", marks.map(([, name, value]) => `${name} ${number(value)} °C`).join(", "));
    this.find(".heat-scale").replaceChildren(...marks.map(([className, name, value]) => {
      const mark = make("i", { className });
      mark.dataset.text = `${name} ${number(value, 0)} °C`;
      mark.style.insetInlineStart = place(value);
      return mark;
    }));
    const signed = (value) => Math.abs(value) < .05 ? "0 °C" : (value > 0 ? "+" : "") + number(value) + " °C";
    const { weather, sky } = control;
    const why = Math.abs(weather?.trend) >= .1 ? ` (předpověď ${signed(weather.trend)})` : "";
    const rows = [["Počasí: " + SKIES[sky?.kind], sky?.add, signed], ["Koeficient předpovědi", weather?.factor, (value) => "× " + number(value, 2) + why], ["Podle počasí", control.curve, (value) => number(value) + " °C"], ["Doma proti cíli", control.p, signed], ["Naučená oprava", control.i, signed],
      ["Tlumení", control.d, signed], ["Potřebná voda", control.request, (value) => number(value) + " °C"], ["Povel kotli", control.setpoint, (value) => value ? number(value) + " °C" : "netopit"], ["PWM výstup", control.demand, (value) => `${value} % · ${control.pwm ? "zapnuto" : "vypnuto"}`],
      ["Podíl zátopu", control.duty, (value) => value + " %"]].filter(([, value]) => known(value));
    const icons = { "Koeficient předpovědi":"mdi:weather-partly-cloudy", "Podle počasí":"mdi:chart-bell-curve-cumulative", "Doma proti cíli":"mdi:home-thermometer-outline",
      "Naučená oprava":"mdi:school-outline", "Tlumení":"mdi:wave", "Potřebná voda":"mdi:water-thermometer", "Povel kotli":"mdi:send", "PWM výstup":"mdi:square-wave", "Podíl zátopu":"mdi:fire" };
    this.find(".heat-terms").replaceChildren(...rows.map(([name, value, text]) => {
      const note = name === "Koeficient předpovědi" ? "× " + number(value, 2) : text(value);
      return make("div", { title:`${name}: ${text(value)}` }, make("dt", {}, icon(icons[name] ?? "mdi:weather-cloudy"), make("span", { className:"sr-only", textContent:name })),
        make("dd", { textContent:note }));
    }));
  }

  advise() {
    const { advice, settings:{ control } } = this.state;
    const box = this.find(".heat-advice");
    const evenings = Object.entries(advice?.days ?? {});
    const text = !control.enabled ? "" : advice.suggested === null ? `Doporučení křivky: zatím ${evenings.length} z ${advice.needed} klidných večerů.`
      : advice.suggested === control.design ? `Křivka sedí (${number(control.design)} °C při −12 °C venku).`
        : `Křivka by měla být ${advice.suggested > control.design ? "teplejší" : "chladnější"}: ${number(advice.suggested)} °C místo ${number(control.design)} °C při −12 °C venku.`;
    box.replaceChildren(make("p", { className:"hint", textContent:text, title:evenings.map(([day, value]) => `${czechDate(day)}: ${number(value)} °C`).join("\n") }));
    if (!control.enabled || advice.suggested === null || advice.suggested === control.design) return;
    const use = make("button", { type:"button", className:"action", textContent:"Použít" });
    use.addEventListener("click", () => this.save((settings) => { settings.control.design = advice.suggested; }));
    box.append(use);
  }

  chart() {
    const data = this.data ?? {}, boolean = typeof data[this.field] === "boolean";
    const { supply, modulation } = data.entities ?? {};
    // How hard the burner works and how warm the water for the radiators is belong in one picture. The recharging of
    // the tank is a flat line most days, so it shows this one too.
    if (supply && modulation && ["supply", "modulation", "water_recharging"].includes(this.field)) {
      return this.plot({ title:"Výkon hořáku a teplota ÚT", entity:supply, second:modulation, text:(value) => shown("supply", value) });
    }
    // What HEM counts itself is kept by its own thermostat, the outside temperature may come from the weather.
    const entity = data.entities?.[this.field]
      ?? { room:"climate.smart_energy_heating", outdoor:this.state?.settings.control.outside || this.state?.settings.control.weather || undefined }[this.field];
    return this.plot({ title:labelOf(this.field, data.source), ...historyOf(entity), text:(value) => shown(this.field, value), boolean });
  }
}

// A thermostat or the weather keeps its temperature among the attributes.
const historyOf = (entity) => {
  const name = entity?.startsWith("climate.") ? "current_temperature" : entity?.startsWith("weather.") ? "temperature" : "";
  return { entity, read:name ? (row) => Number(row.a?.[name] ?? NaN) : undefined };
};

// The graph of any value on a card; a click on the value opens it, another one closes it.
class SmartEnergyHistory extends ChartPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.hours = 24;
    this.innerHTML = `<style>smart-energy-history { display:block; } smart-energy-history[hidden] { display:none; }</style>${chartBox}`;
    this.addRanges();
  }

  // targets: [[element, entity, title]]; only what has numbers or on and off can be drawn.
  watch(hass, targets) {
    this.hass = hass;
    for (const [element, entity, title] of targets) {
      if (!element) continue;
      const state = hass?.states[entity]?.state;
      const usable = Boolean(historyOf(entity).read && state !== undefined || state === "on" || state === "off" || state && known(Number(state)));
      element.graph = { entity, title };
      element.toggleAttribute("data-history", usable);
      if (!usable) {
        element.removeAttribute("tabindex");
        element.removeAttribute("role");
        continue;
      }
      element.tabIndex = 0;
      element.setAttribute("role", "button");
      element.title = `${title}: ukázat graf`;
      if (element.graphBound) continue;
      element.graphBound = true;
      element.addEventListener("click", () => this.pick(element));
      element.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        this.pick(element);
      });
    }
  }

  pick(element) {
    if (!element.hasAttribute("data-history")) return;
    const same = !this.hidden && this.graph?.entity === element.graph.entity;
    this.hidden = same;
    this.graph = element.graph;
    if (same) return;
    this.chart();
    this.scrollIntoView({ block:"nearest" });
  }

  chart() {
    const { entity, title, read, water } = this.graph;
    if (water) return this.plot({ title, entity, water, text:(value) => number(value) + " g" });
    const state = this.hass.states[entity], source = read ? { entity, read } : historyOf(entity);
    const boolean = state?.state === "on" || state?.state === "off";
    const unit = source.read ? "°C" : state?.attributes.unit_of_measurement ?? "";
    return this.plot({ title, ...source, boolean, text:(value) => number(value) + (unit ? " " + unit : "") });
  }
}

const HEATS = { on:"hřeje", off:"nehřeje" };

// The electric boiler told like the heating: its readings with a chart, the last heatings, the months and the prices.
class SmartEnergyHeatingBoiler extends ChartPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.field = "water";
    this.hours = 24;
    this.innerHTML = `<style>smart-energy-heating-boiler { display:block; }
        /* The figures of the boiler have names, not symbols: the name stands above its value, as in the other windows. */
        smart-energy-heating-boiler .heat-readings { grid-template-columns:repeat(auto-fill,minmax(min(100%,140px),1fr)); }
        smart-energy-heating-boiler .heat-readings button { flex-direction:column; align-items:flex-start; justify-content:center; gap:2px; }</style>
      <div class="heat-readings"></div>
      ${chartBox}
      <div class="heat-box"><h3>Poslední ohřevy</h3><ul class="heat-log"></ul></div>
      <div class="heat-box"><h3>Po měsících</h3><div class="table-wrap history-boiler"></div></div>
      <div class="heat-box heat-prices"><h3>Kolik stojí kWh tepla</h3><p class="hint"></p></div>
      <p class="message heat-message" role="status"></p>`;
    this.addRanges();
  }

  // facts: what the panel knows of the boiler, already in words.
  update(hass, data, facts) {
    this.hass = hass;
    this.data = data;
    this.facts = facts;
    if (this.state && this.closest("dialog")?.open) this.live();
  }

  // Every reading: its name, its words and where its history is.
  readings() {
    const { entity, power, words } = this.facts, thermostat = this.hass.states[entity], own = entity?.startsWith("climate.");
    const { current_temperature:water, temperature:aim, hvac_action:action } = thermostat?.attributes ?? {};
    const main = this.data?.water === "tank" ? this.data : {};
    const degrees = (value) => known(value) ? number(value) + " °C" : "—", watts = (value) => number(value, 0) + " W";
    const heats = own ? action === undefined ? null : action === "heating" : thermostat && thermostat.state === "on";
    const attribute = (name) => (row) => Number(row.a?.[name] ?? NaN);
    return {
      ...own ? { water:{ name:"Teplota vody", value:degrees(water), entity, read:attribute("current_temperature"), text:degrees },
        aim:{ name:"Termostat drží", value:degrees(aim), entity, read:attribute("temperature"), text:degrees } } : {},
      ...known(main.water_temperature) ? { boiler:{ name:"Teplota podle kotle", value:degrees(main.water_temperature), entity:main.entities?.water_temperature, text:degrees } } : {},
      ...power ? { power:{ name:"Příkon", value:known(this.facts.watts) ? watts(this.facts.watts) : "—", entity:power, text:watts } } : {},
      ...heats === null || !thermostat ? {} : { heats:{ name:"Spirála", value:HEATS[heats ? "on" : "off"], entity, boolean:true,
        read:(row) => own ? row.a?.hvac_action === undefined ? NaN : Number(row.a.hvac_action === "heating") : row.s === "on" ? 1 : row.s === "off" ? 0 : NaN } },
      ...Object.fromEntries(words.map(([name, value]) => [name, { name, value }])),
    };
  }

  live() {
    const readings = this.readings();
    if (!readings[this.field]?.entity) this.field = Object.keys(readings).find((key) => readings[key].entity);
    this.fillReadings(Object.entries(readings).map(([key, item]) => ({ key, name:item.name, value:item.value, fixed:!item.entity })));
  }

  show() {
    this.live();
    this.find(".heat-prices p").textContent = priceText(this.state, this.data?.water === "tank") || "Doplň ceník v Nastavení → Ceny.";
    this.chart();
    this.heatings();
  }

  chart() {
    const reading = this.readings()[this.field];
    return this.plot({ title:reading?.name ?? "Průběh", ...reading });
  }

  // The last three days from the history of the thermostat.
  async heatings() {
    const { heats } = this.readings(), list = this.find(".heat-log");
    const say = (text) => list.replaceChildren(make("li", { textContent:text }));
    if (!heats) return say("Termostat neposílá, kdy ohřívá.");
    const now = Date.now();
    try {
      const rows = await this.past(heats.entity, now - 72 * 3600000, now, true);
      const runs = [];
      let run = null;
      for (const row of rows) {
        const on = heats.read(row), water = row.a?.current_temperature;
        if (on === 1) {
          run ??= { from:row.at, start:water };
          run.end = water ?? run.end;
        } else if (run) {
          runs.push({ ...run, to:row.at, end:water ?? run.end });
          run = null;
        }
      }
      if (run) runs.push(run);
      const long = runs.filter((item) => !item.to || item.to - item.from >= 60000).slice(-10).reverse();
      if (!long.length) return say("Za poslední 3 dny žádný.");
      list.replaceChildren(...long.map(({ from, to, start, end }) => {
        const minutes = Math.round(((to ?? now) - from) / 60000);
        return make("li", {}, make("time", { textContent:new Date(from).toLocaleString("cs-CZ", { day:"numeric", month:"numeric", hour:"2-digit", minute:"2-digit" }) }),
          [(minutes >= 60 ? Math.floor(minutes / 60) + " h " : "") + minutes % 60 + " min", known(start) && known(end) && `${number(start)} → ${number(end)} °C`, !to && "právě hřeje"].filter(Boolean).join(" · "));
      }));
    } catch {
      say("Historii se nepodařilo načíst.");
    }
  }
}

// Opened by a click on the boiler: the temperature now, the remembered ones and the program of the week.
class SmartEnergyHeatingProgram extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.innerHTML = `<style>
        smart-energy-heating-program { display:block; } .heat-plan summary { cursor:pointer; font-weight:650; } .heat-inner { margin-top:14px; } .heat-inner h3 { margin:0 0 8px; } .heat-inner label.heat-check { margin-top:10px; }
        .heat-aim { display:flex; align-items:center; justify-content:center; gap:18px; margin:14px 0 4px; }
        .heat-aim b { min-width:112px; text-align:center; font-size:34px; font-variant-numeric:tabular-nums; }
        .heat-aim button { width:46px; height:46px; border-radius:50%; font-size:22px; }
        .heat-aim-note { margin:0 0 12px; text-align:center; color:#b8cbdc; font-size:13px; }
        .heat-modes { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:6px; } .heat-modes button { padding-inline:4px; }
        .heat-modes button.window[aria-pressed=true] { background:#8a5310; border-color:#ffc45e; font-weight:700; }
        .heat-modes .count { display:inline-block; min-width:18px; margin-left:6px; padding:0 4px; border-radius:9px; background:#ffc45e; color:#1b1200;
          font-size:12px; font-weight:800; line-height:18px; text-align:center; vertical-align:1px; }
        .heat-week label.heat-check, label.heat-check { display:flex; flex-direction:row; align-items:center; justify-content:flex-start; gap:8px; }
        label.heat-check input { width:auto; margin:0; }
        .heat-vacation summary { cursor:pointer; font-weight:650; } .heat-vacation summary small { margin-inline-start:8px; font-weight:400; color:#b8cbdc; }
        .heat-part { margin-top:12px; padding:10px 12px; border-radius:14px; border:1px solid #456581; background:#0b1b2b80; } .heat-part h3 { margin:0 0 8px; }
        .heat-degrees { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr)); gap:8px; } .heat-degrees label { display:grid; gap:4px; font-size:12px; color:#b8cbdc; }
        .heat-degrees input { width:100%; box-sizing:border-box; min-width:0; }
        ${weekStyles}
        ${planStyles}
        .heat-plan .plan, .heat-plan .plan-scale { padding-inline:14px; } .heat-degrees { align-items:end; } .heat-degrees label[hidden] { display:none; }
      </style>
      <div class="heat-part heat-off" hidden><h3>Termostat</h3>
        <p class="hint">Regulace topení je vypnutá, proto tu chybí nastavení teploty. Po zapnutí HEM řídí kotel podle teploty doma a počasí.</p>
        <div class="buttons"><button type="button" class="action heat-enable">Zapnout řízení topení</button></div>
        <p class="hint"><a href="/smart-energy/nastaveni/topeni">Nastavení regulace</a></p></div>
      <div class="heat-on">
        <div class="heat-aim"></div><p class="heat-aim-note"></p>
        <div class="heat-modes" role="group" aria-label="Režim topení"></div>
        <details class="heat-part heat-plan"><summary>Stupně a časový program</summary>
        <div class="heat-inner"><h3>Stupně</h3><div class="heat-degrees">${[["away_offset", "PRYČ (posun dolů)", -10, 0, .1],
          ["window_target", "OKNO", 5, 25, .5]].map(([key, name, min, max, step]) =>
          `<label>${name} (°C)<input type="number" min="${min}" max="${max}" step="${step}" data-preset="${key}"></label>`).join("")}</div></div>
        <div class="heat-inner"><h3>Časový program</h3>
          <div class="heat-plans"></div>
          <p class="hint heat-week-note"></p>
        <label class="heat-check"><input type="checkbox" data-preset="preheat"> Předstih: teplota je hotová v nastavený čas</label>
        <p class="hint heat-pace"></p></div>
        <details class="heat-inner heat-vacation"><summary>Dovolená <small></small></summary>
          <div class="heat-degrees"><label>Od<input type="date" data-vacation="from"></label><label>Do<input type="date" data-vacation="to"></label>
          <label>Teplota (°C)<input type="number" min="5" max="28" step="0.1" value="16" data-vacation="target"></label></div>
          <div class="buttons"><button type="button" class="action heat-vacation-off">Zrušit dovolenou</button></div></details></details>
      </div><p class="message heat-message" role="status"></p>`;
    this.own((input) => this.changed(input));
    this.find(".heat-enable").addEventListener("click", () => this.save(({ control }) => { control.enabled = true; }));
    this.find(".heat-vacation-off").addEventListener("click", () => {
      this.all("[data-vacation=from], [data-vacation=to]").forEach((input) => { input.value = ""; });
      this.save(({ control }) => { control.vacation = { from:"", to:"", target:control.vacation?.target ?? 16 }; });
    });
  }

  changed(input) {
    if (!this.state) return;
    const { preset, vacation } = input.dataset;
    if (vacation) {
      const [from, to, target] = ["from", "to", "target"].map((key) => this.find(`[data-vacation=${key}]`).value);
      // Saved once both days are chosen.
      if (from && to && target !== "") return this.save(({ control }) => { control.vacation = { from, to:to < from ? from : to, target:Number(target) }; });
      return;
    }
    if (input.type !== "checkbox" && input.value === "") return this.show();
    if (preset === "preheat") return this.save(({ control }) => { control.preheat = input.checked; });
    // Away is only ever a step down.
    if (preset) return this.save(({ control }) => { control[preset] = preset === "away_offset" ? -Math.abs(Number(input.value)) : Number(input.value); });
  }

  update(hass, data) {
    this.hass = hass;
    this.data = data;
    if (this.closest("dialog")?.open) this.live();
  }

  live() {
    const control = this.data?.control;
    this.find(".heat-off").hidden = control?.enabled === true;
    this.find(".heat-on").hidden = !control?.enabled;
    if (!control?.enabled) return;
    this.livePlans();
    const key = JSON.stringify([control.on, control.target, control.room, control.presets, control.program, control.text, control.window, control.windows, control.motion, control.ahead, control.pace]);
    const pace = control.pace;
    this.find(".heat-pace").textContent = pace ? `Dům se ohřeje asi o ${number(pace.up)} °C a vychladne o ${number(pace.down)} °C za hodinu. HEM si to měří sám.` : "";
    if (key === this.drawn) return;
    this.drawn = key;
    const { steps, modes } = thermostatButtons(control);
    const press = ({ text, label, pressed, service, data, window, count }) => {
      const button = make("button", { type:"button", className:window ? "action window" : "action", textContent:text, title:label });
      if (count) button.append(make("span", { className:"count", textContent:String(count) }));
      if (pressed === undefined) button.setAttribute("aria-label", label);
      else button.setAttribute("aria-pressed", String(pressed));
      if (service) button.addEventListener("click", async () => {
        try { await this.hass.callService("climate", service, data); } catch (err) { this.report(err.message || "Povel se nepodařilo odeslat.", true); }
      });
      return button;
    };
    const active = this.getRootNode().activeElement;
    const focused = [".heat-aim", ".heat-modes"].map((box) => [box, [...this.find(box).querySelectorAll("button")].indexOf(active)]).find(([, index]) => index >= 0);
    this.find(".heat-aim").replaceChildren(press(steps[0]), make("b", { textContent:control.on ? number(control.target) + " °C" : "OFF" }), press(steps[1]));
    this.find(".heat-modes").replaceChildren(...modes.map(press));
    if (focused) this.find(focused[0]).querySelectorAll("button")[focused[1]]?.focus();
    const { enabled, following, until, next } = control.program ?? {};
    const when = until && new Date(until).toLocaleString("cs-CZ", { weekday:"short", hour:"2-digit", minute:"2-digit" });
    const early = control.ahead ? `předstih na ${number(control.ahead.target)} °C v ${new Date(control.ahead.at).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" })}` : "";
    const holiday = control.program?.vacation ? "dovolená do " + new Date(Date.parse(until) - 1000).toLocaleDateString("cs-CZ", { day:"numeric", month:"numeric" }) : "";
    const plan = !control.on ? "netopí se, hlídá se jen mráz" : holiday ? holiday : !enabled ? "" : following ? "podle programu" + (when ? ` do ${when}, pak ${number(next)} °C` : "")
      : when ? `ručně do ${when}, pak zase podle programu` : control.mode === "away" ? "nikdo doma, program čeká na tlačítko DOMA" : "ručně, program čeká na tlačítko DOMA";
    this.find(".heat-aim-note").textContent = [known(control.room) ? `Doma je ${number(control.room)} °C` : "", plan, early, control.motion < 0 ? `bez pohybu ${number(control.motion)} °C` : ""].filter(Boolean).join(" · ");
  }

  show() {
    this.live();
    const { control } = this.state.settings, { rows } = control.program;
    const typing = this.getRootNode().activeElement;
    this.all("[data-preset]").forEach((input) => {
      if (input.type === "checkbox") input.checked = control[input.dataset.preset] ?? true;
      else if (input !== typing) input.value = control[input.dataset.preset];
    });
    const vacation = control.vacation ?? {};
    if (vacation.from) this.all("[data-vacation]").forEach((input) => { if (input !== typing) input.value = vacation[input.dataset.vacation]; });
    const day = (text) => new Date(text + "T00:00").toLocaleDateString("cs-CZ", { day:"numeric", month:"numeric" });
    this.find(".heat-vacation small").textContent = vacation.from ? `${day(vacation.from)} – ${day(vacation.to)} · ${number(vacation.target)} °C` : "";
    this.find(".heat-vacation-off").hidden = !vacation.from;
    this.find(".heat-week-note").textContent = "DOMA topí podle této osy. Ruční změna vydrží do další změny na ose, PRYČ a OFF do odvolání.";
    this.drawPlans(this.find(".heat-plans"), [{ key:"home", title:"Dům", room:() => this.data?.control?.room, rows, pick:(settings) => settings.control.program }]);
  }
}

// A plug that is on but draws next to nothing means the dehumidifier rests by its own hygrostat.
const drawing = ({ on, watts, vent }) => on === true && !(known(watts) && watts < (vent ? 5 : 20));

// Opened by a click on the radiator: how it is in each zone and the thermostat of those with heads. Their settings stand below.
class SmartEnergyHeatingZones extends HeatingPart {
  disconnectedCallback() {
    clearInterval(this.turn);
    this.turn = undefined;
  }

  // What the house has to say on the card of a dashboard: one sentence rolls or blinks in, or all stand there; a tap switches.
  showsAll() {
    return this.unfolded ?? this.options?.ai_show === "all";
  }

  talk() {
    const box = this.find(".zone-ai"), said = this.data?.sentences, card = this.hasAttribute("card");
    const lines = card && (this.options?.ai_lines ?? true) && said && Date.now() / 1000 - said.at < 86400 ? said.lines : [];
    // A silent sensor stays in sight, whatever the sentences say.
    const silent = card && this.data?.silent?.length ? [`⚠ Neodpovídá: ${this.data.silent.join(", ")}`] : [];
    box.hidden = !lines.length && !silent.length;
    if (box.hidden) return;
    const said_now = this.showsAll() || !lines.length ? lines : [lines[Math.floor(Date.now() / 12000) % lines.length]];
    const show = this.showsAll() ? "all" : this.options?.ai_show === "blink" ? "blink" : "roll";
    const text = [...silent, ...said_now].join("\n");
    if (box.dataset.said === show + text) return;
    box.dataset.said = show + text;
    box.dataset.show = show;
    // A new element starts its animation by itself; the warning above it stays still.
    box.replaceChildren(...silent.map((line) => make("span", { className:"zone-warn", textContent:line })), make("span", { className:"zone-said", textContent:said_now.join("\n") }));
  }

  connectedCallback() {
    this.turn ??= setInterval(() => this.built && this.talk(), 3000);
    if (this.built) return;
    this.built = true;
    this.innerHTML = `<style>
        smart-energy-heating-zones { display:block; }
        .zone-cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; margin-top:12px; }
        .zone-ai { margin:0; padding:6px 10px; border-radius:12px; background:#ffffff0d; color:#d6e6f5; font-size:14px; line-height:20px; white-space:pre-line; cursor:pointer; overflow:hidden; } .zone-ai[hidden] { display:none; } .zone-ai span { display:block; } .zone-ai .zone-warn { color:#ffc45e; }
        .zone-ai[data-show=roll] .zone-said { animation:zone-roll .6s ease-out; } .zone-ai[data-show=blink] .zone-said { animation:zone-blink .9s linear; }
        @keyframes zone-roll { from { transform:translateY(100%); opacity:0; } } @keyframes zone-blink { 0%,50% { opacity:0; } 25%,75% { opacity:1; } }
        button.zone-tile { display:grid; grid-template-rows:24px 36px 20px; gap:3px; min-width:0; padding:7px 8px; text-align:left; color:#fff; font:inherit; cursor:pointer; border:2px solid #ffffff22; border-bottom:5px solid var(--c,#46586c); border-radius:13px; background:#141b26; }
        button.zone-tile[data-open] { background:linear-gradient(160deg,#1597ff,#0758ad); border-color:#8fd2ff; border-bottom-color:var(--c,#46586c); box-shadow:0 0 14px #1597ffaa; }
        button.zone-tile[aria-expanded=true] { outline:2px solid #fff; }
        .zone-tile > span { display:flex; align-items:center; justify-content:space-between; gap:5px; min-width:0; white-space:nowrap; }
        .zone-tile b { overflow:hidden; text-overflow:ellipsis; } .zone-tile small { margin-left:auto; display:flex; align-items:center; gap:2px; white-space:nowrap; font-size:11px; color:#c5d4e2; } .zone-tile small svg { width:11px; height:9px; fill:none; stroke:currentColor; stroke-width:1.3; stroke-linecap:round; } .zone-tile strong { font-size:26px; } .zone-tile em { font-style:normal; font-size:18px; font-weight:700; }
        .zone-tile em[data-level=mid] { color:#ffc45e; } .zone-tile em[data-level=bad] { color:#fff; background:#d9331a; border-radius:6px; padding:0 5px; }
        .zone-advice { justify-content:center !important; border-radius:7px; font-size:12.5px; font-weight:700; border:1px solid #ffffff33; color:#c5d4e2; }
        .zone-advice[data-kind=vent] { background:#1597ff; border-color:#1597ff; color:#fff; } .zone-advice[data-kind=airing] { background:#06294a; color:#fff; } .zone-advice[data-kind=close] { background:#0f7a45; border-color:#0f7a45; color:#fff; }
        .zone-head { display:flex; align-items:center; gap:2px; font-style:normal; font-size:12px; font-weight:700; color:#8fa3b6; } .zone-head .th-icon { width:19px; height:19px; }
        .th-icon { fill:currentColor; overflow:visible; } .th-icon .line { fill:none; stroke:currentColor; stroke-width:1.6; stroke-linecap:round; }
        .th-icon .wave { opacity:.3; } .th-icon .rotor { transform-origin:12px 12px; } .th-icon .flame { transform-origin:12px 13px; }
        .th-icon[data-run] .wave { animation:th-rise 1.5s ease-in-out infinite; } .th-icon[data-run] .wave:nth-child(2) { animation-delay:-1s; } .th-icon[data-run] .wave:nth-child(3) { animation-delay:-.5s; }
        .th-icon[data-run] .rotor { animation:th-spin 1.2s linear infinite; } .th-icon[data-run] .drip { animation:th-drip 1.6s ease-in infinite; }
        .th-icon[data-run] .air { animation:th-blow 1.2s linear infinite; } .th-icon[data-run] .air:nth-child(3) { animation-delay:-.8s; } .th-icon[data-run] .air:nth-child(4) { animation-delay:-.4s; }
        .th-icon[data-run] .flame { animation:th-flicker .7s ease-in-out infinite alternate; } .th-icon[data-run] .water { animation:th-slosh 1.4s ease-in-out infinite alternate; }
        @keyframes th-rise { 0% { opacity:0; transform:translateY(1.5px); } 50% { opacity:1; } 100% { opacity:0; transform:translateY(-1.5px); } }
        @keyframes th-spin { to { transform:rotate(360deg); } }
        @keyframes th-drip { 0% { opacity:0; transform:translateY(-2px); } 25% { opacity:1; } 100% { opacity:0; transform:translateY(3px); } }
        @keyframes th-blow { 0% { opacity:0; transform:translateY(-2px); } 40% { opacity:1; } 100% { opacity:0; transform:translateY(2px); } }
        @keyframes th-flicker { from { transform:scale(.92, .86); } to { transform:scale(1.03, 1.06); } }
        @keyframes th-slosh { from { transform:translateY(-1px); } to { transform:translateY(1px); } }
        .zone-head[data-state=on] { color:#ff9d45; } .zone-head[data-state=mute] { color:#ff6a52; }
        .zone-dryer { display:grid; place-items:center; width:22px; height:22px; color:#8fa3b6; } .zone-dryer .th-icon { width:21px; height:21px; }
        .zone-dryer[data-state=on] { color:#ffdd33; }
        .zone-dryer[data-state=full] { color:#fff; background:#e0311a; border-radius:50%; animation:zone-blink 1s ease-in-out infinite; } .zone-dryer[data-state=full] .th-icon { width:15px; height:15px; }
        @keyframes zone-blink { 50% { scale:1.18; } }
        .zone-detail:empty { display:none; } .zone-detail { margin-top:10px; padding:12px; border:1px solid #6d94b566; border-radius:16px; background:linear-gradient(150deg,#1b2f45,#0e1826 70%); }
        .zone-detail h4 { margin:12px 0 6px; font-size:12px; text-transform:uppercase; color:#8fa3b6; }
        .zone-values { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; text-align:center; } .zone-values > * { padding:8px; border:1px solid transparent; border-radius:12px; background:#ffffff0d; color:inherit; font:inherit; } .zone-values button, .zone-icons button { cursor:pointer; } .zone-values [aria-pressed=true], .zone-icons [aria-pressed=true] { border-color:#8fd2ff; background:#1597ff55; }
        .zone-icons { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; } .zone-icons button { display:grid; justify-items:center; align-content:start; gap:2px; flex:1 1 84px; max-width:160px; min-width:0; padding:8px 6px; color:inherit; font:inherit; border:1px solid #ffffff22; border-radius:13px; background:#ffffff0d; } .zone-icons ha-icon { --mdc-icon-size:30px; } .zone-icons .th-icon { width:30px; height:30px; } .zone-icons b, .zone-icons small { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; } .zone-icons small { color:#b8cbdc; } .zone-values strong { display:block; font-size:24px; } .zone-values small { font-size:11.5px; color:#a9bccd; }
        .zone-banner { margin-top:10px; padding:10px 12px; border-radius:12px; background:#ffffff0d; } .zone-banner b { display:block; font-size:18px; } .zone-banner small { color:#d6e6f5; } .zone-banner[data-kind=vent] { background:linear-gradient(160deg,#1597ff,#0758ad); } .zone-banner[data-kind=close] { background:#0f7a45; }
        .zone-detail p { margin:8px 0 0; font-size:13px; color:#d6e6f5; } .zone-device-told { display:grid; gap:2px; margin-top:8px; padding:9px 11px; border-radius:12px; background:#ffffff0d; font-size:13px; overflow-wrap:anywhere; } .zone-device-told small { font-size:12px; color:#b8cbdc; } .zone-charts smart-energy-history { margin-top:10px; }
        .zone-bar { display:flex; align-items:center; gap:8px; margin-top:6px; } .zone-bar > em { width:62px; font-style:normal; font-size:12px; color:#a9bccd; } .zone-bar > div { flex:1; display:flex; height:28px; overflow:hidden; border-radius:8px; }
        .zone-bar span { display:flex; align-items:center; justify-content:center; overflow:hidden; font-size:11.5px; font-weight:700; background:#1f6f96; border-right:1px solid #0e1826; } .zone-bar[data-warm] span { background:#8a5026; }
        .zone-airings { margin:0; padding:0; list-style:none; } .zone-airings li { display:flex; justify-content:space-between; gap:8px; padding:5px 0; border-top:1px solid #ffffff17; font-size:13px; }
      </style><p class="zone-ai" hidden></p><div class="zone-cards"></div><div class="zone-detail"></div><div class="zone-charts"><smart-energy-history hidden></smart-energy-history></div><p class="hint zone-none" hidden>Zatím tu není žádná TH zóna. Přidej ji v Nastavení → TH zóny.</p><p class="message heat-message" role="status"></p>`;
    this.find(".zone-ai").addEventListener("click", () => { this.unfolded = !this.showsAll(); this.talk(); });
    if (this.hasAttribute("card")) this.live();
  }

  update(hass, data) {
    this.hass = hass;
    this.data = data;
    if (this.hasAttribute("card") || this.closest("dialog")?.open) this.live();
  }

  // The window of the zones only reads: which sensors a zone has and what its day looks like.
  open(hass, call) {
    this.hass = hass;
    this.drawn = this.graphed = this.shown = null;
    this.chartHost ??= this.querySelector(".zone-charts");
    this.live();
    return super.open(hass, call);
  }

  show() {
    this.live();
  }

  live() {
    // A dashboard hands over the states before the card is on the page, and
    // the window of the panel is built before the first states come.
    if (!this.hass || !this.built) return;
    this.talk();
    const zones = this.picked();
    const sensors = this.state?.settings.control.zones ?? [];
    // The window always has one zone to tell about.
    if (!this.hasAttribute("card") && !zones.some(({ id }) => id === this.chosen)) this.chosen = zones[0]?.id ?? null;
    const zone = zones.find(({ id }) => id === this.chosen), found = sensors.find(({ id }) => id === this.chosen);
    const devices = zone && found ? this.devices(zone, found) : [];
    const key = JSON.stringify([zones, sensors, devices, this.chosen, this.shown, this.options]);
    if (key === this.drawn) return;
    this.drawn = key;
    const active = this.getRootNode().activeElement, focused = [...this.querySelectorAll("button")].indexOf(active);
    this.chartHost ??= this.querySelector(".zone-charts");
    this.find(".zone-none").hidden = zones.length > 0;
    this.find(".zone-cards").replaceChildren(...zones.map((zone) => this.tile(zone)));
    this.find(".zone-detail").replaceChildren(...zone ? this.detail(zone, found, devices) : []);
    if (!this.hasAttribute("card")) this.charts(zone, found, devices);
    if (focused >= 0) this.querySelectorAll("button")[focused]?.focus();
  }

  // Which zones and in which order; a card on a dashboard may narrow and reorder them.
  picked() {
    const { zones:chosen = [], zone_sort:sort = "default", columns } = this.options ?? {};
    const rooms = (this.data?.rooms ?? []).filter(({ id }) => id !== "*" && (!chosen.length || chosen.includes(id)));
    const most = Math.round(Number(columns) || 0), box = this.find(".zone-cards");
    box.style.gridTemplateColumns = most > 0 ? `repeat(auto-fill,minmax(max(120px,calc((100% - ${(most - 1) * 8}px) / ${most})),1fr))` : "";
    const value = (zone, key) => known(zone[key]) ? zone[key] : -Infinity;
    const order = {
      name: (a, b) => a.name.localeCompare(b.name, "cs"),
      humidity: (a, b) => value(b, "humidity") - value(a, "humidity"),
      temperature: (a, b) => value(a, "temperature") - value(b, "temperature"),
      chosen: (a, b) => chosen.indexOf(a.id) - chosen.indexOf(b.id),
    }[sort] ?? ((a, b) => Boolean(b.heating) - Boolean(a.heating));
    return rooms.sort(order);
  }

  // A graph appears for what has been clicked; it is fetched again only for another choice.
  charts(zone, found, devices) {
    const chart = this.chartHost.firstElementChild;
    const measured = ["temperature", "humidity"].includes(this.shown);
    const graph = measured ? { entity:found?.[this.shown], title:`${zone?.name} · ${this.shown === "temperature" ? "teplota" : "vlhkost"}` }
      : this.shown === "water" ? this.waterGraph(zone, found)
      : devices.find(({ key }) => key === this.shown)?.graph;
    const key = JSON.stringify([zone?.id, this.shown, graph?.entity]);
    chart.hidden = !graph?.entity;
    if (key === this.graphed) return;
    this.graphed = key;
    if (chart.hidden) return;
    chart.hass = this.hass;
    chart.graph = graph;
    chart.chart();
  }

  // The water in the air of the zone and outside, from the same sensors as the figure that was clicked.
  waterGraph(zone, found) {
    if (!found?.temperature || !found.humidity) return undefined;
    const { outside, weather, outside_humidity:moist } = this.state.settings.control;
    const damp = moist && (!weather || known(Number(this.hass.states[moist]?.state))) ? moist : weather;
    const air = [outside || weather, damp];
    return { entity:found.humidity, title:`${zone?.name} · voda ve vzduchu`, water:[[found.temperature, found.humidity], air.every(Boolean) ? air : null] };
  }

  choose(key) {
    this.shown = this.shown === key ? null : key;
    this.live();
    if (this.shown) this.chartHost.scrollIntoView({ block:"nearest" });
  }

  adviceText(air) {
    if (!air) return "";
    if (air.kind !== "later") return air.text;
    return "znovu " + new Date(Date.now() + air.wait * 1000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" });
  }

  // How long ago the zone was last aired, under a window: minutes, then hours, then days.
  lastAiring(airings) {
    const found = airings?.[0], mark = make("small");
    if (!found) return mark;
    const minutes = Math.max(1, Math.floor((Date.now() / 1000 - found.at) / 60));
    const age = minutes < 60 ? minutes + " m" : minutes < 2880 ? Math.floor(minutes / 60) + " h" : Math.floor(minutes / 1440) + " d";
    // Two strokes of air.
    const icon = document.createElement("template");
    icon.innerHTML = '<svg viewBox="0 0 12 10" aria-hidden="true"><path d="M1 3h6.5a1.6 1.6 0 1 0-1.5-2.2M1 7h8a1.6 1.6 0 1 1-1.5 2.2"/></svg>';
    mark.title = "Naposledy větráno " + new Date(found.at * 1000).toLocaleString("cs-CZ", { day:"numeric", month:"numeric", hour:"2-digit", minute:"2-digit" });
    mark.append(icon.content.firstChild, age);
    return mark;
  }

  tile({ id, name, temperature, humidity, window:held, window_now:seen, air, airings, dryer, heating }) {
    // The sensor itself; the heating believes it only after its delays.
    const window = seen ?? held;
    const tile = make("button", { type:"button", className:"zone-tile" });
    tile.setAttribute("aria-expanded", String(id === this.chosen));
    tile.toggleAttribute("data-open", window === "open");
    const level = known(humidity) ? humidity >= 70 ? "bad" : humidity >= 65 ? "mid" : "ok" : "";
    if (level) tile.style.setProperty("--c", { bad:"#ff4b2b", mid:"#ffc45e", ok:"#3ecf6a" }[level]);
    const { airing_time:aired = true, dryer_icon:marked = true, advice:advised = true } = this.options ?? {};
    const head = make("span", {}, make("b", { textContent:name }), aired ? this.lastAiring(airings) : make("small"));
    if (heating) {
      // What the radiator heads of the zone do; a valve also tells the setpoint it has been given.
      const { setpoints } = heating, silent = setpoints && !setpoints.length;
      const warms = heating.runs && heating.on && !heating.window && (setpoints ? heating.text === "Přitápí." : Boolean(heating.active));
      const state = silent ? "mute" : warms ? "on" : "off", icon = thIcon("radiator", warms && !silent);
      const told = setpoints?.length ? [...new Set(setpoints)].map((value) => number(value)).join("/") + "°" : "";
      const mark = make("i", { className:"zone-head", title:silent ? "Hlavice neodpovídá" : `Hlavice: ${heating.text}${told ? ` Nastaveno ${told}.` : ""}` }, icon, told);
      mark.dataset.state = state;
      head.append(mark);
    }
    if (dryer && marked) {
      const full = dryer.full || dryer.full_guess, drying = drawing(dryer), state = full ? "full" : drying ? "on" : "off";
      const icon = thIcon(full ? "tank" : dryer.vent ? "fan" : "dryer", full || drying);
      const mark = make("i", { className:"zone-dryer", title:dryer.full ? "Plná nádobka" : dryer.full_guess ? "Asi plná nádobka" : dryer.vent ? (dryer.fan ? "Ventilátor " : "Rekuperace ") + (drying ? "větrá" : "stojí") : drying ? "Odvlhčovač suší" : "Odvlhčovač stojí" }, icon);
      mark.dataset.state = state;
      head.append(mark);
    }
    const percent = make("em", { textContent:known(humidity) ? number(humidity, 0) + " %" : "" });
    percent.dataset.level = level;
    const advice = make("span", { className:"zone-advice", textContent:this.adviceText(air) || (window === "open" ? "okno otevřené" : window ? "okno zavřené" : "—") });
    advice.dataset.kind = air?.kind ?? "";
    tile.append(head, make("span", {}, make("strong", { textContent:known(temperature) ? number(temperature) + "°" : "—" }), percent), ...advised ? [advice] : []);
    if (!advised) tile.style.gridTemplateRows = "24px 36px";
    tile.addEventListener("click", () => {
      // On a dashboard the tile opens the window of the zones.
      if (this.hasAttribute("card")) return this.dispatchEvent(new CustomEvent("hem-open-detail", { detail:"heating-zones:" + id, bubbles:true, composed:true }));
      if (this.chosen !== id) this.shown = null;
      this.chosen = id;
      this.live();
    });
    return tile;
  }

  detail(zone, settings, devices) {
    const { name, temperature, humidity, motion, heating, air, airings, dryer, ac, absolute, outside_absolute:outside } = zone;
    const window = zone.window_now ?? zone.window;
    // A value with a sensor behind it opens its graph.
    const value = (text, label, kind) => {
      const inside = [make("strong", { textContent:text }), make("small", { textContent:label })];
      // The water in the air has no sensor of its own, it is counted from the two of the zone.
      const sensed = kind === "water" ? settings?.temperature && settings.humidity : settings?.[kind];
      if (!sensed) return make("div", {}, ...inside);
      const button = make("button", { type:"button", title:`${label}: ukázat graf` }, ...inside);
      button.setAttribute("aria-pressed", String(this.shown === kind));
      button.addEventListener("click", () => this.choose(kind));
      return button;
    };
    const parts = [make("b", { textContent:name }), make("div", { className:"zone-values" },
      value(known(temperature) ? number(temperature) + " °C" : "—", "teplota", "temperature"),
      value(known(humidity) ? number(humidity, 0) + " %" : "—", "vlhkost", "humidity"),
      value(known(absolute) ? number(absolute) : "—", known(outside) ? `g vody v m³ · venku ${number(outside)}` : "g vody v m³", "water"))];
    if (air) {
      const why = !known(outside) || !known(absolute) ? "" : air.kind === "no" ? "Venku není vzduch dost suchý." : `Venku je v m³ o ${number(absolute - outside)} g vody méně.`;
      const banner = make("div", { className:"zone-banner" }, make("b", { textContent:air.kind === "vent" ? air.text + ", okno dokořán" : this.adviceText(air) }), make("small", { textContent:why }));
      banner.dataset.kind = air.kind;
      parts.push(banner);
    }
    const state = [window === "open" ? "okno otevřené" : window ? "okno zavřené" : "", motion === "away" ? "bez pohybu" : motion ? "někdo doma" : ""].filter(Boolean).join(" · ");
    if (heating) parts.push(make("h4", { textContent:"Topení" + (state ? " · " + state : "") }), make("p", { textContent:this.heatText(heating, motion) }));
    else if (state) parts.push(make("p", { textContent:state }));
    if (settings) {
      const bar = (label, rows, unit, warm) => {
        const track = make("div", {}, ...dayParts(rows, today(), sunTimes(this.hass)).map((part) => {
          const cell = make("span", { textContent:part.target === null ? "OFF" : number(part.target) + unit, title:`${clock(part.from)}–${part.to === 1440 ? "24:00" : clock(part.to)}` });
          cell.style.width = (part.to - part.from) / 14.4 + "%";
          return cell;
        }));
        const line = make("div", { className:"zone-bar" }, make("em", { textContent:label }), track);
        line.toggleAttribute("data-warm", warm);
        return line;
      };
      const bars = [...heating ? [bar("Teplota", settings.program.rows, "°", true)] : [],
        ...settings.dry ? [bar("Vlhkost", settings.dry_program.rows, " %", false)] : []];
      if (bars.length) parts.push(make("h4", { textContent:"Program dnes" }), ...bars);
    }
    if (devices.length) {
      const icons = devices.map((device) => {
        const [set, picture] = device.icon.split(":");
        const icon = set === "hemth" ? thIcon(picture, device.run) : make("ha-icon");
        if (set !== "hemth") icon.setAttribute("icon", device.icon);
        const button = make("button", { type:"button", title:device.name }, icon, make("b", { textContent:device.kind }), make("small", { textContent:device.short }));
        button.setAttribute("aria-pressed", String(this.shown === device.key));
        button.addEventListener("click", () => this.choose(device.key));
        return button;
      });
      parts.push(make("div", { className:"zone-icons" }, ...icons));
      const device = devices.find(({ key }) => key === this.shown);
      if (device) parts.push(make("div", { className:"zone-device-told" }, make("b", { textContent:device.name }),
        make("span", { textContent:`${device.lead ?? "Povel HEM"}: ${device.order}` }),
        ...device.told ? [make("small", { textContent:`${device.label ?? "Zařízení"}: ${device.told}` })] : [],
        ...device.note ? [make("small", { textContent:device.note })] : [],
        ...device.graph?.entity ? [] : [make("small", { textContent:"Graf tu není, chybí entita." })]));
    }
    parts.push(this.chartHost);
    if (airings?.length) {
      parts.push(make("h4", { textContent:"Poslední větrání" }), make("ul", { className:"zone-airings" }, ...airings.map((found) => make("li", {},
        make("span", { textContent:new Date(found.at * 1000).toLocaleString("cs-CZ", { day:"numeric", month:"numeric", hour:"2-digit", minute:"2-digit" }) }),
        make("span", { textContent:found.seconds < 60 ? found.seconds + " s" : Math.round(found.seconds / 60) + " min" }),
        make("span", { textContent:known(found.before) && known(found.after) ? `${number(found.before, 0)} → ${number(found.after, 0)} %` : "" }),
        make("b", { textContent:found.seconds < 180 ? "krátké" : found.seconds > 900 ? "moc dlouhé" : "v pořádku" })))));
    }
    return parts;
  }

  // One tile for each device of the zone: what HEM orders, what the device says and what its graph draws.
  devices({ id, name:zone, heating, dryer, ac }, settings) {
    const states = this.hass.states, rows = [];
    const named = (entity) => states[entity]?.attributes.friendly_name ?? entity;
    const lost = (state) => !state || ["unavailable", "unknown"].includes(state.state);
    const degrees = (text, value) => known(value) ? `${text} ${number(value)} °C` : "";
    const modes = { off:"vypnuto", auto:"automaticky", heat_cool:"topí i chladí", cool:"chladí", heat:"topí", dry:"suší", fan_only:"větrá" };
    const climate = (state) => [modes[state.state] ?? state.state, degrees("nastaveno", state.attributes.temperature), degrees("měří", state.attributes.current_temperature)].filter(Boolean).join(" · ");
    const power = (state) => state.state === "off" ? "vypnuto" : "zapnuto";
    const set = (row) => Number(row.a?.temperature ?? NaN);
    // The virtual regulator of the zone: what it is after and what it counts its order from.
    if (settings.output && heating) {
      const unit = heating.output === "valve" ? "°C" : "%";
      const part = (text, value) => known(value) ? `${text} ${value > 0 ? "+" : ""}${number(value)} ${unit}` : "";
      const own = Object.values(states).find((state) => state.entity_id.startsWith("climate.") && state.attributes.zone === id)?.entity_id;
      const order = heating.on ? `${number(heating.target)} °C` : "vypnuto";
      rows.push({ key:"regulator", icon:"mdi:tune-variant", kind:"Regulátor", short:order, name:"Virtuální regulátor HEM", lead:"Má být", order, label:"Počítá z",
        told:[degrees("v místnosti", heating.temperature), part("za rozdíl v místnosti", heating.terms?.room), part("naučená oprava", heating.terms?.learned)].filter(Boolean).join(" · "),
        note:heating.text, graph:{ entity:own, title:`${zone} · teplota regulátoru` } });
    }
    const heads = settings.output ? settings.heads ?? [] : [];
    for (const head of heads) {
      const state = states[head], value = heating?.sent?.[head], valve = head.startsWith("climate.");
      const order = !heating ? "nic, TH zóna hlavice neřídí"
        : heating.output !== "valve" ? heating.active ? "zapnout" : "vypnout"
        : !known(value) ? heating.runs ? "zatím nic" : "teď nic, kotel netopí" : heating.runs ? `nastavit ${number(value)} °C` : `teď nic, naposledy ${number(value)} °C`;
      rows.push({ key:"head:" + head, icon:"hemth:radiator", run:!lost(state) && Boolean(heating?.runs && heating.active), kind:heads.length > 1 ? named(head) : valve ? "Hlavice" : "Topidlo",
        short:lost(state) ? "neodpovídá" : valve && known(state.attributes.temperature) ? `${number(state.attributes.temperature)} °C` : power(state),
        name:named(head), order, told:lost(state) ? "neodpovídá" : valve ? climate(state) : power(state),
        graph:{ entity:head, title:`${named(head)} · ${valve ? "nastavená teplota" : "zapnutí"}`, ...valve ? { read:set } : {} } });
    }
    if (dryer && settings.dryer) {
      const state = states[settings.dryer];
      const order = !dryer.controlled ? "nic, HEM jen ukazuje" : dryer.wanted === undefined ? "teď nic" : dryer.wanted ? "zapnout" : "vypnout";
      rows.push({ key:"dryer", run:dryer.full || drawing(dryer), icon:dryer.full || dryer.full_guess ? "hemth:tank" : dryer.vent ? "hemth:fan" : "hemth:dryer",
        kind:dryer.fan ? "Ventilátor" : dryer.vent ? "Rekuperace" : "Odvlhčovač",
        short:lost(state) ? "neodpovídá" : dryer.full ? "plná nádobka" : dryer.full_guess ? "asi plná" : drawing(dryer) ? "běží" : power(state),
        name:dryer.name, order, told:lost(state) ? "neodpovídá" : [power(state), known(state.attributes.humidity) ? `cílová vlhkost ${number(state.attributes.humidity, 0)} %` : "",
          known(dryer.watts) ? `${number(dryer.watts, 0)} W` : ""].filter(Boolean).join(" · "),
        note:this.dryerText(dryer), graph:{ entity:settings.dryer, title:`${dryer.name} · zapnutí` } });
    }
    if (ac && settings.ac) {
      const state = states[settings.ac], sent = ac.sent;
      const order = !ac.controlled ? "nic, HEM jen ukazuje" : !sent ? "teď nic" : sent.mode === "off" ? "vypnout" : [modes[sent.mode] ?? sent.mode, degrees("na", sent.temperature)].filter(Boolean).join(" ");
      rows.push({ key:"ac", icon:"hemth:ac", run:["cool", "dry", "heat", "fan_only"].includes(state?.state), kind:"Klima", short:lost(state) ? "neodpovídá" : modes[state.state] ?? state.state,
        name:named(settings.ac), order, told:lost(state) ? "neodpovídá" : climate(state), note:ac.reason,
        graph:{ entity:settings.ac, title:`${named(settings.ac)} · nastavená teplota`, read:set } });
    }
    const boiler = states["sensor.smart_energy_heating"]?.attributes.control;
    if (settings.drives && boiler?.enabled) {
      // Nothing is asked of a boiler that stands, whether that is told as nothing or as zero.
      const water = boiler.setpoint > 0 ? `${number(boiler.setpoint)} °C` : "netopí";
      const entities = this.state?.entities ?? {};
      rows.push({ key:"boiler", icon:"hemth:boiler", run:boiler.setpoint > 0, kind:"Kotel", short:water,
        name:"Kotel", order:boiler.setpoint > 0 ? `teplota vody ${water}` : "netopit", told:boiler.text ?? "", label:"Stav",
        graph:{ entity:entities.target || entities.supply, title:"Kotel · teplota vody" } });
    }
    return rows;
  }

  dryerText(dryer) {
    const now = [dryer.on === null ? "nedostupný" : drawing(dryer) ? "Běží" : dryer.on ? dryer.vent ? dryer.fan ? "Zapnutý, ale nevětrá" : "Zapnutá, ale nevětrá" : "Zapnutý, ale nesuší" : "Stojí", known(dryer.watts) ? `${number(dryer.watts, 0)} W` : ""].filter(Boolean).join(" · ");
    return `${now}. ${dryer.reason}`;
  }

  // For the editor of a zone in the settings: only what the air conditioner says it can do is offered.
  acControls({ entity, reason }) {
    const state = this.hass.states[entity];
    if (!state) return [make("p", { textContent:reason })];
    const { hvac_modes:modes = [], fan_modes:fans = [], swing_modes:swings = [], temperature, fan_mode:fan, swing_mode:swing } = state.attributes;
    const call = async (service, data) => {
      try { await this.hass.callService("climate", service, { entity_id:entity, ...data }); this.report(""); }
      catch (err) { this.report(err.message || "Povel se nepodařilo odeslat.", true); }
    };
    const button = (text, pressed, run) => {
      const element = make("button", { type:"button", className:"action", textContent:text });
      element.setAttribute("aria-pressed", String(pressed));
      element.addEventListener("click", run);
      return element;
    };
    const names = { off:"OFF", auto:"AUTO", heat_cool:"TOPÍ/CHLADÍ", cool:"CHLADÍ", heat:"TOPÍ", dry:"SUŠÍ", fan_only:"VĚTRÁ" };
    const group = (buttons) => make("div", { className:"heat-modes", role:"group" }, ...buttons);
    const parts = [group(modes.map((mode) => button(names[mode] ?? mode, state.state === mode, () => call("set_hvac_mode", { hvac_mode:mode }))))];
    if (known(temperature)) {
      const step = (text, change) => button(text, false, () => call("set_temperature", { temperature:Math.round((temperature + change) * 10) / 10 }));
      parts.push(make("div", { className:"heat-aim" }, step("−", -(state.attributes.target_temp_step || .5)), make("b", { textContent:number(temperature) + " °C" }), step("+", state.attributes.target_temp_step || .5)));
    }
    if (fans.length) parts.push(make("p", { textContent:"Ventilátor" }), group(fans.map((value) => button(value, value === fan, () => call("set_fan_mode", { fan_mode:value })))));
    if (swings.length) parts.push(make("p", { textContent:"Lamely" }), group(swings.map((value) => button(value, value === swing, () => call("set_swing_mode", { swing_mode:value })))));
    parts.push(make("p", { textContent:reason }));
    return parts;
  }

  heatText(heating, motion) {
    const { mode, until, next, setpoints, share } = heating;
    const when = until && new Date(until).toLocaleString("cs-CZ", { weekday:"short", hour:"2-digit", minute:"2-digit" });
    const plan = mode === "away" ? motion === "away" ? "bez pohybu" : "nikdo doma" : mode === "hand" ? "ručně" + (when ? ` do ${when}` : "") : mode === "home" && when ? `do ${when}, pak ${number(next)}\u00a0°C` : "";
    const told = setpoints?.length ? `Hlavicím posílá ${[...new Set(setpoints)].map((value) => number(value)).join(" a ")}\u00a0°C.` : known(share) ? `Výkon ${share} %.` : "";
    const aim = heating.on ? `Má být ${number(heating.target)} °C.` : "Topení je vypnuté.";
    return [aim, plan && plan[0].toUpperCase() + plan.slice(1) + ".", heating.text, told].filter(Boolean).join(" ");
  }
}

// In the detail of the boiler: one tank, heated by the boiler and by the coil.
class SmartEnergyHeatingTank extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    this.innerHTML = `<style>
        smart-energy-heating-tank { display:block; } smart-energy-heating-tank[hidden] { display:none; }
        .tank-now:empty, .tank-row[hidden], .tank-stats[hidden] { display:none; }
        .tank-table tr > * { white-space:nowrap; } .tank-table th:first-child { min-width:0; }
      </style>
      <details class="settings-group tank-direct"><summary>Kotel</summary>
        <p class="hint tank-now"></p>
        <div class="form-grid">
          <div class="form-row hem-switch-row tank-row tank-switch"></div>
          <label class="form-row tank-row tank-set"><span>Teplota vody (°C)</span><input type="number" min="30" max="60" step="1" data-set></label>
          <label class="form-row tank-row tank-least"><span>Nejnižší teplota, když žádné pravidlo neplatí (°C)</span><input type="number" min="30" max="50" step="1" data-tank="minimum"></label>
          <label class="form-row tank-row tank-drop"><span>Začít ohřívat při poklesu o (°C)</span><input type="number" min="1" max="20" step="1" data-drop></label>
          <div class="form-row tank-row tank-comfort"><span>Režim</span><div class="mode-buttons"></div></div>
          <div class="form-row tank-row tank-once"><span>Jednorázový ohřev</span><div class="mode-buttons"></div></div>
        </div>
        <p class="hint tank-aim-note"></p>
        <p class="message heat-message" role="status"></p></details>
      <details class="settings-group tank-stats"><summary>Statistika kotle</summary>
        <div class="table-wrap"><table class="tank-table"></table></div><p class="hint tank-total"></p></details>`;
    this.own((input) => this.changed(input));
  }

  changed(input) {
    if (!this.state) return;
    if ("set" in input.dataset) {
      const wish = Math.round(Number(input.value));
      return wish >= 30 && wish <= 60 ? this.write("water_set", "number", "set_value", { value:wish }) : this.direct(true);
    }
    if ("drop" in input.dataset) return Number(input.value) > 0 ? this.write("water_drop", "number", "set_value", { value:-Number(input.value) }) : this.direct(true);
    if (input.value === "") return this.show();
    if (input.dataset.tank) return this.save(({ tank }) => { tank[input.dataset.tank] = Number(input.value); });
  }

  update(hass, data) {
    this.hass = hass;
    this.data = data;
    this.hidden = !data?.enabled || !["tank", "flow"].includes(data.water);
    // A rule has let the boiler heat, or the last such rule is gone, since the settings were loaded here.
    const now = data?.tank?.enabled === true, before = this.seen;
    this.seen = now;
    if (before !== undefined && now !== before) this.refresh();
    if (this.offsetParent) this.live();
  }

  refresh() {
    if (this.state && this.call) this.saving = (this.saving ?? Promise.resolve()).then(() => this.reload());
  }

  // Every open part of the settings has to start from the same state, or its next change would be refused.
  async reload() {
    await this.open(this.hass, this.call);
    for (const part of this.getRootNode().querySelectorAll("smart-energy-heating-settings, smart-energy-heating-tank")) {
      if (part !== this && part.state && this.state) part.take(this.state);
    }
  }

  async heat(on) {
    try {
      this.take(await this.call("smart_energy/heating/heat_water", { on }));
      this.report("");
    } catch (err) { this.report(err.message || "Povel se nepodařilo odeslat.", true); }
  }

  // The hot water settings of the boiler itself, written straight to it.
  async write(field, domain, service, data = {}) {
    try {
      await this.hass.callService(domain, service, { entity_id:this.data.entities[field], ...data });
      this.report("");
    } catch (err) { this.report(err.message || "Kotel povel nepřijal.", true); }
  }

  direct(again = false) {
    const { entities = {}, tank, today = {} } = this.data ?? {};
    const state = (field) => {
      const found = this.hass.states[entities[field]];
      return found && !["unavailable", "unknown"].includes(found.state) ? found : null;
    };
    const set = state("water_set"), on = state("water_enabled"), once = state("water_once"), comfort = state("water_comfort"), drop = state("water_drop");
    const months = this.state?.months ?? [];
    const key = JSON.stringify([set?.state, on?.state, once?.state, comfort?.state, drop?.state, tank, today, months, this.data?.water_starts, this.data?.water_runtime, this.data?.water_energy]);
    if (key === this.directDrawn && !again) return;
    this.directDrawn = key;
    const ruled = tank?.enabled === true;
    const button = (text, run, pressed, label) => {
      const element = make("button", { type:"button", className:"action", textContent:text });
      if (pressed !== undefined) element.setAttribute("aria-pressed", String(pressed));
      if (label) element.setAttribute("aria-label", label);
      element.addEventListener("click", run);
      return element;
    };
    const active = this.getRootNode().activeElement, show = (row, on) => { this.find(".tank-" + row).hidden = !on; };
    const field = this.find("[data-set]");
    show("set", set && !ruled);
    if (set && field !== active) field.value = Math.round(Number(set.state));
    show("switch", on && entities.water_enabled.startsWith("switch."));
    this.find(".tank-switch").replaceChildren(make("span", { textContent:"Ohřev vody v kotli" }),
      onOff("Ohřev vody v kotli", on?.state === "on", () => this.write("water_enabled", "switch", on.state === "on" ? "turn_off" : "turn_on")));
    // With rules HEM heats once by itself, otherwise the boiler does.
    const heatsOnce = ruled ? tank.hand : once?.state === "on";
    show("once", ruled ? tank.state !== "blocked" : once);
    const start = button(heatsOnce ? "Zastavit" : "Ohřát jednou", () => ruled ? this.heat(!heatsOnce) : this.write("water_once", "switch", heatsOnce ? "turn_off" : "turn_on"), Boolean(heatsOnce));
    start.disabled = ruled && !tank.ready;
    this.find(".tank-once > div").replaceChildren(start);
    show("least", ruled);
    this.find(".tank-now").textContent = ruled ? tank.text ?? "" : "";
    const options = comfort?.attributes.options ?? [];
    this.find(".tank-comfort").hidden = !options.length;
    this.find(".tank-comfort > div").replaceChildren(...options.map((option) => button(option[0].toUpperCase() + option.slice(1),
      () => this.write("water_comfort", "select", "select_option", { option }), option === comfort.state)));
    this.find(".tank-drop").hidden = !drop;
    const input = this.find("[data-drop]");
    if (drop && input !== active) input.value = Math.abs(Number(drop.state));
    this.find(".tank-aim-note").textContent = !set ? "Kotel nenabízí nastavení teploty vody."
      : ruled ? `Kotel má teď nastaveno ${number(Number(set.state), 0)} °C, teplotu určují pravidla ohřevu.` : `Kotel si ohřívá vodu sám na ${number(Number(set.state), 0)} °C. Řídit ho začne první pravidlo s kotlem.`;
    const gas = this.data?.source === "gas", spent = gas ? "gas_water" : "kwh_water", unit = gas ? this.data.gas_unit ?? "m³" : "kWh";
    const { water_starts:starts, water_runtime:minutes, water_energy:heat } = this.data ?? {};
    const each = starts > 0 ? [known(heat) && number(heat / starts, 1) + " kWh", known(minutes) && number(minutes / starts, 0) + " min"].filter(Boolean) : [];
    const total = [known(starts) && "ohřevů " + number(starts, 0), known(minutes) && number(minutes / 60, 0) + " h", known(heat) && number(heat, 0) + " kWh"].filter(Boolean);
    this.find(".tank-total").textContent = total.length ? "Celkem od začátku kotle: " + total.join(" · ") + (each.length ? ". Jeden ohřev průměrně " + each.join(" a ") + "." : ".") : "";
    const values = (row) => [number(row.water ?? 0) + " kWh", number(row[spent] ?? 0, 2) + " " + unit, known(row.kc) ? money(row.kc_water ?? 0) : "—"];
    const line = (cells, tag) => make("tr", {}, ...cells.map((textContent) => make(tag, { textContent })));
    const sum = (name) => months.some((row) => known(row[name])) ? months.reduce((all, row) => all + (row[name] ?? 0), 0) : undefined;
    this.find(".tank-table").replaceChildren(line(["Měsíc", "Teplo", gas ? "Plyn" : "Elektřina", "Cena"], "th"), line(["Dnes", ...values(today)], "td"),
      ...months.map((row) => line([row.month, ...values(row)], "td")),
      line(["Celkem", ...values(Object.fromEntries(["water", spent, "kc", "kc_water"].map((name) => [name, sum(name)])))], "th"));
  }

  live() {
    redrawn(this.find(".tank-direct"), () => this.direct());
  }

  show() {
    const input = this.find("[data-tank]");
    if (input !== this.getRootNode().activeElement) input.value = this.state.settings.tank.minimum;
    this.live();
  }
}

const ruleStyles = `${planStyles}
  .zone-rule { --plan-line:color-mix(in srgb,currentColor 16%,transparent); margin:8px 0; padding:10px 12px; border:1px solid var(--plan-line); border-radius:10px; }
  .zone-rule > summary { font-weight:700; cursor:pointer; } .zone-rule > .plan-device { margin-top:10px; } .zone-rule .plan-power { margin:6px 0 0; }
  .zone-rule input[type=number] { width:64px; } .zone-rule select { min-height:34px; } .zone-rule .plan-device > label { display:flex; flex:1; justify-content:flex-start !important; align-items:center; gap:8px; } .zone-rule .plan-device > label > input { flex:none; width:18px; height:18px; min-width:0; margin:0; }`;

// Rule 1 of an appliance that a TH zone switches: the same settings the zone has, reached from the appliance.
class SmartEnergyZoneRule extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    // Its own list of zones tells nobody else in the form.
    this.own(() => {});
  }

  // entity: the appliance; kind: its type in the list of appliances.
  watch(hass, call, entity, kind) {
    Object.assign(this, { entity, kind, had:false, retyped:false, gone:"" });
    this.replaceChildren();
    this.tell(false);
    this.closest("form")?.removeAttribute("data-head");
    if (entity) this.open(hass, call);
  }

  // What belongs to the head itself: its zone's window and the switches and numbers of the device.
  headSettings(zone, index) {
    const hass = document.querySelector("home-assistant")?.hass ?? this.hass;
    const line = (label, ...elements) => make("div", { className:"plan-device" }, make("b", { textContent:label }), ...elements);
    const rows = [];
    if (zone) {
      const box = make("input", { type:"checkbox", checked:Boolean(zone.window_heads) });
      box.addEventListener("change", (event) => {
        event.stopPropagation();
        this.save((settings) => { settings.control.zones[index].window_heads = box.checked; });
      });
      rows.push(line("Okno", make("label", {}, box, "Otevřené okno v zóně zavře hlavice")));
    }
    // The answer of a battery device may take a while; the row is drawn again after a moment.
    const call = async (domain, service, data) => {
      await hass.callService(domain, service, data);
      setTimeout(() => { if (this.isConnected) this.show(); }, 2500);
    };
    const device = hass.entities?.[this.entity]?.device_id;
    const names = { window_detection:"Poznat otevřené okno", child_lock:"Dětský zámek", away_mode:"Režim pryč",
      local_temperature_calibration:"Korekce teploty", anti_scaling:"Proti zatuhnutí ventilu", valve_detection:"Poznat ventil",
      local_temperature:"Teplota u hlavice", heating:"Topí", battery_low:"Baterie", battery:"Baterie" };
    for (const id of device ? Object.keys(hass.entities).filter((id) => hass.entities[id].device_id === device).sort() : []) {
      const state = hass.states[id], domain = id.split(".")[0];
      const key = Object.keys(names).find((name) => id.endsWith("_" + name));
      if (!state || id === this.entity || !key && !["switch", "number", "select"].includes(domain) || hass.entities[id].hidden) continue;
      const label = names[key] ?? state.attributes.friendly_name ?? id, unit = state.attributes.unit_of_measurement ?? "";
      const known = !["unknown", "unavailable"].includes(state.state);
      if (domain === "switch") {
        const buttons = [["ON", "on", "turn_on"], ["OFF", "off", "turn_off"]].map(([text, value, service]) => {
          const button = make("button", { type:"button", className:"action", textContent:text, disabled:state.state === "unavailable" });
          button.setAttribute("aria-pressed", String(state.state === value));
          button.addEventListener("click", () => call("switch", service, { entity_id:id }));
          return button;
        });
        rows.push(line(label, make("div", { className:"heat-modes", role:"group" }, ...buttons), ...known ? [] : [make("small", { textContent:"hlavice stav nehlásí" })]));
      } else if (domain === "number") {
        const input = make("input", { type:"number", ariaLabel:label, value:known ? state.state : "", min:state.attributes.min, max:state.attributes.max, step:state.attributes.step });
        input.addEventListener("change", (event) => {
          event.stopPropagation();
          if (input.value !== "") call("number", "set_value", { entity_id:id, value:Number(input.value) });
        });
        rows.push(line(label, input, make("span", { textContent:unit })));
      } else if (domain === "select") {
        const select = make("select", { ariaLabel:label }, ...(state.attributes.options ?? []).map((value) => make("option", { value, textContent:value, selected:value === state.state })));
        select.addEventListener("change", (event) => {
          event.stopPropagation();
          call("select", "select_option", { entity_id:id, option:select.value });
        });
        rows.push(line(label, select));
      } else {
        const text = !known ? "neznámé" : domain !== "binary_sensor" ? `${state.state} ${unit}`
          : key === "battery_low" ? state.state === "on" ? "slabá, vyměň ji" : "v pořádku" : state.state === "on" ? "ano" : "ne";
        rows.push(line(label, make("span", { textContent:text })));
      }
    }
    return rows;
  }

  // A type without a regulator has its own rules. Changing to it takes the appliance out of its zone;
  // one found in a zone with such a type already is only named, to be let go.
  leftOver(zones) {
    this.closest("form")?.removeAttribute("data-head");
    this.tell(false);
    const held = zones.filter((zone) => zone.heads.includes(this.entity) || zone.ac === this.entity || zone.dryer === this.entity);
    const named = (zone) => zone.name || zones.indexOf(zone) + 1;
    const letGo = () => this.save((settings) => {
      for (const own of settings.control.zones) {
        own.heads = own.heads.filter((id) => id !== this.entity);
        if (own.ac === this.entity) Object.assign(own, { ac:"", ac_auto:false });
        if (own.dryer === this.entity) Object.assign(own, { dryer:"", dry:false, dry_tank:"", dry_hand:"", vent:false });
      }
    });
    if (this.retyped && held.length) {
      this.gone = `Vyřazeno z TH zóny ${held.map(named).join(", ")}.`;
      this.replaceChildren(make("p", { className:"hint", textContent:this.gone }));
      letGo();
      return;
    }
    this.replaceChildren(...held.map((zone) => {
      const drop = make("button", { type:"button", className:"action remove", textContent:"Odebrat ze zóny" });
      drop.addEventListener("click", letGo);
      return make("div", { className:"zone-device" }, make("span", { textContent:`Pořád ho řídí TH zóna ${named(zone)}.` }), drop);
    }), ...this.retyped && this.gone && !held.length ? [make("p", { className:"hint", textContent:this.gone })] : []);
  }

  tell(controlled) {
    this.dispatchEvent(new CustomEvent("hem-zone-rule", { detail:controlled, bubbles:true }));
  }

  show() {
    if (!this.state || !this.entity) return;
    const { zones } = this.state.settings.control;
    // A radiator head heats: it is one of the heads of a zone, or a climate entity that cannot cool.
    const modes = this.hass.states[this.entity]?.attributes.hvac_modes ?? [], climate = this.entity.startsWith("climate.");
    // The chosen type says which regulator fits; without one (or for a heat pump) the entity itself does.
    const free = !this.kind || this.kind === "heatpump";
    const heats = ["valve", "heating"].includes(this.kind) || free && (zones.some((zone) => zone.heads.includes(this.entity)) || climate && modes.includes("heat") && !modes.includes("cool"));
    const cools = climate && (this.kind === "ac" || free && !heats);
    // A heat recovery unit dries the room with the outdoor air; the zone can only switch it, not set a thermostat.
    const unit = ["recuperation", "extractor"].includes(this.kind), vent = unit && ["switch", "input_boolean", "fan"].includes(this.entity.split(".")[0]);
    if (!free && !heats && !cools && !vent && this.kind !== "dehumidifier") {
      this.leftOver(zones);
      if (unit) this.append(make("p", { className:"hint", textContent:"Větrání řídí TH zóna, jen když je spotřebič spínač nebo ventilátor (switch, fan)." }));
      return;
    }
    const device = cools ? "ac" : "dryer", run = cools ? "ac_auto" : "dry", axis = heats ? "program" : cools ? "ac_program" : "dry_program";
    this.closest("form")?.toggleAttribute("data-head", heats && climate);
    // Head settings belong to a radiator head only.
    const head = heats && climate && this.kind !== "heating";
    const relay = heats && !climate;
    const holds = (zone) => heats ? zone.heads.includes(this.entity) : zone[device] === this.entity;
    const index = zones.findIndex(holds), zone = zones[index];
    // Taken out of its zone here, it can be put into another one right away.
    this.had ||= Boolean(zone);
    if (!this.had && !["dehumidifier", "heating"].includes(this.kind) && !unit && !climate) {
      this.replaceChildren();
      this.tell(false);
      return;
    }
    const title = (found, order) => found.name || `TH zóna ${order + 1}`;
    const name = zone ? title(zone, index) : "";
    // Heads are moved as soon as their zone has a thermometer; the other two have a switch of their own.
    const on = Boolean(heats ? zone?.output && zone.heat !== false && zone.temperature.startsWith("sensor.") : zone?.[run]);
    // How the zone moves its heads: a valve gets a setpoint, a relay is switched or pulsed.
    const output = relay ? (zone?.output || this.output || "switch") : "valve";
    this.tell(on && !cools);
    const line = (label, ...elements) => make("div", { className:"plan-device" }, make("b", { textContent:label }), ...elements);
    const kinds = [["Vlhkost", !cools && !heats], ["Klimatizace", cools], ["Topení", heats]].map(([text, active]) => {
      const button = make("button", { type:"button", className:"action", textContent:text, disabled:!active });
      button.setAttribute("aria-pressed", String(active));
      return button;
    });
    const select = make("select", { ariaLabel:"TH zóna" }, make("option", { value:"", textContent:"vyber TH zónu" }),
      ...zones.flatMap((other, order) => holds(other) || (heats ? !other.heads.length || other.heads.length < 4 && other.output === output : !other[device]) ? [make("option", { value:String(order), textContent:title(other, order), selected:order === index })] : []));
    select.addEventListener("change", (event) => {
      event.stopPropagation();
      const wanted = select.value;
      this.save((settings) => {
        const list = settings.control.zones;
        // Choosing the zone is the rule: from now on HEM moves the appliance by it.
        if (heats) {
          if (zone) list[index].heads = list[index].heads.filter((head) => head !== this.entity);
          if (wanted !== "") Object.assign(list[wanted], { heat:true, output, heads:[...list[wanted].heads, this.entity] });
          return;
        }
        if (zone) Object.assign(list[index], { [device]:"", [run]:false, ...cools ? {} : { dry_tank:"", dry_hand:"", vent:false } });
        if (wanted !== "") Object.assign(list[wanted], { [device]:this.entity, [run]:true, ...cools ? {} : { vent } });
      });
    });
    const dries = !heats && !cools;
    // The type was changed between a dehumidifier and a heat recovery unit while the zone holds the appliance.
    if (dries && zone && this.retyped && Boolean(zone.vent) !== vent) this.save((settings) => { Object.assign(settings.control.zones[index], { vent, dry_tank:"" }); });
    const rows = [line("Regulátor", make("div", { className:"heat-modes", role:"group" }, ...kinds)), line("TH zóna", select)];
    if (relay) {
      const how = make("select", { ariaLabel:"Spínání" }, ...[["switch", "Zapnuto / vypnuto"], ["pwm", "PWM (v cyklech)"]].map(([value, textContent]) => make("option", { value, textContent, selected:value === output })));
      how.addEventListener("change", (event) => {
        event.stopPropagation();
        this.output = how.value;
        if (zone) this.save((settings) => { settings.control.zones[index].output = how.value; });
        else this.show();
      });
      rows.push(line("Spínání", how));
    }
    if (dries && !vent && zone) {
      const tank = make("select", { ariaLabel:"Plná nádobka" }, make("option", { value:"", textContent:"bez čidla" }),
        ...Object.values(this.hass.states).filter((state) => state.entity_id.startsWith("binary_sensor."))
          .map((state) => [state.entity_id, state.attributes.friendly_name ?? state.entity_id]).sort((left, right) => left[1].localeCompare(right[1], "cs"))
          .map(([value, textContent]) => make("option", { value, textContent, selected:value === zone.dry_tank })));
      tank.addEventListener("change", (event) => {
        event.stopPropagation();
        this.save((settings) => { settings.control.zones[index].dry_tank = tank.value; });
      });
      rows.push(line("Plná nádobka", tank));
    }
    if (zone && heats && on) rows.push(make("p", { className:"heat-room-now", textContent:this.roomNow(zone.id) }));
    if (zone && heats && output === "pwm") {
      const period = make("input", { type:"number", min:10, max:60, step:1, value:zone.period, ariaLabel:"Délka cyklu PWM (min)" });
      period.addEventListener("change", (event) => {
        event.stopPropagation();
        this.save((settings) => { settings.control.zones[index].period = Number(period.value); });
      });
      rows.push(line("Cyklus PWM", period, make("span", { textContent:"min" })));
    }
    if (zone && heats && !on && zone.heat !== false) rows.push(make("p", { className:"hint", textContent:"TH zóna potřebuje samostatný teploměr, teplota z hlavice nestačí." }));
    if (zone && !on && (!heats || zone.heat === false)) {
      const start = make("button", { type:"button", className:"action", textContent:"Zapnout regulátor" });
      start.addEventListener("click", () => this.save((settings) => { settings.control.zones[index][heats ? "heat" : run] = true; }));
      rows.push(line("Spínání", start));
    }
    if (zone) {
      const link = make("a", { href:"/smart-energy/nastaveni/mistnosti", textContent:`TH zóny → ${name}` });
      link.addEventListener("click", (click) => {
        click.preventDefault();
        history.pushState(null, "", link.getAttribute("href"));
        window.dispatchEvent(new CustomEvent("location-changed"));
      });
      rows.push(make("p", { className:"hint" }, heats ? "Teplotu, program a okna nastavíš v " : "Cíl, chování ze slunce a v NT a VT a ochrany nastavíš v ", link, "."));
    }
    const what = heats ? "topení" : cools ? "klimatizace" : "vlhkosti";
    const summary = !zone ? `Pravidlo 1: Regulátor ${what}, vyber TH zónu.`
      : `Pravidlo 1: Regulátor ${what} podle TH zóny ${name}, teď ${axisText(valueNow(zone[axis].rows, sunTimes(this.hass)) ?? null, heats || cools ? "°C" : "%")} podle časové osy${on ? "" : " (vypnutý)"}.`;
    const open = this.querySelector("details")?.open ?? true;
    this.replaceChildren(make("style", { textContent:ruleStyles }), make("details", { className:"zone-rule", open }, make("summary", { textContent:summary }), ...rows),
      ...head ? [make("details", { className:"zone-rule head-settings", open:this.querySelector(".head-settings")?.open ?? true }, make("summary", { textContent:"Nastavení hlavice" }), ...this.headSettings(zone, index))] : [],
      make("p", { className:"message heat-message", role:"status" }));
  }
}

// The tiles of the zones as a card of their own on a dashboard.
class SmartEnergyZones extends HTMLElement {
  constructor() {
    super();
    this.tiles = document.createElement("smart-energy-heating-zones");
    this.tiles.setAttribute("card", "");
    this.attachShadow({ mode:"open" }).append(this.tiles);
  }

  set data(value) { this.found = value?.heating; }

  // What the card on the dashboard has been set to show.
  set options(value) {
    this.tiles.options = value;
    this.tiles.live();
  }

  set hass(value) {
    this.tiles.hass = value;
    this.tiles.data = this.found;
    this.tiles.live();
  }
}

// The daily review is of the whole house, heating and consumption alike, so it has a page of its own.
class SmartEnergyHeatingReview extends HeatingPart {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const row = (label, control) => `<label class="form-row"><span>${label}</span> ${control}</label>`;
    this.innerHTML = `<style>
        smart-energy-heating-review { display:block; }
        .heat-review { margin-top:12px; padding:10px 14px; border:1px solid var(--energy-line); border-radius:12px; }
        .heat-review h3 { margin:0 0 6px; font-size:16px; } .heat-review .heat-warning { color:#ffc45e; font-weight:650; }
        smart-energy-heating-review .hint a { color:var(--primary-color); text-decoration:underline; }
        .heat-ai-valid { margin:4px 0 8px; text-align:end; font-size:13px; color:var(--success-color, #4caf50); }
        .heat-ai-steps { padding-inline-start:20px; } .heat-ai-steps li { margin:4px 0; }
        smart-energy-heating-settings .hint a { color:var(--primary-color); text-decoration:underline; }
      </style>
      <div class="heat-box heat-review"><h3>Denní vyhodnocení</h3><div><p class="hint">Načítám…</p></div></div>
      <p class="hint">HEM každé ráno shrne včerejší topení a spotřebu celého domu a po několika dnech upozorní, co bylo jinak než obvykle.
        Umí navrhnout jednu malou změnu a nastaví ji jen po tlačítku Použít. Upozornění na návrh posílá tam, kam chodí upozornění topení.</p>
      <details class="fold"><summary>Rada od AI</summary>
          <p class="hint">Funguje i bez AI. S AI k vyhodnocení přibude rada ušitá na tvůj dům. Klíč od Googlu získáš takhle:</p>
          <ol class="hint heat-ai-steps">
            <li>Otevři <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a> a přihlas se účtem Google.</li>
            <li>Klikni na „Create API key“ (Vytvořit klíč API) a klíč zkopíruj.</li>
            <li>Vlož ho sem dolů a stiskni Uložit klíč. Rada od AI se tím sama zapne.</li>
          </ol>
          <div class="form-grid">${row("Klíč od Googlu (Gemini)", '<input type="password" class="heat-ai-key" autocomplete="off" maxlength="200">')}</div>
          <p class="heat-ai-valid" hidden>✓ Klíč je platný</p>
          <div class="form-grid">${row("Přidat radu od AI", '<input type="checkbox" data-flag="review_ai">')}
            ${row("Povaha AI", '<select data-choice="ai_style"><option value="friendly">Přátelská</option><option value="funny">Vtipná</option><option value="professional">Profesionální</option><option value="factual">Stručná a věcná</option><option value="butler">Komorník</option></select>')}
            ${row("Upozornění říkat pokaždé jinak", '<input type="checkbox" data-flag="ai_notices">')}</div>
          <div class="buttons"><button type="button" class="action heat-ai-save">Uložit klíč</button>
            <button type="button" class="action heat-ai-test" hidden>Vyzkoušet klíč</button>
            <button type="button" class="action heat-ai-forget" hidden>Smazat klíč</button></div>
          <p class="hint heat-ai-state"></p>
          <p class="hint">Klíč zůstane jen v tomhle Home Assistantu a posílá se pouze Googlu. Než ho použiješ, přečti si
            <a href="https://aistudio.google.com/docs/terms" target="_blank" rel="noopener noreferrer">podmínky Googlu</a>: mluví o profesním využití a v Evropě můžou u aplikací vyžadovat placenou verzi.</p>
          <p class="hint">Jednou denně pošle Gemini (s tvým klíčem), jinak AI vybrané v HA pro úkoly, souhrn posledních dnů: plyn, starty kotle,
            teploty, vítr, elektřinu a spotřebu a spínání spotřebičů s jejich názvy. Navrhnout může nejkratší běh hořáku a překmit, prioritu auta
            a bojleru a u řízených spotřebičů prioritu, nejkratší chod a pauzu. Nic se nezmění bez tvého potvrzení a ochrany měniče nemění.</p>
          <p class="hint">Pro věty na nástěnce a upozornění jinými slovy dostává Google i teploty, vlhkost a okna v místnostech, názvy zařízení a čidel a texty upozornění. Poruchy a jiná naléhavá upozornění se nepřepisují.</p></details>
      <p class="message heat-message" role="status"></p>`;
    this.own((input) => {
      if (input.dataset.flag) this.save((settings) => { settings[input.dataset.flag] = input.checked; });
      else if (input.dataset.choice) this.save((settings) => { settings[input.dataset.choice] = input.value; });
    });
    this.find(".heat-ai-save").addEventListener("click", () => {
      const input = this.find(".heat-ai-key");
      if (input.value.trim()) this.saveKey(input.value.trim(), "Klíč uložen.");
    });
    this.find(".heat-ai-forget").addEventListener("click", () => this.saveKey("", "Klíč smazán."));
    this.find(".heat-ai-test").addEventListener("click", () => this.testKey());
  }

  show() {
    this.find('[data-flag="review_ai"]').checked = this.state.settings.review_ai;
    this.find('[data-flag="ai_notices"]').checked = this.state.settings.ai_notices;
    this.find('[data-choice="ai_style"]').value = this.state.settings.ai_style;
    this.find(".heat-ai-state").textContent = this.state.ai_key
      ? "Klíč je uložený. Z bezpečnostních důvodů se už neukazuje. První rada přijde po 3 celých dnech sledování."
      : "Žádný klíč uložený není.";
    this.find(".heat-ai-key").placeholder = this.state.ai_key ? "Uložený – sem jen nový klíč" : "";
    this.find(".heat-ai-test").hidden = !this.state.ai_key;
    this.find(".heat-ai-valid").hidden = !this.state.ai_key_ok;
    this.find(".heat-ai-forget").hidden = !this.state.ai_key;
    this.reviewRows(this.hass.states["sensor.smart_energy_heating"]?.attributes.review);
  }

  update(hass, data) {
    this.hass = hass;
    if (this.built && this.offsetParent !== null) this.reviewRows(data?.review);
  }

  async saveKey(key, done) {
    try {
      this.take(await this.call("smart_energy/heating/ai_key", { key }));
      this.find(".heat-ai-key").value = "";
      this.report(done);
      if (key) await this.testKey();
    } catch (err) { this.report(err.message || "Klíč se nepodařilo uložit.", true); }
  }

  async testKey() {
    this.report("Zkouším klíč u Googlu…");
    try {
      const state = await this.call("smart_energy/heating/ai_test");
      this.take(state);
      this.report(state.test.text, !state.test.ok);
    } catch (err) { this.report(err.message || "Klíč se nepodařilo vyzkoušet.", true); }
  }

  // Yesterday against the days before it, and the one change it proposes.
  reviewRows(review) {
    const box = this.find(".heat-review"), key = JSON.stringify(review ?? null);
    if (key === this.reviewDrawn) return;
    this.reviewDrawn = key;
    const title = review?.day ? "Denní vyhodnocení · " + czechDate(review.day) : "Denní vyhodnocení";
    box.querySelector("h3").textContent = title;
    if (!review) return box.querySelector("div").replaceChildren(make("p", { className:"hint", textContent:"Zatím není co vyhodnotit." }));
    const marks = { worse:"▼ ", better:"▲ " };
    const rows = review.findings.map((item) => make("p", { className:item.kind === "worse" ? "heat-warning" : "",
      textContent:(marks[item.kind] ?? "") + item.text }));
    if (review.advice) rows.push(make("p", { textContent:"AI: " + review.advice }));
    const { proposal } = review;
    if (proposal) {
      const answer = (label, apply) => {
        const button = make("button", { type:"button", className:"action", textContent:label });
        button.addEventListener("click", () => this.answerReview(proposal.id, apply));
        return button;
      };
      rows.push(make("p", { textContent:proposal.why }), make("p", {}, make("b", { textContent:proposal.text })),
        make("p", {}, answer("Použít", true), " ", answer("Nechat být", false)));
    }
    if (review.note) rows.push(make("p", { className:"hint", textContent:review.note }));
    box.querySelector("div").replaceChildren(...rows);
  }

  async answerReview(id, apply) {
    try {
      this.take(await this.call("smart_energy/heating/review", { proposal:id, apply }));
      this.report(apply ? "Nastaveno." : "Necháno beze změny.");
    } catch (err) {
      this.reviewDrawn = null;
      this.report(err.message || "Návrh se nepodařilo zpracovat.", true);
    }
  }
}

for (const [name, type] of [["smart-energy-heating-review", SmartEnergyHeatingReview], ["smart-energy-history", SmartEnergyHistory], ["smart-energy-heating-program", SmartEnergyHeatingProgram], ["smart-energy-heating-zones", SmartEnergyHeatingZones], ["smart-energy-heating-tank", SmartEnergyHeatingTank], ["smart-energy-heating-settings", SmartEnergyHeatingSettings], ["smart-energy-gas-prices", SmartEnergyGasPrices],
  ["smart-energy-heating-detail", SmartEnergyHeatingDetail], ["smart-energy-heating-boiler", SmartEnergyHeatingBoiler], ["smart-energy-zones", SmartEnergyZones], ["smart-energy-zone-rule", SmartEnergyZoneRule]]) {
  if (!customElements.get(name)) customElements.define(name, type);
}
