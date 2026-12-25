const format = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });
const display = (number, unit) => Number.isFinite(number) ? format.format(number) + " " + unit : "—";
const energyFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 });
const energy = (value, estimated) => Number.isFinite(value)
  ? (estimated ? "≈ " : "") + energyFormat.format(value) + " kWh" : "—";
const duration = (seconds) => Number.isFinite(seconds)
  ? seconds < 60 ? seconds + " s" : seconds < 3600 ? Math.floor(seconds / 60) + " min"
    : Math.floor(seconds / 3600) + " h " + Math.floor(seconds / 60) % 60 + " min"
  : "—";
const meterEnergy = (statistics) => statistics?.estimated === false && Number.isFinite(statistics.today_kwh)
  ? energy(statistics.today_kwh, false) : "";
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
  :host(:not([panel-controls])) .open-detail, :host(:not([panel-controls])) .charge-profiles { display:none; }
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
  card.addEventListener("click", (event) => {
    if (!element.hasAttribute("panel-controls")) return;
    const button = event.composedPath().find((node) => node instanceof HTMLButtonElement);
    if (button && !button.classList.contains("open-detail")) return;
    element.dispatchEvent(new CustomEvent("hem-open-detail", { detail:name, bubbles:true, composed:true }));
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
      .diagram { position:relative; margin:9px 0 0; height:clamp(346px,88cqi,396px); border-radius:14px;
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
      .node:not(.inverter) { background:none; border-color:transparent; box-shadow:none;
        text-shadow:0 1px 3px #06111e, 0 0 6px #06111e; }
      .node .name { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
      .node strong { font-size:clamp(12px,3.8cqi,18px); white-space:nowrap; }
      .node small { line-height:1.14; font-size:10px; max-width:100%; overflow-wrap:anywhere; }
      .node .dial { width:42px; height:28px; }
      .node .dial ha-icon { --mdc-icon-size:16px; }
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
      <header><h2>Solár, měnič a ATS</h2><div class="card-actions">
        <button type="button" class="card-button open-detail" aria-haspopup="dialog">Detail</button></div></header>
      <div class="diagram" role="group" aria-label="Toky energie v domě">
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
        <div class="node pv">${gauge("pv", "mdi:solar-power-variant")}
          <span class="name">FVE</span><strong data-field="pv"></strong><small data-field="pv-today"></small><small data-field="pv-forecast"></small></div>
        <div class="node grid">${gauge("grid", "mdi:transmission-tower")}
          <span class="name">Síť</span><strong data-field="grid"></strong><small data-field="grid-detail"></small></div>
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
          <span class="name">Dům</span><strong data-field="house"></strong><small data-field="house-source"></small><small data-field="house-today"></small>
          <small class="eps-detail" data-field="eps"></small>
          <small class="eps-detail" data-field="limit"></small></div>
      </div>
      </section>`;
    bindCardDetail(this, "solar");
    this.wires = Object.fromEntries([...root.querySelectorAll("[data-wire]")].map((item) => [item.dataset.wire, item]));
  }

  set readings({ ev }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    const { eps_w: eps, eps_limit_w: limit, pv_w: pv, battery_power_w: battery, grid_power_w: grid,
      house_bypass_w: bypass, eps_voltage_v: voltage } = data;
    const position = data.ats_house_source ?? (data.ats_confirmed ? data.actual_source : null);
    const inferredGrid = !position && data.ats_has_relay === true && Number.isFinite(voltage) && voltage >= 0 && voltage < 10;
    const fromGrid = position === "síť" || inferredGrid;
    const fromInverter = position === "FVE" || (!data.ats_has_relay && data.actual_source === "FVE" && !position);
    const houseWatts = fromGrid ? bypass : fromInverter ? eps : null;
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const warning = data.inverter_alarm === true || (hasLoad && eps >= limit - (data.eps_reserve_w ?? 0));
    const directions = {
      pv: pv > 0 && "forward",
      grid: grid > 0 ? "forward" : grid < 0 && "reverse",
      battery: battery > 0 ? "forward" : battery < 0 && "reverse",
      eps: fromInverter && eps > 0 && "forward",
      "eps-direct": fromInverter && eps > 0 && "forward",
      house: fromInverter && eps > 0 && "forward",
      "bypass-in": fromGrid && bypass > 0 && "forward",
      "bypass-out": fromGrid && bypass > 0 && "forward",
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
    ats.toggleAttribute("data-flow", fromGrid ? bypass > 0 : fromInverter && eps > 0);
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
    updateGauge(root, "grid", Number.isFinite(grid) ? Math.abs(grid) : fromGrid ? bypass : null, data.grid_capacity_w);
    updateGauge(root, "battery", data.battery_soc, 100);
    updateGauge(root, "house", fromGrid ? null : eps, limit);
    root.querySelector(".card").toggleAttribute("data-warning", warning);
    inverter.querySelector(".inverter-status").title = data.inverter_status || alarmLabel;
    inverter.querySelector(".inverter-alarm").title = alarmInfo;
    updateFields(root, {
      "chip-pv": flows(pv) ? power(pv) : "",
      "chip-grid": flows(Math.abs(grid)) ? power(Math.abs(grid)) : "",
      "chip-battery": flows(Math.abs(battery)) ? power(Math.abs(battery)) : "",
      "chip-house": flows(houseWatts) ? power(houseWatts) : "",
      pv: power(pv),
      "pv-today": Number.isFinite(data.pv_statistics?.today_kwh)
        ? "Dnes " + energy(data.pv_statistics.today_kwh, data.pv_statistics.estimated) : "",
      "pv-forecast": Number.isFinite(data.pv_forecast_today_kwh) ? "Odhad " + energy(data.pv_forecast_today_kwh, false) : "",
      grid: power(Number.isFinite(grid) ? Math.abs(grid) : null),
      "grid-detail": Number.isFinite(data.grid_statistics?.today_kwh)
        ? "Dnes " + energy(data.grid_statistics.today_kwh, data.grid_statistics.estimated) : "",
      "house-today": Number.isFinite(data.house_statistics?.today_kwh)
        ? "Dnes " + energy(data.house_statistics.today_kwh, data.house_statistics.estimated) : "",
      "inverter-status": data.inverter_status || alarmLabel || "Stav neznámý",
      "inverter-alarm": alarmInfo || (data.inverter_status && data.inverter_alarm_status !== "normal" ? alarmLabel : ""),
      soc: display(data.battery_soc, "%"),
      battery: Number.isFinite(battery) ? (battery > 0 ? "▲ " : battery < 0 ? "▼ " : "") + power(Math.abs(battery)) : "Výkon neznámý",
      "battery-plus": Number.isFinite(data.battery_charge_today_kwh) ? "↑ " + energy(data.battery_charge_today_kwh, false) : "",
      "battery-minus": Number.isFinite(data.battery_discharge_today_kwh) ? "↓ " + energy(data.battery_discharge_today_kwh, false) : "",
      ats: inferredGrid ? "Bypass · odhad" : fromGrid ? "Bypass · síť" : position === "FVE" ? "Měnič / EPS" : "—",
      house: power(houseWatts),
      "house-source": inferredGrid ? "Ze sítě · odhad" : fromGrid ? "Ze sítě" : fromInverter ? "Z výstupu EPS" : "—",
      eps: "",
      limit: hasLoad && !fromGrid
        ? (eps > limit ? "Překročen limit EPS" : "") : "",
    });
  }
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
      .cable { fill:none; stroke:#78d5ff; stroke-width:4; stroke-linecap:round;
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
      .charge-profiles { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:10px; }
      .charge-profiles .card-button { min-height:32px; padding-inline:11px; }
      .profile-status { flex-basis:100%; margin:0; color:#c1d9e8; font-size:11px; }
      .profile-status:empty { display:none; }
      .station-screen { fill:#d8f6ff; font-size:8px; font-weight:700; font-variant-numeric:tabular-nums; }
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
      @media (prefers-reduced-motion: reduce) { .cable,.plug { transition:none; } .garage[data-drawing] .charge { animation:none; } }
      </style><section class="card vehicle-card" aria-label="Auto a wallbox">
      <header><h2>Auto a wallbox</h2><div class="card-actions"><span class="secondary" data-field="status"></span>
        <button type="button" class="card-button open-detail" aria-haspopup="dialog">Detail</button></div></header>
      <div class="garage">
        <svg class="car-art" viewBox="0 0 360 150" aria-hidden="true">
          <defs>
            <linearGradient id="wallbox" x2="1" y2="1"><stop stop-color="#99b8ce"/><stop offset=".23" stop-color="#4f6b85"/><stop offset="1" stop-color="#1e2d40"/></linearGradient>
          </defs>
          <ellipse cx="215" cy="129" rx="136" ry="10" fill="#060d19" opacity=".69"/>
          <path d="M37 128 H331" stroke="#688ca3" opacity=".20"/>
          <image href="/smart_energy_assets/vehicle-silver.webp?v=1.7.0" x="77" y="24" width="270" height="106"/>
          <rect x="17" y="24" width="38" height="59" rx="9" fill="#111e2c" opacity=".8"/>
          <rect x="14" y="21" width="38" height="59" rx="9" fill="url(#wallbox)" stroke="#bbd9ec" stroke-opacity=".6"/>
          <rect x="17" y="29" width="32" height="26" rx="4" fill="#101c2a"/>
          <text class="station-screen" x="33" y="46" text-anchor="middle" data-field="station-power"></text>
          <circle class="station-led" cx="33" cy="33" r="1.7"/>
          <circle cx="33" cy="68" r="3" fill="#82d8ff"/>
          <path class="cable" pathLength="1" d="M33 76 C33 127 85 126 86 103 S87 68 117 68"/>
          <path class="charge" d="M33 76 C33 127 85 126 86 103 S87 68 117 68"/>
          <g class="plug">
            <circle class="port" cx="119" cy="68" r="4" fill="#17344b" stroke="#abdafa"/>
            <path d="M111 65h9v6h-9z" fill="#d2f3ff" stroke="#2f789c"/>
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
            <div><dt data-field="rate-label"></dt><dd data-field="power"></dd></div>
            <div><dt>Nabíjení do</dt><dd data-field="target"></dd></div>
            <div><dt>Zbývá do cíle</dt><dd data-field="eta"></dd></div>
          </dl>
        </div>
      </div>
      <dl class="stats">
        <div><dt>Nastavený proud</dt><dd data-field="amps"></dd></div>
        <div><dt>Zdroj wallboxu</dt><dd data-field="source"></dd></div>
        <div class="daily"><dt>Dnes podle měřidla</dt><dd data-field="today"></dd></div>
        <div><dt>Klimatizace auta</dt><dd data-field="climate"></dd></div>
      </dl>
      <div class="charge-profiles" role="group" aria-label="Režimy nabíjení">
        <button type="button" class="card-button" data-charge-profile="manual" title="Vypne automatiku wallboxu, ATS a přípravy">Manuál</button>
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="solar" title="SOLAR nabíjení">SOLAR</button>
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="night" title="Nabíjení při nízkém tarifu">NT</button>
        <p class="profile-status" role="status"></p>
      </div>
      </section>`;
    bindCardDetail(this, "vehicle");
    for (const button of this.shadowRoot.querySelectorAll("[data-charge-profile]")) {
      button.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hem-charge-profile",
        { detail:button.dataset.chargeProfile, bubbles:true, composed:true })));
    }
  }

  set readings({ ev, chargeProfiles }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    const connected = data.vehicle_connected === true;
    const charging = connected && data.vehicle_charging === true;
    const drawing = connected && (data.ev_w > 0 || (charging && !Number.isFinite(data.ev_w)));
    const source = data.wallbox_source_confirmed === false ? null :
      data.ats_house_source ?? (data.ats_confirmed || data.ats_has_relay === false ? data.actual_source : null);
    const garage = root.querySelector(".garage");
    garage.toggleAttribute("data-connected", connected);
    garage.toggleAttribute("data-drawing", drawing);
    garage.dataset.station = data.vehicle_fault ? "fault" : charging ? "charging" : connected ? "connected" : "idle";
    const auto = data.modes?.control_ev === true;
    const canSwitch = chargeProfiles?.available && data.interventions_active === true && data.departure_until == null;
    for (const button of root.querySelectorAll("[data-charge-profile]")) {
      const mode = button.dataset.chargeProfile;
      const manual = mode === "manual";
      const helper = chargeProfiles?.[mode];
      button.disabled = !canSwitch || chargeProfiles.pending || (manual ? data.modes?.control_ev == null : helper !== "on" && helper !== "off");
      button.setAttribute("aria-pressed", String(manual ? data.modes?.control_ev === false : auto && helper === "on"));
    }
    root.querySelector(".profile-status").textContent = chargeProfiles?.message || (
      data.departure_until != null ? "Probíhá příprava vozidla" : data.wallbox_thermal_reason ?? "");
    const liveSoc = Number.isFinite(data.vehicle_soc) ? data.vehicle_soc : null;
    const soc = liveSoc ?? (Number.isFinite(data.vehicle_soc_last) ? data.vehicle_soc_last : null);
    const target = Number.isFinite(data.vehicle_target_soc) ? data.vehicle_target_soc : null;
    const capacity = data.vehicle_battery_capacity_kwh;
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
      ? Math.ceil((target - liveSoc) / 100 * capacity * 60000 / (data.ev_w * 0.9)) : null;
    root.querySelector('[data-field="eta"]').title = eta === null ? "" :
      "Odhad při aktuálním příkonu a předpokládané účinnosti 90 %.";
    const today = meterEnergy(data.statistics);
    root.querySelector(".daily").hidden = !today;
    updateFields(root, {
      "station-power": lastReading(data.ev_w, data.ev_w_last, power).replace("Naposledy ", "~"),
      status: charging ? "Nabíjí" : drawing ? "Odebírá energii" : connected ? "Kabel připojen" :
        data.vehicle_connected === false ? "Kabel odpojen" : "Stav kabelu neznámý",
      soc: socText,
      "rate-label": charging ? "Rychlost nabíjení" : "Příkon wallboxu",
      power: lastReading(data.ev_w, data.ev_w_last, power),
      target: display(target, "%"),
      eta: reached ? "Cíl dosažen" : eta === null ? "—" : "≈ " + display(eta, "min"),
      amps: lastReading(data.current_setpoint_a, data.current_setpoint_a_last, (value) => display(value, "A")),
      source: source === "FVE" ? "Měnič / EPS" : source === "síť" ? "Síť" : "Neověřený",
      today,
      climate: data.vehicle_climate === true ? "Aktivní" : data.vehicle_climate === false ? "Vypnutá" : "—",
    });
  }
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
      <header><h2>Bojler</h2><div class="card-actions"><span class="secondary" data-field="mode"></span>
        <button type="button" class="card-button open-detail" aria-haspopup="dialog">Detail</button></div></header>
      <div class="tank-view">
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
        <div><dt>Dnes</dt><dd data-field="today"></dd></div>
        <div><dt>Doba ohřevu dnes</dt><dd data-field="today-duration"></dd></div>
        <div><dt>Aktuální příkon</dt><dd data-field="power"></dd></div>
      </dl>
      </section>`;
    bindCardDetail(this, "boiler");
  }

  set readings({ boiler, states = {}, powerEntities = {} }) {
    const data = boiler ?? {};
    const thermostat = states[powerEntities.thermostat];
    const mode = thermostat?.state ?? data.hvac_mode ?? data.state;
    const available = mode && !["unknown", "unavailable", "blocked"].includes(mode);
    const action = thermostat ? thermostat.attributes?.hvac_action :
      data.hvac_action ?? (data.heating === true ? "heating" : null);
    const heating = available && mode !== "off" && action === "heating";
    const preset = available ? (thermostat ? thermostat.attributes?.preset_mode : data.preset_mode) : null;
    this.shadowRoot.querySelector(".tank-view").toggleAttribute("data-heat", heating);
    updateFields(this.shadowRoot, {
      mode: available ? ({ heat:"Topení", auto:"Automaticky", off:"Vypnuto" }[mode] ?? mode) : "",
      state: mode === "off" ? "Vypnutý" : available ? (boilerActionLabels[action] ?? action ?? "Stav neznámý") : "Nedostupný",
      preset: preset == null ? "" : boilerPresetLabels[preset] ?? preset,
      today: energy(data.statistics?.today_kwh, data.statistics?.estimated),
      "today-duration": duration(data.statistics?.today_s),
      power: display(data.boiler_w, "W"),
    });
  }
}


class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = `<style>
      :host { display:block; container-type:inline-size; }
      .layout > [hidden] { display:none; }
      .layout { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; align-items:stretch; }
      @container (max-width:620px) { .layout { grid-template-columns:minmax(0,1fr); } }
      </style><div class="layout">
      <smart-energy-solar></smart-energy-solar><smart-energy-vehicle></smart-energy-vehicle><smart-energy-boiler></smart-energy-boiler>
</div>`;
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

class SmartEnergyCard extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host {display:block} ha-card {background:transparent; border:none; box-shadow:none}</style><ha-card></ha-card>`;
    this.view = document.createElement(this.constructor.viewTag);
    root.querySelector("ha-card").append(this.view);
  }

  setConfig(config) {
    for (const key of ["entity", "boiler_entity", "outlets_entity"]) {
      if (config[key] != null && (typeof config[key] !== "string" || !config[key].startsWith("sensor."))) {
        throw new Error("Vyber diagnostické senzory HEM.");
      }
    }
    this.config = config;
    this.update();
  }

  set hass(value) {
    this.currentHass = value;
    this.update();
  }

  update() {
    this.view.hass = this.currentHass;
    this.view.readings = diagnosticsReadings(this.currentHass, this.config);
  }

  static viewTag = "smart-energy-cockpit";
  getCardSize() { return 7; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return { entity: "sensor.smart_energy_ev" }; }
}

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
    window.customCards.push({ type, name, description });
  }
}

if (!customElements.get("smart-energy-cockpit")) customElements.define("smart-energy-cockpit", SmartEnergyCockpit);
if (!customElements.get("smart-energy-card")) {
  customElements.define("smart-energy-card", SmartEnergyCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({ type: "smart-energy-card", name: "Home Energy Manager by Frymin",
    description: "3D přehled výroby, baterie, měniče a wallboxu." });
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

function appliancePhase(entry) {
  if (entry.program) return [entry.program];
  if (entry.device?.on === false) return ["Vypnuto"];
  if (entry.device?.on == null && entry.device) return ["Nedostupné"];
  if (entry.device && entry.meterStatus !== "fresh") {
    return [entry.meterStatus === "unassigned" ? "Zapnuto" : "—"];
  }
  if (entry.device && !Number.isFinite(entry.watts)) return ["—"];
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
        ul { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,90px),1fr));
          gap:8px; list-style:none; margin:0; padding:0; }
        li { min-width:0; }
        .tile { appearance:none; color:inherit; font:inherit; display:grid; justify-items:center; align-content:center;
          gap:5px; width:100%; min-height:84px; border:1px solid #425974; border-radius:12px; cursor:pointer;
          padding:7px 4px; background:linear-gradient(151deg,#2c4157,#162638 53%,#122033);
          box-shadow:inset 0 1px 0 #e1f3ff22,inset 0 -3px 0 #0b1425,0 4px 8px #080f1c69; }
        .tile:hover { border-color:#83b0d1; background:linear-gradient(151deg,#364f65,#192e43); }
        .tile:focus-visible, .close:focus-visible { outline:2px solid #93dfff; outline-offset:2px; }
        .tile[data-glow] { border-color:#77b7a3; background:linear-gradient(150deg,#2c514a,#122f32);
          box-shadow:inset 0 1px 0 #c6ffe22b,inset 0 -3px 0 #0d2428,0 0 12px #79ecd02e; }
        .tile[data-fading] { border-color:#527f77; }
        .emblem { position:relative; isolation:isolate; display:grid; place-items:center; width:38px; height:38px; border-radius:11px;
          color:var(--glyph); background:linear-gradient(145deg,#435973,#1a293e 60%,#0f1b2d);
          border:1px solid #91adc24d; box-shadow:inset 0 1px 0 #edfbff24,0 3px 6px #03091091; }
        ha-icon { --mdc-icon-size:24px; filter:drop-shadow(0 2px 2px #03070cb0); }
        .tile[data-glow] ha-icon { filter:drop-shadow(0 0 6px var(--glyph)); }
        .phase { font-size:10px; text-align:center; color:#c6d9eb; min-height:12px; }
        .emblem::after { content:""; position:absolute; pointer-events:none; opacity:0; }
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
          padding:19px; color:#f1f7fd; background:#142335; border:1px solid #557491; border-radius:17px;
          box-shadow:0 12px 40px #0009; }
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
          <h4>Jak se má zásuvka řídit?</h4>
          <div class="buttons" role="group" aria-label="Režim zásuvky">
            ${Object.entries(outletModes).map(([mode, [label, explanation]]) =>
              `<button class="mode-button" type="button" data-mode="${mode}" title="${explanation}">${label}</button>`).join("")}
          </div>
          <p class="mode-note current-mode"></p><p class="mode-note decision"></p><p class="mode-note save-status" role="status"></p>
        </section>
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
      entries.push({
        id: device.entity, name, device, look, program: applianceProgram(config, states, device.on ? device.measured_w : null),
        indicator: device.indicator ?? { active: Boolean(device.on), glow: Boolean(device.on) },
        watts: device.measured_w ?? device.last_measured_w, stats: device.statistics, sensor: device.power_sensor,
        meterStatus: device.meter_status, age: device.power_age_s,
      });
    }
    this.entries = new Map(entries.map((entry) => [entry.id, entry]));
    this.states = states;
    this.count.textContent = entries.length ? entries.filter((entry) => entry.indicator.active).length + " / " + entries.length + " aktivních" : "Čekám na stavy";
    for (const [id, tile] of this.tiles) {
      if (!this.entries.has(id)) {
        tile.item.remove();
        this.tiles.delete(id);
      }
    }
    for (const [index, entry] of entries.entries()) {
      if (!this.tiles.has(entry.id)) this.tiles.set(entry.id, this.makeTile(entry.id));
      const { item, button, icon, demand, phase } = this.tiles.get(entry.id);
      if (this.list.children[index] !== item) this.list.insertBefore(item, this.list.children[index] ?? null);
      const [status, motion] = appliancePhase(entry);
      if (motion) button.dataset.motion = motion;
      else button.removeAttribute("data-motion");
      phase.textContent = status === "Měření chybí" ? "---" : status;
      const stale = entry.meterStatus === "stale" || entry.meterStatus === "waiting";
      const watts = display(entry.watts, "W");
      button.title = [entry.name, status, (stale ? "Naposledy " : "") + watts].join(" · ");
      button.setAttribute("aria-label", button.title + " · zobrazit detail");
      button.toggleAttribute("data-glow", entry.indicator.glow);
      button.toggleAttribute("data-fading", entry.indicator.glow && !entry.indicator.active);
      button.style.setProperty("--glyph", entry.look[1]);
      icon.setAttribute("icon", entry.look[0]);
      demand.toggleAttribute("data-stale", stale);
      demand.textContent = (stale && Number.isFinite(entry.watts) ? "~ " : "") + watts;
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
    emblem.append(icon);
    const demand = document.createElement("span");
    demand.className = "demand";
    const phase = document.createElement("span");
    phase.className = "phase";
    button.append(emblem, demand, phase);
    button.addEventListener("click", () => this.openDetails(this.entries.get(id)));
    item.append(button);
    return { item, button, icon, demand, phase };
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
    this.dialog.querySelector(".mode-panel").hidden = !device;
    if (!device) return;
    const mapped = { monitor: "Jen sledovat", manual: "Ručně", solar: "Auto z FVE", rules: "Podle pravidel", protection: "Jen ochrana EPS" };
    const current = mapped[device.automation?.mode] ?? (device.protection_only ? "Jen ochrana EPS" : device.enabled ? "Auto z FVE" : "Ručně");
    const [label, explanation] = outletModes[current];
    const canChange = !device.always_on && Boolean(this.changeOutletMode);
    this.dialog.querySelector(".mode-panel h4").textContent = canChange ? "Jak se má zásuvka řídit?" : "Řízení zásuvky";
    this.dialog.querySelector(".current-mode").textContent = device.always_on
      ? "Mimo řízení HEM." : canChange ? explanation : label + " · " + explanation;
    const blocked = device.restart_blocked && device.on === false;
    this.dialog.querySelector(".decision").textContent = device.always_on ? "" : device.error ||
      (blocked ? "Po odstavení čeká na ruční zapnutí." :
        device.enabled ? device.rule_reason || device.decision || this.outletDecision ||
          (this.outletAutomationPaused ? "Automatické řízení je teď vypnuté." : "") : "");
    this.modeButtons.forEach((button) => {
      button.hidden = !canChange || (!device.automation && ["Jen sledovat", "Podle pravidel"].includes(button.dataset.mode));
      button.disabled = this.savingMode === true;
      button.setAttribute("aria-pressed", String(canChange && button.dataset.mode === current));
    });
  }

  async saveMode(mode) {
    const id = this.openId;
    if (this.savingMode || !this.changeOutletMode || !this.entries.get(id)?.device) return;
    if (this.modeButtons.some((button) => button.dataset.mode === mode && button.getAttribute("aria-pressed") === "true")) return;
    this.savingMode = true;
    const status = this.dialog.querySelector(".save-status");
    status.textContent = "Ukládám režim…";
    this.updateDetailState(this.entries.get(id));
    try {
      await this.changeOutletMode(id, mode);
      if (this.openId === id) status.textContent = "Režim uložen.";
    } catch (error) {
      if (this.openId === id) status.textContent = error.message || "Režim se nepodařilo uložit.";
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
    description: "Piktogramy spotřebičů s detailem a grafem příkonu." });
}
