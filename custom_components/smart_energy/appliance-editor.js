const triggerLabels = { time: "Denní čas", interval: "Opakování", state: "Změna stavu nebo hodnoty", surplus: "Stabilní přebytek FVE" };
const conditionLabels = { state: "Stav nebo hodnota", window: "Časové okno" };
const testLabels = { eq: "Rovná se", ne: "Nerovná se", lt: "Menší než", le: "Nejvýše", gt: "Větší než", ge: "Nejméně", missing: "Měření chybí" };
const actionLabels = { on: "Zapnout", off: "Vypnout", timer: "Spustit časovač", finish: "Ukončit časovač", preset: "Nastavit preset", follow: "Kopírovat stav", restart: "Vypnout a znovu zapnout", notify: "Poslat oznámení" };
const days = [["mo", "Po"], ["tu", "Út"], ["we", "St"], ["th", "Čt"], ["fr", "Pá"], ["sa", "So"], ["su", "Ne"]];
const create = (tag, properties = {}) => Object.assign(document.createElement(tag), properties);
const invalidHandlers = new WeakMap();

function button(label, work) {
  const element = create("button", { type: "button", className: "action", textContent: label });
  element.addEventListener("click", work);
  return element;
}

export function tabStrip(bar, panels, active = 0) {
  bar.classList.add("settings-tabs");
  bar.setAttribute("role", "tablist");
  const tabs = panels.map((panel, index) => {
    const tab = button(panel.dataset.tab, () => select(index));
    tab.setAttribute("role", "tab");
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-label", panel.dataset.tab);
    const showInvalid = () => { if (panel.hidden) select(index); };
    const previous = invalidHandlers.get(panel);
    if (previous) panel.removeEventListener("invalid", previous, true);
    panel.addEventListener("invalid", showInvalid, true);
    invalidHandlers.set(panel, showInvalid);
    tab.addEventListener("keydown", (event) => {
      const target = { ArrowLeft: (index + panels.length - 1) % panels.length,
        ArrowRight: (index + 1) % panels.length, Home: 0, End: panels.length - 1 }[event.key];
      if (target == null) return;
      event.preventDefault();
      select(target);
      tabs[target].focus();
    });
    return tab;
  });
  function select(index) {
    bar.dataset.active = String(index);
    tabs.forEach((tab, position) => {
      tab.tabIndex = position === index ? 0 : -1;
      tab.setAttribute("aria-selected", String(position === index));
      panels[position].hidden = position !== index;
    });
  }
  bar.replaceChildren(...tabs);
  if (panels.length) select(Math.min(active, panels.length - 1));
}

function control(parent, label, model, key, options = {}) {
  const element = options.choices ? create("select", { size: Math.max(2, Math.min(4, Object.keys(options.choices).length)) })
    : create("input", { type: options.type ?? "text" });
  if (options.choices) {
    for (const [value, caption] of Object.entries(options.choices)) element.append(new Option(caption, value));
  }
  if (options.type === "number") Object.assign(element, { min: options.min ?? 0, max: options.max ?? 86400, step: 1, required: true });
  if (options.type === "text" || !options.type && !options.choices) element.maxLength = options.maxLength ?? 120;
  if (options.required) element.required = true;
  element.value = model[key] ?? options.initial ?? "";
  element.addEventListener("input", () => {
    model[key] = element.type === "number" ? element.valueAsNumber : element.value.trim();
  });
  const wrapper = create("label", { className: "form-row" });
  wrapper.append(create("span", { textContent: label }), element);
  if (!options.entities) parent.append(wrapper);
  else {
    const column = create("div", { className: "form-field-suggestions" });
    const matches = create("div", { className: "entity-suggestions" });
    element.addEventListener("input", () => {
      const query = element.value.trim().toLowerCase();
      const choices = query && !options.entities.includes(element.value)
        ? options.entities.filter((id) => id.includes(query)).slice(0, 5) : [];
      matches.replaceChildren(...Array.from(choices || [], (id) => button(id, () => {
        element.value = id;
        element.dispatchEvent(new Event("input"));
        element.dispatchEvent(new Event("change"));
        element.focus();
      })));
    });
    column.append(wrapper, matches);
    parent.append(column);
  }
  return element;
}

function defaults(kind) {
  if (kind === "time") return { kind, at: "08:00" };
  if (kind === "interval") return { kind, minutes: 60 };
  if (kind === "window") return { kind, from: "08:00", to: "18:00", days: [] };
  if (kind === "state") return { kind, entity: "", test: "eq", value: "on", seconds: 0 };
  if (kind === "surplus") return { kind, watts: 500, seconds: 90 };
  if (kind === "follow") return { kind, entity: "" };
  if (kind === "preset") return { kind, value: "" };
  if (kind === "notify") return { kind, value: "", repeat_s: 0 };
  return { kind, seconds: kind === "restart" ? 5 : 0 };
}

export class ApplianceEditor {
  constructor(form, getStates, getEntity, isLinkedBoiler) {
    this.form = form;
    this.getStates = getStates;
    this.getEntity = getEntity;
    this.isLinkedBoiler = isLinkedBoiler;
    this.settings = form.querySelector(".appliance-fields");
    this.rules = form.querySelector(".appliance-rules");
    this.ruleList = form.querySelector(".appliance-rule-list");
    form.querySelector(".add-appliance-rule").addEventListener("click", () => {
      if (this.model.rules.length >= 30) return;
      this.model.rules.push({ name: "Nové pravidlo", enabled: true, match: "all", running: "keep",
        triggers: [defaults("time")], conditions: [], action: defaults(this.isLinkedBoiler() ? "preset" : "on") });
      this.drawRules(this.model.rules.length - 1);
    });
  }

  load(saved) {
    this.model = structuredClone({ mode: "monitor", solar_only: true, max_on_s: 0, rules: [], blocks: [], ...saved });
    this.entityIds = Object.keys(this.getStates()).sort();
    this.settings.replaceChildren();
    const identity = this.group(this.settings, "Zařízení a měření");
    for (const [label, key, options] of [
      ["Vlastní název", "name"], ["Místnost", "room"], ["Ikona MDI", "icon"],
      ["Energie dnes · entita", "energy", { entities: this.entityIds, maxLength: 255 }],
      ["Fáze programu · entita", "program", { entities: this.entityIds, maxLength: 255 }],
      ["Popisky fází (např. 10=Doprala, 2=Pere)", "program_labels", { maxLength: 500 }],
      ["Motohodiny · entita", "hours", { entities: this.entityIds, maxLength: 255 }],
    ]) control(identity, label, this.model, key, options);
    control(identity, "Servis po (h, 0 bez oznámení)", this.model, "service_hours",
      { type: "number", max: 1000000, initial: 0 });
    const limits = this.group(this.settings, "Blokace a limity");
    this.limits = limits.parentElement;
    control(limits, "Max. doba zapnutí (s, 0 bez limitu)", this.model, "max_on_s", { type: "number", max: 604800 });
    control(limits, "Časovač Home Assistantu", this.model, "timer",
      { entities: this.entityIds.filter((id) => id.startsWith("timer.")), maxLength: 255 })
      .addEventListener("change", () => this.drawRules());
    const supply = { source: this.model.solar_only ? "solar" : "confirmed" };
    control(limits, "Povolený zdroj pro start", supply, "source",
      { choices: { solar: "Jen stabilní přebytek FVE", confirmed: "FVE nebo potvrzená síť" } })
      .addEventListener("input", () => { this.model.solar_only = supply.source === "solar"; });
    this.blockList = create("div", { className: "appliance-block-list" });
    this.limits.append(this.blockList, button("Přidat blokaci", () => {
      if (this.model.blocks.length >= 8) return;
      this.model.blocks.push({ name: "Nová blokace", effect: "hold", when: defaults("state") });
      this.drawBlocks();
    }));
    this.drawBlocks();
    this.drawRules();
  }

  group(parent, title) {
    const group = create("section", { className: "appliance-edit-group" });
    group.dataset.tab = title;
    const fields = create("div", { className: "form-grid" });
    group.append(fields);
    parent.append(group);
    return fields;
  }

  updateMode(mode) {
    this.model.mode = mode;
  }

  drawBlocks() {
    this.blockList.replaceChildren(...this.model.blocks.map((block, index) => {
      const fields = create("div", { className: "form-grid appliance-test" });
      control(fields, "Důvod blokace", block, "name");
      control(fields, "Pokud podmínka platí", block, "effect", { choices: {
        hold: "Blokovat start", stop: "Blokovat start a ukončit běh", resume: "Přerušit a obnovit po uvolnění",
      } });
      this.spec(fields, block.when, conditionLabels, (kind) => { block.when = defaults(kind); this.drawBlocks(); });
      fields.append(button("Odebrat blokaci", () => { this.model.blocks.splice(index, 1); this.drawBlocks(); }));
      return fields;
    }));
  }

  drawRules(openIndex) {
    const rules = this.model.rules;
    const currentTab = openIndex ?? Number(this.ruleList.firstElementChild?.dataset.active ?? 0);
    const tabs = create("div");
    const panels = rules.map((rule, index) => {
      const row = create("section", { className: "appliance-rule" });
      row.dataset.tab = rule.name || "Pravidlo " + (index + 1);
      const fields = create("div", { className: "form-grid" });
      control(fields, "Název pravidla", rule, "name").addEventListener("input", () => {
        row.dataset.tab = rule.name || "Pravidlo " + (index + 1);
        tabs.children[index].textContent = row.dataset.tab;
      });
      const toggle = { value: rule.enabled === false ? "off" : "on" };
      control(fields, "Pravidlo", toggle, "value", { choices: { on: "Zapnuto", off: "Vypnuto" } })
        .addEventListener("input", () => { rule.enabled = toggle.value === "on"; });
      control(fields, "Podmínky", rule, "match", { choices: { all: "Platí všechny", any: "Stačí jedna" }, initial: "all" });
      control(fields, "Když už běží", rule, "running", { choices: { keep: "Ponechat", extend: "Prodloužit", replace: "Přenastavit" }, initial: "keep" });
      const actions = create("div", { className: "buttons" });
      const move = (offset) => {
        [rules[index], rules[index + offset]] = [rules[index + offset], rules[index]];
        this.drawRules(index + offset);
      };
      const earlier = button("Výš", () => move(-1));
      earlier.disabled = index === 0;
      const later = button("Níže", () => move(1));
      later.disabled = index === rules.length - 1;
      actions.append(earlier, later, button("Odebrat pravidlo", () => { rules.splice(index, 1); this.drawRules(); }));
      row.append(fields, this.tests(rule, index, "triggers"), this.tests(rule, index, "conditions"));
      const task = create("div", { className: "appliance-rule-part" });
      task.append(create("h4", { textContent: "Proveď" }));
      const actionFields = create("div", { className: "form-grid" });
      const choices = { ...actionLabels };
      if (this.isLinkedBoiler()) {
        for (const kind of Object.keys(choices)) {
          if (!["preset", "notify", rule.action.kind].includes(kind)) delete choices[kind];
        }
      }
      if (!this.getEntity()?.startsWith("climate.") && rule.action.kind !== "preset") delete choices.preset;
      if (!this.model.timer && !["timer", "finish"].includes(rule.action.kind)) {
        delete choices.timer;
        delete choices.finish;
      }
      this.spec(actionFields, rule.action, choices, (kind) => { rule.action = defaults(kind); this.drawRules(index); });
      task.append(actionFields);
      row.append(task, actions);
      return row;
    });
    this.ruleList.replaceChildren(...(panels.length ? [tabs, ...panels] : []));
    if (panels.length) tabStrip(tabs, panels, currentTab);
  }

  tests(rule, index, key) {
    const triggering = key === "triggers";
    const list = rule[key];
    const section = create("div", { className: "appliance-rule-part" });
    section.append(create("h4", { textContent: triggering ? "Když nastane jedna z událostí" : "Za podmínky" }));
    const choices = triggering ? triggerLabels : conditionLabels;
    for (const [position, spec] of list.entries()) {
      const fields = create("div", { className: "form-grid appliance-test" });
      this.spec(fields, spec, choices, (kind) => { list[position] = defaults(kind); this.drawRules(index); });
      if (!triggering || list.length > 1) {
        fields.append(button("Odebrat", () => { list.splice(position, 1); this.drawRules(index); }));
      }
      section.append(fields);
    }
    if (list.length < (triggering ? 8 : 12)) section.append(button(triggering ? "Přidat spouštěč" : "Přidat podmínku", () => {
      list.push(defaults(triggering ? "time" : "state"));
      this.drawRules(index);
    }));
    return section;
  }

  spec(fields, model, choices, change) {
    const picker = { kind: model.kind };
    control(fields, "Typ", picker, "kind", { choices }).addEventListener("input", () => change(picker.kind));
    switch (model.kind) {
      case "time":
        control(fields, "V kolik", model, "at", { type: "time", required: true });
        break;
      case "interval":
        control(fields, "Každých minut", model, "minutes", { type: "number", min: 1, max: 1440 });
        break;
      case "window": {
        control(fields, "Od", model, "from", { type: "time", required: true });
        control(fields, "Do", model, "to", { type: "time", required: true });
        const week = create("div", { className: "appliance-week" });
        week.setAttribute("role", "group");
        week.setAttribute("aria-label", "Dny v týdnu, bez výběru platí všechny");
        for (const [day, title] of days) {
          const choice = button(title, () => {
            model.days ??= [];
            model.days = model.days.includes(day) ? model.days.filter((value) => value !== day) : [...model.days, day];
            choice.setAttribute("aria-pressed", String(model.days.includes(day)));
          });
          choice.setAttribute("aria-pressed", String(model.days?.includes(day) === true));
          week.append(choice);
        }
        const row = create("div", { className: "form-row" });
        row.append(create("span", { textContent: "Dny v týdnu" }), week);
        fields.append(row);
        break;
      }
      case "state":
        control(fields, "Sledovaná entita", model, "entity", { entities: this.entityIds, required: true, maxLength: 255 });
        control(fields, "Porovnání", model, "test", { choices: testLabels });
        control(fields, "Hodnota", model, "value");
        control(fields, "Stav trvá (s)", model, "seconds", { type: "number", initial: 0 });
        break;
      case "surplus":
        control(fields, "Přebytek nejméně (W)", model, "watts", { type: "number", max: 100000 });
        control(fields, "Po dobu (s)", model, "seconds", { type: "number", initial: 0 });
        break;
      case "on":
      case "timer":
      case "restart":
        control(fields, model.kind === "restart" ? "Pauza před zapnutím (s)" : "Délka (s, 0 použije výchozí)",
          model, "seconds", { type: "number", initial: 0 });
        break;
      case "follow":
        control(fields, "Převzít stav z entity", model, "entity", { entities: this.entityIds, required: true, maxLength: 255 });
        break;
      case "preset": {
        const modes = this.getStates()[this.getEntity()]?.attributes?.preset_modes;
        control(fields, "Preset", model, "value", modes?.length
          ? { choices: Object.fromEntries([["", "Vyber preset"], ...modes.map((mode) => [mode, mode])]), required: true }
          : { required: true });
        break;
      }
      case "notify":
        control(fields, "Text oznámení", model, "value", { required: true, maxLength: 250 });
        control(fields, "Opakovat po (s, 0 jednou)", model, "repeat_s", { type: "number", initial: 0 });
        break;
    }
  }
}
