const format = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });
const display = (number, unit) => Number.isFinite(number) ? format.format(number) + " " + unit : "—";
const power = (watts) => Number.isFinite(watts) ? display(watts / 1000, "kW") : "—";

class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display:block; min-width:0; color:#f1f8f3; font-family:inherit; }
        .stage { --lime:#b8f58f; --dim:#b7c8bf; position:relative; isolation:isolate; overflow:hidden;
          box-sizing:border-box; padding:clamp(12px,3vw,26px); border-radius:21px; border:1px solid #53675c;
          background:radial-gradient(ellipse at 50% 10%,#284137 0%,#101e19 43%,#060b09 82%);
          box-shadow:inset 0 1px 1px #e6fff450,inset 0 -12px 26px #020705,0 6px 21px #06120d3b; }
        .stage::before { content:""; position:absolute; z-index:-1; inset:30% -18% -45%; pointer-events:none;
          background:repeating-linear-gradient(90deg,transparent 0 52px,#9fe6be19 53px 54px),
            repeating-linear-gradient(0deg,transparent 0 28px,#9fe6be1a 29px 30px);
          transform:perspective(220px) rotateX(46deg); mask-image:linear-gradient(transparent,#000); }
        .top,.foot,.readout { display:flex; align-items:center; justify-content:space-between; gap:5px 15px; flex-wrap:wrap; }
        .top strong { font-size:clamp(13px,2.7vw,17px); font-weight:650; }
        .small,.foot { color:var(--dim); font-size:12px; }
        .instruments { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);
          align-items:stretch; gap:clamp(4px,2.2vw,21px); perspective:650px; margin-block:12px; }
        .wing,.dial { position:relative; min-width:0; display:grid; align-content:center; gap:5px;
          border:1px solid #4d6658; background:linear-gradient(153deg,#344d40,#111e18 54%,#121b16);
          box-shadow:inset 0 1px 2px #e9fff22b,inset 0 -3px 4px #0a110d,0 11px 22px #000b;
          border-radius:13px; padding:clamp(7px,2vw,16px); }
        .wing.left { transform:rotateY(15deg) translateZ(-12px); transform-origin:right; }
        .wing.right { transform:rotateY(-15deg) translateZ(-12px); transform-origin:left; }
        .dial { text-align:center; justify-items:center; transform:translateZ(11px);
          border-radius:14px 14px 24px 24px; border-color:#6b8777;
          background:radial-gradient(ellipse at 50% 80%,#2c503b,#16281f 58%,#101a16); }
        .dial strong { font-size:clamp(23px,6.6vw,64px); letter-spacing:-.07em; line-height:1.04;
          white-space:nowrap; text-shadow:0 3px 12px #9ff6b44d; }
        .wing strong { font-size:clamp(13px,3vw,25px); overflow-wrap:anywhere; }
        .stage strong { font-variant-numeric:tabular-nums; }
        ha-icon { color:var(--lime); --mdc-icon-size:19px; }
        .state { color:var(--lime); font-size:12px; }
        .stage[data-warning] .state { color:#ffcb98; }
        .track { height:6px; border-radius:8px; background:#34453d; overflow:hidden; }
        .track span { display:block; height:100%; width:0; background:linear-gradient(90deg,#65b87c,var(--lime)); }
        .stage[data-warning] .readout + .track span { background:linear-gradient(90deg,#e7a06a,#ffcb98); }
        .foot { margin-top:10px; }
        @container (max-width:330px) {
          .instruments { gap:5px; }
          .wing,.dial { transform:none!important; padding:6px; border-radius:10px; }
          .dial strong { font-size:20px; }
          .small,.foot { font-size:11px; }
        }
        :host {container-type:inline-size}
      </style>
      <section class="stage" aria-label="Home Energy Manager by Frymin">
        <div class="top"><strong>HEM · Energetický kokpit</strong><span class="small" data-field="mode"></span></div>
        <div class="instruments">
          <div class="wing left"><ha-icon icon="mdi:battery-medium" aria-hidden="true"></ha-icon><span class="small">Domácí baterie</span>
            <strong data-field="battery"></strong><span class="small" data-field="battery-status"></span></div>
          <div class="dial"><span class="small">Odběr EPS</span><strong data-field="eps"></strong><span class="state" data-field="limit-state"></span></div>
          <div class="wing right"><ha-icon icon="mdi:ev-station" aria-hidden="true"></ha-icon><span class="small">Zdroj wallboxu</span>
            <strong data-field="source"></strong><span class="small" data-field="wallbox"></span></div>
        </div>
        <div class="readout"><span class="small">Zatížení měniče</span><b data-field="load"></b></div>
        <div class="track" role="meter" aria-label="Zatížení měniče" aria-valuemin="0" aria-valuemax="100"><span></span></div>
        <div class="foot"><span>Výroba FVE <b data-field="pv"></b></span><span>Rezerva EPS <b data-field="reserve"></b></span></div>
      </section>`;
    this.fields = Object.fromEntries([...root.querySelectorAll("[data-field]")].map((el) => [el.dataset.field, el]));
    this.stage = root.querySelector(".stage");
    this.meter = root.querySelector(".track");
    this.fill = this.meter.firstElementChild;
  }

  set readings(ev) {
    const { eps_w: eps, eps_limit_w: limit, battery_power_w: batteryPower } = ev ?? {};
    const hasLoad = Number.isFinite(eps) && Number.isFinite(limit) && limit > 0;
    const load = hasLoad ? Math.min(100, Math.max(0, eps / limit * 100)) : 0;
    const warning = ev?.inverter_alarm === true || (hasLoad && eps >= limit - (ev.eps_reserve_w ?? 0));
    const values = {
      mode: ev?.interventions_active === true ? "Aktivní" : ev?.interventions_active === false ? "Pasivní" : "Čekám na data",
      battery: display(ev?.battery_soc, "%"),
      "battery-status": !Number.isFinite(batteryPower) ? "" : batteryPower > 0 ? "Nabíjí se" : batteryPower < 0 ? "Vybíjí se" : "V klidu",
      eps: power(eps),
      "limit-state": ev?.inverter_alarm === true ? "Alarm měniče" : !hasLoad ? "Měření nedostupné" : eps > limit ? "Překročen limit" : warning ? "Blízko limitu" : "V limitu",
      source: ev?.actual_source ?? "—",
      wallbox: power(ev?.ev_w),
      load: hasLoad ? `${power(eps)} / ${power(limit)}` : "—",
      pv: power(ev?.pv_w),
      reserve: hasLoad ? power(Math.max(0, limit - eps)) : "—",
    };
    for (const [key, value] of Object.entries(values)) {
      if (this.fields[key].textContent !== value) this.fields[key].textContent = value;
    }
    this.stage.toggleAttribute("data-warning", warning);
    this.meter.hidden = !hasLoad;
    this.meter.setAttribute("aria-valuenow", Math.round(load));
    this.fill.style.width = load + "%";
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
    if (config.entity != null && (typeof config.entity !== "string" || !config.entity.startsWith("sensor."))) {
      throw new Error("Vyber diagnostický senzor HEM Wallbox.");
    }
    this.config = config;
    this.update();
  }

  set hass(value) {
    this.currentHass = value;
    this.update();
  }

  update() {
    this.cockpit.readings = this.currentHass?.states[this.config?.entity ?? "sensor.smart_energy_ev"]?.attributes;
  }

  getCardSize() { return 5; }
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
