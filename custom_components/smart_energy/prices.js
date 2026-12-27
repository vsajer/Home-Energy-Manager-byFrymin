// Settings tab "Ceny": the price list as on the bill, what was consumed, what it cost and what was saved.
// Rendered into the panel's own tree, so the panel's styles apply.

const ENERGY_FIELDS = [["supply_vt", "Silová elektřina VT"], ["supply_nt", "Silová elektřina NT"],
  ["dist_vt", "Distribuce VT"], ["dist_nt", "Distribuce NT"], ["system", "Systémové služby"], ["tax", "Daň z elektřiny"]];
const MONTH_FIELDS = [["supply_month", "Měsíční plat dodavatele"], ["dist_month", "Stálý plat distribuce (jistič)"],
  ["other_month", "Nesíťová infrastruktura a ostatní"]];
const BILL_FIELDS = [["billing_from", "Začátek období", "date"], ["advance", "Záloha (Kč/měsíc)", "number"],
  ["start_vt", "Elektroměr na začátku VT (kWh)", "number"], ["start_nt", "Elektroměr na začátku NT (kWh)", "number"],
  ["reading_date", "Datum posledního odečtu", "date"], ["reading_vt", "Odečet VT (kWh)", "number"],
  ["reading_nt", "Odečet NT (kWh)", "number"]];

const number = (value, digits = 0) => Number.isFinite(value)
  ? new Intl.NumberFormat("cs-CZ", { maximumFractionDigits:digits }).format(value) : "—";
const money = (value) => Number.isFinite(value) ? number(value) + " Kč" : "—";
const czechDate = (iso) => iso ? new Date(iso + "T12:00:00").toLocaleDateString("cs-CZ") : "";
const todayIso = () => new Date().toLocaleDateString("sv-SE");

const periodFor = (periods, day) => [...periods].reverse().find((row) => row.from <= day) ?? periods[0];
const unitPrice = (row, low) => ((low ? row.supply_nt + row.dist_nt : row.supply_vt + row.dist_vt) + row.system + row.tax)
  / 1000 * (1 + row.vat / 100);

// Months of what the house got from the sun and the battery, out of the Energy dashboard's own meters.
export function ownSupply(sources, rows) {
  const meters = [];
  for (const source of sources) {
    if (source.type === "solar") meters.push([source.stat_energy_from, 1]);
    if (source.type === "battery") meters.push([source.stat_energy_from, 1], [source.stat_energy_to, -1]);
    if (source.type === "grid" && source.stat_energy_to) meters.push([source.stat_energy_to, -1]);
  }
  const months = {};
  for (const [id, sign] of meters) {
    for (const row of rows[id] ?? []) {
      if (!Number.isFinite(row.change)) continue;
      // The middle of the first day names the month in any time zone.
      const month = new Date(new Date(row.start).getTime() + 43200000).toISOString().slice(0, 7);
      months[month] = (months[month] ?? 0) + sign * row.change;
    }
  }
  return months;
}

// The Energy dashboard's sources with HEM's two grid connections in place of the previous ones.
export function energySources(sources, entities) {
  const grids = sources.filter((source) => source.type === "grid");
  const kept = (key) => grids.find((source) => source[key] != null)?.[key] ?? null;
  const power = grids.find((source) => source.power_config)?.power_config;
  const grid = (name, meter, price, first) => ({ type:"grid", name, stat_energy_from:meter,
    stat_energy_to:first ? kept("stat_energy_to") : null, stat_cost:null, entity_energy_price:price,
    number_energy_price:null, stat_compensation:first ? kept("stat_compensation") : null,
    entity_energy_price_export:first ? kept("entity_energy_price_export") : null,
    number_energy_price_export:first ? kept("number_energy_price_export") : null,
    ...(first && power ? { power_config:power } : {}) });
  return [...sources.filter((source) => source.type !== "grid"),
    grid("Síť VT", entities.grid_vt_energy, entities.price_vt, true),
    grid("Síť NT", entities.grid_nt_energy, entities.price_nt, false)];
}

// The Energy dashboard's sources with HEM's price of gas. The meter it already has stays, a missing one is added.
export function gasSources(sources, { price, meter }) {
  const row = gasSource(sources, meter);
  if (row) return sources.map((source) => source === row
    ? { ...source, stat_cost:null, entity_energy_price:price, number_energy_price:null } : source);
  return [...sources, { type:"gas", stat_energy_from:meter, stat_cost:null, entity_energy_price:price, number_energy_price:null }];
}

export function gasSource(sources, meter) {
  const rows = sources.filter((source) => source.type === "gas");
  return rows.find((source) => source.stat_energy_from === meter) ?? (rows.length === 1 ? rows[0] : null);
}

export const usesGrid = (sources, entities) => [["grid_vt_energy", "price_vt"], ["grid_nt_energy", "price_nt"]].every(([meter, price]) =>
  sources.some((source) => source.stat_energy_from === entities[meter] && source.entity_energy_price === entities[price]));

export async function readSources(hass) {
  return (await hass.callWS({ type:"energy/get_prefs" })).energy_sources ?? [];
}

// What the Energy dashboard has counted today: [[name, meter, unit], …] as one sentence.
export async function energyToday(hass, meters) {
  const { cost_sensors:costs } = await hass.callWS({ type:"energy/info" });
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const rows = await hass.callWS({ type:"recorder/statistics_during_period", start_time:start.toISOString(), period:"day",
    statistic_ids:meters.flatMap(([, meter]) => [meter, costs[meter]]).filter(Boolean), types:["change"] });
  const sum = (id) => rows[id]?.length ? rows[id].reduce((total, row) => total + (row.change ?? 0), 0) : null;
  const parts = meters.filter(([, meter]) => sum(meter) !== null && sum(costs[meter]) !== null)
    .map(([name, meter, unit]) => `${name} ${number(sum(meter), 1)} ${unit} za ${money(sum(costs[meter]))}`);
  return parts.length ? `Dnes má Energie: ${parts.join(" · ")}.` : "";
}

export function openEnergy(event) {
  event.preventDefault();
  history.pushState(null, "", "/energy");
  window.dispatchEvent(new CustomEvent("location-changed"));
}

class SmartEnergyPrices extends HTMLElement {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const rows = (fields, suffix) => fields.map(([key, label]) =>
      `<label class="form-row"><span>${label}${suffix}</span> <input type="number" min="0" step="0.01" data-price="${key}"></label>`).join("");
    this.innerHTML = `
      <style>
        smart-energy-prices { display:block; }
        smart-energy-prices .hint a { color:var(--primary-color, #03a9f4); }
        smart-energy-prices table { font-size:13px; font-variant-numeric:tabular-nums; }
        smart-energy-prices th, smart-energy-prices td { padding:4px 10px 4px 0; white-space:nowrap; }
      </style>
      <section class="price-part" style="--part:#ffc53d" aria-labelledby="price-power">
      <h3 id="price-power"><ha-icon icon="mdi:lightning-bolt"></ha-icon>Elektřina</h3>
      <p class="price-now"></p>
      <details class="fold"><summary>Ceny podle faktury</summary>
        <p class="hint">Zadávej bez DPH, jak jsou na faktuře: elektřina v Kč za MWh, stálé platby v Kč za měsíc.</p>
        <p class="hint">Distribuci a poplatky na rok 2027 vydal ERÚ:
          <a href="https://eru.gov.cz/sites/default/files/obsah/prilohy/erv142026.pdf" target="_blank" rel="noopener noreferrer">distribuce (výměr 12/2026)</a>,
          <a href="https://eru.gov.cz/sites/default/files/obsah/prilohy/erv132026.pdf" target="_blank" rel="noopener noreferrer">poplatky (výměr 11/2026)</a></p>
        <div class="form-grid">
          <label class="form-row"><span>Ceník</span> <select class="price-period"></select></label>
          <label class="form-row"><span>Platí od</span> <input type="date" data-price="from"></label>
          ${rows(ENERGY_FIELDS, " (Kč/MWh)")}
          ${rows(MONTH_FIELDS, " (Kč/měsíc)")}
          <label class="form-row"><span>DPH (%)</span> <input type="number" min="0" max="100" data-price="vat"></label>
        </div>
        <div class="buttons">
          <button type="button" class="action price-add">Nový ceník (změna cen)</button>
          <button type="button" class="action price-remove">Smazat tento ceník</button>
        </div>
      </details>
      <details class="fold"><summary>Vyúčtování a zálohy</summary>
        <p class="hint">Opiš stavy z faktury a občas aktuální odečet z elektroměru. Z odečtu je výpočet přesný.</p>
        <div class="form-grid">${BILL_FIELDS.map(([key, label, type]) =>
          `<label class="form-row"><span>${label}</span> <input type="${type}" min="0" data-bill="${key}"></label>`).join("")}
        </div>
        <p class="price-billing"></p>
      </details>
      <details class="fold"><summary>Spotřeba a úspora po měsících</summary>
        <div class="table-wrap"><table><thead><tr><th>Měsíc</th><th>Ze slunce a baterie</th><th>Úspora</th>
          <th>Ze sítě VT</th><th>Ze sítě NT</th><th>Za elektřinu a stálé platby</th></tr></thead><tbody></tbody></table></div>
        <p class="hint price-note"></p>
        <label class="form-row"><span>Podíl VT pro odhad úspory (%)</span> <input type="number" min="0" max="100" data-bill="vt_share"></label>
      </details>
      <details class="fold"><summary>Energie Home Assistantu</summary>
        <p class="hint">HEM dá Energii dvě přípojky ze sítě, VT a NT, každou se svou cenou. Když tady cenu změníš, Energie ji převezme sama.</p>
        <p class="price-energy"></p>
        <div class="buttons"><button type="button" class="action primary price-apply">Propsat do Energie</button>
          <a class="action price-open" href="/energy">Otevřít Energii</a></div>
      </details>
      <p class="message price-message" role="status"></p>
      </section>`;
    for (const type of ["input", "change"]) {
      this.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type === "change") this.changed(event.target);
      });
    }
    this.find(".price-add").addEventListener("click", () => this.addPeriod());
    this.find(".price-remove").addEventListener("click", () => this.removePeriod());
    this.find(".price-apply").addEventListener("click", () => this.applyEnergy());
    this.find(".price-open").addEventListener("click", openEnergy);
  }

  find(selector) {
    return this.querySelector(selector);
  }

  report(text, error = false) {
    const message = this.find(".price-message");
    message.textContent = text;
    message.toggleAttribute("data-error", error);
  }

  async open(hass, call) {
    this.hass = hass;
    this.call = call;
    this.connectedCallback();
    if (this.loading) return;
    this.loading = true;
    try {
      this.show(await call("smart_energy/prices"));
      await this.loadEnergy();
    } catch (err) {
      this.report(err.message || "Ceny se nepodařilo načíst.", true);
    } finally {
      this.loading = false;
    }
  }

  async loadEnergy() {
    this.sources = await readSources(this.hass);
    const ids = [...new Set(this.sources.filter((source) => ["solar", "battery", "grid"].includes(source.type))
      .flatMap((source) => [source.stat_energy_from, source.stat_energy_to]).filter(Boolean))];
    const start = new Date();
    start.setFullYear(start.getFullYear() - 1, start.getMonth() + 1, 1);
    start.setHours(0, 0, 0, 0);
    const rows = ids.length ? await this.hass.callWS({ type:"recorder/statistics_during_period",
      start_time:start.toISOString(), statistic_ids:ids, period:"month", types:["change"], units:{ energy:"kWh" } }) : {};
    this.own = ownSupply(this.sources, rows);
    const { entities } = this.state;
    // Only an addition to the text, the prices work without it.
    this.today = usesGrid(this.sources, entities) ? await energyToday(this.hass,
      [["VT", entities.grid_vt_energy, "kWh"], ["NT", entities.grid_nt_energy, "kWh"]]).catch(() => "") : "";
    this.show(this.state);
  }

  show(state) {
    this.state = state;
    const { prices, current, entities } = state;
    const periods = prices.periods;
    if (!periods.some((row) => row.from === this.selected)) this.selected = current?.from ?? periods.at(-1)?.from ?? null;
    this.find(".price-now").textContent = current
      ? `Dnes: VT ${number(current.vt, 2)} Kč/kWh · NT ${number(current.nt, 2)} Kč/kWh · stálé platby ${number(current.monthly)} Kč/měsíc (s DPH)`
      : "Zatím není zadaný žádný ceník elektřiny.";
    const select = this.find(".price-period");
    select.replaceChildren(...periods.map((row) => new Option("od " + czechDate(row.from), row.from, false, row.from === this.selected)));
    const period = periods.find((row) => row.from === this.selected);
    // The field being typed into keeps its text when a save comes back.
    const typing = this.getRootNode().activeElement;
    this.querySelectorAll("[data-price]").forEach((input) => {
      if (input === typing && this.shown === this.selected) return;
      input.value = period?.[input.dataset.price] ?? (input.dataset.price === "from" ? todayIso() : "");
    });
    this.find(".price-remove").disabled = !period;
    this.querySelectorAll("[data-bill]").forEach((input) => {
      if (input !== typing) input.value = prices[input.dataset.bill] ?? "";
    });
    this.shown = this.selected;
    this.showBilling();
    this.showMonths();
    this.showEnergy(entities);
  }

  showBilling() {
    const bill = this.state.billing;
    this.find(".price-billing").textContent = !bill
      ? "Po doplnění začátku období a odečtů tu bude spotřeba, cena a odhad přeplatku."
      : `Za ${number(bill.days)} dní: VT ${number(bill.kwh_vt)} kWh, NT ${number(bill.kwh_nt)} kWh. `
        + `Elektřina ${money(bill.energy)}, stálé platby ${money(bill.fixed)}, celkem ${money(bill.total)}. `
        + `Zálohy za stejnou dobu ${money(bill.advances)}, ${bill.balance >= 0 ? "přeplatek" : "nedoplatek"} ${money(Math.abs(bill.balance))}.`
        + (bill.year === null ? "" : ` Při stejném tempu vyjde rok na ${money(bill.year)}.`);
  }

  showMonths() {
    const { prices, counters } = this.state;
    const months = [...new Set([...Object.keys(this.own ?? {}), ...Object.keys(counters.months)])].sort().reverse();
    const sum = { own:0, saved:0 };
    const rows = months.map((month) => {
      const period = prices.periods.length ? periodFor(prices.periods, month + "-15") : null;
      const share = prices.vt_share / 100;
      const own = this.own?.[month];
      const saved = period && Number.isFinite(own)
        ? own * (share * unitPrice(period, false) + (1 - share) * unitPrice(period, true)) : null;
      sum.own += own ?? 0;
      sum.saved += saved ?? 0;
      const grid = counters.months[month];
      const cost = grid && period ? grid.grid_kc + MONTH_FIELDS.reduce((total, [key]) => total + period[key], 0) * (1 + period.vat / 100) : null;
      return [new Date(month + "-15").toLocaleDateString("cs-CZ", { month:"long", year:"numeric" }),
        Number.isFinite(own) ? number(own) + " kWh" : "—", money(saved),
        grid ? "≈ " + number(grid.grid_vt, 1) + " kWh" : "—", grid ? "≈ " + number(grid.grid_nt, 1) + " kWh" : "—",
        cost === null ? "—" : "≈ " + money(cost)];
    });
    if (rows.length) rows.push(["Celkem", number(sum.own) + " kWh", money(sum.saved), "", "", ""]);
    this.find("tbody").replaceChildren(...rows.map((cells) => {
      const line = document.createElement("tr");
      line.append(...cells.map((text) => Object.assign(document.createElement("td"), { textContent:text })));
      return line;
    }));
    this.find(".price-note").textContent = "Úspora je z měřičů v Energii a z dnešního ceníku pro daný měsíc. "
      + (counters.since ? "Odběr ze sítě počítá HEM od " + czechDate(counters.since) : "Odběr ze sítě začne HEM počítat po zadání cen")
      + "; bez hlavního elektroměru je to odhad.";
  }

  showEnergy(entities) {
    const ready = ["price_vt", "price_nt", "grid_vt_energy", "grid_nt_energy"].every((key) => entities[key]);
    const done = ready && usesGrid(this.sources ?? [], entities);
    this.find(".price-energy").textContent = !ready ? "Senzory HEM ještě nejsou vytvořené."
      : !this.sources ? "" : done ? ["✓ Hotovo, Energie používá ceny z HEM.", this.today].filter(Boolean).join(" ")
        : this.state.current ? "Energie zatím ceny z HEM nepoužívá." : "Nejdřív vyplň Ceny podle faktury.";
    // A finished job has no button, a grey one looks broken.
    this.find(".price-apply").hidden = !ready || !this.sources || !this.state.current || done;
  }

  async save(prices) {
    this.report("Ukládám…");
    try {
      this.show(await this.call("smart_energy/prices/save", { prices }));
      this.report("Uloženo.");
    } catch (err) {
      this.report(err.message || "Uložení se nepovedlo.", true);
      this.show(this.state);
    }
  }

  blankPeriod(from) {
    return Object.fromEntries([["from", from], ...[...ENERGY_FIELDS, ...MONTH_FIELDS].map(([key]) => [key, 0]), ["vat", 21]]);
  }

  changed(input) {
    if (!this.state) return;
    if (input.type === "date" && input.value && input.value < "2000") return;
    const prices = structuredClone(this.state.prices);
    if (input.classList.contains("price-period")) {
      this.selected = input.value;
      this.show(this.state);
      return;
    }
    if (input.dataset.price) {
      let period = prices.periods.find((row) => row.from === this.selected);
      if (!period) {
        period = this.blankPeriod(this.find('[data-price="from"]').value || todayIso());
        prices.periods.push(period);
      }
      if (input.dataset.price === "from") {
        if (!input.value) return;
        if (prices.periods.some((row) => row !== period && row.from === input.value)) {
          this.report("Ceník od tohoto data už existuje.", true);
          return this.show(this.state);
        }
        period.from = input.value;
      } else {
        period[input.dataset.price] = Number(input.value || 0);
      }
      this.selected = period.from;
    } else if (input.dataset.bill) {
      const key = input.dataset.bill;
      prices[key] = input.type === "date" ? input.value
        : input.value === "" ? (["advance", "vt_share"].includes(key) ? 0 : null) : Number(input.value);
    } else {
      return;
    }
    this.save(prices);
  }

  addPeriod() {
    const prices = structuredClone(this.state.prices);
    let day = todayIso();
    while (prices.periods.some((row) => row.from === day)) {
      const next = new Date(day + "T12:00:00");
      next.setDate(next.getDate() + 1);
      day = next.toLocaleDateString("sv-SE");
    }
    const last = prices.periods.find((row) => row.from === this.selected);
    prices.periods.push(last ? { ...last, from:day } : this.blankPeriod(day));
    this.selected = day;
    this.save(prices);
  }

  removePeriod() {
    if (!confirm("Smazat ceník od " + czechDate(this.selected) + "?")) return;
    const prices = structuredClone(this.state.prices);
    prices.periods = prices.periods.filter((row) => row.from !== this.selected);
    this.selected = null;
    this.save(prices);
  }

  async applyEnergy() {
    // The dashboard may have changed since the page was opened, and saving replaces all its sources.
    try {
      this.sources = await readSources(this.hass);
    } catch (err) {
      return this.report(err.message || "Energii se nepodařilo načíst.", true);
    }
    const old = this.sources.filter((source) => source.type === "grid")
      .map((source) => source.stat_energy_from).filter(Boolean);
    if (!confirm("V Energii Home Assistantu nahradit odběr ze sítě (" + (old.join(", ") || "žádný") + ") "
      + "přípojkami HEM „Síť VT“ a „Síť NT“ s cenami z HEM? Solár, baterie a plyn zůstanou.")) return;
    try {
      await this.hass.callWS({ type:"energy/save_prefs", energy_sources:energySources(this.sources, this.state.entities) });
      await this.loadEnergy();
      this.report("Propsáno do Energie.");
    } catch (err) {
      this.report(err.message || "Zápis do Energie se nepovedl.", true);
    }
  }
}

if (!customElements.get("smart-energy-prices")) customElements.define("smart-energy-prices", SmartEnergyPrices);
