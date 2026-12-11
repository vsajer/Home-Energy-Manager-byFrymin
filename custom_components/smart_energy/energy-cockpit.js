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

const cardSurface = `
  :host { display:block; min-width:0; color:#eaf5ff; container-type:inline-size; }
  *, *::before { box-sizing:border-box; }
  .card { padding:clamp(12px,3cqi,23px); border:1px solid #3b536b; border-radius:20px; overflow:hidden;
    background:radial-gradient(ellipse at 42% 0%, #243e54, #142435 48%, #101a28);
    box-shadow:inset 0 1px 0 #b5d7ff32, 0 8px 18px #07131d60; }
  header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:5px 12px; }
  h2 { margin:0; font-size:17px; }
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
      .circuit g[data-wire="internal"] { --flow:#c7a5ff; }
      .pulse { visibility:hidden; stroke:var(--flow); stroke-width:3; stroke-dasharray:3 10; }
      g[data-direction] .track { stroke:var(--flow); opacity:.58; }
      g[data-direction] .pulse { visibility:visible; animation:flow .95s linear infinite; }
      g[data-direction="reverse"] .pulse { animation-direction:reverse; }
      g[data-selected]:not([data-direction]) .track { stroke:#dbc08e; }
      g[data-wire^="bypass"] .track, g[data-wire="internal"] .track { stroke-dasharray:4 4; }
      @keyframes flow { to { stroke-dashoffset:-26; } }
      .node { position:absolute; left:var(--x); top:var(--y); transform:translate(-50%,-50%);
        width:28%; height:96px; padding:5px 4px; display:grid; justify-items:center; align-content:center;
        text-align:center; gap:2px; border-radius:11px; background:linear-gradient(145deg,#24435c,#142638);
        border:1px solid #6287a355; box-shadow:inset 0 1px 1px #acd8ff35,0 4px 10px #06111eb3;
        font-size:11px; line-height:1.13; }
      [hidden] { display:none !important; }
      .node strong { font-size:clamp(12px,3.8cqi,18px); white-space:nowrap; }
      .node small { line-height:1.14; font-size:10px; max-width:100%; overflow-wrap:anywhere; }
      .node .dial { width:42px; height:28px; }
      .node .dial ha-icon { --mdc-icon-size:16px; }
      .node > ha-icon { --mdc-icon-size:21px; }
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
      .now { margin:8px 0 0; color:#d5e7f8; font-size:12px; line-height:1.35; }
      .bypass-label { position:absolute; left:83%; width:15%; top:29%; color:#ffdaa4;
        background:#1b2c3b; border-radius:4px; padding:2px 3px; font-size:9px; }
      .inverter[data-internal] { border-color:#c7a5ff; }
      .inverter[data-internal] small { color:#e1cfff; }
      .inverter-status { color:#d5ecff; font-weight:650; overflow-wrap:anywhere; }
      .inverter-alarm { color:#ffd59e; overflow-wrap:anywhere; }
      .inverter[data-alarm="fault"] { border-color:#ffae84; }
      .house .eps-detail { color:#baddf3; font-variant-numeric:tabular-nums; }
      .house .eps-detail:empty { display:none; }
      .card[data-warning] .house .eps-detail { color:#ffc084; }
      @media (prefers-reduced-motion: reduce) { g[data-direction] .pulse { animation:none; } }
      </style><section class="card" aria-label="Solár, měnič a ATS">
      <header><h2>Solár, měnič a ATS</h2><span class="secondary" data-field="mode"></span></header>
      <p class="now" data-field="now"></p>
      <div class="diagram" role="group" aria-label="Toky energie v domě">
        <svg class="circuit" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${wire("pv","M19 22 V41 Q19 50 27 50 H38")}
          ${wire("grid","M70 18 H55 Q50 18 50 24 V40")}
          ${wire("battery","M50 54 V63 Q50 70 43 70 H25 Q19 70 19 75 V83")}
          ${wire("eps","M59 50 H74")}
          ${wire("eps-direct","M59 50 H74 Q81 50 81 58 V80")}
          ${wire("house","M81 54 V81")}
          ${wire("bypass-in","M81 22 V43")}
          ${wire("bypass-out","M81 54 V81")}
          ${wire("internal","M77 21 H57 Q53 21 53 27 V40")}
        </svg>
        <div class="node pv">${gauge("pv", "mdi:solar-power-variant")}
          <span>FVE</span><strong data-field="pv"></strong><small data-field="pv-today"></small></div>
        <div class="node grid"><ha-icon icon="mdi:transmission-tower" aria-hidden="true"></ha-icon>
          <span>Síť</span><strong data-field="grid"></strong><small data-field="grid-detail"></small></div>
        <div class="node inverter"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon>
          <span>Měnič</span><small class="inverter-status" data-field="inverter-status"></small>
          <small class="inverter-alarm" data-field="inverter-alarm"></small><small data-field="internal"></small></div>
        <div class="node ats"><ha-icon icon="mdi:electric-switch" aria-hidden="true"></ha-icon>
          <span>ATS</span><small data-field="ats"></small></div>
        <span class="bypass-label">Bypass domu</span>
        <div class="node battery">${gauge("battery", "mdi:battery-unknown")}
          <span>Baterie</span><strong data-field="soc"></strong><small data-field="battery"></small></div>
        <div class="node house">${gauge("house", "mdi:home-lightning-bolt-outline")}
          <span>Dům</span><strong data-field="house"></strong><small data-field="house-source"></small>
          <small class="eps-detail" data-field="eps"></small>
          <small class="eps-detail" data-field="limit"></small></div>
      </div>
      </section>`;
    this.wires = Object.fromEntries([...root.querySelectorAll("[data-wire]")].map((item) => [item.dataset.wire, item]));
  }

  set readings({ ev }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    const { eps_w: eps, eps_limit_w: limit, pv_w: pv, battery_power_w: battery, grid_power_w: grid,
      house_bypass_w: bypass, inverter_bypass_active: internal } = data;
    const position = data.ats_house_source ?? (data.ats_confirmed ? data.actual_source : null);
    const fromGrid = position === "síť";
    const fromInverter = position === "FVE" || (!data.ats_has_relay && data.actual_source === "FVE" && !position);
    const houseWatts = fromGrid ? bypass : fromInverter ? eps : null;
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const warning = data.inverter_alarm === true || (hasLoad && eps >= limit - (data.eps_reserve_w ?? 0));
    const directions = {
      pv: pv > 0 && "forward",
      grid: internal !== true && (grid > 0 ? "forward" : grid < 0 && "reverse"),
      battery: battery > 0 ? "forward" : battery < 0 && "reverse",
      eps: fromInverter && eps > 0 && "forward",
      "eps-direct": fromInverter && eps > 0 && "forward",
      house: fromInverter && eps > 0 && "forward",
      "bypass-in": fromGrid && bypass > 0 && "forward",
      "bypass-out": fromGrid && bypass > 0 && "forward",
      internal: internal === true && grid > 0 && eps > 0 && "forward",
    };
    for (const [id, direction] of Object.entries(directions)) {
      if (direction) this.wires[id].dataset.direction = direction;
      else this.wires[id].removeAttribute("data-direction");
    }
    const showAts = data.ats_has_relay !== false || Boolean(position);
    for (const selector of [".ats", ".bypass-label"]) root.querySelector(selector).hidden = !showAts;
    for (const id of ["bypass-in", "bypass-out"]) {
      this.wires[id].style.display = showAts ? "" : "none";
      this.wires[id].toggleAttribute("data-selected", fromGrid);
    }
    this.wires["internal"].toggleAttribute("data-selected", internal === true);
    this.wires.house.style.display = showAts && !fromGrid ? "" : "none";
    this.wires.eps.style.display = showAts ? "" : "none";
    this.wires["eps-direct"].style.display = showAts ? "none" : "";
    this.wires["bypass-out"].style.display = showAts && fromGrid ? "" : "none";
    root.querySelector(".house").toggleAttribute("data-grid", fromGrid);
    const inverter = root.querySelector(".inverter");
    inverter.toggleAttribute("data-internal", internal === true);
    inverter.dataset.alarm = data.inverter_alarm_status ?? "";
    const alarmLabel = { fault:"Porucha", warning:"Varování", normal:"Bez alarmu",
      unknown:"Alarm neověřený" }[data.inverter_alarm_status] ?? "";
    const alarmInfo = data.inverter_alarm_status === "normal" ? "" :
      data.inverter_alarm_text || (data.inverter_alarm_code != null ? String(data.inverter_alarm_code) : "");
    root.querySelector('[data-dial="battery"] ha-icon').setAttribute("icon", batteryGlyph(data.battery_soc, battery > 0));
    updateGauge(root, "pv", pv, data.pv_capacity_w);
    updateGauge(root, "battery", data.battery_soc, 100);
    updateGauge(root, "house", fromGrid ? null : eps, limit);
    root.querySelector(".card").toggleAttribute("data-warning", warning);
    inverter.querySelector(".inverter-status").title = data.inverter_status || alarmLabel;
    inverter.querySelector(".inverter-alarm").title = alarmInfo;
    updateFields(root, {
      now: fromGrid ? "Dům napájí síť přes ATS." : fromInverter
        ? (internal === true ? "Dům napájí síť přes vnitřní bypass měniče." : "Dům napájí výstup EPS měniče.")
        : "Zdroj napájení domu se nepodařilo ověřit.",
      mode: data.interventions_active === true ? "Aktivní" : data.interventions_active === false ? "Pasivní" : "",
      pv: power(pv), "pv-today": meterEnergy(data.pv_statistics) ? "Dnes · " + meterEnergy(data.pv_statistics) : "",
      grid: power(Number.isFinite(grid) ? Math.abs(grid) : null),
      "grid-detail": grid < 0 ? "Dodávka z měniče" : "Vstup měniče",
      "inverter-status": data.inverter_status || alarmLabel || "Stav neznámý",
      "inverter-alarm": alarmInfo || (data.inverter_status && data.inverter_alarm_status !== "normal" ? alarmLabel : ""),
      internal: "Vnitřní bypass: " + (internal === true ? "aktivní" : internal === false ? "vypnutý" : "neověřený"),
      soc: display(data.battery_soc, "%"),
      battery: Number.isFinite(battery) ? (battery > 0 ? "Nabíjí " : battery < 0 ? "Vybíjí " : "") + power(Math.abs(battery)) : "Výkon neznámý",
      ats: fromGrid ? "Síť" : position === "FVE" ? "Měnič / EPS" :
        data.ats_relay_online === false ? "Relé nedostupné · poloha neověřena" : "Poloha neověřena",
      house: power(houseWatts),
      "house-source": fromGrid ? (Number.isFinite(bypass) ? "Ze sítě" : "Ze sítě · bez měření") : fromInverter ? "Z výstupu EPS" : "Zdroj neověřený",
      eps: Number.isFinite(eps) ? "EPS " + power(eps) + (hasLoad ? " / " + power(limit) : "") : "",
      limit: data.inverter_alarm === true ? "Alarm měniče" : hasLoad && !fromGrid
        ? (eps > limit ? "Překročen limit EPS" : "Rezerva " + power(limit - eps)) : "",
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
      .soc { display:flex; align-items:center; justify-content:center; gap:5px 8px; flex-wrap:wrap;
        font-size:12px; color:#c1d9e8; padding:0 6px 10px; }
      .soc .dial { --tone:#c6f497; }
      .soc strong { color:#f0ffe7; }
      .decision:empty { display:none; }
      .decision { margin:10px 0 0; color:#cee4f7; font-size:12px; line-height:1.35; }
      .stats { margin:12px 0 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
      .stats div[hidden] { display:none; }
      .stats div { padding:7px 9px; border-radius:8px; background:#0b1b2b75; min-width:0; }
      dt,dd { margin:0; overflow-wrap:anywhere; }
      dt { font-size:11px; color:#b8cbdc; }
      dd { font-size:13px; margin-top:3px; font-weight:650; }
      @media (prefers-reduced-motion: reduce) { .cable,.plug { transition:none; } .garage[data-drawing] .charge { animation:none; } }
      </style><section class="card vehicle-card" aria-label="Auto a wallbox">
      <header><h2>Auto a wallbox</h2><span class="secondary" data-field="status"></span></header>
      <div class="garage">
        <svg class="car-art" viewBox="0 0 360 150" aria-hidden="true">
          <defs>
            <linearGradient id="wallbox" x2="1" y2="1"><stop stop-color="#99b8ce"/><stop offset=".23" stop-color="#4f6b85"/><stop offset="1" stop-color="#1e2d40"/></linearGradient>
          </defs>
          <ellipse cx="215" cy="129" rx="136" ry="10" fill="#060d19" opacity=".69"/>
          <path d="M37 128 H331" stroke="#688ca3" opacity=".20"/>
          <image href="/smart_energy_assets/vehicle-silver.webp?v=1.1.5" x="77" y="24" width="270" height="106"/>
          <rect x="17" y="24" width="38" height="59" rx="9" fill="#111e2c" opacity=".8"/>
          <rect x="14" y="21" width="38" height="59" rx="9" fill="url(#wallbox)" stroke="#bbd9ec" stroke-opacity=".6"/>
          <rect x="21" y="29" width="24" height="22" rx="5" fill="#101c2a"/>
          <path d="m34 32-6 10h5l-1 6 6-10h-5z" fill="#a5e5ff"/>
          <circle cx="33" cy="68" r="3" fill="#82d8ff"/>
          <path class="cable" pathLength="1" d="M33 76 C33 127 85 126 86 103 S87 68 117 68"/>
          <path class="charge" d="M33 76 C33 127 85 126 86 103 S87 68 117 68"/>
          <g class="plug">
            <circle class="port" cx="119" cy="68" r="4" fill="#17344b" stroke="#abdafa"/>
            <path d="M111 65h9v6h-9z" fill="#d2f3ff" stroke="#2f789c"/>
          </g>
        </svg>
        <div class="soc">${gauge("car", "mdi:battery-unknown")}
          <span>Nabití auta</span>
          <strong data-field="soc"></strong></div>
      </div>
      <dl class="stats">
        <div><dt>Příkon wallboxu</dt><dd data-field="power"></dd></div>
        <div><dt>Nastavený proud</dt><dd data-field="amps"></dd></div>
        <div><dt>Zdroj wallboxu</dt><dd data-field="source"></dd></div>
        <div class="daily"><dt>Dnes podle měřidla</dt><dd data-field="today"></dd></div>
        <div><dt>Klimatizace auta</dt><dd data-field="climate"></dd></div>
      </dl>
      <p class="decision" data-field="decision"></p>
      </section>`;
  }

  set readings({ ev }) {
    const data = ev ?? {};
    const root = this.shadowRoot;
    const connected = data.vehicle_connected === true;
    const charging = connected && data.vehicle_charging === true;
    const drawing = connected && (data.ev_w > 0 || (charging && !Number.isFinite(data.ev_w)));
    const source = data.ats_house_source ?? (data.ats_confirmed || data.ats_has_relay === false ? data.actual_source : null);
    const garage = root.querySelector(".garage");
    garage.toggleAttribute("data-connected", connected);
    garage.toggleAttribute("data-drawing", drawing);
    updateGauge(root, "car", data.vehicle_soc, 100);
    root.querySelector('[data-dial="car"] ha-icon').setAttribute("icon", batteryGlyph(data.vehicle_soc, charging));
    const today = meterEnergy(data.statistics);
    root.querySelector(".daily").hidden = !today;
    updateFields(root, {
      decision: data.reason ?? "",
      status: charging ? "Nabíjí" : drawing ? "Odebírá energii" : connected ? "Kabel připojen" :
        data.vehicle_connected === false ? "Kabel odpojen" : "Stav kabelu neznámý",
      soc: display(data.vehicle_soc, "%"), power: power(data.ev_w), amps: display(data.current_setpoint_a, "A"),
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
      details { min-width:0; }
      summary { display:block; list-style:none; cursor:pointer; border-radius:14px; }
      summary::-webkit-details-marker { display:none; }
      summary:focus-visible { outline:2px solid #a5e5ff; outline-offset:3px; }
      .stats { margin:11px 0 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
      .stats > :is(div,span) { min-width:0; padding:8px; border-radius:8px; background:#0b1b2b75; }
      .stats strong { display:block; font-size:13px; margin-top:3px; }
      dt,dd { margin:0; overflow-wrap:anywhere; }
      dt { font-size:11px; color:#b8cbdc; }
      dd { font-size:13px; margin-top:3px; font-weight:650; }
      .expand { display:flex; justify-content:space-between; align-items:center; gap:5px; padding:11px 2px 2px;
        color:#c8e8ff; font-size:12px; }
      .arrow { transition:transform .2s ease; }
      details[open] .arrow { transform:rotate(180deg); }
      .more { margin-top:12px; }
      .tank-view { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); align-items:center;
        padding:12px; gap:7px; margin-top:10px; min-height:188px; border-radius:14px; border:1px solid #456581;
        background:radial-gradient(ellipse at 32% 36%,#2b485b,#101f31 75%); }
      .tank-view svg { width:100%; max-height:164px; }
      .temp { display:grid; gap:4px; min-width:0; }
      .temp strong { font-size:clamp(16px,5.6cqi,30px); color:#f4faff; }
      .temp small { overflow-wrap:anywhere; }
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
      <header><h2>Bojler</h2></header>
      <details>
      <summary>
      <span class="tank-view">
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
        <span class="temp"><small>Teplota vody</small><strong data-field="water"></strong>
          <span class="state" data-field="state"></span></span>
      </span>
      <span class="stats">
        <span><small>Dnes</small><strong data-field="today"></strong></span>
        <span><small>Doba ohřevu dnes</small><strong data-field="today-duration"></strong></span>
      </span>
      <span class="expand">Podrobnosti <ha-icon class="arrow" icon="mdi:chevron-down" aria-hidden="true"></ha-icon></span>
      </summary>
      <div class="more">
        <dl class="stats">
          <div><dt>Cílová teplota</dt><dd data-field="target"></dd></div>
          <div><dt>Aktuální příkon</dt><dd data-field="power"></dd></div>
        </dl>
        <slot><p class="secondary" data-field="reason"></p></slot>
      </div>
      </details></section>`;
  }

  set readings({ boiler, states = {}, powerEntities = {} }) {
    const data = boiler ?? {};
    const thermostat = states[powerEntities.thermostat];
    const heating = data.heating === true;
    const unit = data.temperature_unit ?? "°C";
    this.shadowRoot.querySelector(".tank-view").toggleAttribute("data-heat", heating);
    updateFields(this.shadowRoot, {
      water: display(data.water_temperature, unit),
      state: heating ? "Ohřívá vodu" : data.state === "off" ? "Vypnutý" :
        data.heating === false ? "Čeká" : "Stav neznámý",
      today: energy(data.statistics?.today_kwh, data.statistics?.estimated),
      "today-duration": duration(data.statistics?.today_s),
      target: display(thermostat?.attributes?.temperature, unit),
      power: display(data.boiler_w, "W"),
      reason: data.reason ?? "",
    });
  }
}


class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = `<style>
      :host { display:block; container-type:inline-size; }
      .layout { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; align-items:start; }
      @container (max-width:620px) { .layout { grid-template-columns:minmax(0,1fr); } }
      </style><div class="layout">
      <smart-energy-solar></smart-energy-solar><smart-energy-vehicle></smart-energy-vehicle>
</div>`;
  }

  set readings(readings) {
    const root = this.shadowRoot;
    root.querySelector("smart-energy-solar").readings = readings;
    root.querySelector("smart-energy-vehicle").readings = readings;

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

function applianceLook(name, attributes) {
  const hint = name.normalize("NFD").replace(/\p{M}/gu, "");
  const matched = applianceStyles.find(([pattern]) => pattern.test(hint));
  const icon = typeof attributes.icon === "string" && /^mdi:[a-z0-9-]+$/.test(attributes.icon) ? attributes.icon : null;
  return matched?.slice(1) ?? [icon || "mdi:power-socket-eu", "#a1c8f4"];
}

const outletModes = ["Ručně", "Auto z FVE", "Jen ochrana EPS"];

function appliancePhase(entry) {
  if (entry.device?.on === false) return ["Vypnuto"];
  if (entry.device?.on == null && entry.device) return ["Nedostupné"];
  if (entry.device && entry.meterStatus !== "fresh") {
    return [entry.meterStatus === "unassigned" ? "Zapnuto" : "Měření chybí"];
  }
  if (entry.device && !Number.isFinite(entry.watts)) return ["Měření chybí"];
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
  const ceiling = Math.max(10, Math.ceil(maximum / 10) * 10);
  const x = (time) => left + Math.max(0, Math.min(1, (time - start) / (end - start))) * (right - left);
  const y = (watts) => bottom - watts / ceiling * (bottom - 19);
  ctx.clearRect(0, 0, width, height);
  ctx.font = "16px system-ui";
  ctx.fillStyle = "#b9cadb";
  ctx.strokeStyle = "#344b60";
  for (const watts of [0, ceiling / 2, ceiling]) {
    const row = y(watts);
    ctx.beginPath();
    ctx.moveTo(left, row);
    ctx.lineTo(right, row);
    ctx.stroke();
    ctx.fillText(format.format(watts), 3, row + 4, left - 11);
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
  return maximum;
}

class SmartEnergyAppliances extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display:block; min-width:0; color:#f1f7fd; font:inherit; }
        *, *::before, *::after { box-sizing:border-box; }
        .card { padding:clamp(14px,3vw,24px); border:1px solid #40556c; border-radius:20px;
          background:radial-gradient(ellipse at 38% 0%,#23384a,#142132 58%,#0d1624);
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
        .mode-panel { padding:9px 10px; border:1px solid #405873; border-radius:10px; }
        .buttons { display:flex; flex-wrap:wrap; gap:5px; }
        .mode-button { padding:6px 9px; border:1px solid #567995; border-radius:7px; color:inherit; background:#1b344c; cursor:pointer; font:inherit; }
        .mode-button[aria-pressed="true"] { background:#08799d; font-weight:650; }
        .mode-button:disabled { cursor:wait; }
        .mode-note { margin:5px 0 0; font-size:12px; color:#c1d9e8; }
        .mode-note:empty { display:none; }
        .demand { font-size:11px; font-weight:650; font-variant-numeric:tabular-nums; white-space:nowrap; }
        .demand[data-stale] { color:#b9cadb; }
        dialog { width:min(calc(100vw - 28px),620px); max-height:calc(100dvh - 28px); overflow:auto;
          padding:19px; color:#f1f7fd; background:#142335; border:1px solid #557491; border-radius:17px;
          box-shadow:0 12px 40px #0009; }
        dialog::backdrop { background:#060b14bd; }
        dialog h3 { margin:0; font-size:19px; overflow-wrap:anywhere; }
        .close { background:#263b50; color:inherit; border:1px solid #557490; border-radius:8px;
          cursor:pointer; padding:6px 10px; font:inherit; }
        .details { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr)); gap:8px; margin:14px 0; }
        .details div { padding:8px; border:1px solid #405873; border-radius:8px; }
        dt { font-size:12px; color:#b9cadb; }
        dd { margin:4px 0 0; font-weight:600; }
        canvas { display:block; width:100%; height:auto; }
        [hidden] { display:none !important; }
      </style>
      <section class="card" aria-label="Přehled spotřebičů">
        <header><h2>Spotřebiče</h2><span class="count"></span></header>
        <ul></ul>
      </section>
      <dialog aria-labelledby="appliance-title">
        <header><h3 id="appliance-title"></h3><button class="close" type="button">Zavřít</button></header>
        <p class="note live-phase"></p>
        <section class="mode-panel" aria-label="Řízení zásuvky" hidden>
          <div class="buttons" role="group" aria-label="Režim zásuvky">
            ${outletModes.map((label) => `<button class="mode-button" type="button">${label}</button>`).join("")}
          </div>
          <p class="mode-note current-mode"></p><p class="mode-note decision"></p><p class="mode-note save-status" role="status"></p>
        </section>
        <dl class="details"></dl>
        <h4>Příkon za posledních 24 hodin</h4>
        <p class="note" role="status"></p>
        <canvas width="720" height="250" role="img" aria-label="Historie příkonu ve wattech" hidden></canvas>
      </dialog>`;
    this.list = root.querySelector("ul");
    this.count = root.querySelector(".count");
    this.dialog = root.querySelector("dialog");
    this.canvas = root.querySelector("canvas");
    this.note = root.querySelector(".note");
    this.tiles = new Map();
    this.request = 0;
    this.modeButtons = [...root.querySelectorAll(".mode-button")];
    this.modeButtons.forEach((button) => button.addEventListener("click", () => this.saveMode(button.textContent)));
    this.dialog.addEventListener("close", () => { if (!this.dialog.open) this.openId = null; });
    root.querySelector(".close").addEventListener("click", () => this.dialog.close());
  }

  set readings({ ev, boiler, outlets, states = {}, powerEntities = {}, outletDecision = "" }) {
    this.outletDecision = outletDecision;
    const entries = [];
    if (ev?.indicator) entries.push({
      id: "ev", name: "Wallbox", look: ["mdi:ev-station", "#91e9a1"],
      indicator: ev.indicator, watts: ev.ev_w, stats: ev.statistics, sensor: ev.power_sensor ?? powerEntities.ev,
    });
    if (boiler?.indicator && boiler.heating != null) entries.push({
      id: "boiler", name: "Bojler", look: ["mdi:water-boiler", "#ffbd83"],
      indicator: boiler.indicator, watts: boiler.boiler_w, stats: boiler.statistics, sensor: boiler.power_sensor ?? powerEntities.boiler,
    });
    for (const device of outlets?.outlets ?? []) {
      const attributes = states[device.entity]?.attributes ?? {};
      const name = attributes.friendly_name ?? device.entity;
      entries.push({
        id: device.entity, name, device, look: applianceLook(name, attributes),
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
    this.dialog.querySelector(".live-phase").textContent = phase.startsWith("≈")
      ? phase + " · odhad podle aktuálního příkonu" : phase;
    const device = entry?.device;
    this.dialog.querySelector(".mode-panel").hidden = !device;
    if (!device) return;
    const current = device.always_on ? "Vždy zapnuto" : device.protection_only ? outletModes[2] :
      device.enabled ? outletModes[1] : outletModes[0];
    this.dialog.querySelector(".current-mode").textContent = "Režim · " + current;
    this.dialog.querySelector(".decision").textContent = device.error ?? device.decision ??
      (device.restart_blocked && !device.on ? "Čeká na ruční zapnutí" : device.enabled ? this.outletDecision : "");
    this.modeButtons.forEach((button) => {
      button.hidden = device.always_on || !this.changeOutletMode;
      button.disabled = this.savingMode === true;
      button.setAttribute("aria-pressed", String(button.textContent === current));
    });
  }

  async saveMode(mode) {
    const id = this.openId;
    if (this.savingMode || !this.changeOutletMode || !this.entries.get(id)?.device) return;
    if (this.modeButtons.some((button) => button.textContent === mode && button.getAttribute("aria-pressed") === "true")) return;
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
    const fields = [
      ["Příkon", display(entry.watts, "W")],
      ["Stav měření", { stale: "Poslední měření · " + duration(entry.age), waiting: "Čeká po zapnutí",
        unavailable: "Nedostupné", unassigned: "Bez měřidla" }[entry.meterStatus] ?? (Number.isFinite(entry.watts) ? "Aktuální" : "Nedostupné")],
      ["Energie dnes", energy(entry.stats?.today_kwh, entry.stats?.estimated)],
      ["Aktuální odběr trvá", duration(entry.stats?.current_s)],
      ["Poslední relace", duration(entry.stats?.last?.seconds)],
      ["Energie poslední relace", energy(entry.stats?.last?.kwh, true)],
    ];
    this.dialog.querySelector("dl").replaceChildren(...fields.map(([title, value]) => {
      const group = document.createElement("div");
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = title;
      detail.textContent = value;
      group.append(term, detail);
      return group;
    }));
    this.canvas.hidden = true;
    const unit = meter?.attributes?.unit_of_measurement;
    const supported = ["W", "kW", "MW"].includes(unit);
    this.note.textContent = entry.sensor && supported ? "Načítám historii…" : "Graf vyžaduje přiřazený senzor příkonu s jednotkou W, kW nebo MW.";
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
      const peak = drawPower(this.canvas, points, start, end);
      this.canvas.hidden = false;
      this.note.textContent = "Špička v historii · " + display(peak, "W");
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
