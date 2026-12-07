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

function outletIcon(name, configured, deviceClass) {
  if (typeof configured === "string" && /^mdi:[a-z0-9-]+$/.test(configured)) return configured;
  const label = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (/prack|washer/.test(label)) return "mdi:washing-machine";
  if (/odvlh|dehumid/.test(label)) return "mdi:air-humidifier-off";
  if (/konvic|kettle/.test(label)) return "mdi:kettle";
  if (/myck|dishwash/.test(label)) return "mdi:dishwasher";
  if (/susic|dryer/.test(label)) return "mdi:tumble-dryer";
  return deviceClass === "outlet" ? "mdi:power-socket-eu" : "mdi:power-plug";
}

class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display:block; min-width:0; color:#f0f7fc; font-family:inherit; container-type:inline-size; }
        *, *::before { box-sizing:border-box; }
        .stage { --accent:#aff18e; --dim:#b3c5d3; --arc:0deg; position:relative; isolation:isolate;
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
        .gauge { display:grid; justify-items:center; gap:4px; min-width:0; }
        .ring { position:relative; isolation:isolate; display:grid; place-items:center; width:min(100%,224px);
          aspect-ratio:1; border-radius:50%; border:1px solid #48627b;
          background:radial-gradient(circle,#22394d 0%,#142333 58%,#0b1725 74%);
          box-shadow:0 12px 19px #030910ac,inset 0 1px 1px #d8ebff58,inset 0 -6px 16px #08101b; }
        .ring::before { content:""; position:absolute; z-index:-1; inset:11px; border-radius:50%;
          background:conic-gradient(from 225deg,var(--accent) 0deg var(--arc),#3b5369 var(--arc) 270deg,transparent 270deg);
          mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px)); }
        .dial { display:grid; justify-items:center; text-align:center; gap:4px; width:100%; padding:0 18%; }
        .dial-reading { display:flex; align-items:baseline; gap:5px; justify-content:center; flex-wrap:wrap; }
        .dial strong { font-size:clamp(24px,5.15cqi,51px); line-height:1.04; letter-spacing:-.045em; overflow-wrap:anywhere; }
        .dial-reading small { color:var(--dim); font-size:clamp(12px,2.1cqi,19px); }
        .dial .state { color:var(--accent); font-size:12px; line-height:1.25; }
        .capacity { min-height:16px; text-align:center; margin:4px 0 0; }
        .solar-metrics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
        .solar-metrics .metric { grid-template-columns:minmax(0,1fr); gap:5px; }
        .solar-metrics ha-icon { --mdc-icon-size:20px; }
        .flows { display:grid; gap:4px; padding:8px; border:1px solid #90aad439; border-radius:11px; }
        .flows div { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:6px; }
        .flows [data-flow="active"] { color:#b9f5a1; }
        .flows [data-flow="active"] ha-icon { animation:flow-pulse 1.8s ease-in-out infinite; }
        @keyframes flow-pulse { 50% { filter:drop-shadow(0 0 5px #b9f5a1); } }
        @media (prefers-reduced-motion: reduce) { .flows [data-flow="active"] ha-icon { animation:none; } }
        .solar-metrics strong { font-size:clamp(15px,2.6cqi,21px); }
        .activity { display:grid; gap:9px; margin-top:16px; border-top:1px solid #90aad439; padding-top:12px; }
        .activity ul { list-style:none; margin:0; padding:0; display:grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,135px),1fr)); gap:7px; }
        .activity li { display:inline-grid; grid-template-columns:auto minmax(0,1fr); align-items:center;
          min-width:0; align-items:start; gap:7px; padding:9px; border:1px solid #3a5266; border-radius:11px;
          background:#152538; color:#b3c5d3; font-size:12px; overflow-wrap:anywhere; }
        .activity li ha-icon { color:#94a9bb; }
        .device-tile { display:grid; gap:3px; min-width:0; }
        .device-tile strong { font-size:12px; }
        .device-tile span { color:var(--dim); }
        .device-tile b { font-size:14px; }
        .activity li[data-glow] { background:#294b39; color:#edf9ed; border-color:#6b9f70; }
        .activity li[data-glow] ha-icon { color:#c2f59e; filter:drop-shadow(0 0 5px #adf58d8a); }
        .activity li[data-fading] { background:#213d37; border-color:#4b7366; }
        .count { color:var(--dim); font-size:12px; margin:0; }
        .activity-head { display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap; }
        .stage strong { font-variant-numeric:tabular-nums; }
        @container (max-width:590px) {
          .instruments { grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-areas:"solar solar" "vehicle consumers"; }
          .ring { width:min(100%,clamp(154px,45cqi,215px)); }
          .dial strong { font-size:clamp(25px,6.5cqi,39px); }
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
            <div class="gauge">
              <div class="ring"><div class="dial">
                <span class="small">Odběr EPS</span>
                <div class="dial-reading"><strong data-field="eps"></strong><small class="eps-unit">kW</small></div>
                <span class="state" data-field="limit-state"></span>
              </div></div>
              <div class="capacity small" role="meter" aria-label="Využití limitu EPS" aria-valuemin="0" aria-valuemax="100">
                <span data-field="load"></span>
              </div>
            </div>
            <div class="solar-metrics">
              <div class="metric"><ha-icon icon="mdi:solar-power-variant" aria-hidden="true"></ha-icon>
                <div><span class="small">Výroba FVE</span><strong data-field="pv"></strong>
                <span class="small" data-field="pv-today"></span></div></div>
              <div class="metric"><ha-icon class="battery-icon" icon="mdi:battery-unknown" aria-hidden="true"></ha-icon>
                <div><span class="small">Domácí baterie</span><strong data-field="battery"></strong>
                <span class="small" data-field="battery-status"></span></div></div>
            </div>
            <div class="flows small" aria-label="Měřené směry toku">
              <div><ha-icon class="pv-flow" icon="mdi:arrow-right"></ha-icon><span data-field="pv-flow"></span></div>
              <div><ha-icon class="battery-flow" icon="mdi:minus"></ha-icon><span data-field="battery-flow"></span></div>
              <div><ha-icon class="grid-flow" icon="mdi:minus"></ha-icon><span data-field="grid-flow"></span></div>
            </div>
            <div class="small">Rezerva EPS <strong data-field="reserve"></strong></div>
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
        <section class="activity" aria-label="Indikace spotřebičů">
          <div class="activity-head"><h3>Spotřebiče</h3><span class="count" data-field="active-count"></span></div>
          <ul class="indicators"></ul>
        </section>
      </section>`;
    this.fields = Object.fromEntries([...root.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el]));
    this.stage = root.querySelector(".stage");
    this.meter = root.querySelector(".capacity");
    this.indicators = root.querySelector(".indicators");
    this.epsUnit = root.querySelector(".eps-unit");
    this.batteryIcon = root.querySelector(".battery-icon");
    this.flowIcons = Object.fromEntries(["pv-flow", "battery-flow", "grid-flow"].map((key) => [key, root.querySelector("." + key)]));
  }

  set readings({ ev, boiler, outlets, states = {} }) {
    const { eps_w: eps, eps_limit_w: limit, battery_power_w: batteryPower } = ev ?? {};
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const load = hasLoad ? Math.min(100, Math.max(0, eps / limit * 100)) : 0;
    const warning = ev?.inverter_alarm === true || (hasLoad && eps >= limit - (ev.eps_reserve_w ?? 0));
    const devices = Array.isArray(outlets?.outlets) ? outlets.outlets : [];
    const icons = [];
    if (ev?.indicator) icons.push(["Wallbox", "mdi:ev-station", ev.indicator, ev.ev_w, ev.statistics]);
    if (boiler?.indicator && boiler.heating != null) icons.push(["Bojler", "mdi:water-boiler", boiler.indicator, boiler.boiler_w, boiler.statistics]);
    for (const device of devices) {
      const state = states[device.entity];
      const name = state?.attributes.friendly_name ?? device.entity;
      icons.push([name, outletIcon(name, state?.attributes.icon, state?.attributes.device_class),
        device.indicator ?? { active: Boolean(device.on), glow: Boolean(device.on) }, device.measured_w, device.statistics]);
    }
    const gridPower = ev?.grid_power_w;
    const pvPower = ev?.pv_w;
    const batteryLevel = Number.isFinite(ev?.battery_soc) ? Math.min(100, Math.max(0, Math.round(ev.battery_soc / 10) * 10)) : null;
    const batteryGlyph = batteryLevel == null ? "battery-unknown" : batteryPower > 0
      ? batteryLevel === 0 ? "battery-charging-outline" : batteryLevel === 100 ? "battery-charging" : "battery-charging-" + batteryLevel
      : batteryLevel === 100 ? "battery" : batteryLevel === 0 ? "battery-outline" : "battery-" + batteryLevel;
    this.batteryIcon.setAttribute("icon", "mdi:" + batteryGlyph);
    const flows = {
      "pv-flow": [pvPower, "arrow-right", "FVE → systém", "FVE"],
      "battery-flow": [batteryPower, batteryPower < 0 ? "arrow-left" : "arrow-right",
        batteryPower < 0 ? "Systém ← baterie" : "Systém → baterie", "Baterie"],
      "grid-flow": [gridPower, gridPower < 0 ? "arrow-right" : "arrow-left",
        gridPower < 0 ? "Dům → síť" : "Dům ← síť", "Síť"],
    };
    const values = Object.fromEntries(Object.entries(flows).map(([name, [watts, direction, label, idleLabel]]) => {
      const known = Number.isFinite(watts);
      const moving = known && watts !== 0;
      const icon = this.flowIcons[name];
      icon.setAttribute("icon", "mdi:" + (moving ? direction : "minus"));
      icon.parentElement.dataset.flow = moving ? "active" : "";
      return [name, (moving ? label : idleLabel) + " · " + (known ? power(Math.abs(watts)) : "—")];
    }));
    Object.assign(values, {
      mode: ev?.interventions_active === true ? "Aktivní" : ev?.interventions_active === false ? "Pasivní" : "Čekám na data",
      battery: display(ev?.battery_soc, "%"),
      "battery-status": !Number.isFinite(batteryPower) ? "Tok nedostupný" :
        batteryPower > 0 ? "Nabíjí se" : batteryPower < 0 ? "Vybíjí se" : "V klidu",
      "vehicle-soc": display(ev?.vehicle_soc, "%"),
      cable: ev?.vehicle_connected == null ? "Kabel · —" : ev.vehicle_connected ? "Kabel připojen" : "Kabel odpojen",
      eps: Number.isFinite(eps) ? format.format(eps / 1000) : "—",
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
      "active-count": icons.length ? `Aktivní ${icons.filter(([, , state]) => state.active).length} z ${icons.length}` : "Čekám na stavy",
      load: hasLoad ? "Limit " + power(limit) : "",
      pv: power(ev?.pv_w),
      reserve: hasLoad ? power(Math.max(0, limit - eps)) : "—",
    });
    for (const [key, value] of Object.entries(values)) {
      if (this.fields[key].textContent !== value) this.fields[key].textContent = value;
    }
    this.stage.toggleAttribute("data-warning", warning);
    this.stage.toggleAttribute("data-active", ev?.interventions_active === true);
    this.stage.style.setProperty("--arc", load * 2.7 + "deg");
    this.epsUnit.hidden = !Number.isFinite(eps);
    this.meter.hidden = !hasLoad;
    this.meter.setAttribute("aria-valuenow", Math.round(load));
    this.meter.setAttribute("aria-valuetext", hasLoad ? `${power(eps)} z ${power(limit)}` : "");
    this.drawIndicators(icons);
  }

  drawIndicators(entries) {
    const signature = JSON.stringify(entries);
    if (this.indicatorsSignature === signature) return;
    this.indicatorsSignature = signature;
    this.indicators.replaceChildren(...entries.map(([name, glyph, state, watts, stats]) => {
      const chip = document.createElement("li");
      const status = state.active ? "Aktivní" : state.glow ? "Dosvit" : "Neaktivní";
      chip.setAttribute("aria-label", `${name} · ${status}`);
      chip.title = status;
      chip.toggleAttribute("data-glow", state.glow);
      chip.toggleAttribute("data-fading", state.glow && !state.active);
      const icon = document.createElement("ha-icon");
      icon.setAttribute("icon", glyph);
      icon.setAttribute("aria-hidden", "true");
      const tile = document.createElement("div");
      tile.className = "device-tile";
      const label = document.createElement("strong");
      label.textContent = name;
      const demand = document.createElement("b");
      demand.textContent = display(watts, "W");
      const today = document.createElement("span");
      today.textContent = "Dnes · " + energy(stats?.today_kwh, stats?.estimated);
      const elapsed = document.createElement("span");
      elapsed.textContent = "Odběr · " + duration(stats?.current_s);
      tile.append(label, demand, today, elapsed);
      chip.append(icon, tile);
      return chip;
    }));
  }
}

class SmartEnergyCard extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host {display:block} ha-card {overflow:hidden}</style>
      <ha-card><smart-energy-cockpit></smart-energy-cockpit></ha-card>`;
    this.cockpit = root.querySelector("smart-energy-cockpit");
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
    const states = this.currentHass?.states ?? {};
    this.cockpit.readings = {
      ev: states[this.config?.entity ?? "sensor.smart_energy_ev"]?.attributes,
      boiler: states[this.config?.boiler_entity ?? "sensor.smart_energy_boiler"]?.attributes,
      outlets: states[this.config?.outlets_entity ?? "sensor.smart_energy_outlets"]?.attributes,
      states,
    };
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
