import { describeRule } from "./appliance-editor.js?v=2.8.0";
const format = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });
const display = (number, unit) => Number.isFinite(number) ? format.format(number) + " " + unit : "—";
const energyFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 });
const energy = (value, estimated) => Number.isFinite(value)
  ? (estimated ? "≈ " : "") + energyFormat.format(value) + " kWh" : "—";
const duration = (seconds) => Number.isFinite(seconds)
  ? seconds < 60 ? seconds + " s" : seconds < 3600 ? Math.floor(seconds / 60) + " min"
    : Math.floor(seconds / 3600) + " h " + Math.floor(seconds / 60) % 60 + " min"
  : "—";
const power = (watts) => Number.isFinite(watts) ? display(watts / 1000, "kW") : "—";

export function lastReading(value, previous, formatValue) {
  return !Number.isFinite(value) && Number.isFinite(previous) ? "Naposledy " + formatValue(previous) : formatValue(value);
}

export const boilerPresetLabels = { none: "Bez presetu", activity: "Aktivní", eco: "Úsporný", sleep: "Útlum" };
export const boilerActionLabels = { off: "Vypnutý", heating: "Ohřívá vodu", idle: "Čeká" };

function gauge(id, icon) {
  return `<span class="dial" data-dial="${id}" aria-hidden="true">
    <svg viewBox="0 0 56 40"><path d="M6 35a24 24 0 1 1 44 0" pathLength="100"/>
    <path class="needle" d="M6 35a24 24 0 1 1 44 0" pathLength="100"/></svg>
    <ha-icon icon="${icon}"></ha-icon></span>`;
}

function updateGauge(root, id, value, max) {
  const arc = root.querySelector(`[data-dial="${id}"]`);
  if (!arc) return;
  const ratio = Number.isFinite(value) && max > 0 ? Math.max(0, Math.min(100, value / max * 100)) : 0;
  arc.style.setProperty("--filled", ratio);
}

export const switchStyles = `
  button.hem-switch { position:relative; isolation:isolate; display:inline-block; box-sizing:border-box; flex:none;
    width:68px; height:32px; padding:0; border:1px solid #536173; border-bottom-color:#778597;
    border-radius:24px; color:#f3f5f8; background:linear-gradient(180deg,#050708,#111518 58%,#20262b);
    box-shadow:inset 0 4px 8px #000b,inset 0 -1px 0 #c1e0f433,0 3px 7px #04080f70;
    font:700 11px system-ui,sans-serif; letter-spacing:.075em; cursor:pointer; }
  button.hem-switch[aria-checked="true"] { border-color:#57b584; border-bottom-color:#8adcaa;
    background:linear-gradient(180deg,#075431,#147747 56%,#208657);
    box-shadow:inset 0 4px 8px #022617a6,inset 0 -1px 0 #d3ffe667,0 3px 9px #04080f70,0 0 13px #40dc8a35; }
  button.hem-switch::before { content:""; position:absolute; inset-block-start:4px; inset-inline-start:4px;
    width:22px; height:22px; border-radius:50%;
    background:radial-gradient(circle at 34% 23%,#fff,#eff6fb 26%,#c6d3e1 69%,#91a7bc);
    box-shadow:inset 0 1px 1px #fff,inset 0 -2px 3px #34485c66,0 3px 6px #000b; transition:transform 190ms ease; }
  button.hem-switch[aria-checked="true"]::before { transform:translateX(36px); }
  button.hem-switch:dir(rtl)[aria-checked="true"]::before { transform:translateX(-36px); }
  .hem-switch-state { position:absolute; inset-block:0; inset-inline-end:8px; display:grid; align-items:center;
    text-shadow:0 1px 2px #0008; }
  button.hem-switch[aria-checked="true"] .hem-switch-state { inset-inline:8px auto; }
  button.hem-switch:focus-visible { outline:2px solid #6acfa5; outline-offset:3px; }
  button.hem-switch:disabled { opacity:.5; cursor:default; }
  .hem-switch-row { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:10px; }
  .hem-switch-row > span { overflow-wrap:anywhere; }
  @media (prefers-reduced-motion: reduce) { button.hem-switch::before { transition:none; } }
`;

export function setSwitchState(button, enabled) {
  button.setAttribute("aria-checked", String(enabled === true));
  button.querySelector(".hem-switch-state").textContent = enabled === true ? "ON" : "OFF";
}

export const switchFace = '<span class="hem-switch-state" aria-hidden="true">OFF</span>';

const cardSurface = `
  ${switchStyles}
  :host { display:block; min-width:0; color:#eaf5ff; container-type:inline-size; }
  *, *::before { box-sizing:border-box; }
  .card { height:100%; padding:clamp(12px,3cqi,23px); border:1px solid #395c58; border-radius:16px; overflow:hidden;
    background:radial-gradient(ellipse at 42% 0%, #223d3c, #172c31 48%, #13242b);
    box-shadow:inset 0 1px 0 #b5d7ff32, 0 8px 18px #07131d60; }
  header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:5px 12px; }
  h2 { margin:0; font-size:17px; }
  .card-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
  .card-button { font:inherit; font-size:12px; color:#e7f2ff; background:#1b344c; border:1px solid #55748d;
    border-radius:8px; padding:5px 8px; cursor:pointer; }
  .card-button:disabled { opacity:.55; cursor:default; }
  .card-button[aria-pressed="true"] { background:#16794c; font-weight:650; }
  .card-button:focus-visible { outline:2px solid #a9e3ff; outline-offset:2px; }
  :host(:not([panel-controls])) .charge-profiles, :host(:not([panel-controls])) .step { display:none; }
  :host([hide-stats]) .card .charge-stats, :host([hide-tiles]) .card > .stats { display:none; }
  :host([hide-stats]) .card, :host([hide-tiles]) .card { min-height:0; }
  :host([panel-controls]) .card { cursor:pointer; }
  .garage, .tank-view { margin-top:0; }
  /* Compact cards of one height: the picture takes whatever room is left. */
  :host { height:100%; }
  .card { display:flex; flex-direction:column; padding:10px; border-top-right-radius:0; }
  .card > .diagram, .card > .garage, .card > .tank-view { flex:1 0 auto; margin-top:0; }
  .card > .diagram { display:flex; flex-direction:column; margin-top:0; }
  .card .diagram > .stage { flex:1 0 auto; }
  .card .stats { margin-top:8px; gap:6px; }
  .card .stats > div { padding:5px 9px; }
  .card .stats dd { font-size:15px; min-height:22px; margin-top:1px; }
  .card.vehicle-card .stats { grid-template-columns:repeat(3,minmax(0,1fr)); }
  .card.vehicle-card .stats dt ha-icon { display:none; }
  .card.vehicle-card .stats dd { font-size:13px; }
  .card .step { gap:3px; }
  .card .step button { min-width:26px; min-height:24px; }
  .card .charge-profiles { margin-top:8px; padding:3px; }
  .card .charge-profiles .card-button { min-height:32px; }
  .card .car-art { max-height:118px; }
  .card.boiler-card .tank-view { margin-top:0; min-height:120px; padding:6px; }
  .card.boiler-card .tank-view svg { max-height:130px; }
  [data-detail]:focus-visible { outline:2px solid #94dbff; outline-offset:2px; }
  .card .stats > div { padding:9px 11px; border-radius:12px; border:1px solid #6d94b544;
    background:linear-gradient(150deg,#22405a,#0e1f2f 70%); box-shadow:inset 0 1px 1px #d8efff33, 0 4px 9px #02070d99; }
  .card .stats dt { display:flex; align-items:center; gap:6px; }
  .card .stats dt ha-icon { --mdc-icon-size:15px; color:#94dbff; }
  .card .stats dd { display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:17px; min-height:28px; }
  .card .step { display:flex; gap:5px; }
  .card .step button { min-width:30px; min-height:28px; padding:0; font-size:17px; line-height:1; }
  .card [data-field="amps"] { white-space:nowrap; }
  .card dd:has(.step) { flex-wrap:wrap; row-gap:2px; }
  .card .charge-profiles { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:4px; margin-top:12px; padding:4px;
    border-radius:14px; border:1px solid #456581; background:#0b1b2bcc; box-shadow:inset 0 2px 6px #02070d99; }
  :host(:not([panel-controls])) .card .charge-profiles { display:none; }
  .card .charge-profiles .card-button { min-height:40px; font-weight:700; border-radius:10px; box-shadow:inset 0 1px 1px #d8efff33, 0 2px 5px #02070d99; }
  .card .profile-status:empty { display:none; }
  :host([panel-controls]) .card { cursor:pointer; }
  small, .secondary { color:#b8cbdc; font-size:11px; }
  strong { font-variant-numeric:tabular-nums; }
  ha-icon { color:var(--tone,#a5d6ff); --mdc-icon-size:24px; }
  .dial { position:relative; display:grid; place-items:center; width:48px; height:36px; --filled:0;
    filter:drop-shadow(0 1px 2px #081524); }
  small:empty { display:none; }
  .dial svg { position:absolute; inset:0; width:100%; height:100%; }
  .dial path { fill:none; stroke:#4a6882; stroke-width:3; stroke-linecap:round; }
  .dial .needle { stroke:var(--tone,#a5d6ff); stroke-dasharray:var(--filled) 100;
    opacity:clamp(0, var(--filled), 1); transition:stroke-dasharray .25s ease; }
  .dial ha-icon { --mdc-icon-size:19px; margin-top:5px; }
  @media (prefers-reduced-motion: reduce) { .dial .needle { transition:none; } }
`;

function bindCardDetail(element, name) {
  const card = element.shadowRoot.querySelector(".card");
  // A click anywhere opens the detail; a part with data-detail opens its own.
  const open = (event) => {
    if (!element.hasAttribute("panel-controls")) return;
    const path = event.composedPath();
    if (path.some((node) => node instanceof HTMLButtonElement)) return;
    const part = path.find((node) => node.dataset?.detail);
    element.dispatchEvent(new CustomEvent("hem-open-detail", { detail:part?.dataset.detail ?? name, bubbles:true, composed:true }));
  };
  card.addEventListener("click", open);
  card.addEventListener("keydown", (event) => {
    if ((event.key !== "Enter" && event.key !== " ") || !event.composedPath()[0].dataset?.detail) return;
    event.preventDefault();
    open(event);
  });
}

function updateFields(root, values) {
  for (const field of root.querySelectorAll("[data-field]")) {
    const value = values[field.dataset.field] ?? "";
    if (field.textContent !== value) field.textContent = value;
  }
}

function batteryGlyph(soc, charging) {
  if (!Number.isFinite(soc)) return "mdi:battery-unknown";
  const level = Math.min(100, Math.max(0, Math.round(soc / 10) * 10));
  if (charging) return "mdi:battery-charging" + (level === 100 ? "" : level === 0 ? "-outline" : "-" + level);
  return "mdi:battery" + (level === 100 ? "" : level === 0 ? "-outline" : "-" + level);
}

const wire = (id, path) => `<g data-wire="${id}">
  <path class="track" d="${path}"/><path class="pulse" d="${path}"/></g>`;

class SmartEnergySolar extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode:"open" });
    root.innerHTML = `<style>
      ${cardSurface}
      .stage { position:relative; height:clamp(290px,72cqi,320px); }
      .loads { position:relative; height:136px; margin:-12px 0 10px; }
      .loads .node { top:88px; height:106px; align-content:start; }
      .loads .wallbox { --x:13%; }
      .loads .boiler { --x:36.5%; }
      .loads .monitored { --x:60%; }
      .loads .other { --x:84%; }
      .loads[data-grid] .circuit g { --flow:#ffd38b; }
      .loads .node .name { position:static; width:auto; height:auto; clip-path:none; overflow:visible; font-size:10px; }
      .loads .monitored { cursor:pointer; }
      .loads .monitored:hover { border-color:#4d6985; }
      .loads .monitored:focus-visible { outline:2px solid #94dbff; outline-offset:2px; }
      .usage { width:min(calc(100vw - 28px),460px); max-height:calc(100dvh - 28px); overflow:auto; box-sizing:border-box;
        padding:17px; color:#f1f7fd; border:1px solid #395c58; border-radius:18px; box-shadow:0 24px 60px #000c;
        background:radial-gradient(ellipse at 42% 0%,#223d3c,#172c31 45%,#112027); }
      .usage::backdrop { background:#060b14bd; }
      .usage header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:11px; }
      .usage h3 { margin:0; font-size:17px; }
      .usage button { background:#263b50; color:inherit; border:1px solid #557490; border-radius:8px; cursor:pointer;
        padding:6px 10px; font:inherit; }
      .usage ol { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
      .usage li { display:grid; grid-template-columns:22px minmax(0,1fr) 96px; align-items:center; gap:2px 10px;
        padding:7px 11px; border-radius:10px; border:1px solid #6d94b544;
        background:linear-gradient(150deg,#22405a,#122437 70%); }
      .usage li ha-icon { --mdc-icon-size:20px; grid-row:span 2; }
      .usage .what { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; }
      .usage .used { font-size:13px; font-weight:700; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
      .usage .share { height:4px; border-radius:2px; background:#0b1b2b; overflow:hidden; }
      .usage .share i { display:block; height:100%; background:#85deff; }
      .usage .now { font-size:11px; color:#b8cbdc; text-align:right; white-space:nowrap; }
      .usage .total { display:flex; justify-content:space-between; margin:11px 2px 0; font-weight:700; font-size:13px; }
      .relay { position:absolute; left:60%; top:19%; transform:translate(-50%,-50%); z-index:2; width:40px; display:grid; justify-items:center; }
      .relay svg { width:40px; height:18px; overflow:visible; }
      .relay path { fill:none; stroke:var(--contact,#8aa3b6); stroke-width:2.6; stroke-linecap:round; display:none; }
      .relay circle { fill:#142638; stroke:var(--contact,#8aa3b6); stroke-width:1.6; }
      .relay small { position:absolute; top:17px; font-size:9px; font-weight:700; color:var(--contact,#8aa3b6); }
      .relay[data-state="closed"] { --contact:#85deff; }
      .relay[data-state="closed"] .closed, .relay[data-state="open"] .open, .relay[data-state="unknown"] .unknown { display:inline; }
      .relay .unknown { stroke-dasharray:2 3; }
      .diagram { position:relative; margin:9px 0 0; border-radius:14px;
        background:radial-gradient(ellipse,#203c51,#0e2031 74%); border:1px solid #4d6985;
        box-shadow:inset 0 0 24px #060e18a8; }
      .circuit { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
      .track,.pulse { fill:none; stroke:#607b91; stroke-width:2; vector-effect:non-scaling-stroke;
        stroke-linecap:round; stroke-linejoin:round; }
      .circuit g { --flow:#85deff; }
      .circuit g[data-wire="pv"], .circuit g[data-wire="battery"] { --flow:#bcf08b; }
      .circuit g[data-wire^="bypass"] { --flow:#ffd38b; }
      .pulse { visibility:hidden; stroke:var(--flow); stroke-width:3; stroke-dasharray:3 10; }
      g[data-direction] .track { stroke:var(--flow); opacity:.58; }
      g[data-direction] .pulse { visibility:visible; animation:flow .95s linear infinite; }
      g[data-direction="reverse"] .pulse { animation-direction:reverse; }
      g[data-selected]:not([data-direction]) .track { stroke:#dbc08e; }
      g[data-wire^="bypass"] .track { stroke-dasharray:4 4; }
      @keyframes flow { to { stroke-dashoffset:-26; } }
      .node { position:absolute; left:var(--x); top:var(--y); transform:translate(-50%,-50%);
        width:28%; height:96px; padding:5px 4px; display:grid; justify-items:center; align-content:center;
        text-align:center; gap:2px; border-radius:11px; background:linear-gradient(145deg,#24435c,#142638);
        border:1px solid #6287a355; box-shadow:inset 0 1px 1px #acd8ff35,0 4px 10px #06111eb3;
        font-size:11px; line-height:1.13; }
      [hidden] { display:none !important; }
      :host([panel-controls]) .card { cursor:pointer; }
  .garage, .tank-view { margin-top:0; }
  /* Compact cards of one height: the picture takes whatever room is left. */
  :host { height:100%; }
  .card { display:flex; flex-direction:column; padding:10px; border-top-right-radius:0; }
  .card > .diagram, .card > .garage, .card > .tank-view { flex:1 0 auto; margin-top:0; }
  .card > .diagram { display:flex; flex-direction:column; margin-top:0; }
  .card .diagram > .stage { flex:1 0 auto; }
  .card .stats { margin-top:8px; gap:6px; }
  .card .stats > div { padding:5px 9px; }
  .card .stats dd { font-size:15px; min-height:22px; margin-top:1px; }
  .card.vehicle-card .stats { grid-template-columns:repeat(3,minmax(0,1fr)); }
  .card.vehicle-card .stats dt ha-icon { display:none; }
  .card.vehicle-card .stats dd { font-size:13px; }
  .card .step { gap:3px; }
  .card .step button { min-width:26px; min-height:24px; }
  .card .charge-profiles { margin-top:8px; padding:3px; }
  .card .charge-profiles .card-button { min-height:32px; }
  .card .car-art { max-height:118px; }
  .card.boiler-card .tank-view { margin-top:0; min-height:120px; padding:6px; }
  .card.boiler-card .tank-view svg { max-height:130px; }
  [data-detail]:focus-visible { outline:2px solid #94dbff; outline-offset:2px; }
      .node:not(.inverter) { background:none; border-color:transparent; box-shadow:none;
        text-shadow:0 1px 3px #06111e, 0 0 6px #06111e; }
      .node .name { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
      .node strong { font-size:clamp(12px,3.8cqi,18px); white-space:nowrap; }
      .node small { line-height:1.14; font-size:10px; max-width:100%; overflow-wrap:anywhere; }
      .node .dial { width:50px; height:34px; filter:drop-shadow(0 3px 3px #02070d); }
      .node .dial::before { content:""; position:absolute; left:50%; top:6px; width:28px; height:28px; transform:translateX(-50%); border-radius:50%;
        background:radial-gradient(circle at 34% 28%,#6d9cc2,#2a4a66 48%,#0c1b29);
        box-shadow:0 3px 6px #02070dcc, inset 0 1px 2px #d8efff88, inset 0 -3px 5px #02070d99; }
      .node .dial path { stroke-width:5; stroke:#2c4a63; }
      .node .dial .needle { stroke:var(--tone,#a5d6ff); filter:drop-shadow(0 0 3px var(--tone,#a5d6ff)); }
      .node .dial ha-icon { --mdc-icon-size:17px; position:relative; margin-top:6px; }
      .diagram .inverter { border-color:#8fc3ea77; background:linear-gradient(150deg,#3a6488,#1d374f 45%,#0d1c2b);
        box-shadow:inset 0 2px 1px #d8efff55, inset 0 -4px 8px #02070d88, 0 8px 16px #02070dcc; }
      .diagram .chip { box-shadow:inset 0 1px 1px #d8efff44, 0 3px 6px #02070dcc; }
      .node > ha-icon { --mdc-icon-size:21px; }
      .ats-switch { position:absolute; left:50%; top:5px; transform:translateX(-50%); width:56px; height:34px; overflow:visible; }
      .ats-text { position:absolute; left:calc(50% + 8px); top:44px; width:calc(50% - 6px); display:grid; gap:1px; text-align:left; }
      .ats-text small { text-align:left; }
      .ats-switch .lab { font-size:8.5px; font-weight:700; fill:#7f9bb0; text-anchor:middle; }
      .ats-switch .pole { fill:#142638; stroke:#6c8aa1; stroke-width:1.6; }
      .ats-switch .blade, .ats-switch .blade-pulse { display:none; fill:none; stroke-linecap:round; }
      .ats-switch .blade { stroke:var(--contact,#8aa3b6); stroke-width:3.4; }
      .ats-switch .blade-pulse { stroke:#fff; stroke-width:1.6; stroke-dasharray:2 6; opacity:.9; }
      .ats-switch .blade-open { stroke-dasharray:2 3; opacity:.55; }
      .ats[data-position="inverter"] { --contact:#85deff; }
      .ats[data-position="grid"] { --contact:#ffd38b; }
      .ats[data-position="inverter"] .blade-in, .ats[data-position="grid"] .blade-grid,
      .ats[data-position="unknown"] .blade-open { display:inline; }
      .ats[data-position="inverter"] .pole-in, .ats[data-position="grid"] .pole-grid,
      .ats[data-position="inverter"] .pole-common, .ats[data-position="grid"] .pole-common {
        fill:var(--contact); stroke:var(--contact); }
      .ats[data-position="inverter"] .lab:first-of-type, .ats[data-position="grid"] .lab:last-of-type { fill:var(--contact); }
      .ats:not([data-flow]) .blade-pulse { display:none !important; }
      .ats[data-flow] .blade-pulse { animation:ats-flow .8s linear infinite; }
      @keyframes ats-flow { to { stroke-dashoffset:-16; } }
      .inverter .inverter-status, .inverter .inverter-alarm { display:-webkit-box; -webkit-box-orient:vertical;
        -webkit-line-clamp:2; overflow:hidden; }
      .inverter .inverter-status:empty, .inverter .inverter-alarm:empty { display:none; }
      .pv { --x:19%; --y:16%; --tone:#c6f497; }
      .grid { --x:81%; --y:16%; }
      .node .tariff-now { color:#ffd38b; font-weight:650; white-space:nowrap; }
      .node .tariff-now[data-low] { color:#c6f497; }
      .node .tariff-now:empty { display:none; }
      .battery { --x:19%; --y:84%; --tone:#aff1ad; }
      .inverter { --x:50%; --y:50%; --tone:#94dbff; }
      .ats { --x:81%; --y:50%; --tone:#ffd38b; }
      .house { --x:81%; --y:84%; --tone:#9edbff; }
      .house[data-grid] { --tone:#ffd38b; }
      .node[data-tone="idle"] { --tone:#7f95a6; }
      .node[data-tone="solar"] { --tone:#c6f497; }
      .node[data-tone="grid"] { --tone:#ffd38b; }
      .node[data-tone="export"] { --tone:#85deff; }
      .node[data-tone="inverter"] { --tone:#94dbff; }
      .node[data-tone="discharge"] { --tone:#ffb86b; }
      .node[data-tone="warn"] { --tone:#ffcf70; }
      .node[data-tone="fault"] { --tone:#ff9b82; }
      .node ha-icon { transition:color .3s ease; }
      .node[data-tone="alert"] { --tone:#ffb067; }
      .chip { position:absolute; transform:translate(-50%,-50%); z-index:2; padding:1px 6px; border-radius:9px;
        background:#0e2031ee; border:1px solid #6287a388; color:#eaf5ff; font-size:10px; font-weight:650;
        line-height:1.3; white-space:nowrap; font-variant-numeric:tabular-nums; }
      .chip:empty { display:none; }
      .chip-pv { left:19%; top:35%; border-color:#bcf08b99; }
      .chip-grid { left:50%; top:31%; border-color:#85deff99; }
      .chip-battery { left:35%; top:70%; border-color:#bcf08b99; }
      .chip-house { left:81%; top:65.5%; border-color:#ffd38b99; }
      .inverter-status { color:#d5ecff; font-weight:650; overflow-wrap:anywhere; }
      .inverter-alarm { color:#ffd59e; overflow-wrap:anywhere; }
      .inverter[data-alarm="fault"] .inverter-status, .inverter[data-alarm="fault"] .inverter-alarm { color:#ffc27a; }
      .battery-daily { display:flex; flex-wrap:wrap; justify-content:center; gap:0 4px; }
      .battery-daily small { color:#c6e8cb; }
      .house .eps-detail { color:#baddf3; font-variant-numeric:tabular-nums; }
      .house .eps-detail:empty { display:none; }
      .card[data-warning] .house .eps-detail { color:#ffc084; }
      @media (prefers-reduced-motion: reduce) { g[data-direction] .pulse, .ats[data-flow] .blade-pulse { animation:none; } }
      </style><section class="card" aria-label="Solár, měnič a ATS">
      <div class="diagram" data-detail="solar" tabindex="0" role="group" aria-label="Toky energie v domě, otevřít detail">
        <div class="stage">
        <svg class="circuit" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${wire("pv","M19 28 V42 Q19 50 27 50 H36")}
          ${wire("grid","M72 19 H56 Q50 19 50 25 V37")}
          ${wire("battery","M50 64 V66 Q50 70 44 70 H26 Q19 70 19 73 V74")}
          ${wire("eps","M61 41 H74.7")}
          ${wire("eps-direct","M61 50 H74 Q81 50 81 58 V72")}
          ${wire("house","M81 47.2 V72")}
          ${wire("bypass-in","M86.3 28 V40.2")}
          ${wire("bypass-out","M81 47.2 V72")}
        </svg>
        <div class="relay" data-state="unknown" role="img" aria-label="Relé GRID">
          <svg viewBox="0 0 40 18"><rect x="5" y="3" width="30" height="12" fill="#14293b"/>
            <path class="closed" d="M8 9 H32"/><path class="open" d="M8 9 L29 1"/><path class="unknown" d="M8 9 L30 4"/>
            <circle cx="8" cy="9" r="2.6"/><circle cx="32" cy="9" r="2.6"/></svg><small>GRID</small></div>
        <div class="node pv">${gauge("pv", "mdi:solar-power-variant")}
          <span class="name">FVE</span><strong data-field="pv"></strong><small data-field="pv-today"></small><small data-field="pv-forecast"></small></div>
        <div class="node grid">${gauge("grid", "mdi:transmission-tower")}
          <span class="name">Síť</span><strong data-field="grid"></strong><small data-field="grid-detail"></small><small class="tariff-now" data-field="tariff"></small></div>
        <div class="node inverter"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon>
          <span class="name">Měnič</span><small class="inverter-status" data-field="inverter-status"></small>
          <small class="inverter-alarm" data-field="inverter-alarm"></small></div>
        <div class="node ats" data-position="unknown">
          <svg class="ats-switch" viewBox="0 0 56 34" role="img" aria-label="Poloha ATS není potvrzená">
            <text class="lab" x="10" y="6">EPS</text><text class="lab" x="46" y="6">SÍŤ</text>
            <path class="blade blade-in" d="M28 29 L10 11"/><path class="blade blade-grid" d="M28 29 L46 11"/>
            <path class="blade blade-open" d="M28 29 V17"/>
            <path class="blade-pulse blade-in" d="M10 11 L28 29"/><path class="blade-pulse blade-grid" d="M46 11 L28 29"/>
            <circle class="pole pole-in" cx="10" cy="11" r="2.8"/><circle class="pole pole-grid" cx="46" cy="11" r="2.8"/>
            <circle class="pole pole-common" cx="28" cy="29" r="3"/>
          </svg>
          <div class="ats-text"><span>ATS</span><small data-field="ats"></small></div></div>
        <span class="chip chip-pv" data-field="chip-pv"></span>
        <span class="chip chip-grid" data-field="chip-grid"></span>
        <span class="chip chip-battery" data-field="chip-battery"></span>
        <span class="chip chip-house" data-field="chip-house"></span>
        <div class="node battery">${gauge("battery", "mdi:battery-unknown")}
          <span class="name">Baterie</span><strong data-field="soc"></strong><small data-field="battery"></small>
          <div class="battery-daily"><small title="Dnes do baterie" data-field="battery-plus"></small>
          <small title="Dnes z baterie" data-field="battery-minus"></small></div></div>
        <div class="node house">${gauge("house", "mdi:home-lightning-bolt-outline")}
          <span class="name">Dům</span><strong data-field="house"></strong><small data-field="house-today"></small>
          <small class="eps-detail" data-field="eps"></small>
          <small class="eps-detail" data-field="limit"></small></div>
      </div>
      <div class="loads">
        <svg class="circuit" viewBox="0 0 100 136" preserveAspectRatio="none" aria-hidden="true">
          ${wire("load-wallbox","M81 0 V22 Q81 28 75 28 H19 Q13 28 13 34 V38")}
          ${wire("load-boiler","M81 0 V22 Q81 28 75 28 H42.5 Q36.5 28 36.5 34 V38")}
          ${wire("load-monitored","M81 0 V22 Q81 28 75 28 H66 Q60 28 60 34 V38")}
          ${wire("load-other","M81 0 V22 Q81 28 82.5 29 Q84 31 84 34 V38")}
        </svg>
        <div class="node wallbox" data-detail="vehicle" tabindex="0" role="button">${gauge("wallbox", "mdi:ev-station")}
          <strong data-field="wallbox"></strong><span class="name">Auto</span><small data-field="wallbox-today"></small><small data-field="car"></small></div>
        <div class="node boiler" data-detail="boiler" tabindex="0" role="button">${gauge("boiler", "mdi:water-boiler")}
          <strong data-field="boiler"></strong><span class="name">Bojler</span><small data-field="boiler-today"></small><small data-field="boiler-temp"></small></div>
        <div class="node monitored" tabindex="0" role="button" aria-haspopup="dialog"
          title="Zařízení podle dnešní spotřeby">${gauge("monitored", "mdi:devices")}
          <strong data-field="monitored"></strong><span class="name">Sledované</span><small data-field="monitored-today"></small></div>
        <div class="node other">${gauge("other", "mdi:power-socket-eu")}
          <strong data-field="other"></strong><span class="name">Ostatní</span><small data-field="other-today"></small></div>
      </div>
      </div>
      </section>
      <dialog class="usage" aria-labelledby="usage-title">
        <header><h3 id="usage-title">Dnešní spotřeba zařízení</h3><button type="button">Zavřít</button></header>
        <ol></ol>
        <p class="total"><span>Celkem</span><span class="sum"></span></p>
      </dialog>`;
    bindCardDetail(this, "solar");
    this.usage = root.querySelector(".usage");
    const monitored = root.querySelector(".node.monitored");
    // The list is for reading only, so it opens without the panel's controls too.
    const openUsage = (event) => {
      event.stopPropagation();
      event.preventDefault();
      this.drawUsage();
      if (!this.usage.open) this.usage.showModal();
    };
    monitored.addEventListener("click", openUsage);
    monitored.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") openUsage(event);
    });
    this.usage.querySelector("button").addEventListener("click", () => this.usage.close());
    this.usage.addEventListener("click", (event) => { if (event.target === this.usage) this.usage.close(); });
    this.wires = Object.fromEntries([...root.querySelectorAll("[data-wire]")].map((item) => [item.dataset.wire, item]));
  }

  set readings({ ev, boiler, outlets, states = {}, powerEntities = {} }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    // What the house takes beyond the wallbox, the boiler and the watched appliances; all sit behind the same output.
    const rest = (total, ...parts) => Number.isFinite(total) && parts.every(Number.isFinite)
      ? Math.max(0, parts.reduce((left, part) => left - part, total)) : null;
    const has = (key) => data.devices?.[key] !== false;
    const inferredInverter = inverterByLoad(data);
    const source = inferredInverter ? "FVE"
      : data.ats_house_source ?? (data.ats_confirmed || data.ats_has_relay === false ? data.actual_source : null);
    const house = source === "síť" ? data.house_bypass_w ?? data.house_estimate_w : source === "FVE" ? data.eps_w : null;
    // The boiler's socket may be on the appliance list too; it is counted as the boiler.
    const watched = (outlets?.outlets ?? []).filter((item) => item.entity !== powerEntities.thermostat);
    const add = (values) => values.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
    const monitoredWatts = watched.length ? add(watched.map((item) => item.measured_w)) : null;
    this.watched = watched.map((item) => {
      const config = item.automation ?? {};
      const attributes = states[item.entity]?.attributes ?? {};
      const name = config.name || attributes.friendly_name || item.entity;
      const look = applianceLook(name, attributes);
      return { name, icon:config.icon || look[0], color:config.icon_color || look[1],
        watts:item.measured_w, ...usedToday(item, states) };
    });
    const monitoredToday = watched.length ? add(this.watched.map((item) => item.kwh)) : null;
    if (this.usage.open) this.drawUsage();
    // A meter resting at zero stops reporting, yet an idle wallbox or boiler takes nothing.
    const carWatts = data.ev_w ?? (data.vehicle_charging === false ? 0 : null);
    const boilerWatts = boiler?.boiler_w ?? (boiler?.heating === false ? 0 : null);
    const otherWatts = rest(house, has("has_wallbox") ? carWatts : 0, has("has_boiler") ? boilerWatts : 0,
      monitoredWatts ?? 0);
    const partsToday = [has("has_wallbox") ? data.statistics?.today_kwh : 0,
      has("has_boiler") ? boiler?.statistics?.today_kwh : 0, monitoredToday ?? 0];
    // A house total smaller than its own parts was not measured the whole day.
    const incomplete = add(partsToday) > data.house_statistics?.today_kwh + .1;
    const today = (kwh, estimated) => Number.isFinite(kwh) ? energy(kwh, estimated) : "";
    const carSoc = Number.isFinite(data.vehicle_soc) ? data.vehicle_soc : data.vehicle_soc_last;
    const carState = data.vehicle_fault ? "Porucha" : data.vehicle_connected === false ? "Odpojeno"
      : data.vehicle_charging === true ? "Nabíjí" : data.vehicle_connected === true ? "Připojeno" : "";
    const tank = states[powerEntities.thermostat]?.attributes ?? {};
    const degrees = (value) => value != null && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null;
    const now = degrees(tank.current_temperature ?? boiler?.current_temperature);
    const aim = degrees(tank.temperature ?? boiler?.target_temperature);
    const tankText = now === null && aim === null ? "" : (now ?? "?") + " → " + (aim ?? "?") + " °C";
    const loads = {
      other: { watts:otherWatts, max:data.eps_limit_w },
      wallbox: data.devices?.has_wallbox === false ? null : { watts:carWatts, max:11000 },
      boiler: data.devices?.has_boiler === false ? null : { watts:boilerWatts, max:3000 },
      monitored: watched.length ? { watts:monitoredWatts, max:data.eps_limit_w } : null,
    };
    for (const [id, load] of Object.entries(loads)) {
      const node = root.querySelector(".node." + id);
      const drawing = load?.watts > 5;
      node.hidden = !load;
      this.wires["load-" + id].style.display = load ? "" : "none";
      if (drawing) this.wires["load-" + id].dataset.direction = "forward";
      else this.wires["load-" + id].removeAttribute("data-direction");
      node.dataset.tone = drawing ? "inverter" : "idle";
      updateGauge(root, id, load?.watts, load?.max);
    }
    root.querySelector(".loads").hidden = !loads.wallbox && !loads.boiler && !loads.monitored;
    // Without anything measured on its own everything is just the house.
    const relay = root.querySelector(".relay");
    relay.hidden = !(data.grid_relay_shown ?? data.ats_has_relay === true);
    relay.dataset.state = data.grid_relay_on === true ? "closed" : data.grid_relay_on === false ? "open" : "unknown";
    relay.setAttribute("aria-label", "Relé GRID: " + { closed:"sepnuté", open:"rozepnuté", unknown:"stav neznámý" }[relay.dataset.state]);
    const { eps_w: eps, eps_limit_w: limit, pv_w: pv, battery_power_w: battery, grid_power_w: grid } = data;
    const bypass = data.house_bypass_w ?? data.house_estimate_w;
    const position = data.ats_house_source ?? (data.ats_confirmed ? data.actual_source : null);
    const inferredGrid = gridByVoltage(data);
    const fromGrid = position === "síť" || inferredGrid;
    const fromInverter = inferredInverter || position === "FVE" || (!data.ats_has_relay && data.actual_source === "FVE" && !position);
    const houseWatts = fromGrid ? bypass : fromInverter ? eps : null;
    // Without a main meter the house on the grid is an estimate and is marked as one.
    const estimated = fromGrid && !Number.isFinite(data.house_bypass_w) && Number.isFinite(data.house_estimate_w);
    const gridWatts = estimated ? data.house_estimate_w + Math.max(0, grid || 0)
      : Number.isFinite(grid) ? Math.abs(grid) : null;
    const about = (watts) => (estimated ? "≈ " : "") + power(watts);
    // With no meter for the house, what the measured parts draw still shows where it comes from.
    const drawn = add([loads.wallbox?.watts, loads.boiler?.watts, loads.monitored?.watts]);
    const feeding = Number.isFinite(houseWatts) ? houseWatts > 0 : drawn > 5;
    root.querySelector(".loads").toggleAttribute("data-grid", fromGrid);
    if (fromGrid) {
      for (const node of root.querySelectorAll('.loads .node[data-tone="inverter"]')) node.dataset.tone = "grid";
    }
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const warning = data.inverter_alarm === true || (hasLoad && eps >= limit - (data.eps_reserve_w ?? 0));
    const directions = {
      pv: pv > 0 && "forward",
      grid: grid > 0 ? "forward" : grid < 0 && "reverse",
      battery: battery > 0 ? "forward" : battery < 0 && "reverse",
      eps: fromInverter && feeding && "forward",
      "eps-direct": fromInverter && feeding && "forward",
      house: fromInverter && feeding && "forward",
      "bypass-in": fromGrid && feeding && "forward",
      "bypass-out": fromGrid && feeding && "forward",
    };
    for (const [id, direction] of Object.entries(directions)) {
      if (direction) this.wires[id].dataset.direction = direction;
      else this.wires[id].removeAttribute("data-direction");
    }
    const hasBattery = data.devices?.has_battery !== false;
    root.querySelector(".node.battery").hidden = !hasBattery;
    root.querySelector(".chip-battery").hidden = !hasBattery;
    this.wires.battery.style.display = hasBattery ? "" : "none";
    const showAts = data.devices?.has_ats !== false && (data.ats_has_relay !== false || Boolean(position));
    root.querySelector(".ats").hidden = !showAts;
    for (const id of ["bypass-in", "bypass-out"]) {
      this.wires[id].style.display = showAts ? "" : "none";
      this.wires[id].toggleAttribute("data-selected", fromGrid);
    }
    this.wires.house.style.display = showAts && !fromGrid ? "" : "none";
    this.wires.eps.style.display = showAts ? "" : "none";
    this.wires["eps-direct"].style.display = showAts ? "none" : "";
    this.wires["bypass-out"].style.display = showAts && fromGrid ? "" : "none";
    root.querySelector(".house").toggleAttribute("data-grid", fromGrid);
    // Icon colour follows the state of each part: grey is idle, colour means energy is flowing.
    const flows = (value) => Number.isFinite(value) && value > 0;
    const alarmStatus = data.inverter_alarm === true ? "fault" : data.inverter_alarm_status;
    const tones = {
      ".pv": flows(pv) ? "solar" : "idle",
      ".grid": (fromGrid && flows(bypass)) || flows(grid) ? "grid" : grid < 0 ? "export" : "idle",
      ".inverter": alarmStatus === "fault" ? "alert" : alarmStatus === "warning" || alarmStatus === "unknown" ? "warn"
        : flows(pv) || flows(eps) || flows(battery) ? "inverter" : "idle",
      ".battery": Number.isFinite(data.battery_soc) && data.battery_soc < 10 ? "fault"
        : Number.isFinite(data.battery_soc) && data.battery_soc < 20 ? "warn"
          : flows(battery) ? "solar" : battery < 0 ? "discharge" : "idle",
      ".house": fromGrid ? "grid" : fromInverter ? "inverter" : "idle",
    };
    for (const [selector, value] of Object.entries(tones)) root.querySelector(selector).dataset.tone = value;
    const ats = root.querySelector(".ats");
    ats.dataset.position = fromGrid ? "grid" : fromInverter ? "inverter" : "unknown";
    ats.toggleAttribute("data-flow", (fromGrid || fromInverter) && feeding);
    ats.querySelector(".ats-switch").setAttribute("aria-label", fromGrid
      ? "ATS: dům je napájený ze sítě přes bypass" : fromInverter
        ? "ATS: dům je napájený z výstupu měniče EPS" : "Poloha ATS není potvrzená");
    const inverter = root.querySelector(".inverter");
    inverter.dataset.alarm = data.inverter_alarm_status ?? "";
    const alarmLabel = { fault:"Porucha", warning:"Varování", normal:"Bez alarmu",
      unknown:"Alarm neověřený" }[data.inverter_alarm_status] ?? "";
    const alarmInfo = data.inverter_alarm_status === "normal" ? "" :
      data.inverter_warning || data.inverter_alarm_text || (data.inverter_alarm_code != null ? String(data.inverter_alarm_code) : "");
    root.querySelector('[data-dial="battery"] ha-icon').setAttribute("icon", batteryGlyph(data.battery_soc, battery > 0));
    updateGauge(root, "pv", pv, data.pv_capacity_w);
    // Without a grid meter the bypass shows what the house takes from the grid.
    updateGauge(root, "grid", gridWatts ?? (fromGrid ? bypass : null), data.grid_capacity_w);
    updateGauge(root, "battery", data.battery_soc, 100);
    updateGauge(root, "house", fromGrid ? null : eps, limit);
    root.querySelector(".card").toggleAttribute("data-warning", warning);
    inverter.querySelector(".inverter-status").title = data.inverter_status || alarmLabel;
    inverter.querySelector(".inverter-alarm").title = alarmInfo;
    root.querySelector(".tariff-now").toggleAttribute("data-low", data.tariff_low === true);
    updateFields(root, {
      tariff: tariffText(data),
      wallbox: power(carWatts), boiler: power(boilerWatts), other: power(otherWatts),
      monitored: power(monitoredWatts), "monitored-today": today(monitoredToday, true),
      "wallbox-today": today(data.statistics?.today_kwh, data.statistics?.estimated),
      "boiler-today": today(boiler?.statistics?.today_kwh, boiler?.statistics?.estimated),
      "other-today": today(data.other_statistics?.today_kwh, true),
      car: [Number.isFinite(carSoc) ? display(carSoc, "%") : "", carState].filter(Boolean).join(" · "),
      "boiler-temp": tankText,
      "chip-pv": flows(pv) ? power(pv) : "",
      "chip-grid": flows(Math.abs(grid)) ? power(Math.abs(grid)) : "",
      "chip-battery": flows(Math.abs(battery)) ? power(Math.abs(battery)) : "",
      "chip-house": flows(houseWatts) ? power(houseWatts) : "",
      pv: power(pv),
      "pv-today": Number.isFinite(data.pv_statistics?.today_kwh)
        ? energy(data.pv_statistics.today_kwh, data.pv_statistics.estimated) : "",
      "pv-forecast": Number.isFinite(data.pv_forecast_today_kwh) ? "Odhad " + energy(data.pv_forecast_today_kwh, false) : "",
      grid: about(gridWatts),
      "grid-detail": Number.isFinite(data.grid_statistics?.today_kwh)
        ? energy(data.grid_statistics.today_kwh, data.grid_statistics.estimated) : "",
      "house-today": !incomplete && Number.isFinite(data.house_statistics?.today_kwh)
        ? energy(data.house_statistics.today_kwh, data.house_statistics.estimated) : "",
      "inverter-status": data.inverter_status || alarmLabel || "Stav neznámý",
      "inverter-alarm": alarmInfo || (data.inverter_status && data.inverter_alarm_status !== "normal" ? alarmLabel : ""),
      soc: display(data.battery_soc, "%"),
      battery: Number.isFinite(battery) ? (battery > 0 ? "▼ " : battery < 0 ? "▲ " : "") + power(Math.abs(battery)) : "Výkon neznámý",
      "battery-plus": Number.isFinite(data.battery_charge_today_kwh) ? "↓ " + energy(data.battery_charge_today_kwh, false) : "",
      "battery-minus": Number.isFinite(data.battery_discharge_today_kwh) ? "↑ " + energy(data.battery_discharge_today_kwh, false) : "",
      ats: inferredGrid ? "Bypass · odhad" : fromGrid ? "Bypass · síť" : inferredInverter ? "Měnič · odhad"
        : position === "FVE" ? "Měnič / EPS" : "—",
      house: about(houseWatts),
      eps: "",
      limit: hasLoad && !fromGrid
        ? (eps > limit ? "Překročen limit EPS" : "") : "",
    });
  }

  // The watched appliances, the biggest consumer of the day first.
  drawUsage() {
    const items = [...this.watched ?? []].sort((a, b) =>
      (b.kwh ?? -1) - (a.kwh ?? -1) || (b.watts ?? -1) - (a.watts ?? -1) || a.name.localeCompare(b.name, "cs"));
    const most = Math.max(0, ...items.map((item) => item.kwh ?? 0));
    const element = (tag, className, text = "") => {
      const node = document.createElement(tag);
      node.className = className;
      node.textContent = text;
      return node;
    };
    this.usage.querySelector("ol").replaceChildren(...items.map((item) => {
      const row = document.createElement("li");
      const icon = document.createElement("ha-icon");
      icon.setAttribute("icon", item.icon);
      icon.style.color = item.color;
      const share = element("span", "share");
      const bar = document.createElement("i");
      bar.style.width = (most > 0 ? Math.max(0, item.kwh ?? 0) / most * 100 : 0) + "%";
      share.append(bar);
      row.append(icon, element("span", "what", item.name),
        element("span", "used", Number.isFinite(item.kwh) ? energy(item.kwh, item.estimated) : "—"),
        share, element("span", "now", Number.isFinite(item.watts) ? display(Math.round(item.watts), "W") : ""));
      return row;
    }));
    const known = items.filter((item) => Number.isFinite(item.kwh));
    this.usage.querySelector(".sum").textContent = !items.length ? "Žádné sledované zařízení"
      : energy(known.reduce((sum, item) => sum + item.kwh, 0), known.some((item) => item.estimated));
  }
}

// Today's energy of one appliance: its own meter when one is assigned, otherwise HEM's estimate.
function usedToday(item, states) {
  const meter = states[item.automation?.energy];
  const value = meter && !["unavailable", "unknown"].includes(meter.state) ? Number(meter.state) : NaN;
  if (Number.isFinite(value)) {
    return { kwh:meter.attributes.unit_of_measurement === "Wh" ? value / 1000 : value, estimated:false };
  }
  return { kwh:item.statistics?.today_kwh ?? null, estimated:item.statistics?.estimated === true };
}

// With no confirmed ATS position, a dead EPS output still means the house is on the grid.
function gridByVoltage(data) {
  const voltage = data.eps_voltage_v;
  return data.ats_has_relay === true && !data.ats_house_source && !data.ats_confirmed
    && Number.isFinite(voltage) && voltage >= 0 && voltage < 10;
}

// And one that carries a load is what feeds the house.
function inverterByLoad(data) {
  return data.ats_has_relay === true && !data.ats_house_source && !data.ats_confirmed
    && data.eps_voltage_v >= 100 && data.eps_w > 50;
}

// "NT do 04:11": the tariff now and when it switches; without an HDO schedule only the tariff.
function tariffText(data) {
  if (typeof data.tariff_low !== "boolean") return "";
  const until = data.tariff_plan?.low === data.tariff_low ? data.tariff_plan.until : null;
  return (data.tariff_low ? "NT" : "VT") + (until
    ? " do " + new Date(until * 1000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }) : "");
}

class SmartEnergyVehicle extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = `<style>
      ${cardSurface}
      .garage { margin-top:10px; border-radius:14px; padding:9px 10px 0;
        background:radial-gradient(ellipse at 60% 60%,#243f56, #121f30 76%);
        border:1px solid #456581; box-shadow:inset 0 0 22px #09131fb0; }
      .vehicle-card { min-height:365px; }
      .car-art { display:block; width:100%; min-height:115px; max-height:185px; }
      .cable-rest { fill:none; stroke:#5f86a6; stroke-width:5; stroke-linecap:round; }
      .cable-rest-plug { fill:#d2f3ff; stroke:#2f789c; }
      .garage[data-connected] .cable-rest, .garage[data-connected] .cable-rest-plug { display:none; }
      .cable { fill:none; stroke:#78d5ff; stroke-width:5; stroke-linecap:round;
        stroke-dasharray:1; stroke-dashoffset:1; opacity:0;
        transition:stroke-dashoffset .6s ease, opacity .3s ease; }
      .garage[data-connected] .cable { opacity:1; stroke-dashoffset:0; }
      .plug { opacity:0; transition:opacity .25s ease; }
      .garage[data-connected] .plug { opacity:1; }
      .charge { stroke:#d4fc97; fill:none; stroke-width:3; stroke-dasharray:2 10; opacity:0;
        stroke-linecap:round; filter:drop-shadow(0 0 3px #bbff75); }
      .garage[data-drawing] .charge { opacity:1; animation:current .8s linear infinite; }
      .garage[data-drawing] .port { fill:#c6ff8c; }
      @keyframes current { to { stroke-dashoffset:-24; } }
      .soc { display:grid; gap:8px; font-size:12px; color:#c1d9e8; padding:0 5px 10px; }
      .soc-heading { display:flex; align-items:center; justify-content:space-between; gap:8px; }
      .soc strong { color:#f0ffe7; }
      .battery-track { position:relative; height:24px; margin-right:6px; padding:3px 4px; border:1px solid #87a7ae;
        border-radius:7px 5px 5px 7px; background:linear-gradient(#263b48,#0a1926 35%,#102631);
        box-shadow:inset 0 1px 2px #cce5e544,0 2px 4px #07111b99; --battery-color:#8de474; }
      .battery-track[data-level="low"] { --battery-color:#ff726f; }
      .battery-track[data-level="medium"] { --battery-color:#ffc45e; }
      .battery-track::after { content:""; position:absolute; left:100%; top:50%; translate:0 -50%;
        width:6px; height:12px; background:linear-gradient(#b8cbd0,#5c7c8a); border-radius:0 3px 3px 0; }
      .battery-segments { display:grid; position:relative; grid-template-columns:repeat(10,minmax(0,1fr)); gap:3px; height:100%; }
      .battery-segment { overflow:hidden; border-radius:2px; background:#253845; }
      .battery-segment::before { content:""; display:block; height:100%; width:var(--segment-fill,0%);
        background:linear-gradient(#ffffff60,transparent 55%,#0003),var(--battery-color); }
      .battery-limit { position:absolute; left:clamp(1px,var(--soc-limit,0%),calc(100% - 1px));
        inset-block:-2px; width:2px; border-radius:2px; background:#f3faff; box-shadow:0 0 0 1px #172e41; }
      .charge-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; margin:0; }
      .charge-stats dd { color:#f0ffe7; }
      .charge-stats > div[hidden] { display:none; }
      .charge-profiles { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:10px; }
      .charge-profiles .card-button { min-height:32px; padding-inline:11px; }
      .profile-status { flex-basis:100%; margin:0; color:#c1d9e8; font-size:11px; }
      .profile-status:empty { display:none; }
      .station-screen { fill:#d8f6ff; font-size:12px; font-weight:700; font-variant-numeric:tabular-nums; }
      .station-led { fill:#9aaebd; }
      .garage[data-station="connected"] .station-led { fill:#76dbfc; }
      .garage[data-station="charging"] .station-led { fill:#c4fa8c; filter:drop-shadow(0 0 2px #c4fa8c); }
      .garage[data-station="fault"] .station-led { fill:#ff735f; }
      .stats { margin:12px 0 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
      .stats div[hidden] { display:none; }
      .stats div { padding:7px 9px; border-radius:8px; background:#0b1b2b75; min-width:0; }
      dt,dd { margin:0; overflow-wrap:anywhere; }
      dt { font-size:11px; color:#b8cbdc; }
      dd { font-size:13px; margin-top:3px; font-weight:650; }
      .garage { position:relative; }
      .card .charge-stats .step, .card .stats .step { width:100%; gap:5px; }
      .card .charge-stats .step { max-width:110px; }
      .card .charge-stats .step button, .card .stats .step button { flex:1; min-width:0; min-height:22px; height:22px; }
      .card .step[hidden] { display:none; }
      .card .stats .climate-step button { font-size:14px; }
      .card .climate-step button[aria-pressed="true"] { background:#16794c; }
      .card .stats .amps-tile { position:relative; }
      /* The tiles under the car share one layout: label, value, buttons at the bottom. */
      .card .stats > div { display:flex; flex-direction:column; gap:3px; }
      .card .stats > div[hidden] { display:none; }
      .card .stats dt { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:11px; line-height:16px; }
      .card .stats dt ha-icon { --mdc-icon-size:14px; width:14px; height:14px; margin-right:4px; vertical-align:-2px; }
      .card .stats dd { flex:1; display:flex; flex-direction:column; align-items:flex-start; gap:4px; margin:0;
        font-size:15px; line-height:19px; font-weight:700; white-space:nowrap; }
      .card .stats dd .step { margin-top:auto; }
      .car-updated { position:absolute; top:4px; right:10px; z-index:1; margin:0; font-size:10px; color:#b8cbdc; }
      .card .car-art { max-height:148px; margin-top:6px; }
      .soc { padding-top:4px; }
      @media (prefers-reduced-motion: reduce) { .cable,.plug { transition:none; } .garage[data-drawing] .charge { animation:none; } }
      </style><section class="card vehicle-card" aria-label="Auto a wallbox">
      <div class="garage" data-detail="vehicle" tabindex="0" role="button" aria-label="Auto a wallbox, otevřít detail">
        <p class="car-updated" hidden></p>
        <svg class="car-art" viewBox="0 0 360 150" aria-hidden="true">
          <defs>
            <linearGradient id="wallbox" x2="1" y2="1"><stop stop-color="#99b8ce"/><stop offset=".23" stop-color="#4f6b85"/><stop offset="1" stop-color="#1e2d40"/></linearGradient>
          </defs>
          <ellipse cx="230" cy="129" rx="126" ry="10" fill="#060d19" opacity=".69"/>
          <path d="M37 128 H331" stroke="#688ca3" opacity=".20"/>
          <image href="/smart_energy_assets/vehicle-silver.webp?v=2.8.0" x="102" y="28" width="256" height="101"/>
          <rect x="12" y="17" width="60" height="96" rx="13" fill="#060d19" opacity=".75"/>
          <rect x="8" y="12" width="60" height="96" rx="13" fill="url(#wallbox)" stroke="#bbd9ec" stroke-opacity=".7" stroke-width="1.5"/>
          <path d="M14 24 Q14 17 24 16 H52" fill="none" stroke="#e8f7ff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>
          <rect x="14" y="23" width="48" height="38" rx="6" fill="#101c2a" stroke="#05101b" stroke-width="2"/>
          <text class="station-screen" x="38" y="47" text-anchor="middle" data-field="station-power"></text>
          <rect x="18" y="73" width="40" height="16" rx="5" fill="#06101b"/>
          <rect class="station-led" x="20" y="73" width="36" height="12" rx="4"/>
          <rect x="23" y="74.5" width="30" height="3.5" rx="1.75" fill="#fff" opacity=".45"/>
          <path class="cable-rest" d="M30 108 C24 146 76 146 72 110 C71 98 66 94 68 86"/>
          <rect class="cable-rest-plug" x="63" y="70" width="10" height="18" rx="4"/>
          <path class="cable" pathLength="1" d="M38 108 C38 144 108 142 112 108 S118 70 140 70"/>
          <path class="charge" d="M38 108 C38 144 108 142 112 108 S118 70 140 70"/>
          <g class="plug">
            <circle class="port" cx="142" cy="70" r="4" fill="#17344b" stroke="#abdafa"/>
            <path d="M134 67h9v6h-9z" fill="#d2f3ff" stroke="#2f789c"/>
          </g>
        </svg>
        <div class="soc">
          <div class="soc-heading"><span>Nabití auta</span><strong data-field="soc"></strong></div>
          <div class="battery-track" role="progressbar" aria-label="Nabití auta" aria-valuemin="0" aria-valuemax="100">
            <div class="battery-segments" aria-hidden="true">
              ${'<span class="battery-segment"></span>'.repeat(10)}
              <span class="battery-limit" hidden></span>
            </div>
          </div>
          <dl class="charge-stats">
            <div><dt>Rychlost nabíjení</dt><dd data-field="rate"></dd></div>
            <div><dt>Zdroj wallboxu</dt><dd data-field="source"></dd></div>
            <div><dt>Zbývá do cíle</dt><dd data-field="eta"></dd></div>
            <div><dt>Nabito</dt><dd data-field="today"></dd></div>
            <div><dt>Doba nabíjení</dt><dd data-field="charge-time"></dd></div>
            <div class="night-plan" hidden><dt>V nočním NT</dt><dd data-field="night"></dd></div>
          </dl>
        </div>
      </div>
      <dl class="stats">
        <div class="amps-tile"><dt><ha-icon icon="mdi:current-ac"></ha-icon>Proud</dt><dd><span data-field="amps"></span><span class="step">
          <button type="button" class="card-button" data-amps="-1" aria-label="Snížit proud">−</button>
          <button type="button" class="card-button" data-amps="1" aria-label="Zvýšit proud">+</button></span></dd></div>
            <div><dt><ha-icon icon="mdi:battery-charging-high"></ha-icon>Nabíjet do</dt><dd><span data-field="target"></span><span class="step">
              <button type="button" class="card-button" data-target="-5" aria-label="Snížit cílové nabití">−</button>
              <button type="button" class="card-button" data-target="5" aria-label="Zvýšit cílové nabití">+</button></span></dd></div>
        <div><dt><ha-icon icon="mdi:fan"></ha-icon>Klimatizace</dt><dd><span data-field="climate"></span><span class="step climate-step" hidden>
          <button type="button" class="card-button" data-climate="power" aria-label="Zapnout nebo vypnout klimatizaci">⏻</button>
          <button type="button" class="card-button" data-climate="-1" aria-label="Snížit teplotu">−</button>
          <button type="button" class="card-button" data-climate="1" aria-label="Zvýšit teplotu">+</button></span></dd></div>
      </dl>
      <div class="charge-profiles" role="group" aria-label="Režimy nabíjení">
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="on" title="Nabíjí hned, ze sítě jen v nízkém tarifu">ON</button>
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="solar" title="SOLAR nabíjení">SOLAR</button>
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="night" title="Nabíjení při nízkém tarifu">NT</button>
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="off" title="Nenabíjí">OFF</button>
        <p class="profile-status" role="status"></p>
      </div>
      </section>`;
    bindCardDetail(this, "vehicle");
    for (const button of this.shadowRoot.querySelectorAll("[data-charge-profile]")) {
      button.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hem-charge-profile",
        { detail:button.dataset.chargeProfile, bubbles:true, composed:true })));
    }
    for (const button of this.shadowRoot.querySelectorAll("[data-target]")) {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        this.dispatchEvent(new CustomEvent("hem-ev-target",
          { detail:Math.max(5, Math.min(100, this.target + Number(button.dataset.target))), bubbles:true, composed:true }));
      });
    }
    for (const button of this.shadowRoot.querySelectorAll("[data-climate]")) {
      button.addEventListener("click", () => {
        const { entity, state } = this.climate;
        const attributes = state.attributes;
        const action = button.dataset.climate === "power"
          ? ["set_hvac_mode", { hvac_mode: state.state === "off"
            ? (attributes.hvac_modes ?? []).find((mode) => mode !== "off") : "off" }]
          : ["set_temperature", { temperature: Math.max(attributes.min_temp ?? 16, Math.min(attributes.max_temp ?? 30,
            attributes.temperature + Number(button.dataset.climate) * (attributes.target_temp_step ?? 0.5))) }];
        this.dispatchEvent(new CustomEvent("hem-ev-climate",
          { detail:{ service: action[0], data: { entity_id: entity, ...action[1] } }, bubbles:true, composed:true }));
      });
    }
    for (const button of this.shadowRoot.querySelectorAll("[data-amps]")) {
      button.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hem-ev-current",
        { detail:this.amps + Number(button.dataset.amps), bubbles:true, composed:true })));
    }
  }

  set readings({ ev, chargeProfiles, states = {}, powerEntities = {} }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    const connected = data.vehicle_connected === true;
    const charging = connected && data.vehicle_charging === true;
    const drawing = connected && (data.ev_w > 0 || (charging && !Number.isFinite(data.ev_w)));
    // Shown only: the automation still waits for a confirmed position before it charges.
    // A wallbox with its own source switch shows that switch, not the position of the house.
    const own = data.wallbox_source_switch === true;
    const guessed = !own && gridByVoltage(data);
    const source = guessed ? "síť" : data.wallbox_source_confirmed === false ? null : own ? data.wallbox_actual_source :
      data.ats_house_source ?? (data.ats_confirmed || data.ats_has_relay === false ? data.actual_source : null);
    root.querySelector('[data-field="source"]').title = guessed
      ? "Poloha ATS není potvrzená, síť je odhad podle napětí na výstupu EPS. Automatika proto nabíjení neřídí." : "";
    const garage = root.querySelector(".garage");
    garage.toggleAttribute("data-connected", connected);
    garage.toggleAttribute("data-drawing", drawing);
    garage.dataset.station = data.vehicle_fault ? "fault" : charging ? "charging" : connected ? "connected" : "idle";
    // Same four choices and the same lights as in the settings: SOLAR and NT can be lit together.
    const forced = data.ev_override;
    const allowed = !forced && data.modes?.control_ev !== false;
    const solar = allowed && data.solar_enabled === true;
    const night = allowed && data.night_enabled === true;
    const pressed = { on: forced === "on", solar, night, off: forced === "off" || !forced && !solar && !night };
    const canSwitch = chargeProfiles?.available && data.departure_until == null;
    // By hand only while the automation leaves the charger alone.
    const automatic = data.interventions_active === true && data.modes?.control_ev === true;
    this.amps = data.current_setpoint_a;
    for (const button of root.querySelectorAll("[data-amps]")) {
      const next = this.amps + Number(button.dataset.amps);
      button.disabled = automatic || Boolean(chargeProfiles?.pending) || !Number.isFinite(next) || next < 6;
      button.title = automatic ? "Proud teď řídí automatika" : "";
    }
    for (const button of root.querySelectorAll("[data-charge-profile]")) {
      button.disabled = !canSwitch || Boolean(chargeProfiles.pending);
      button.setAttribute("aria-pressed", String(pressed[button.dataset.chargeProfile]));
    }
    root.querySelector(".profile-status").textContent = chargeProfiles?.message || (
      data.departure_until != null ? "Probíhá příprava vozidla" : data.wallbox_thermal_reason ?? "");
    const liveSoc = Number.isFinite(data.vehicle_soc) ? data.vehicle_soc : null;
    const soc = liveSoc ?? (Number.isFinite(data.vehicle_soc_last) ? data.vehicle_soc_last : null);
    const target = Number.isFinite(data.vehicle_target_soc) ? data.vehicle_target_soc : null;
    const capacity = data.vehicle_battery_capacity_kwh;
    const efficiency = (data.vehicle_charging_efficiency ?? 90) / 100;
    this.target = target;
    for (const button of root.querySelectorAll("[data-target]")) {
      const step = Number(button.dataset.target);
      button.disabled = target === null || (step > 0 ? target >= (data.vehicle_car_limit ?? 100) : target <= 5);
      button.title = step > 0 && data.vehicle_car_limit != null && target >= data.vehicle_car_limit ? "Výš nedovolí limit v autě" : "";
    }
    const battery = root.querySelector(".battery-track");
    battery.dataset.level = soc === null || soc > 40 ? "high" : soc <= 20 ? "low" : "medium";
    battery.querySelectorAll(".battery-segment").forEach((segment, index) => {
      const percent = Math.max(0, Math.min(100, ((soc ?? 0) - index * 10) * 10));
      segment.style.setProperty("--segment-fill", percent + "%");
    });
    battery.style.setProperty("--soc-limit", (target ?? 0) + "%");
    if (soc === null) battery.removeAttribute("aria-valuenow");
    else battery.setAttribute("aria-valuenow", soc);
    const socText = lastReading(liveSoc, soc, (value) => display(value, "%"));
    battery.setAttribute("aria-valuetext", soc === null ? "Neznámý stav" : socText);
    const marker = root.querySelector(".battery-limit");
    marker.hidden = target === null;
    marker.title = target === null ? "" : "Limit HEM " + display(target, "%");
    const reached = liveSoc !== null && target !== null && liveSoc >= target;
    const eta = charging && data.ev_w > 0 && capacity > 0 && liveSoc !== null && target !== null && !reached
      ? Math.ceil((target - liveSoc) / 100 * capacity * 60000 / (data.ev_w * efficiency)) : null;
    root.querySelector('[data-field="eta"]').title = eta === null ? "" :
      "Odhad při aktuálním příkonu a účinnosti " + Math.round(efficiency * 100) + " %.";
    // Will the rest of the charge fit into the night's low tariff at the night current?
    const plan = data.tariff_plan;
    const need = plan?.night_end && data.vehicle_night_w > 0 && capacity > 0 && liveSoc !== null && target !== null && !reached
      ? (target - liveSoc) / 100 * capacity * 1000 / (data.vehicle_night_w * efficiency) : null;
    const span = need === null ? null : (plan.night_end - plan.night_start) / 3600;
    const hours = (value) => value.toLocaleString("cs-CZ", { maximumFractionDigits: 1 });
    root.querySelector(".night-plan").hidden = need === null && plan?.state !== "expired";
    root.querySelector('[data-field="night"]').title = need === null ? ""
      : "Potřebná doba nabíjení nočním proudem a délka nočního nízkého tarifu.";
    const updated = root.querySelector(".car-updated");
    updated.hidden = !Number.isFinite(data.vehicle_updated);
    if (!updated.hidden) updated.textContent = "Údaje z auta: " + sentAt(data.vehicle_updated);
    // Kilometres of range gained in an hour: the car reports none, so HEM works it out from
    // the power now, the battery capacity and the range per percent the car shows.
    const range = data.vehicle_range_km;
    const rate = drawing && data.ev_w > 0 && capacity > 0 && liveSoc >= 10 && range > 0
      ? data.ev_w * efficiency / 1000 / capacity * 100 * range / liveSoc : null;
    root.querySelector('[data-field="rate"]').title = rate === null ? "" : "Odhad z výkonu, kapacity baterie a dojezdu auta.";
    // Only a climate entity can be operated; a binary sensor just reports.
    const entity = powerEntities.climate;
    const state = entity?.startsWith("climate.") ? states[entity] : null;
    const usable = Boolean(state) && !["unknown", "unavailable"].includes(state.state);
    this.climate = { entity, state };
    root.querySelector(".climate-step").hidden = !usable;
    const temperature = usable ? state.attributes.temperature : null;
    if (usable) {
      root.querySelector('[data-climate="power"]').setAttribute("aria-pressed", String(state.state !== "off"));
      for (const button of root.querySelectorAll('[data-climate]:not([data-climate="power"])')) {
        button.disabled = !Number.isFinite(temperature);
      }
    }
    updateFields(root, {
      "station-power": lastReading(data.ev_w, data.ev_w_last, power).replace("Naposledy ", "~"),
      status: charging ? "Nabíjí" : drawing ? "Odebírá energii" : connected ? "Kabel připojen" :
        data.vehicle_connected === false ? "Kabel odpojen" : "Stav kabelu neznámý",
      soc: Number.isFinite(data.vehicle_range_km) ? socText + " · " + Math.round(data.vehicle_range_km) + " km" : socText,
      rate: rate === null ? "—" : "≈ " + Math.round(rate) + " km/h",
      target: display(target, "%"),
      eta: reached ? "Cíl dosažen" : eta === null ? "—" : "≈ " + display(eta, "min") + " · do "
        + new Date(Date.now() + eta * 60000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }),
      amps: lastReading(data.current_setpoint_a, data.current_setpoint_a_last, (value) => display(value, "A")),
      source: source === "FVE" ? "Měnič / EPS" : source !== "síť" ? "Neověřený"
        : ["Síť", typeof data.tariff_low === "boolean" && (data.tariff_low ? "NT" : "VT"), guessed && "odhad"]
          .filter(Boolean).join(" · "),
      today: energy(data.statistics?.today_kwh, data.statistics?.estimated),
      "charge-time": duration(data.statistics?.today_s),
      night: plan?.state === "expired" ? "Rozvrh neplatí" : need === null ? ""
        : (need <= span ? "✓ " : "⚠ ") + hours(need) + " z " + hours(span) + " h",
      climate: [climateText(usable ? state : null, data.vehicle_climate),
        Number.isFinite(temperature) ? display(temperature, "°C") : ""].filter(Boolean).join(" · "),
    });
  }
}

// The mode switches at once, the car confirms it minutes later.
function climateText(state, active) {
  const action = state?.attributes.hvac_action;
  if (state && state.state !== "off") {
    if (action === "off") return "Čeká na auto";
    if (action === "idle") return "Zapnutá";
  }
  return active === true ? "Aktivní" : active === false ? "Vypnutá" : "—";
}

// "dnes 19:42 (před 5 min)"; older readings carry the date.
function sentAt(seconds) {
  const at = new Date(seconds * 1000), now = new Date();
  const day = at.toDateString() === now.toDateString() ? "dnes"
    : at.toLocaleDateString("cs-CZ", { day:"numeric", month:"numeric" });
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  const ago = minutes < 1 ? "právě teď" : minutes < 60 ? "před " + minutes + " min"
    : minutes < 1440 ? "před " + Math.floor(minutes / 60) + " h" : "před " + Math.floor(minutes / 1440) + " d";
  return day + " " + at.toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }) + " (" + ago + ")";
}

// The same four choices as the car: SOLAR and NT can be lit together, ON and OFF replace them.
export function boilerPressed(data) {
  const forced = data?.boiler_override;
  const allowed = !forced && data?.modes?.control_boiler !== false;
  const solar = allowed && data?.boiler_solar === true;
  const night = allowed && data?.boiler_night === true;
  return { on: forced === "on", solar, night,
    off: forced === "off" || !forced && !solar && !night && data?.boiler_solar != null };
}

class SmartEnergyBoiler extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = `<style>
      ${cardSurface}
      .boiler-card { min-height:365px; }
      .stats { margin:11px 0 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
      .stats > div { min-width:0; padding:8px; border-radius:8px; background:#0b1b2b75; }
      dt,dd { margin:0; overflow-wrap:anywhere; }
      dt { font-size:11px; color:#b8cbdc; }
      dd { font-size:13px; margin-top:3px; font-weight:650; }
      .tank-view { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); align-items:center;
        padding:12px; gap:7px; margin-top:10px; min-height:188px; border-radius:14px; border:1px solid #456581;
        background:radial-gradient(ellipse at 32% 36%,#2b485b,#101f31 75%); }
      .tank-view svg { width:100%; max-height:164px; }
      .tank-state { display:grid; gap:4px; min-width:0; overflow-wrap:anywhere; }
      .tank-state strong { font-size:clamp(16px,5.6cqi,26px); color:#f4faff; }
      .tank-view[data-heat] .state { color:#ffd393; }
      .element { stroke:#596477; }
      .bubbles,.steam { opacity:0; }
      .tank-view[data-heat] .element { stroke:#ffa968; filter:drop-shadow(0 0 4px #ff8e4a); }
      .tank-view[data-heat] .bubbles { opacity:1; animation:rise 1.8s linear infinite; }
      .tank-view[data-heat] .steam { opacity:1; animation:steam 2.2s ease-in-out infinite; }
      @keyframes rise { from { transform:translateY(10px); opacity:.1; } 30% { opacity:1; } to { transform:translateY(-21px); opacity:0; } }
      @keyframes steam { 50% { opacity:.45; } }
      @media (prefers-reduced-motion: reduce) { .tank-view[data-heat] .steam, .tank-view[data-heat] .bubbles { animation:none; } }
      </style><section class="card boiler-card" aria-label="Přehled bojleru">
      <div class="tank-view" data-detail="boiler" tabindex="0" role="button" aria-label="Bojler, otevřít detail">
        <svg viewBox="0 0 170 150" aria-hidden="true">
          <defs>
            <linearGradient id="tank-shell"><stop stop-color="#7993ac"/><stop offset=".28" stop-color="#e0e9ef"/><stop offset=".73" stop-color="#b1c7d7"/><stop offset="1" stop-color="#4f6880"/></linearGradient>
            <linearGradient id="tank-water" x2="0" y2="1"><stop stop-color="#65d8ff"/><stop offset="1" stop-color="#205e91"/></linearGradient>
            <clipPath id="tank-window"><rect x="69" y="46" width="31" height="62" rx="9"/></clipPath>
          </defs>
          <ellipse cx="85" cy="135" rx="58" ry="9" fill="#060d17" opacity=".54"/>
          <path d="M66 110v17h-9m47-17v17h9" fill="none" stroke="#7193ab" stroke-width="8" stroke-linecap="round"/>
          <rect x="45" y="23" width="80" height="96" rx="30" fill="url(#tank-shell)" stroke="#cae6f4" stroke-width="1.5"/>
          <path d="M52 45c3-10 13-16 25-16" fill="none" stroke="#f4fbff" stroke-width="3" opacity=".55" stroke-linecap="round"/>
          <rect x="65" y="42" width="39" height="70" rx="12" fill="#182d42" stroke="#445a73" stroke-width="2"/>
          <g clip-path="url(#tank-window)">
            <path d="M67 66q8-5 17 0t19 0v45H67z" fill="url(#tank-water)"/>
            <g class="bubbles" fill="none" stroke="#c6f4ff" stroke-width="1.5"><circle cx="76" cy="91" r="3"/><circle cx="89" cy="82" r="4"/><circle cx="96" cy="97" r="2"/></g>
          </g>
          <path class="element" d="M74 100q3-5 6 0t6 0t6 0t6 0" fill="none" stroke-width="2.5" stroke-linecap="round"/>
          <path class="steam" d="M77 20c-5-7 6-7 0-15m15 15c-5-7 6-7 0-15" fill="none" stroke="#ffce96" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <div class="tank-state"><strong class="state" data-field="state"></strong><small data-field="preset"></small></div>
      </div>
      <dl class="stats">
        <div><dt><ha-icon icon="mdi:thermometer"></ha-icon>Teplota vody</dt><dd data-field="temp"></dd></div>
        <div><dt><ha-icon icon="mdi:flash"></ha-icon>Příkon</dt><dd data-field="power"></dd></div>
        <div><dt><ha-icon icon="mdi:counter"></ha-icon>Spotřeba</dt><dd data-field="today"></dd></div>
        <div><dt><ha-icon icon="mdi:timer-outline"></ha-icon>Doba ohřevu</dt><dd data-field="today-duration"></dd></div>
      </dl>
      <div class="charge-profiles" role="group" aria-label="Ovládání bojleru">
        <button type="button" class="card-button" aria-pressed="false" data-boiler="on" title="Ohřívá hned">ON</button>
        <button type="button" class="card-button" aria-pressed="false" data-boiler="solar" title="Ohřívá z přebytku FVE">SOLAR</button>
        <button type="button" class="card-button" aria-pressed="false" data-boiler="night" title="Ohřívá v nízkém tarifu">NT</button>
        <button type="button" class="card-button" aria-pressed="false" data-boiler="off" title="Neohřívá">OFF</button>
      </div>
      </section>`;
    bindCardDetail(this, "boiler");
    for (const button of this.shadowRoot.querySelectorAll("[data-boiler]")) {
      button.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hem-boiler-mode",
        { detail:button.dataset.boiler, bubbles:true, composed:true })));
    }
  }

  set readings({ ev, boiler, chargeProfiles, states = {}, powerEntities = {} }) {
    const data = boiler ?? {};
    for (const button of this.shadowRoot.querySelectorAll("[data-boiler]")) {
      button.disabled = !chargeProfiles?.available || Boolean(chargeProfiles.pending);
      button.setAttribute("aria-pressed", String(boilerPressed(ev)[button.dataset.boiler]));
    }
    const thermostat = states[powerEntities.thermostat];
    const mode = thermostat?.state ?? data.hvac_mode ?? data.state;
    const available = mode && !["unknown", "unavailable", "blocked"].includes(mode);
    const action = thermostat ? thermostat.attributes?.hvac_action :
      data.hvac_action ?? (data.heating === true ? "heating" : null);
    const heating = available && mode !== "off" && action === "heating";
    const preset = available ? (thermostat ? thermostat.attributes?.preset_mode : data.preset_mode) : null;
    this.shadowRoot.querySelector(".tank-view").toggleAttribute("data-heat", heating);
    const whole = (value) => value != null && Number.isFinite(Number(value)) ? Math.round(Number(value)) : "?";
    const current = thermostat?.attributes?.current_temperature ?? data.current_temperature;
    const aim = thermostat?.attributes?.temperature ?? data.target_temperature;
    updateFields(this.shadowRoot, {
      temp: current == null && aim == null ? "—" : whole(current) + " → " + whole(aim) + " °C",
      mode: available ? ({ heat:"Topení", auto:"Automaticky", off:"Vypnuto" }[mode] ?? mode) : "",
      state: mode === "off" ? "Vypnutý" : available ? (boilerActionLabels[action] ?? action ?? "Stav neznámý") : "Nedostupný",
      preset: preset == null ? "" : boilerPresetLabels[preset] ?? preset,
      today: energy(data.statistics?.today_kwh, data.statistics?.estimated),
      "today-duration": duration(data.statistics?.today_s),
      power: display(data.boiler_w, "W"),
    });
  }
}


// The order of the overview cards is a personal choice of this browser.
const CARD_ORDER_KEY = "hem-card-order";
const CARD_IDS = ["solar", "vehicle", "boiler", "extra"];

function storedCardOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(CARD_ORDER_KEY));
    if (Array.isArray(saved)) return [...new Set([...saved.filter((id) => CARD_IDS.includes(id)), ...CARD_IDS])];
  } catch { /* Storage may be blocked; the default order then applies. */ }
  return [...CARD_IDS];
}

class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = `<style>
      :host { display:block; container-type:inline-size; }
      .layout > div { position:relative; min-width:0; }
      .layout > div:has(> [hidden]), .layout > .extra:not(.filled) { display:none; }
      .layout > div > :not(.grip) { height:100%; }
      .layout > div[data-dragged] { opacity:.65; }
      .grip { position:absolute; top:0; right:0; z-index:5; width:16px; height:16px; padding:0; border:0; border-radius:0;
        background:none; color:#9db8d0; font:13px/1 sans-serif; cursor:grab; touch-action:none; opacity:.6; }
      .grip:hover, .grip:focus-visible { opacity:1; }
      .grip:active { cursor:grabbing; }
      .layout { isolation:isolate; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; grid-auto-rows:1fr; align-items:stretch; }
      ::slotted(*) { height:100%; margin:0 !important; }
      @container (max-width:620px) { .layout { grid-template-columns:minmax(0,1fr); } }
      </style><div class="layout">
      <div data-card="solar"><smart-energy-solar></smart-energy-solar></div>
      <div data-card="vehicle"><smart-energy-vehicle></smart-energy-vehicle></div>
      <div data-card="boiler"><smart-energy-boiler></smart-energy-boiler></div>
      <div data-card="extra" class="extra"><slot name="extra"></slot></div>
</div>`;
    const slot = this.shadowRoot.querySelector("slot");
    slot.addEventListener("slotchange", () => slot.parentElement.classList.toggle("filled", slot.assignedElements().length > 0));
    this.order = storedCardOrder();
    for (const box of this.shadowRoot.querySelectorAll("[data-card]")) this.addGrip(box);
    this.applyOrder();
  }

  addGrip(box) {
    const grip = Object.assign(document.createElement("button"), { type:"button", className:"grip", textContent:"⠿",
      title:"Přetažením změníš pořadí karet" });
    grip.setAttribute("aria-label", "Přesunout kartu (přetažením nebo šipkami)");
    const id = box.dataset.card;
    grip.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      grip.setPointerCapture(event.pointerId);
      box.toggleAttribute("data-dragged", true);
    });
    grip.addEventListener("pointermove", (event) => {
      if (!box.hasAttribute("data-dragged")) return;
      const target = [...this.shadowRoot.querySelectorAll("[data-card]")].find((other) => {
        const area = other.getBoundingClientRect();
        return other !== box && event.clientX > area.left && event.clientX < area.right
          && event.clientY > area.top && event.clientY < area.bottom;
      });
      if (target) this.moveCard(id, this.order.indexOf(target.dataset.card));
    });
    const drop = () => box.removeAttribute("data-dragged");
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", drop);
    grip.addEventListener("keydown", (event) => {
      const step = { ArrowLeft:-1, ArrowUp:-1, ArrowRight:1, ArrowDown:1 }[event.key];
      if (!step) return;
      event.preventDefault();
      this.moveCard(id, this.order.indexOf(id) + step);
    });
    box.append(grip);
  }

  moveCard(id, to) {
    const from = this.order.indexOf(id);
    if (to < 0 || to >= this.order.length || to === from) return;
    this.order.splice(to, 0, ...this.order.splice(from, 1));
    this.applyOrder();
    try { localStorage.setItem(CARD_ORDER_KEY, JSON.stringify(this.order)); } catch { /* Keeps the order until reload. */ }
  }

  // CSS order, so no card is moved in the document and none loses its state.
  applyOrder() {
    for (const box of this.shadowRoot.querySelectorAll("[data-card]")) box.style.order = this.order.indexOf(box.dataset.card);
  }

  set readings(readings) {
    const root = this.shadowRoot;
    root.querySelector("smart-energy-solar").readings = readings;
    root.querySelector("smart-energy-vehicle").readings = readings;
    root.querySelector("smart-energy-boiler").readings = readings;
    const devices = readings.ev?.devices;
    root.querySelector("smart-energy-vehicle").hidden = devices?.has_wallbox === false;
    root.querySelector("smart-energy-boiler").hidden = devices?.has_boiler === false;
  }
}


function diagnosticsReadings(hass, config) {
  const states = hass?.states ?? {};
  return {
    ev: states[config?.entity ?? "sensor.smart_energy_ev"]?.attributes,
    boiler: states[config?.boiler_entity ?? "sensor.smart_energy_boiler"]?.attributes,
    outlets: states[config?.outlets_entity ?? "sensor.smart_energy_outlets"]?.attributes,
    states,
  };
}

// A card on a dashboard does for itself what the HEM panel does for the same views.
class SmartEnergyCard extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    // With a height set in a sections view the content scrolls inside the card.
    root.innerHTML = `<style>:host {display:block; height:100%} ha-card {height:100%; overflow:auto; background:transparent; border:none; box-shadow:none} h2 {margin:0 0 8px; font-size:18px; font-weight:600} h2[hidden] {display:none}</style><ha-card><h2 hidden></h2></ha-card>`;
    this.heading = root.querySelector("h2");
    this.view = document.createElement(this.constructor.viewTag);
    root.querySelector("ha-card").append(this.view);
    const listen = (type, run) => this.view.addEventListener(type, (event) => this.run(() => run(event.detail)));
    listen("hem-charge-profile", (value) => this.choose("ev", value));
    listen("hem-boiler-mode", (value) => this.choose("boiler", value));
    listen("hem-ev-current", (value) => this.call("smart_energy/device/command",
      { command: "ev_current", value, mapping: this.panel.entities }));
    listen("hem-ev-target", (value) => this.currentHass
      .callService("number", "set_value", { entity_id: "number.smart_energy_ev_target", value }));
    listen("hem-ev-climate", (detail) => this.currentHass.callService("climate", detail.service, detail.data));
    this.view.addEventListener("hem-open-detail", (event) => this.openDetail(event.detail));
    this.view.changeOutletMode = (entity, value) => this.setOutlet(entity, value === "rules" ? null : value);
  }

  setConfig(config) {
    for (const key of ["entity", "boiler_entity", "outlets_entity"]) {
      if (config[key] != null && (typeof config[key] !== "string" || !config[key].startsWith("sensor."))) {
        throw new Error("Vyber diagnostické senzory HEM.");
      }
    }
    this.config = config;
    this.heading.textContent = config.title ?? "";
    this.heading.hidden = !config.title;
    this.view.toggleAttribute("hide-stats", config.stats === false);
    this.view.toggleAttribute("hide-tiles", config.tiles === false);
    this.view.toggleAttribute("hide-header", config.header === false);
    this.view.style.setProperty("--tile-min", (Number(config.tile_width) || 118) + "px");
    this.view.filter = { entities: config.entities ?? [], hide: config.hide ?? [], activeOnly: config.active_only === true, sort: config.sort };
    const columns = Math.round(Number(config.columns) || 0);
    if (columns > 0) this.view.style.setProperty("--tile-columns", "repeat(" + columns + ",minmax(0,1fr))");
    else this.view.style.removeProperty("--tile-columns");
    this.update();
  }

  set hass(value) {
    this.currentHass = value;
    if (this.detail) this.detail.hass = value;
    this.update();
  }

  get panel() {
    return this.currentHass?.panels?.["smart-energy"]?.config;
  }

  // The very dialogs of the HEM panel: a panel is built out of sight and lives as long as one is open.
  async openDetail(name) {
    if (this.detail?.shadowRoot && !this.detail.shadowRoot.querySelector("dialog[open]")) {
      this.detail.parentElement.remove();
      this.detail = null;
    }
    if (this.detail || !this.panel) return;
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed; width:0; height:0; overflow:hidden";
    this.detail = holder;
    try {
      await import("./energy-panel.js?v=2.8.0");
      const panel = document.createElement("smart-energy-panel");
      panel.route = { path: "/" };
      panel.narrow = window.matchMedia("(max-width: 870px)").matches;
      panel.panel = this.currentHass.panels["smart-energy"];
      panel.hass = this.currentHass;
      holder.append(panel);
      this.shadowRoot.append(holder);
      this.detail = panel;
      const dialog = panel.shadowRoot.querySelector('.detail-dialog[data-detail="' + name + '"]');
      if (!dialog) throw new Error("Neznámý detail: " + name);
      dialog.addEventListener("close", () => {
        holder.remove();
        if (this.detail === panel) this.detail = null;
      });
      panel.cockpit.dispatchEvent(new CustomEvent("hem-open-detail", { detail: name }));
    } catch (error) {
      console.error(error);
      holder.remove();
      this.detail = null;
      history.pushState(null, "", "/smart-energy");
      window.dispatchEvent(new CustomEvent("location-changed"));
    }
  }

  call(type, changes = {}) {
    return this.currentHass.callWS({ type, entry_id: this.panel.entry_id, ...changes });
  }

  async run(action) {
    if (this.pending) return;
    this.pending = true;
    this.message = "";
    this.update();
    try {
      await action();
    } catch (error) {
      this.message = error.message || "Povel se nepodařilo odeslat.";
    } finally {
      this.pending = false;
      this.update();
    }
  }

  // SOLAR and NT toggle on their own, ON and OFF override them.
  async choose(device, value) {
    const ev = this.view.data?.ev ?? {};
    if (value === "solar" || value === "night") {
      const lit = device === "boiler" ? boilerPressed(ev)[value]
        : !ev.ev_override && ev.modes?.control_ev !== false && ev[value + "_enabled"] === true;
      await this.call("smart_energy/ev_modes", { ...(device === "boiler" ? { device } : {}), [value]: !lit });
    } else {
      const { rules } = await this.call("smart_energy/device_rules");
      const override = ev[device + "_override"] === value ? null : value;
      await this.call("smart_energy/device_rules", { device, settings: { ...rules[device], override } });
    }
  }

  async setOutlet(entity, override) {
    const { outlets } = await this.call("smart_energy/outlets");
    const current = outlets.find((item) => item.entity === entity);
    if (!current?.automation) throw new Error("Režim tohoto spotřebiče nastav v panelu HEM.");
    const mode = current.automation.mode ?? (current.enabled ? current.protection_only ? "protection" : "solar" : "manual");
    const settings = { priority: -1, enabled: !["manual", "monitor"].includes(mode), protection_only: mode === "protection",
      watts: current.watts, min_on_s: current.min_on_s, min_off_s: current.min_off_s,
      indicator_w: current.indicator_w ?? 0, indicator_hold_s: current.indicator_hold_s ?? 30,
      restart_after_overload: mode !== "protection" && Boolean(current.restart_after_overload),
      automation: { ...current.automation, mode } };
    if (current.power_sensor) settings.power_sensor = current.power_sensor;
    if (override) settings.automation.override = override;
    else delete settings.automation.override;
    await this.call("smart_energy/outlets/save", { entity, expected: current, settings });
  }

  update() {
    if (!this.currentHass || !this.config) return;
    const panel = this.panel;
    const entities = panel?.entities ?? {};
    const readings = diagnosticsReadings(this.currentHass, {
      entity: this.config.entity ?? panel?.diagnostics?.ev,
      boiler_entity: this.config.boiler_entity ?? panel?.diagnostics?.boiler,
      outlets_entity: this.config.outlets_entity ?? panel?.diagnostics?.outlets,
    });
    // Buttons are offered to whoever may use them; the server refuses everybody else anyway.
    const inner = this.view.shadowRoot?.querySelectorAll("smart-energy-solar, smart-energy-vehicle, smart-energy-boiler") ?? [];
    for (const part of inner.length ? inner : [this.view]) {
      part.toggleAttribute("panel-controls", this.config.controls !== false && Boolean(panel?.entry_id)
        && this.currentHass.user?.is_admin !== false);
    }
    this.view.data = readings;
    this.view.hass = this.currentHass;
    this.view.readings = { ...readings,
      powerEntities: { thermostat: entities.boiler, climate: entities.vehicle_climate,
        ev: entities.ev_power, boiler: entities.boiler_power },
      chargeProfiles: { available: Boolean(panel?.entry_id) && this.currentHass.user?.is_admin !== false,
        pending: this.pending, message: this.message } };
  }

  static viewTag = "smart-energy-cockpit";
  getCardSize() { return 7; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return {}; }
  static getConfigElement() { return document.createElement("smart-energy-card-editor"); }
}

// The graphical editor of a dashboard card: only the parameters that card has.
const editorFields = {
  title: { label: "Nadpis", selector: { text: {} } },
  controls: { label: "Ovládací tlačítka", selector: { boolean: {} }, initial: true },
  stats: { label: "Údaje pod autem", selector: { boolean: {} }, initial: true },
  tiles: { label: "Dlaždice s hodnotami", selector: { boolean: {} }, initial: true },
  header: { label: "Záhlaví s počtem aktivních", selector: { boolean: {} }, initial: true },
  entities: { label: "Jen vybrané spotřebiče (prázdné = všechny)", selector: { entity: { multiple: true } } },
  hide: { label: "Nezobrazovat vůbec" },
  active_only: { label: "Schovat v klidu", selector: { boolean: {} }, initial: false },
  sort: { label: "Řazení", initial: "default", selector: { select: { mode: "dropdown", options: [
    { value: "default", label: "Jako v HEM" }, { value: "name", label: "Podle názvu" },
    { value: "power", label: "Podle příkonu" }, { value: "active", label: "Nejdřív běžící" },
    { value: "chosen", label: "V pořadí výběru" }] } } },
  columns: { label: "Sloupců vedle sebe (0 = podle šířky)", initial: 0,
    selector: { number: { min: 0, max: 8, step: 1, mode: "slider" } } },
  tile_width: { label: "Nejmenší šířka dlaždice (když sloupce nejsou dané)", selector: { number: { min: 90, max: 260, step: 2, mode: "slider", unit_of_measurement: "px" } }, initial: 118 },
};
const cardFields = {
  "smart-energy-solar-card": ["title"],
  "smart-energy-vehicle-card": ["title", "controls", "stats", "tiles"],
  "smart-energy-boiler-card": ["title", "controls", "tiles"],
  "smart-energy-appliances-card": ["title", "header", "entities", "hide", "active_only", "sort", "columns", "tile_width"],
  "smart-energy-card": ["title", "controls"],
};

class SmartEnergyCardEditor extends HTMLElement {
  setConfig(config) {
    this.config = config;
    this.draw();
  }

  set hass(value) {
    this.currentHass = value;
    this.draw();
  }

  draw() {
    if (!this.config || !this.currentHass) return;
    if (!this.form) {
      this.loadSelectors();
      this.form = document.createElement("ha-form");
      this.form.computeLabel = (item) => editorFields[item.name].label;
      this.form.addEventListener("value-changed", (event) => {
        event.stopPropagation();
        this.config = event.detail.value;
        this.dispatchEvent(new CustomEvent("config-changed",
          { detail: { config: this.config }, bubbles: true, composed: true }));
      });
      this.append(this.form);
    }
    const names = cardFields[String(this.config.type ?? "").replace("custom:", "")] ?? ["title"];
    const outlets = this.currentHass.states["sensor.smart_energy_outlets"]?.attributes.outlets ?? [];
    this.form.hass = this.currentHass;
    // Wallbox and boiler have no socket entity of their own, so hiding offers a list of names.
    const all = [{ value: "ev", label: "Wallbox" }, { value: "boiler", label: "Bojler" },
      ...outlets.map((item) => ({ value: item.entity,
        label: item.name || this.currentHass.states[item.entity]?.attributes.friendly_name || item.entity }))];
    this.form.schema = names.map((name) => ({ name,
      selector: name === "hide" ? { select: { multiple: true, mode: "dropdown", options: all } } : name === "entities" && outlets.length
        ? { entity: { multiple: true, include_entities: outlets.map((item) => item.entity) } } : editorFields[name].selector }));
    this.form.data = { ...Object.fromEntries(names.filter((name) => "initial" in editorFields[name])
      .map((name) => [name, editorFields[name].initial])), ...this.config };
  }

  // Home Assistant loads ha-form's selectors only once one of its own editors asks for them.
  async loadSelectors() {
    const helpers = await window.loadCardHelpers?.();
    const card = await helpers?.createCardElement({ type: "entities", entities: [] });
    await card?.constructor.getConfigElement?.();
  }
}
if (!customElements.get("smart-energy-card-editor")) customElements.define("smart-energy-card-editor", SmartEnergyCardEditor);

class SmartEnergySolarCard extends SmartEnergyCard {
  static viewTag = "smart-energy-solar";
}

class SmartEnergyVehicleCard extends SmartEnergyCard {
  static viewTag = "smart-energy-vehicle";
  getCardSize() { return 5; }
}

class SmartEnergyBoilerCard extends SmartEnergyCard {
  static viewTag = "smart-energy-boiler";
  getCardSize() { return 4; }
}

for (const [view, viewClass, type, cardClass, name, description] of [
  ["smart-energy-solar", SmartEnergySolar, "smart-energy-solar-card", SmartEnergySolarCard,
    "HEM · Solár, měnič a ATS", "Toky FVE, baterie, sítě a bypassu celého domu."],
  ["smart-energy-vehicle", SmartEnergyVehicle, "smart-energy-vehicle-card", SmartEnergyVehicleCard,
    "HEM · Auto a wallbox", "Stav baterie auta, kabel, tok energie a údaje wallboxu."],
  ["smart-energy-boiler", SmartEnergyBoiler, "smart-energy-boiler-card", SmartEnergyBoilerCard,
    "HEM · Bojler", "Teplota vody, příkon a animace ohřevu."],
]) {
  if (!customElements.get(view)) customElements.define(view, viewClass);
  if (!customElements.get(type)) {
    customElements.define(type, cardClass);
    window.customCards = window.customCards ?? [];
    window.customCards.push({ type, name, description, preview: true });
  }
}

if (!customElements.get("smart-energy-cockpit")) customElements.define("smart-energy-cockpit", SmartEnergyCockpit);
if (!customElements.get("smart-energy-card")) {
  customElements.define("smart-energy-card", SmartEnergyCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({ type: "smart-energy-card", name: "Home Energy Manager by Frymin",
    description: "3D přehled výroby, baterie, měniče a wallboxu.", preview: true });
}

const applianceStyles = [
  [/prack|washer/i, "mdi:washing-machine", "#8dcbff"], [/odvlh|dehumid/i, "mdi:air-humidifier", "#77e3d3"],
  [/konvic|kettle/i, "mdi:kettle", "#ffc889"], [/myck|dishwash/i, "mdi:dishwasher", "#a9a9ff"],
  [/susic|dryer/i, "mdi:tumble-dryer", "#e7a5ee"], [/lednic|fridge/i, "mdi:fridge-outline", "#a6e2fc"],
  [/troub|oven|stove/i, "mdi:stove", "#ffa28a"], [/satelit|satellite/i, "mdi:satellite-variant", "#c5a6f6"],
  [/topink|toaster/i, "mdi:toaster", "#ffcb81"], [/bazen|pool|cerpadl|pump/i, "mdi:pump", "#78dfde"],
];

export function applianceLook(name, attributes) {
  const hint = name.normalize("NFD").replace(/\p{M}/gu, "");
  const matched = applianceStyles.find(([pattern]) => pattern.test(hint));
  const icon = typeof attributes.icon === "string" && /^mdi:[a-z0-9-]+$/.test(attributes.icon) ? attributes.icon : null;
  return matched?.slice(1) ?? [icon || "mdi:power-socket-eu", "#a1c8f4"];
}

const outletModes = {
  "Jen sledovat": ["Jen sledovat", "Zobrazuje stav a může odesílat oznámení."],
  "Ručně": ["Ručně", "Zásuvku zapínáš a vypínáš sám."],
  "Auto z FVE": ["Podle přebytků FVE", "HEM zapíná zásuvku při dostatku solární energie a vypíná ji podle dostupného výkonu a limitů."],
  "Podle pravidel": ["Podle pravidel", "Spouštěče a podmínky upravíš v Nastavení → Spotřebiče."],
  "Jen ochrana EPS": ["Jen ochrana měniče", "Zásuvku zapínáš sám. Při přetížení nebo poruše ji HEM může odstavit, pokud dům napájí měnič."],
};

export function applianceProgram(config, states, watts) {
  if (!config.program) {
    const phase = Number.isFinite(watts) && [...(config.power_states ?? [])]
      .sort((a, b) => b.above - a.above).find((item) => watts >= item.above);
    return phase ? phase.label : null;
  }
  const raw = config.program && states[config.program]?.state;
  if (!raw || raw === "unknown" || raw === "unavailable") return null;
  for (const pair of (config.program_labels ?? "").split(",")) {
    const [value, label] = pair.split("=").map((part) => part.trim());
    if (value === raw && label) return label;
  }
  return raw;
}

// "79 → 55 %": what the assigned thermostat measures and aims at.
// The sentence of the appliance warning while its entity is in the watched state.
export function applianceAlert(config, states) {
  const state = config?.alert_entity && states[config.alert_entity];
  if (!state || String(state.state).toLowerCase() !== String(config.alert_state || "on").toLowerCase()) return "";
  return config.alert_text || "Varování";
}

export function thermostatReading(config, states) {
  const state = config?.thermostat && states[config.thermostat];
  if (!state || state.state === "unavailable") return "";
  const climate = config.thermostat.startsWith("climate.");
  const number = (value) => value != null && Number.isFinite(Number(value))
    ? Number(value).toLocaleString("cs-CZ", { maximumFractionDigits: 1 }) : null;
  const now = number(state.attributes[climate ? "current_temperature" : "current_humidity"]);
  const target = state.state === "off" ? "vyp." : number(state.attributes[climate ? "temperature" : "humidity"]);
  return (now ?? "?") + " → " + (target ?? "?") + (state.state === "off" ? "" : climate ? " °C" : " %");
}

function appliancePhase(entry) {
  if (entry.alert) return [entry.alert];
  if (entry.program) return [entry.program];
  if (entry.device?.on === false) return ["Vypnuto"];
  if (entry.device?.on == null && entry.device) return ["Nedostupné"];
  // An idle plug reports only changes, so its old "nothing" still stands. Otherwise
  // all that is sure is that the socket is on.
  if (entry.device && entry.meterStatus !== "fresh") {
    return [entry.meterStatus === "stale" && Number.isFinite(entry.watts) && entry.watts <= 1 ? "Připraveno" : "Zapnuto"];
  }
  if (entry.device && !Number.isFinite(entry.watts)) return ["Zapnuto"];
  // The socket is on and the appliance takes next to nothing: it waits to be used.
  if (entry.device && entry.watts <= 1) return ["Připraveno"];
  if (!entry.indicator.active || (Number.isFinite(entry.watts) && entry.watts <= 0)) {
    return [entry.indicator.glow ? "Dosvit" : "Klid"];
  }
  const watts = entry.watts ?? 0;
  switch (entry.look[0]) {
    case "mdi:washing-machine":
      if (watts >= 900) return ["≈ Ohřev vody", "heat"];
      if (watts >= 250) return ["≈ Ždímá", "spin"];
      if (watts >= 20) return ["≈ Pere", "wash"];
      break;
    case "mdi:dishwasher":
      if (watts >= 700) return ["≈ Ohřev vody", "heat"];
      if (watts >= 20) return ["≈ Myje", "wash"];
      break;
    case "mdi:tumble-dryer":
      if (watts >= 500) return ["≈ Suší", "heat"];
      if (watts >= 25) return ["≈ Točí bubnem", "spin"];
      break;
    case "mdi:fridge-outline":
      if (watts >= 15) return ["≈ Chladí", "cool"];
      break;
    case "mdi:stove":
    case "mdi:toaster":
    case "mdi:kettle":
    case "mdi:water-boiler":
      if (watts >= 100) return ["≈ Ohřívá", "heat"];
      break;
    case "mdi:air-humidifier":
      if (watts >= 10) return ["≈ Odvlhčuje", "cool"];
      break;
    case "mdi:ev-station":
      if (watts > 0) return ["Odebírá", "charge"];
      break;
    default:
      break;
  }
  return ["Odběr", "charge"];
}

function historyWatts(states, fallbackUnit) {
  const factors = { W: 1, kW: 1000, MW: 1000000 };
  return states.map((state) => {
    const unit = state.attributes?.unit_of_measurement ?? fallbackUnit;
    const time = Date.parse(state.last_changed);
    const value = typeof state.state === "string" && state.state.trim() ? Number(state.state) * factors[unit] : NaN;
    return [time, Number.isFinite(value) && value >= 0 ? value : null];
  }).filter(([time]) => Number.isFinite(time)).sort(([a], [b]) => a - b);
}

function drawPower(canvas, points, start, end) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const left = 64;
  const bottom = height - 31;
  const right = width - 18;
  const maximum = points.reduce((max, [, watts]) => Math.max(max, watts ?? 0), 0);
  const targetStep = (maximum > 0 ? Math.max(maximum, 0.001) : 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = ([1, 2, 2.5, 5].find((factor) => factor * magnitude >= targetStep) ?? 10) * magnitude;
  const tickCount = Math.ceil(maximum / step) || 4;
  const ceiling = tickCount * step;
  const axisFormat = new Intl.NumberFormat("cs-CZ", { maximumSignificantDigits: 4 });
  const x = (time) => left + Math.max(0, Math.min(1, (time - start) / (end - start))) * (right - left);
  const y = (watts) => bottom - watts / ceiling * (bottom - 19);
  ctx.clearRect(0, 0, width, height);
  ctx.font = "16px system-ui";
  ctx.fillStyle = "#b9cadb";
  ctx.strokeStyle = "#344b60";
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const watts = tick * step;
    const row = y(watts);
    ctx.beginPath();
    ctx.moveTo(left, row);
    ctx.lineTo(right, row);
    ctx.stroke();
    ctx.fillText(axisFormat.format(watts), 3, row + 4, left - 11);
  }
  const clock = new Intl.DateTimeFormat("cs-CZ", { hour: "2-digit", minute: "2-digit" });
  for (const ratio of [0, .25, .5, .75, 1]) {
    const label = clock.format(start + (end - start) * ratio);
    const at = left + ratio * (right - left);
    ctx.fillText(label, Math.min(at, width - ctx.measureText(label).width), height - 7);
  }
  ctx.beginPath();
  ctx.strokeStyle = "#7de1ff";
  ctx.lineWidth = 3;
  let previous = null;
  for (const [time, watts] of points) {
    if (previous != null) ctx.lineTo(x(time), y(previous));
    if (watts !== null) {
      if (previous == null) ctx.moveTo(x(time), y(watts));
      else ctx.lineTo(x(time), y(watts));
    }
    previous = watts;
  }
  if (previous != null) ctx.lineTo(right, y(previous));
  ctx.stroke();
}

class SmartEnergyAppliances extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display:block; min-width:0; color:#f1f7fd; font:inherit; }
        *, *::before, *::after { box-sizing:border-box; }
        .card { padding:clamp(14px,3vw,24px); border:1px solid #395c58; border-radius:16px;
          background:radial-gradient(ellipse at 38% 0%,#233c3a,#172b30 58%,#112227);
          box-shadow:inset 0 1px 0 #b0dbff29,0 12px 24px #070d1840; }
        header { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:13px; flex-wrap:wrap; }
        h2 { font-size:16px; margin:0; }
        .count, .note { color:#b9cadb; font-size:12px; }
        /* As the fourth overview card: same height as the others and compact. */
        :host([slot]) .card { height:100%; padding:10px; border-top-right-radius:0; }
        :host([slot]) .card > header { display:none; }
        :host([slot]) .tile { min-height:62px; padding:5px 4px; column-gap:5px; }
        :host([slot]) .emblem { width:32px; }
        :host([slot]) ul { gap:6px; }
        /* The other cards give the height; more appliances than fit are scrolled, the drawing ones first. */
        :host([slot]) .card { position:relative; min-height:300px; }
        :host([slot]) ul { position:absolute; inset:10px; overflow-y:auto; align-content:start; overscroll-behavior:contain;
          scrollbar-width:thin; scrollbar-color:#456581 transparent; }
        :host([slot]) li:has([data-drawing]) { order:-1; }
        ul { display:grid; grid-template-columns:var(--tile-columns,repeat(auto-fill,minmax(min(100%,var(--tile-min,118px)),1fr)));
          gap:8px; list-style:none; margin:0; padding:0; }
        li { min-width:0; }
    .tile[data-drawing] ha-icon { animation:drawing 1.2s ease-in-out infinite !important; }
    @keyframes drawing { 50% { opacity:.25; } }
    @media (prefers-reduced-motion:reduce) { .tile[data-drawing] ha-icon { animation:none !important; } }
        .tile { appearance:none; color:inherit; font:inherit; display:grid; grid-template-columns:auto minmax(0,1fr);
          align-items:center; align-content:center; text-align:left; gap:1px 7px; width:100%; min-height:68px; border:1px solid #425974; border-radius:12px; cursor:pointer;
          padding:7px 4px; background:linear-gradient(151deg,#2c4157,#162638 53%,#122033);
          box-shadow:inset 0 1px 0 #e1f3ff22,inset 0 -3px 0 #0b1425,0 4px 8px #080f1c69; }
        .tile:hover { border-color:#83b0d1; background:linear-gradient(151deg,#364f65,#192e43); }
        .tile:focus-visible, .close:focus-visible { outline:2px solid #93dfff; outline-offset:2px; }
        .tile[data-glow] { border-color:#77b7a3; background:linear-gradient(150deg,#2c514a,#122f32);
          box-shadow:inset 0 1px 0 #c6ffe22b,inset 0 -3px 0 #0d2428,0 0 12px #79ecd02e; }
        .tile[data-fading] { border-color:#527f77; }
        .emblem { position:relative; isolation:isolate; display:grid; place-items:center; width:38px; height:38px; border-radius:11px;
          color:var(--glyph); background:linear-gradient(145deg,#435973,#1a293e 60%,#0f1b2d);
          border:1px solid #91adc24d; box-shadow:inset 0 1px 0 #edfbff24,0 3px 6px #03091091; grid-column:1; grid-row:1 / span 3; }
        .reading { grid-column:1; grid-row:4; justify-self:center; font-size:9px; white-space:nowrap; color:#c6d9eb; }
        .reading:empty { display:none; }
        li > .tile { height:82px; min-height:82px; grid-template-rows:15px 14px 14px 14px; row-gap:1px; }
        .phase, .demand, .used, .run { grid-column:2; }
        ha-icon { --mdc-icon-size:24px; filter:drop-shadow(0 2px 2px #03070cb0); }
        .tile[data-glow] ha-icon { filter:drop-shadow(0 0 6px var(--glyph)); }
        .phase, .used, .run { font-size:10px; color:#c6d9eb; min-height:12px; min-width:0; overflow:hidden; text-overflow:ellipsis;
          white-space:nowrap; font-variant-numeric:tabular-nums; }
        .phase { font-size:11px; font-weight:800; color:#ffdd33; text-shadow:0 1px 2px #000d; }
        :host([hide-header]) .card > header { display:none; }
        .tile[data-rest] { border-color:#3b4550; background:linear-gradient(151deg,#2a3038,#1a1f26 60%); }
        .tile[data-rest] .phase { color:#a3acb8; }
        .tile[data-rest] .demand, .tile[data-rest] .used, .tile[data-rest] .run { color:#8d96a2; }
        .tile[data-rest] .emblem { color:#8d96a2; }
        .emblem::after { content:""; position:absolute; pointer-events:none; opacity:0; }
        .emblem .warning { display:none; position:absolute; top:-7px; right:-7px; --mdc-icon-size:18px; color:#ffb020; }
        .tile[data-alert] .emblem .warning { display:block; }
        .tile[data-alert] .phase { color:#ffb020; }
        [data-motion="spin"] .emblem::after, [data-motion="wash"] .emblem::after {
          opacity:.95; border:1.5px dashed var(--glyph); inset:3px; border-radius:50%;
          animation:drum 1s linear infinite; }
        [data-motion="wash"] .emblem::after { animation:drum 2.4s ease-in-out infinite alternate; }
        [data-motion="heat"] .emblem::after { opacity:1; inset:3px 4px; background:radial-gradient(ellipse at 50% 90%,#ffb0756b,transparent 71%);
          animation:warm 1.5s ease-in-out infinite alternate; }
        [data-motion="cool"] .emblem::after, [data-motion="charge"] .emblem::after {
          opacity:1; inset:4px; border:1px solid var(--glyph); border-radius:11px; animation:pulse 1.8s ease-out infinite; }
        @keyframes drum { to { transform:rotate(360deg); } }
        @keyframes warm { to { transform:translateY(-3px); opacity:.45; } }
        @keyframes pulse { from { transform:scale(.75); opacity:1; } to { transform:scale(1.35); opacity:.15; } }
        @media (prefers-reduced-motion: reduce) { .emblem::after { animation:none !important; } }
        .mode-panel h4, .history-title { margin:0 0 8px; font-size:13px; }
        .mode-panel { margin:0 0 14px; padding:9px 10px; border:1px solid #405873; border-radius:10px; }
        .buttons { display:flex; flex-wrap:wrap; gap:5px; }
        .mode-button { padding:6px 9px; border:1px solid #567995; border-radius:7px; color:inherit; background:#1b344c; cursor:pointer; font:inherit; }
        .mode-button[aria-pressed="true"] { background:#16794c; font-weight:650; }
        .mode-button:disabled { cursor:wait; }
        .mode-note { margin:5px 0 0; font-size:12px; color:#c1d9e8; }
        .mode-note:empty, .history-note:empty { display:none; }
        .demand { font-size:11px; font-weight:650; font-variant-numeric:tabular-nums; white-space:nowrap; }
        .demand[data-stale] { color:#b9cadb; }
        dialog { width:min(calc(100vw - 28px),620px); max-height:calc(100dvh - 28px); overflow:auto;
          padding:19px; color:#f1f7fd; border:1px solid #395c58; border-radius:18px; box-shadow:0 24px 60px #000c;
          background:radial-gradient(ellipse at 42% 0%,#223d3c,#172c31 45%,#112027); }
        .rules-panel { margin:0 0 14px; padding:10px 12px; border-radius:14px; border:1px solid #456581; background:#0b1b2b99;
          box-shadow:inset 0 2px 6px #02070d88; }
        .rules-panel h4 { margin:0 0 8px; font-size:13px; }
        .rules-panel ol { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
        .rules-panel li { padding:8px 11px; border-radius:10px; border:1px solid #6d94b544; font-size:13px; line-height:1.4;
          background:linear-gradient(150deg,#22405a,#122437 70%); box-shadow:inset 0 1px 1px #d8efff22,0 3px 6px #02070d88; }
        .rules-panel li[data-active] { border-color:#3fbf7f; box-shadow:inset 3px 0 0 #3fbf7f,0 3px 8px #02070d99; }
        dialog::backdrop { background:#060b14bd; }
        dialog h3 { margin:0; font-size:19px; overflow-wrap:anywhere; }
        .close { background:#263b50; color:inherit; border:1px solid #557490; border-radius:8px;
          cursor:pointer; padding:6px 10px; font:inherit; }
        .appliance-summary { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; margin:0 0 13px;
          color:#c1d9e8; font-size:13px; }
        .live-power { color:#f1f7fd; font-weight:650; }
        .decision { color:#ffd69b; }
        canvas { display:block; width:100%; height:auto; }
        [hidden] { display:none !important; }
      </style>
      <section class="card" aria-label="Přehled spotřebičů">
        <header><h2>Spotřebiče</h2><span class="count"></span></header>
        <ul></ul>
      </section>
      <dialog aria-labelledby="appliance-title">
        <header><h3 id="appliance-title"></h3><button class="close" type="button">Zavřít</button></header>
        <p class="appliance-summary"><strong class="live-power"></strong><span class="live-phase"></span></p>
        <section class="mode-panel" aria-label="Řízení zásuvky" hidden>
          <h4>Ovládání</h4>
          <div class="buttons" role="group" aria-label="Ovládání spotřebiče">
            ${[["on", "ON"], ["rules", "RULES"], ["off", "OFF"]].map(([value, label]) =>
              `<button class="mode-button" type="button" data-mode="${value}">${label}</button>`).join("")}
          </div>
          <p class="mode-note current-mode"></p><p class="mode-note decision"></p><p class="mode-note save-status" role="status"></p>
        </section>
        <section class="rules-panel" hidden><h4>Pravidla</h4><ol></ol></section>
        <h4 class="history-title">Příkon za posledních 24 hodin</h4>
        <p class="note history-note" role="status"></p>
        <canvas width="720" height="250" role="img" aria-label="Historie příkonu ve wattech" hidden></canvas>
      </dialog>`;
    this.list = root.querySelector("ul");
    this.count = root.querySelector(".count");
    this.dialog = root.querySelector("dialog");
    this.canvas = root.querySelector("canvas");
    this.note = root.querySelector(".history-note");
    this.tiles = new Map();
    this.request = 0;
    this.modeButtons = [...root.querySelectorAll(".mode-button")];
    this.modeButtons.forEach((button) => button.addEventListener("click", () => this.saveMode(button.dataset.mode)));
    this.dialog.addEventListener("close", () => { if (!this.dialog.open) this.openId = null; });
    root.querySelector(".close").addEventListener("click", () => this.dialog.close());
  }

  set readings({ ev, boiler, outlets, states = {}, powerEntities = {}, outletDecision = "" }) {
    this.outletDecision = outletDecision;
    this.outletAutomationPaused = ev?.interventions_active === false || ev?.modes?.control_outlets === false;
    const entries = [];
    if (ev?.indicator && ev.devices?.has_wallbox !== false) entries.push({
      id: "ev", name: "Wallbox", look: ["mdi:ev-station", "#91e9a1"],
      indicator: ev.indicator, watts: ev.ev_w ?? ev.ev_w_last, stats: ev.statistics, sensor: ev.power_sensor ?? powerEntities.ev,
      meterStatus: ev.ev_w == null && Number.isFinite(ev.ev_w_last) ? "stale" : undefined,
    });
    const showBoiler = ev?.devices?.has_boiler !== false;
    if (showBoiler && boiler?.indicator && boiler.heating != null) entries.push({
      id: "boiler", name: "Bojler", look: ["mdi:water-boiler", "#ffbd83"],
      indicator: boiler.indicator, watts: boiler.boiler_w, stats: boiler.statistics, sensor: boiler.power_sensor ?? powerEntities.boiler,
    });
    for (const device of outlets?.outlets ?? []) {
      if (device.linked_boiler && boiler?.indicator && boiler.heating != null) continue;
      const attributes = states[device.entity]?.attributes ?? {};
      const config = device.automation ?? {};
      const name = config.name || attributes.friendly_name || device.entity;
      const look = applianceLook(name, attributes);
      if (config.icon) look[0] = config.icon;
      if (config.icon_color) look[1] = config.icon_color;
      entries.push({
        id: device.entity, name, device, look, program: applianceProgram(config, states, device.on ? device.measured_w : null),
        indicator: device.indicator ?? { active: Boolean(device.on), glow: Boolean(device.on) },
        watts: device.measured_w ?? device.last_measured_w, stats: device.statistics, sensor: device.power_sensor,
        meterStatus: device.meter_status, age: device.power_age_s, reading: thermostatReading(config, states),
        alert: applianceAlert(config, states),
      });
    }
    // A dashboard card may show only some appliances.
    const { entities: chosen = [], hide = [], activeOnly = false, sort = "" } = this.filter ?? {};
    const resting = (entry) => !entry.alert
      && (!entry.indicator.active || ["Připraveno", "Vypnuto", "Klid"].includes(appliancePhase(entry)[0]));
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      if (chosen.length && !chosen.includes(entries[index].id) || hide.includes(entries[index].id)) entries.splice(index, 1);
    }
    // The count keeps the resting ones, so the card still says how many there are.
    const total = entries.length;
    if (activeOnly) entries.splice(0, total, ...entries.filter((entry) => !resting(entry)));
    const byName = (a, b) => a.name.localeCompare(b.name, "cs");
    const order = {
      name: byName,
      power: (a, b) => (b.watts ?? -1) - (a.watts ?? -1) || byName(a, b),
      active: (a, b) => Number(b.indicator.active) - Number(a.indicator.active) || byName(a, b),
      chosen: (a, b) => chosen.indexOf(a.id) - chosen.indexOf(b.id),
    }[sort];
    if (order) entries.sort(order);
    this.entries = new Map(entries.map((entry) => [entry.id, entry]));
    this.states = states;
    this.count.textContent = !total ? "Čekám na stavy" : activeOnly && !entries.length ? "Vše v klidu"
      : entries.filter((entry) => entry.indicator.active).length + " / " + total + " aktivních";
    for (const [id, tile] of this.tiles) {
      if (!this.entries.has(id)) {
        tile.item.remove();
        this.tiles.delete(id);
      }
    }
    for (const [index, entry] of entries.entries()) {
      if (!this.tiles.has(entry.id)) this.tiles.set(entry.id, this.makeTile(entry.id));
      const { item, button, icon, demand, phase, today, run, reading } = this.tiles.get(entry.id);
      if (this.list.children[index] !== item) this.list.insertBefore(item, this.list.children[index] ?? null);
      const [status, motion] = appliancePhase(entry);
      if (motion) button.dataset.motion = motion;
      else button.removeAttribute("data-motion");
      phase.textContent = status === "Měření chybí" ? "---" : status;
      reading.textContent = entry.reading ?? "";
      const stale = entry.meterStatus === "stale" || entry.meterStatus === "waiting";
      const watts = display(entry.watts, "W");
      // An assigned energy entity wins over HEM's own estimate from measured power.
      const meter = states[entry.device?.automation?.energy];
      const used = meter && !["unavailable", "unknown"].includes(meter.state)
        ? display(Number(meter.state), meter.attributes.unit_of_measurement)
        : Number.isFinite(entry.stats?.today_kwh) ? energy(entry.stats.today_kwh, entry.stats.estimated) : "—";
      today.textContent = used;
      const running = Number.isFinite(entry.stats?.today_s) ? duration(entry.stats.today_s) : "";
      run.textContent = running || "—";
      button.title = [entry.name, status, ...(entry.reading ? [entry.reading] : []), (stale ? "Naposledy " : "") + watts,
        ...(used === "—" ? [] : ["dnes " + used]), ...(running ? ["v provozu " + running] : [])].join(" · ");
      button.setAttribute("aria-label", button.title + " · zobrazit detail");
      const glow = entry.indicator.glow && status !== "Připraveno";
      button.toggleAttribute("data-glow", glow);
      button.toggleAttribute("data-rest", status === "Připraveno" || status === "Vypnuto");
      button.toggleAttribute("data-fading", glow && !entry.indicator.active);
      button.style.setProperty("--glyph", entry.look[1]);
      button.toggleAttribute("data-alert", Boolean(entry.alert));
      icon.setAttribute("icon", entry.look[0]);
      demand.toggleAttribute("data-stale", stale);
      button.toggleAttribute("data-drawing", !stale && entry.watts > 5);
      demand.textContent = (stale && Number.isFinite(entry.watts) ? "~ " : entry.device?.estimated ? "≈ " : "") + watts;
    }
    if (this.dialog.open) this.updateDetailState(this.entries.get(this.openId));
  }

  makeTile(id) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tile";
    button.setAttribute("aria-haspopup", "dialog");
    const emblem = document.createElement("span");
    emblem.className = "emblem";
    const icon = document.createElement("ha-icon");
    icon.setAttribute("aria-hidden", "true");
    const warning = document.createElement("ha-icon");
    warning.className = "warning";
    warning.setAttribute("icon", "mdi:alert");
    emblem.append(icon, warning);
    const demand = document.createElement("span");
    demand.className = "demand";
    const phase = document.createElement("span");
    phase.className = "phase";
    const today = document.createElement("span");
    today.className = "used";
    const run = document.createElement("span");
    run.className = "run";
    const reading = document.createElement("span");
    reading.className = "reading";
    button.append(emblem, phase, demand, today, run, reading);
    button.addEventListener("click", () => this.openDetails(this.entries.get(id)));
    item.append(button);
    return { item, button, icon, demand, phase, today, run, reading };
  }

  updateDetailState(entry) {
    const [phase] = entry ? appliancePhase(entry) : ["Spotřebič už není dostupný"];
    const watts = entry?.watts;
    const last = ["stale", "waiting"].includes(entry?.meterStatus);
    const powerLabel = Number.isFinite(watts) ? (last ? "Naposledy " : "Příkon ") + display(watts, "W") : "";
    const power = this.dialog.querySelector(".live-power");
    power.textContent = powerLabel;
    power.title = last && Number.isFinite(entry?.age) ? "Stáří měření " + duration(entry.age) : "";
    this.dialog.querySelector(".live-phase").textContent = phase;

    const device = entry?.device;
    const sentences = device?.automation?.sentences ?? [];
    const rulesPanel = this.dialog.querySelector(".rules-panel");
    rulesPanel.hidden = !sentences.length;
    rulesPanel.querySelector("ol").replaceChildren(...sentences.map((rule, index) => {
      const item = Object.assign(document.createElement("li"), { textContent: describeRule(rule, index) });
      item.toggleAttribute("data-active", device.rule_index === index);
      return item;
    }));
    this.dialog.querySelector(".mode-panel").hidden = !device;
    if (!device) return;
    // The same three choices as in the settings; how it runs is decided by the rules there.
    const mode = device.automation?.mode ?? (device.protection_only ? "protection" : device.enabled ? "solar" : "manual");
    const locked = mode === "monitor" || device.priority === 3;
    const current = device.automation?.override ?? "rules";
    const canChange = !device.always_on && Boolean(this.changeOutletMode);
    this.dialog.querySelector(".current-mode").textContent = device.always_on ? "Mimo řízení HEM."
      : locked ? "Jen sledovat: HEM tento spotřebič nespíná."
      : current === "on" ? "Ručně zapnuto, pravidla neběží."
      : current === "off" ? "Ručně vypnuto, pravidla neběží."
      : "Řídí se podle pravidel z Nastavení → Spotřebiče.";
    const blocked = device.restart_blocked && device.on === false;
    this.dialog.querySelector(".decision").textContent = device.always_on ? "" : device.error ||
      (blocked ? "Po odstavení čeká na ruční zapnutí." :
        device.enabled ? device.rule_reason || device.decision || this.outletDecision ||
          (this.outletAutomationPaused ? "Automatické řízení je teď vypnuté." : "") : "");
    this.modeButtons.forEach((button) => {
      button.hidden = !canChange;
      button.disabled = locked || this.savingMode === true;
      button.setAttribute("aria-pressed", String(canChange && !locked && button.dataset.mode === current));
    });
  }

  async saveMode(mode) {
    const id = this.openId;
    if (this.savingMode || !this.changeOutletMode || !this.entries.get(id)?.device) return;
    if (this.modeButtons.some((button) => button.dataset.mode === mode && button.getAttribute("aria-pressed") === "true")) return;
    this.savingMode = true;
    const status = this.dialog.querySelector(".save-status");
    status.textContent = "Ukládám…";
    this.updateDetailState(this.entries.get(id));
    try {
      await this.changeOutletMode(id, mode);
      if (this.openId === id) status.textContent = "Uloženo.";
    } catch (error) {
      if (this.openId === id) status.textContent = error.message || "Uložení se nepodařilo.";
    } finally {
      this.savingMode = false;
      if (this.dialog.open) this.updateDetailState(this.entries.get(this.openId));
    }
  }

  async openDetails(entry) {
    if (!entry || this.dialog.open) return;
    const token = ++this.request;
    this.openId = entry.id;
    this.dialog.querySelector(".save-status").textContent = "";
    this.updateDetailState(entry);
    this.dialog.querySelector("h3").textContent = entry.name;
    const meter = this.states[entry.sensor];
    this.canvas.hidden = true;
    const unit = meter?.attributes?.unit_of_measurement;
    const supported = ["W", "kW", "MW"].includes(unit);
    this.note.textContent = entry.sensor && supported ? "Načítám historii…" : "Graf nemá přiřazený senzor příkonu.";
    this.dialog.showModal();
    if (!entry.sensor || !supported) return;

    try {
      const end = Date.now();
      const start = end - 24 * 60 * 60 * 1000;
      const query = new URLSearchParams({
        filter_entity_id: entry.sensor, end_time: new Date(end).toISOString(),
        minimal_response: "", no_attributes: "", significant_changes_only: "0",
      });
      const response = await this.hass.callApi("GET", "history/period/" + new Date(start).toISOString() + "?" + query);
      if (token !== this.request || !this.dialog.open) return;
      const points = historyWatts(response?.[0] ?? [], unit);
      if (!points.some(([, watts]) => watts != null)) {
        this.note.textContent = "Za posledních 24 hodin nejsou v historii platná měření příkonu.";
        return;
      }
      drawPower(this.canvas, points, start, end);
      this.canvas.hidden = false;
      this.note.textContent = "";
    } catch {
      if (token === this.request && this.dialog.open) this.note.textContent = "Historii příkonu se nepodařilo načíst.";
    }
  }
}

class SmartEnergyAppliancesCard extends SmartEnergyCard {
  static viewTag = "smart-energy-appliances";
  getCardSize() { return 4; }
}

if (!customElements.get("smart-energy-appliances")) customElements.define("smart-energy-appliances", SmartEnergyAppliances);
if (!customElements.get("smart-energy-appliances-card")) {
  customElements.define("smart-energy-appliances-card", SmartEnergyAppliancesCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({ type: "smart-energy-appliances-card", name: "HEM · Spotřebiče",
    description: "Piktogramy spotřebičů s detailem a grafem příkonu.", preview: true });
}
