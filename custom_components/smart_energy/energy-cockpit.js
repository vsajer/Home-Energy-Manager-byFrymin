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

class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display:block; min-width:0; color:#f0f7fc; font-family:inherit; container-type:inline-size; }
        *, *::before { box-sizing:border-box; }
        .stage { --accent:#aff18e; --dim:#b3c5d3; position:relative; isolation:isolate;
          padding:clamp(13px,3cqi,27px); border-radius:22px; border:1px solid #3c5265; overflow:hidden;
          background:radial-gradient(ellipse at 50% 4%,#293f51,#121e2c 46%,#0a111c 85%);
          box-shadow:inset 0 1px 0 #c5e1ff29,0 12px 24px #060e1840; }
        .stage::before { content:""; position:absolute; z-index:-1; inset:42% -20% -60%;
          background:repeating-linear-gradient(90deg,transparent 0 63px,#8db3d51c 64px 65px),
            repeating-linear-gradient(0deg,transparent 0 30px,#8db3d51e 31px 32px);
          transform:perspective(245px) rotateX(50deg); mask-image:linear-gradient(transparent,#000); pointer-events:none; }
        .stage[data-warning] { --accent:#ffc783; }
        .top { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 16px;
          border-bottom:1px solid #90aad439; padding-bottom:12px; }
        .top h2 { margin:0; font-size:16px; font-weight:650; }
        .mode { display:inline-flex; align-items:center; gap:7px; color:var(--dim); font-size:12px; }
        .mode::before { content:""; width:7px; height:7px; border-radius:50%; background:#8096ad; }
        .stage[data-active] .mode::before { background:#aff18e; box-shadow:0 0 9px #aff18e80; }
        .instruments { display:grid; grid-template-columns:minmax(0,1fr) minmax(200px,1.16fr) minmax(0,1fr);
          grid-template-areas:"vehicle solar consumers"; align-items:start; gap:clamp(9px,2.1cqi,23px);
          margin-top:15px; }
        .power-bank { display:grid; min-width:0; gap:8px; }
        .power-bank h3, .solar h3, .activity h3 { margin:0; font-size:13px; font-weight:650; }
        .vehicle { grid-area:vehicle; }
        .solar { grid-area:solar; }
        .consumers { grid-area:consumers; }
        .metric { min-width:0; display:grid; grid-template-columns:auto minmax(0,1fr); align-items:start;
          gap:9px; padding:clamp(9px,1.65cqi,16px); border:1px solid #3a5266; border-radius:13px;
          background:linear-gradient(156deg,#274154,#182a3a 49%,#101d2a);
          box-shadow:inset 0 1px 0 #bedaff21, inset 0 -3px 0 #0b1521, 0 5px 9px #050b1577; }
        .metric div { display:grid; min-width:0; gap:2px; }
        .metric strong { font-size:clamp(15px,3cqi,23px); overflow-wrap:anywhere; line-height:1.2; }
        .small { color:var(--dim); font-size:12px; line-height:1.35; overflow-wrap:anywhere; }
        ha-icon { color:#9ccfff; --mdc-icon-size:18px; }
        .solar ha-icon { color:#aff18e; }
        .solar-map { --wire:#627990; display:grid; grid-template-columns:repeat(3,minmax(0,1fr));
          grid-template-areas:". pv ." "grid core eps" ". battery ."; gap:15px 11px; position:relative;
          min-width:0; padding:8px 5px; border:1px solid #3b5267; border-radius:14px;
          background:radial-gradient(ellipse,#243b4b,#142334 77%); }
        .map-node, .map-core { min-width:0; position:relative; z-index:1; display:grid;
          justify-items:center; align-content:center; gap:3px; text-align:center; }
        .map-node span, .map-core span { font-size:11px; }
        .map-node strong { font-size:clamp(12px,2.1cqi,16px); white-space:nowrap; }
        .map-node small { color:var(--dim); font-size:10px; white-space:nowrap; }
        .map-node ha-icon, .map-core ha-icon { color:var(--node-color,#9acfff); --mdc-icon-size:20px; }
        .map-pv { grid-area:pv; --node-color:#b9f5a1; }
        .map-grid { grid-area:grid; }
        .map-eps { grid-area:eps; }
        .map-battery { grid-area:battery; --node-color:#b9f5a1; }
        .map-core { grid-area:core; z-index:0; align-self:center;
          background:#152435; border:1px solid #6584a0; border-radius:10px; padding:7px 2px;
          box-shadow:inset 0 1px 5px #84a8c233; }
        .map-core ha-icon { --mdc-icon-size:24px; }
        .wire { color:var(--wire); position:absolute; z-index:-1; display:grid; place-items:center; }
        .wire[data-moving] { color:#b9f5a1; }
        .wire b { font-size:12px; line-height:1; background:#1b2d3f; }
        .map-pv .wire, .map-battery .wire { left:calc(50% - .5px); width:1px; height:15px; border-left:1px solid currentColor; }
        .map-pv .wire { top:100%; }
        .map-battery .wire { bottom:100%; }
        .map-grid .wire, .map-eps .wire { top:50%; width:12px; height:1px; border-top:1px solid currentColor; }
        .map-grid .wire { left:100%; }
        .map-eps .wire { right:100%; }
        .map-limit { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px;
          color:var(--dim); font-size:11px; }
        .map-limit .state { color:var(--accent); }
        .map-meter { height:4px; background:#30485c; border-radius:4px; overflow:hidden; }
        .map-meter::before { content:""; display:block; height:100%; width:var(--eps-load,0%);
          background:var(--accent); transition:width .25s ease; }
        @media (prefers-reduced-motion: reduce) { .map-meter::before { transition:none; } }
        .bypass { display:grid; gap:5px; padding:8px; min-width:0; color:#bdcad9;
          border:1px solid #53677d; border-radius:11px; background:#111e2d; }
        .bypass[hidden] { display:none; }
        .bypass[data-state="grid"] { color:#b5edff; border-color:#4c95ba; }
        .bypass[data-flow] { box-shadow:inset 0 0 12px #72d9ff22,0 0 10px #72d9ff25; }
        .bypass[data-state="unknown"], .bypass[data-state="command"] { color:#ffd193; border-style:dashed; }
        .bypass-title { font-size:11px; }
        .bypass-route { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); align-items:center;
          justify-items:center; gap:1px; text-align:center; font-size:10px; }
        .bypass-route span { display:grid; justify-items:center; gap:3px; }
        .bypass-route ha-icon { color:inherit; --mdc-icon-size:16px; }
        .bypass-route b { opacity:.48; }
        .bypass[data-flow] .bypass-route b { opacity:1; }
        .bypass-foot { display:flex; flex-wrap:wrap; justify-content:space-between; gap:3px 6px; font-size:10px; }
        .stage strong { font-variant-numeric:tabular-nums; }
        @container (max-width:590px) {
          .instruments { grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-areas:"solar solar" "vehicle consumers"; }
        }
        @container (max-width:295px) {
          .instruments { grid-template-columns:minmax(0,1fr); grid-template-areas:"solar" "vehicle" "consumers"; }
        }
      </style>
      <section class="stage" aria-label="Home Energy Manager by Frymin">
        <header class="top"><h2>HEM · Energetický kokpit</h2><span class="mode" data-field="mode"></span></header>
        <div class="instruments">
          <div class="power-bank vehicle">
            <h3>Auto a wallbox</h3>
            <div class="metric"><ha-icon icon="mdi:car-electric-outline" aria-hidden="true"></ha-icon><div>
              <span class="small">Nabití vozidla</span><strong data-field="vehicle-soc"></strong>
              <span class="small" data-field="cable"></span></div></div>
            <div class="metric"><ha-icon icon="mdi:ev-station" aria-hidden="true"></ha-icon><div>
              <span class="small">Příkon wallboxu</span><strong data-field="wallbox"></strong>
              <span class="small" data-field="source"></span><span class="small" data-field="ev-current"></span>
              <span class="small" data-field="ev-today"></span><span class="small" data-field="ev-last"></span></div></div>
          </div>
          <div class="power-bank solar">
            <h3>Solár a baterie</h3>
            <div class="solar-map" role="group" aria-label="Toky energie kolem měniče">
              <div class="map-node map-pv">
                <ha-icon icon="mdi:solar-power-variant" aria-hidden="true"></ha-icon>
                <span>FVE</span><strong data-field="pv"></strong><small data-field="pv-today"></small>
                <div class="wire" data-connection="pv"><b aria-hidden="true"></b></div>
              </div>
              <div class="map-node map-grid">
                <ha-icon icon="mdi:transmission-tower" aria-hidden="true"></ha-icon>
                <span>Vstup sítě</span><strong data-field="grid"></strong><small data-field="grid-status"></small>
                <div class="wire" data-connection="grid"><b aria-hidden="true"></b></div>
              </div>
              <div class="map-core"><ha-icon icon="mdi:solar-power" aria-hidden="true"></ha-icon><span>Měnič</span></div>
              <div class="map-node map-eps">
                <ha-icon icon="mdi:home-lightning-bolt-outline" aria-hidden="true"></ha-icon>
                <span>Odběr EPS</span><strong data-field="eps"></strong>
                <div class="wire" data-connection="eps"><b aria-hidden="true"></b></div>
              </div>
              <div class="map-node map-battery">
                <ha-icon class="battery-icon" icon="mdi:battery-unknown" aria-hidden="true"></ha-icon>
                <span>Baterie</span><strong data-field="battery"></strong><small data-field="battery-status"></small>
                <div class="wire" data-connection="battery"><b aria-hidden="true"></b></div>
              </div>
            </div>
            <div class="bypass" role="group" aria-label="Přímá větev sítě přes ATS" hidden>
              <strong class="bypass-title">Síťový bypass</strong>
              <div class="bypass-route" aria-label="Síť přes relé ATS přímo k wallboxu">
                <span><ha-icon icon="mdi:transmission-tower" aria-hidden="true"></ha-icon>Síť</span>
                <b aria-hidden="true">→</b>
                <span><ha-icon icon="mdi:electric-switch" aria-hidden="true"></ha-icon>ATS</span>
                <b aria-hidden="true">→</b>
                <span><ha-icon icon="mdi:ev-station" aria-hidden="true"></ha-icon>Wallbox</span>
              </div>
              <div class="bypass-foot"><span data-field="bypass-status"></span><strong data-field="bypass-power"></strong></div>
            </div>
            <div class="map-meter" role="meter" aria-label="Využití limitu EPS" aria-valuemin="0" aria-valuemax="100"></div>
            <div class="map-limit"><span class="state" data-field="limit-state"></span><span data-field="reserve"></span></div>
          </div>
          <div class="power-bank consumers">
            <h3>Bojler a spotřebiče</h3>
            <div class="metric"><ha-icon icon="mdi:water-boiler" aria-hidden="true"></ha-icon><div>
              <span class="small">Teplota vody</span><strong data-field="water-temperature"></strong>
              <span class="small" data-field="boiler-status"></span>
              <span class="small" data-field="boiler-today"></span></div></div>
            <div class="metric"><ha-icon icon="mdi:power-socket-eu" aria-hidden="true"></ha-icon><div>
              <span class="small">Sepnuté zásuvky</span><strong data-field="outlet-count"></strong></div></div>
          </div>
        </div>
      </section>`;
    this.fields = Object.fromEntries([...root.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el]));
    this.stage = root.querySelector(".stage");
    this.meter = root.querySelector(".map-meter");
    this.bypass = root.querySelector(".bypass");
    this.batteryIcon = root.querySelector(".battery-icon");
    this.connections = Object.fromEntries([...root.querySelectorAll("[data-connection]")].map((el) => [el.dataset.connection, el]));
  }

  set readings({ ev, boiler, outlets }) {
    const { eps_w: eps, eps_limit_w: limit, battery_power_w: batteryPower } = ev ?? {};
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const load = hasLoad ? Math.min(100, Math.max(0, eps / limit * 100)) : 0;
    const warning = ev?.inverter_alarm === true || (hasLoad && eps >= limit - (ev.eps_reserve_w ?? 0));
    const devices = Array.isArray(outlets?.outlets) ? outlets.outlets : [];
    const bypassState = ev?.ats_confirmed && ev.actual_source === "síť" ? "grid" :
      ev?.ats_confirmed && ev.actual_source === "FVE" ? "solar" :
        ev?.ats_command_solar == null ? "unknown" : "command";
    const bypassFlow = bypassState === "grid" && Number.isFinite(ev?.ev_w) && ev.ev_w > 0;
    this.bypass.hidden = !ev?.ats_has_relay;
    this.bypass.dataset.state = bypassState;
    this.bypass.toggleAttribute("data-flow", bypassFlow);
    const gridPower = ev?.grid_power_w;
    const pvPower = ev?.pv_w;
    const batteryLevel = Number.isFinite(ev?.battery_soc) ? Math.min(100, Math.max(0, Math.round(ev.battery_soc / 10) * 10)) : null;
    const batteryGlyph = batteryLevel == null ? "battery-unknown" : batteryPower > 0
      ? batteryLevel === 0 ? "battery-charging-outline" : batteryLevel === 100 ? "battery-charging" : "battery-charging-" + batteryLevel
      : batteryLevel === 100 ? "battery" : batteryLevel === 0 ? "battery-outline" : "battery-" + batteryLevel;
    this.batteryIcon.setAttribute("icon", "mdi:" + batteryGlyph);
    const directions = {
      pv: pvPower > 0 ? "↓" : "",
      grid: gridPower > 0 ? "→" : gridPower < 0 ? "←" : "",
      eps: eps > 0 ? "→" : "",
      battery: batteryPower > 0 ? "↓" : batteryPower < 0 ? "↑" : "",
    };
    for (const [key, arrow] of Object.entries(directions)) {
      this.connections[key].toggleAttribute("data-moving", Boolean(arrow));
      this.connections[key].firstElementChild.textContent = arrow;
    }
    const values = {
      mode: ev?.interventions_active === true ? "Aktivní" : ev?.interventions_active === false ? "Pasivní" : "Čekám na data",
      battery: display(ev?.battery_soc, "%"),
      "battery-status": !Number.isFinite(batteryPower) ? "" :
        (batteryPower > 0 ? "Nabíjí " : batteryPower < 0 ? "Vybíjí " : "") + power(Math.abs(batteryPower)),
      grid: Number.isFinite(gridPower) ? power(Math.abs(gridPower)) : "—",
      "grid-status": gridPower > 0 ? "Odběr" : gridPower < 0 ? "Dodávka" : "",
      "vehicle-soc": display(ev?.vehicle_soc, "%"),
      cable: ev?.vehicle_connected == null ? "Kabel · —" : ev.vehicle_connected ? "Kabel připojen" : "Kabel odpojen",
      eps: power(eps),
      "limit-state": ev?.inverter_alarm === true ? "Alarm měniče" : !hasLoad ? "Měření nedostupné" : eps > limit ? "Překročen limit" : warning ? "Blízko limitu" : "V limitu",
      source: ev?.actual_source ? (ev.ats_has_relay && !ev.ats_confirmed ? "Povel ATS · " : "Zdroj · ") + ev.actual_source : "Zdroj neznámý",
      wallbox: power(ev?.ev_w),
      "ev-today": "Dnes · " + energy(ev?.statistics?.today_kwh, ev?.statistics?.estimated),
      "ev-last": "Poslední relace · " + energy(ev?.statistics?.last?.kwh, true) + " · " + duration(ev?.statistics?.last?.seconds),
      "pv-today": "Dnes · " + energy(ev?.pv_statistics?.today_kwh, ev?.pv_statistics?.estimated),
      "boiler-today": "Dnes · " + energy(boiler?.statistics?.today_kwh, boiler?.statistics?.estimated),
      "ev-current": Number.isFinite(ev?.current_setpoint_a) ? "Nastaveno · " + display(ev.current_setpoint_a, "A") : "",
      "water-temperature": display(boiler?.water_temperature, boiler?.temperature_unit ?? "°C"),
      "boiler-status": boiler?.heating == null ? "Měření nedostupné" : boiler.heating ? "Ohřívá vodu" : "Čeká",
      "outlet-count": outlets ? `${devices.filter((device) => device.on).length} / ${devices.length}` : "—",
      "bypass-status": bypassState === "grid" ? "Síť potvrzena" : bypassState === "solar" ? "ATS na FVE" :
        bypassState === "command" ? (ev.ats_command_solar ? "Povel FVE" : "Povel síť") + " · poloha neověřena" :
          ev?.ats_relay_online === false ? "ATS nedostupné · poloha neověřena" : "Poloha neověřena",
      "bypass-power": bypassState === "grid" ? power(ev?.ev_w) : "",
      pv: power(pvPower),
      reserve: hasLoad ? "Rezerva " + power(Math.max(0, limit - eps)) + " / " + power(limit) : "",
    };
    for (const [key, value] of Object.entries(values)) {
      if (this.fields[key].textContent !== value) this.fields[key].textContent = value;
    }
    this.stage.toggleAttribute("data-warning", warning);
    this.stage.toggleAttribute("data-active", ev?.interventions_active === true);
    this.stage.style.setProperty("--eps-load", load + "%");
    this.meter.hidden = !hasLoad;
    this.meter.setAttribute("aria-valuenow", Math.round(load));
    this.meter.setAttribute("aria-valuetext", hasLoad ? `${power(eps)} z ${power(limit)}` : "");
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
    root.innerHTML = `<style>:host {display:block} ha-card {overflow:hidden}</style>
      <ha-card><smart-energy-cockpit></smart-energy-cockpit></ha-card>`;
    this.view = root.querySelector("smart-energy-cockpit");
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

  getCardSize() { return 7; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() { return { entity: "sensor.smart_energy_ev" }; }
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
        ul { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,70px),1fr));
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
        .emblem { display:grid; place-items:center; width:38px; height:38px; border-radius:11px;
          color:var(--glyph); background:linear-gradient(145deg,#435973,#1a293e 60%,#0f1b2d);
          border:1px solid #91adc24d; box-shadow:inset 0 1px 0 #edfbff24,0 3px 6px #03091091; }
        ha-icon { --mdc-icon-size:24px; filter:drop-shadow(0 2px 2px #03070cb0); }
        .tile[data-glow] ha-icon { filter:drop-shadow(0 0 6px var(--glyph)); }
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
    root.querySelector(".close").addEventListener("click", () => this.dialog.close());
  }

  set readings({ ev, boiler, outlets, states = {}, powerEntities = {} }) {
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
        id: device.entity, name, look: applianceLook(name, attributes),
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
      const { item, button, icon, demand } = this.tiles.get(entry.id);
      if (this.list.children[index] !== item) this.list.insertBefore(item, this.list.children[index] ?? null);
      const status = entry.indicator.active ? "Aktivní" : entry.indicator.glow ? "Dosvit" : "Neaktivní";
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
    button.append(emblem, demand);
    button.addEventListener("click", () => this.openDetails(this.entries.get(id)));
    item.append(button);
    return { item, button, icon, demand };
  }

  async openDetails(entry) {
    if (!entry || this.dialog.open) return;
    const token = ++this.request;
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
  constructor() {
    super();
    this.view = document.createElement("smart-energy-appliances");
    this.shadowRoot.querySelector("ha-card").replaceChildren(this.view);
  }

  getCardSize() { return 4; }
}

if (!customElements.get("smart-energy-appliances")) customElements.define("smart-energy-appliances", SmartEnergyAppliances);
if (!customElements.get("smart-energy-appliances-card")) {
  customElements.define("smart-energy-appliances-card", SmartEnergyAppliancesCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({ type: "smart-energy-appliances-card", name: "HEM · Spotřebiče",
    description: "Piktogramy spotřebičů s detailem a grafem příkonu." });
}
