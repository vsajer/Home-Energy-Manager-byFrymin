import { switchAxis } from "./axis.js?v=7.6.1";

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
  const element = options.choices ? create("select")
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

// Accents and doubled letters do not matter when searching, so "satelit" finds "satellite".
const plain = (value) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/(\D)\1+/g, "$1");
const iconChoice = (icon, text) => ({ icon: "mdi:" + icon, text, find: plain(text) });

// Icons offered first for an appliance, each with Czech words to find it by (written without accents).
const iconChoices = `washing-machine pracka prani|tumble-dryer susicka pradlo|dishwasher mycka nadobi|iron zehlicka
coffee-maker kavovar kava|kettle konvice voda|toaster topinkovac|microwave mikrovlnka|stove trouba sporak varna|pot-steam hrnec varic
fridge lednice chladnicka|fridge-bottom mrazak|blender mixer|grill gril|
water-boiler bojler ohrivac|radiator topeni primotop|heat-pump tepelne cerpadlo|air-conditioner klimatizace|fan ventilator
air-humidifier zvlhcovac|air-humidifier-off odvlhcovac|air-purifier cisticka vzduch|hvac rekuperace|fireplace krb|heating-coil spirala
pump cerpadlo|water-pump voda cerpadlo studna|pool bazen|hot-tub virivka|sprinkler-variant zavlaha zahrada|shower sprcha koupelna
robot-vacuum robot vysavac|vacuum vysavac|robot-mower sekacka trava|hair-dryer fen|toothbrush-electric kartacek zuby
television televize tv|speaker reproduktor|amplifier zesilovac audio|desktop-tower-monitor pocitac pc|laptop notebook
printer tiskarna|printer-3d 3d tisk|router-wireless router wifi sit|server server nas|cctv kamera
lamp lampa svetlo|lightbulb zarovka svetlo|led-strip-variant led pasek|outdoor-lamp venkovni svetlo|string-lights vanoce retez
power-socket-eu zasuvka|power-plug zastrcka|car-electric auto elektromobil|ev-station wallbox nabijecka|
battery-charging nabijecka baterie|tools naradi dilna|air-filter kompresor filtr|garage garaz|gate brana|
paw mazlicek pes kocka|bed postel loznice|sofa obyvak|home dum
coffee kava hrnek|coffee-maker-outline kavovar|rice ryzovar|french-fries fritovaci hrnec friteza|toaster-oven mini trouba
countertop linka kuchyne|snowflake mrazak mraz|ice-cream zmrzlinovac|bread-slice pekarna chleb|pot-mix multicooker robot
food-steak susicka masa gril|cup-water vydejnik vody|kettle-steam parni hrnec
thermostat termostat|thermometer teplomer|home-thermometer teplota domu|fire ohen kotel|solar-power solar fve|solar-panel panel
wind-turbine vetrnik|weather-windy vitr|window-open-variant okno|blinds zaluzie|roller-shade rolety|curtains zavesy|door-open dvere
garage-open garazova vrata|dresser skrin|broom uklid|hanger vesak satna|vacuum-outline tycovy vysavac|spray-bottle cistic
toilet toaleta wc|water voda|razor-double-edge holici strojek|mirror zrcadlo
cellphone telefon mobil|tablet tablet|gamepad-variant herni konzole|controller ovladac|headphones sluchatka|radio radio
projector projektor|television-box set top box|monitor obrazovka|camera fotoaparat|watch hodinky|quadcopter dron
doorbell-video zvonek|alarm-light alarm majak|smoke-detector hlasic koure|shield-home zabezpeceni|lock zamek
saw-blade pila|screwdriver sroubovak|hammer kladivo|hand-saw pilka|car-wash myti auta wapka tlakovy cistic|gauge kompresor tlak
flower kvetina|tree strom zahrada|pine-tree vanocni stromek|greenhouse sklenik|grass travnik|mower-bag sekacka|water-well studna
fountain fontana jezirko|snowflake-melt rozmrazovani|fishbowl akvarium|baby-carriage kocarek dite|cradle postylka
bicycle-electric elektrokolo|scooter-electric kolobezka|motorbike-electric motorka|elevator vytah|medical-bag zdravotni pristroj
lightning-bolt energie|meter-electric elektromer|transmission-tower sit distribuce|home-battery baterie domu
desk-lamp stolni lampa|floor-lamp stojaci lampa|ceiling-light stropni svetlo|chandelier lustr|wall-sconce nastenne svetlo
light-switch vypinac|satellite-uplink satelit parabola prijimac|satellite-variant satelit druzice`
  .split(/[|\n]/).filter(Boolean).map((line) => line.split(" ")).map(([icon, ...words]) => iconChoice(icon, icon + " " + words.join(" ")));

// Home Assistant serves the names and keywords of all its icons; they are read once, when first needed.
let haIcons;
const loadHaIcons = () => haIcons ??= fetch("/static/mdi/iconList.json")
  .then((response) => response.ok ? response.json() : [])
  .then((list) => list.map(({ name, keywords }) => iconChoice(name, [name, ...(keywords ?? [])].join(" "))))
  .catch(() => []);

// The list opens with the field and narrows as you type; more icons are added as you scroll.
function iconPicker(element) {
  const row = element.closest("label");
  const column = create("div", { className: "form-field-suggestions" });
  const list = create("div", { className: "icon-choices", hidden: true });
  let all = iconChoices;
  let matches = [];
  let shown = 0;
  const choiceFor = (item) => {
    const choice = create("button", { type: "button", className: "icon-choice", title: item.text });
    choice.setAttribute("aria-label", item.text);
    choice.setAttribute("aria-pressed", String(item.icon === element.value.trim()));
    choice.append(Object.assign(document.createElement("ha-icon"), { icon: item.icon }));
    choice.firstChild.setAttribute("icon", item.icon);
    // The field keeps the focus, so the list does not close under the pointer.
    choice.addEventListener("mousedown", (event) => event.preventDefault());
    choice.addEventListener("click", () => {
      element.value = item.icon;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      list.hidden = true;
    });
    return choice;
  };
  // Thousands of buttons at once would freeze the page.
  const more = () => {
    list.append(...matches.slice(shown, shown + 200).map(choiceFor));
    shown += 200;
  };
  const show = () => {
    const value = element.value.trim();
    const query = plain(value.replace(/^mdi:/i, ""));
    const chosen = all.some((item) => item.icon === value);
    matches = all.filter((item) => chosen || item.find.includes(query));
    shown = 0;
    list.replaceChildren();
    list.hidden = false;
    list.scrollTop = 0;
    more();
  };
  list.addEventListener("scroll", () => {
    if (shown < matches.length && list.scrollTop + list.clientHeight > list.scrollHeight - 80) more();
  });
  element.addEventListener("focus", async () => {
    const extra = await loadHaIcons();
    if (all !== iconChoices || !extra.length) return;
    const known = new Set(iconChoices.map((item) => item.icon));
    all = [...iconChoices, ...extra.filter((item) => !known.has(item.icon))];
    if (!list.hidden) show();
  });
  element.placeholder = "Vyber ikonu nebo napiš mdi:…";
  for (const type of ["focus", "click", "input"]) element.addEventListener(type, show);
  element.addEventListener("blur", () => { list.hidden = true; });
  row.replaceWith(column);
  column.append(row, list);
}

// Names taken over from Home Assistant; the field can still be written by hand.
export function textPicker(element, choices) {
  const row = element.closest("label");
  const column = create("div", { className: "form-field-suggestions" });
  const list = create("div", { className: "text-choices", hidden: true });
  const show = () => {
    const all = choices();
    const query = element.value.trim().toLowerCase();
    const shown = all.includes(element.value.trim()) ? all : all.filter((text) => text.toLowerCase().includes(query));
    list.replaceChildren(...shown.map((text) => {
      const choice = button(text, () => {
        element.value = text;
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        list.hidden = true;
      });
      choice.setAttribute("aria-pressed", String(text === element.value.trim()));
      choice.addEventListener("mousedown", (event) => event.preventDefault());
      return choice;
    }));
    list.hidden = !shown.length;
  };
  for (const type of ["focus", "click", "input"]) element.addEventListener(type, show);
  element.addEventListener("blur", () => { list.hidden = true; });
  row.replaceWith(column);
  column.append(row, list);
}

// The colour of the icon while the appliance runs; a resting one stays grey.
const iconColors = [["", "Automaticky"],
  ["#5b8cff", "Tmavě modrá"], ["#a1c8f4", "Modrá"], ["#4fd0ff", "Azurová"], ["#6fe3d6", "Tyrkysová"], ["#b6f5cf", "Mátová"],
  ["#8fe388", "Zelená"], ["#4cc764", "Tmavě zelená"], ["#c6f04d", "Limetková"], ["#ffdd33", "Žlutá"], ["#ffc233", "Jantarová"],
  ["#ffaa55", "Oranžová"], ["#ff9b85", "Korálová"], ["#ff7a7a", "Červená"], ["#e5484d", "Tmavě červená"], ["#f59ac8", "Růžová"],
  ["#e56bdf", "Purpurová"], ["#c4a7ff", "Fialová"], ["#9b8cff", "Levandulová"], ["#c99a6b", "Hnědá"], ["#ead9b5", "Béžová"],
  ["#9aa4ad", "Šedá"], ["#ffffff", "Bílá"]];

function colorPicker(model) {
  const row = create("div", { className: "icon-color" });
  const choices = create("div", { className: "icon-color-choices" });
  choices.append(...iconColors.map(([color, name]) => {
    const choice = create("button", { type: "button", title: name, textContent: color ? "" : "Auto" });
    choice.setAttribute("aria-label", "Barva ikony: " + name);
    choice.setAttribute("aria-pressed", String((model.icon_color ?? "") === color));
    if (color) choice.style.setProperty("--swatch", color);
    choice.addEventListener("click", () => {
      model.icon_color = color;
      for (const other of choices.children) other.setAttribute("aria-pressed", String(other === choice));
    });
    return choice;
  }));
  row.append(create("span", { textContent: "Barva ikony" }), choices);
  return row;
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

// Sentence rules: "switch on from a source, when conditions hold, until something happens".
const sourceLabels = { solar: "SOLAR", low: "NT", solar_low: "SOLAR nebo NT", high: "vysoký tarif", any: "cokoli" };
const operatorLabels = { ge: "≥", le: "≤", gt: ">", lt: "<", eq: "=", ne: "≠" };
const numberCondition = (group, label, unit, value, op = "ge") => ({ group, label, unit, value, op });
const stateCondition = (group, label, states) => ({ group, label, states });
const sentenceConditions = {
  surplus: numberCondition("Energie", "přebytek FVE", "W", 500),
  pv: numberCondition("Energie", "výroba FVE", "W", 3000),
  eps: numberCondition("Energie", "odběr EPS", "W", 4000),
  grid: numberCondition("Energie", "odběr ze sítě", "W", 100, "le"),
  forecast: numberCondition("Energie", "dnešní odhad FVE", "kWh", 8),
  soc: numberCondition("Baterie a měnič", "domácí baterie", "%", 40),
  eta: numberCondition("Baterie a měnič", "baterie bude nabitá do", "min", 60, "le"),
  invtemp: numberCondition("Baterie a měnič", "teplota měniče", "°C", 60, "le"),
  inverter: stateCondition("Baterie a měnič", "měnič", { normal: "je v pořádku", warning: "hlásí výstrahu", fault: "hlásí poruchu" }),
  tariff: stateCondition("Síť", "tarif", { low: "je nízký", high: "je vysoký" }),
  ats: stateCondition("Síť", "zdroj (ATS)", { solar: "je FVE", grid: "je síť" }),
  car: numberCondition("Auto a bojler", "nabití auta", "%", 80, "lt"),
  charger: stateCondition("Auto a bojler", "auto", { connected: "je připojené", disconnected: "je odpojené" }),
  climate: stateCondition("Auto a bojler", "klimatizace auta", { on: "běží", off: "neběží" }),
  temp: numberCondition("Auto a bojler", "teplota vody", "°C", 50, "lt"),
  boiler: stateCondition("Auto a bojler", "bojler", { heating: "topí", idle: "netopí" }),
  device: stateCondition("Zařízení", "toto zařízení", { on: "je zapnuté", off: "je vypnuté" }),
  running: numberCondition("Zařízení", "doba zapnutí", "min", 60),
  power: numberCondition("Zařízení", "příkon zařízení", "W", 10, "lt"),
  entity: { group: "Zařízení", label: "jiná entita" },
  cheaper: { ...stateCondition("Voda", "vodu teď levněji ohřívá", { coil: "spirála", main: "kotel (čerpadlo)" }), water: true },
  room: { group: "TH zóny", label: "TH zóna" },
  time: { group: "Čas a dům", label: "čas je mezi" },
  sun: { group: "Čas a dům", label: "podle slunce mezi" },
  days: stateCondition("Čas a dům", "den", { work: "je pracovní", weekend: "je víkend" }),
  weekdays: { group: "Čas a dům", label: "den v týdnu" },
  season: stateCondition("Čas a dům", "období", { summer: "je léto (duben–září)", winter: "je zima (říjen–březen)" }),
  home: stateCondition("Čas a dům", "někdo", { yes: "je doma", no: "není doma" }),
};
// What a room can say; the rooms themselves are filled in the settings of the heating.
const roomFacts = { humidity: ["vlhkost", "%", 60, "ge"], temperature: ["teplota", "°C", 21, "ge"], window: ["okno", "", "open", ""] };
const windowStates = { open: "je otevřené", closed: "je zavřené" };
const roomNames = new Map();
export const rememberRooms = (rooms) => { for (const { id, name } of rooms ?? []) roomNames.set(id, name); };
function roomCondition(room, what) {
  const [, , value, op] = roomFacts[what];
  return { kind: "room", room, what, ...(what === "window" ? { value } : { op, value }) };
}

const untilLabels = { conditions: "podmínky platí", minutes: "neuplyne (minut)", time: "nebude (čas)",
  car: "auto nemá (%)", temp: "voda nemá (°C)", soc: "baterie nemá (%)", tariff_end: "neskončí nízký tarif", sunset: "nezapadne slunce" };
const untilDefaults = { minutes: 60, time: "06:00", car: 80, temp: 55, soc: 80 };
const sunEvents = { sunrise: "východ", sunset: "západ" };
// In the order of the week; short names for the switches, full ones for the sentence.
const weekdays = { mo: ["Po", "pondělí"], tu: ["Út", "úterý"], we: ["St", "středa"], th: ["Čt", "čtvrtek"],
  fr: ["Pá", "pátek"], sa: ["So", "sobota"], su: ["Ne", "neděle"] };
const sunMoment = (event, offset) => (event === "sunrise" ? "východem" : "západem") + " slunce"
  + (offset ? (offset > 0 ? " +" : " −") + Math.abs(offset) + " min" : "");

function newCondition(kind) {
  const spec = sentenceConditions[kind];
  if (kind === "time") return { kind, from: "22:00", to: "06:00" };
  if (kind === "sun") return { kind, from: "sunset", from_offset: 0, to: "sunrise", to_offset: 0 };
  if (kind === "weekdays") return { kind, days: ["mo", "tu", "we", "th", "fr"] };
  if (kind === "entity") return { kind, entity: "", op: "eq", value: "on" };
  if (spec.states) return { kind, value: Object.keys(spec.states)[0] };
  return { kind, op: spec.op, value: spec.value };
}

function describeCondition(item) {
  const spec = sentenceConditions[item.kind];
  if (item.kind === "time") return "čas je mezi " + item.from + " a " + item.to;
  if (item.kind === "sun") return "čas je mezi " + sunMoment(item.from, item.from_offset) + " a " + sunMoment(item.to, item.to_offset);
  if (item.kind === "weekdays") return "den je " + (item.days ?? []).map((day) => weekdays[day]?.[1] ?? day).join(", ");
  if (item.kind === "room") {
    const [fact, unit] = roomFacts[item.what];
    return (roomNames.get(item.room) ?? "smazaná TH zóna") + ": " + fact + " " + (item.what === "window" ? windowStates[item.value] : operatorLabels[item.op] + " " + item.value + " " + unit);
  }
  if (item.kind === "entity") return (item.entity || "entita") + " " + operatorLabels[item.op] + " " + item.value;
  if (spec.states) return spec.label + " " + spec.states[item.value];
  return spec.label + " " + operatorLabels[item.op] + " " + item.value + " " + spec.unit;
}

const aloneActions = { monitor: "Jen sledovat", manual: "Ručně", protection: "Jen ochrana měniče" };
const aloneTexts = { monitor: "Jen sledovat, HEM zařízení nespíná.", manual: "Ručně, spínáš sám, automaticky se nic neděje.",
  protection: "Jen ochrana měniče, HEM ho jen vypne při přetížení." };

const span = (minutes) => minutes % 60 ? minutes + " min" : minutes / 60 + " h";

// Names of speakers and notify entities, filled when the outputs are listed.
const outputNames = new Map();
const phoneName = (service) => outputNames.get(service)
  ?? service.replace(/^(notify|media_player|assist_satellite)\.(mobile_app_)?/, "").replaceAll("_", " ");

// Everything a notice can go to: phones, other notify services and entities, and speakers.
export function outputTargets(hass) {
  const states = hass?.states ?? {};
  const targets = Object.keys(hass?.services?.notify ?? {})
    .filter((name) => !["notify", "send_message"].includes(name)).map((name) => "notify." + name);
  const voice = Object.keys(states).some((id) => id.startsWith("tts."));
  for (const [id, state] of Object.entries(states)) {
    // A voice satellite speaks by itself; a media player needs a text-to-speech voice in Home Assistant.
    const speaker = voice && id.startsWith("media_player.") && (state.attributes.supported_features & 512) !== 0
      || id.startsWith("assist_satellite.") && (state.attributes.supported_features & 1) !== 0;
    // The companion app offers each phone twice; only the service with links and buttons is listed.
    const twin = id.startsWith("notify.") && targets.includes("notify.mobile_app_" + id.slice("notify.".length));
    if (twin || !speaker && !id.startsWith("notify.")) continue;
    outputNames.set(id, (speaker ? "🔊 " : "") + (state.attributes.friendly_name ?? id.split(".")[1].replaceAll("_", " ")));
    if (!targets.includes(id)) targets.push(id);
  }
  return targets;
}
const phoneList = (value) => (value ?? "").split(",").filter(Boolean);
export const phoneNames = (value) => phoneList(value).map(phoneName).join(", ");

// Every yes/no choice looks the same; the panel hands over the switch it uses elsewhere.
export const switches = {};

function switchRow(label, on, change, className) {
  const row = create("div", { className });
  const toggle = create("button", { type: "button", className: "hem-switch", innerHTML: switches.face });
  toggle.setAttribute("role", "switch");
  toggle.setAttribute("aria-label", label);
  switches.set(toggle, on);
  toggle.addEventListener("click", () => {
    on = !on;
    switches.set(toggle, on);
    change(on);
  });
  row.append(create("span", { textContent: label }), toggle);
  return row;
}

// Only the chosen outputs are listed, each with a cross; the plus below adds another.
// The choice is kept as comma separated names.
export function phonePicker(all, value, change) {
  const box = create("span", { className: "phone-picker" });
  const chosen = new Set(phoneList(value));
  const byName = (a, b) => phoneName(a).localeCompare(phoneName(b), "cs");
  const tell = () => {
    draw();
    change([...chosen].sort().join(","));
  };
  const draw = () => {
    const rows = [...chosen].sort(byName).map((service) => {
      const row = create("span", { className: "phone-row" });
      const remove = create("button", { type: "button", className: "phone-remove", textContent: "✕" });
      remove.setAttribute("aria-label", "Odebrat " + phoneName(service));
      remove.addEventListener("click", () => {
        chosen.delete(service);
        tell();
        // The settings are saved on a change event, which a button does not send by itself.
        box.dispatchEvent(new Event("change", { bubbles: true }));
      });
      row.append(create("span", { textContent: phoneName(service) }), remove);
      return row;
    });
    const left = all.filter((service) => !chosen.has(service)).sort(byName);
    const add = create("select", { className: "phone-add" });
    add.setAttribute("aria-label", "Přidat příjemce");
    add.append(create("option", { value: "", textContent: "＋ Přidat příjemce" }),
      ...left.map((service) => create("option", { value: service, textContent: phoneName(service) })));
    add.addEventListener("change", () => {
      if (!add.value) return;
      chosen.add(add.value);
      tell();
    });
    box.replaceChildren(...rows, ...(left.length ? [add] : []));
  };
  draw();
  return box;
}

export function describeRule(rule, index, verbs = { on: "Zapni", off: "Vypni" }) {
  if (rule.action in aloneTexts) return "Pravidlo " + (index + 1) + ": " + aloneTexts[rule.action];
  const conditions = (rule.when ?? []).map(describeCondition).join(rule.match === "any" ? " nebo " : " a ");
  const until = rule.until ?? "conditions";
  const end = { minutes: "neuplyne " + rule.until_value + " min", time: "nebude " + rule.until_value,
    car: "auto nemá " + rule.until_value + " %", temp: "voda nemá " + rule.until_value + " °C", soc: "baterie nemá " + rule.until_value + " %" }[until] ?? untilLabels[until];
  if (rule.action === "notify") {
    return "Pravidlo " + (index + 1) + ": Pošli oznámení „" + (rule.text ?? "") + "“" + (rule.to ? " na: " + phoneNames(rule.to) : "") + (conditions ? ", když " + conditions : "")
      + (rule.hold ? " aspoň " + span(rule.hold) : "") + (rule.after_w ? " po předchozím provozu" : "") + (rule.rearm ? ", znovu až po " + span(rule.rearm) + " klidu" : "") + (rule.repeat ? ", opakuj po " + span(rule.repeat) : "")
      + "." + (rule.learn ? " Watty a dobu si HEM dolaďuje sám." : "") + (rule.paused ? " (pozastaveno)" : "");
  }
  // The water says its source in words, and a rule without conditions needs no more of them.
  if (verbs.sources) {
    return "Pravidlo " + (index + 1) + ": " + (rule.action === "off" ? verbs.off : verbs.on + " " + verbs.sources[rule.source] + (rule.target != null ? " na " + rule.target + " °C" : ""))
      + (conditions ? ", když " + conditions : "") + (rule.hold ? " aspoň " + span(rule.hold) : "") + (until === "conditions" ? "" : ", dokud " + end) + "." + (rule.paused ? " (pozastaveno)" : "");
  }
  const heat = [rule.mode, rule.preset, rule.target != null && rule.target + " °C"].filter(Boolean).join(", ");
  const level = [rule.reg_value != null && "na " + rule.reg_value, rule.reg_mode && "do režimu " + rule.reg_mode].filter(Boolean).join(" a ");
  const regulator = rule.reg_off ? "Regulátor vypnout" : level && "Regulátor " + level + " v režimu " + sourceLabels[rule.source];
  return "Pravidlo " + (index + 1) + ": " + (rule.action === "off" ? verbs.off : regulator || verbs.on + " v režimu " + sourceLabels[rule.source]
    + (heat ? " (termostat " + heat + ")" : ""))
    + (conditions ? ", když " + conditions : " vždy")
    + (rule.hold ? " aspoň " + span(rule.hold) : "")
    + (rule.action === "off" ? ", a drž vypnuté, dokud " : ", dokud ") + end + "."
    + (rule.paused ? " (pozastaveno)" : "");
}

// Starting rules for common appliances; everything stays editable after it is filled in.
// A notice that waits for a low draw tunes its watts and its time from the appliance itself.
const notice = (text, when, hold, extra = {}) => ({ action: "notify", text, match: "all", hold, repeat: 0, until: "conditions", when,
  ...when.some((item) => item.kind === "power" && item.op === "lt") ? { learn: true } : {}, ...extra });
const below = (watts) => [{ kind: "device", value: "on" }, { kind: "power", op: "lt", value: watts }];
const switchOn = (source, when, extra = {}) => ({ action: "on", source, match: "all", hold: 0, until: "conditions", when, ...extra });
const over = (watts) => ({ kind: "surplus", op: "ge", value: watts });
const finished = (text, hold = 5, above = 100) => notice(text, below(5), hold, { after_w: above });
const stopped = (text, hold = 5) => notice(text, below(1), hold);
const runsLong = (text, watts, hold) => notice(text, [{ kind: "power", op: "gt", value: watts }], hold);
const solar = (watts, extra = [], more = {}) => switchOn("solar", [over(watts), ...extra], { hold: 5, ...more });
const season = (value) => ({ kind: "season", value });
const manual = (...notices) => [{ action: "manual" }, ...notices];
const monitor = (...notices) => [{ action: "monitor" }, ...notices];
const type = (group, label, match, icon, watts, overload, states, rules) =>
  ({ group, label, match, icon: "mdi:" + icon, watts, overload, states, rules });

// The order matters for guessing: the more specific name comes first.
export const applianceTypes = {
  washer: type("Prádlo a nádobí", "Pračka", /prack|washer|washing/, "washing-machine", 2000, "never",
    [[5, "Pere"], [300, "Ždímá"], [1200, "Ohřívá vodu"]], manual(finished("Prádlo je vyprané", 10))),
  tumbler: type("Prádlo a nádobí", "Sušička prádla", /susick|tumble|dryer/, "tumble-dryer", 2000, "never",
    [[5, "Dochlazuje"], [200, "Suší"]], manual(finished("Prádlo je usušené"))),
  dishwasher: type("Prádlo a nádobí", "Myčka", /mycka|dishwash/, "dishwasher", 1800, "never",
    [[5, "Myje"], [1000, "Ohřívá vodu"]], manual(finished("Nádobí je umyté", 10))),
  iron: type("Prádlo a nádobí", "Žehlička", /zehli|\biron\b/, "iron", 2000, "first",
    [[50, "Hřeje"]], manual(runsLong("Žehlička je dlouho zapnutá", 50, 60))),

  coffee: type("Kuchyň", "Kávovar", /kavovar|espress|coffee/, "coffee-maker", 1200, "first",
    [[5, "Udržuje teplo"], [500, "Vaří kávu"]], manual(runsLong("Kávovar je dlouho zapnutý", 5, 120))),
  kettle: type("Kuchyň", "Rychlovarná konvice", /konvic|kettle/, "kettle", 2000, "first",
    [[500, "Vaří vodu"]], manual(finished("Voda se uvařila", 1, 500))),
  toaster: type("Kuchyň", "Topinkovač", /topink|toast/, "toaster", 900, "first", [[100, "Opéká"]], manual()),
  oven: type("Kuchyň", "Trouba", /trouba|\boven\b/, "stove", 2500, "normal",
    [[100, "Peče"]], manual(
      // The first time the thermostat switches the element off, the oven is hot; once for each baking.
      notice("Trouba je nahřátá", below(100), 0, { after_w: 1000, rearm: 20 }), runsLong("Trouba je dlouho zapnutá", 100, 180))),
  hob: type("Kuchyň", "Varná deska", /deska|sporak|cooktop|cooker|\bhob\b/, "pot-steam", 3000, "normal",
    [[100, "Vaří"]], manual(runsLong("Varná deska běží dlouho", 100, 120))),
  microwave: type("Kuchyň", "Mikrovlnka", /mikrovln|microwave/, "microwave", 1200, "normal", [[100, "Ohřívá jídlo"]], manual()),
  airfryer: type("Kuchyň", "Horkovzdušná fritéza", /fritez|fryer/, "pot-steam-outline", 1500, "first",
    [[100, "Fritéza peče"]], manual(finished("Jídlo je hotové", 1, 500))),

  fridge: type("Chlazení", "Lednice", /ledni|fridge|refrig/, "fridge", 150, "never",
    [[30, "Chladí"]], monitor(notice("Lednice nechladí", below(5), 180))),
  freezer: type("Chlazení", "Mrazák", /mraz|freezer/, "fridge-industrial", 150, "never",
    [[30, "Mrazí"]], monitor(notice("Mrazák nemrazí, zkontroluj potraviny", below(5), 120))),

  valve: type("Topení a klima", "Termostatická hlavice", /hlavic|\btrv\b/, "radiator", 1, "never", [], []),
  heater: type("Topení a klima", "Ohřívač vody", /ohriv|bojler|boiler|water heater/, "water-boiler", 2000, "first",
    [[100, "Ohřívá vodu"]], [solar(2000), switchOn("low", [{ kind: "time", from: "22:00", to: "06:00" }])]),
  ac: type("Topení a klima", "Klimatizace", /klima|air ?con/, "air-conditioner", 1000, "first",
    [[10, "Větrá"], [300, "Chladí"]], [solar(1000, [season("summer")])]),
  heatpump: type("Topení a klima", "Tepelné čerpadlo", /tepeln|heat ?pump/, "heat-pump", 2000, "normal",
    [[20, "Pohotovost"], [300, "Topí"]], monitor()),
  heating: type("Topení a klima", "Přímotop", /primotop|topen|heating|radiator/, "radiator", 1500, "first",
    [[100, "Topí"]], [solar(1500, [season("winter")])]),
  dehumidifier: type("Topení a klima", "Odvlhčovač", /odvlh|dehumid/, "air-humidifier-off", 500, "normal",
    [[10, "Fouká"], [100, "Odvlhčuje"]], [solar(500, [{ kind: "soc", op: "ge", value: 60 }], { until: "minutes", until_value: 60 }),
      // Switched on and drawing next to nothing: with a full tank the machine stands.
      notice("Odvlhčovač má asi plnou nádobku, zkontroluj ji.", below(10), 20, { after_w: 50 })]),
  humidifier: type("Topení a klima", "Zvlhčovač", /zvlhc|humidif/, "air-humidifier", 50, "normal",
    [[10, "Zvlhčuje"]], manual()),
  extractor: type("Topení a klima", "Odsavač, koupelnový ventilátor", /odsavac|koupel.*ventil|ventil.*koupel/, "fan-chevron-up", 40, "normal",
    [[5, "Odsává"]], manual()),
  fan: type("Topení a klima", "Ventilátor", /ventil|\bfan\b/, "fan", 60, "normal", [[5, "Fouká"]], manual()),
  recuperation: type("Topení a klima", "Rekuperace", /rekuper/, "hvac", 100, "never",
    [[5, "Větrá dům"]], monitor(stopped("Rekuperace se zastavila"))),
  circulation: type("Topení a klima", "Oběhové čerpadlo", /obehov|cirkul/, "pump", 100, "never",
    [[5, "Cirkuluje"]], monitor()),

  pool: type("Voda a zahrada", "Bazénové čerpadlo", /bazen|pool/, "pool", 600, "normal",
    [[50, "Filtruje"]], [{ action: "off", match: "all", hold: 0, until: "conditions", when: [{ kind: "soc", op: "lt", value: 30 }] },
      solar(600, [season("summer")])]),
  spa: type("Voda a zahrada", "Vířivka", /virivk|jacuzzi|whirlpool/, "hot-tub", 2000, "first",
    [[50, "Filtruje"], [1000, "Ohřívá vodu"]], [solar(2000, [], { hold: 10 })]),
  sauna: type("Voda a zahrada", "Sauna", /saun/, "heat-wave", 4000, "first",
    [[500, "Topí"]], manual(runsLong("Sauna běží dlouho", 500, 180))),
  well: type("Voda a zahrada", "Domácí vodárna", /vodarn|studn/, "water-pump", 800, "never",
    [[50, "Čerpá vodu"]], monitor(runsLong("Vodárna čerpá dlouho, zkontroluj únik vody", 50, 30))),
  sump: type("Voda a zahrada", "Kalové čerpadlo", /kalov|sump/, "water-pump-off", 800, "never",
    [[50, "Odčerpává"]], monitor(runsLong("Kalové čerpadlo běží dlouho", 50, 30))),
  pump: type("Voda a zahrada", "Čerpadlo", /cerpadl|\bpump\b/, "pump", 300, "normal", [[20, "Čerpá"]], manual()),
  irrigation: type("Voda a zahrada", "Závlaha", /zavlah|zahradni cerp|irrigat/, "sprinkler", 500, "first",
    [[50, "Zalévá"]], [solar(500, [season("summer")], { until: "minutes", until_value: 30 })]),
  mower: type("Voda a zahrada", "Robotická sekačka", /sekack|mower/, "robot-mower", 100, "normal",
    [[20, "Nabíjí sekačku"]], monitor()),

  ebike: type("Nabíjení", "Elektrokolo, koloběžka", /kolo|bike|kolobez|scooter/, "bicycle-electric", 300, "first",
    [[10, "Nabíjí"]], [solar(300), switchOn("low", [])]),
  tools: type("Nabíjení", "Nářadí a baterie", /nabij|charger|naradi|akku/, "battery-charging", 200, "first",
    [[10, "Nabíjí"]], [solar(200), switchOn("low", [])]),
  vacuum: type("Nabíjení", "Robotický vysavač", /vysav|vacuum|roborock/, "robot-vacuum", 80, "normal",
    [[10, "Nabíjí"]], monitor()),

  tv: type("Elektronika", "Televize", /\btv\b|televiz/, "television", 150, "normal", [[30, "Hraje"]], manual()),
  audio: type("Elektronika", "Audio", /audio|repro|zesil/, "speaker", 100, "normal", [[10, "Hraje"]], manual()),
  console: type("Elektronika", "Herní konzole", /konzol|playstation|xbox|nintendo/, "controller", 200, "normal",
    [[30, "Hraje se"]], manual()),
  computer: type("Elektronika", "Počítač", /\bpc\b|pocitac|notebook|computer/, "desktop-classic", 300, "never",
    [[30, "Pracuje"]], manual()),
  printer: type("Elektronika", "Tiskárna, 3D tiskárna", /tiskarn|printer/, "printer-3d", 250, "never",
    [[20, "Tiskne"]], manual(finished("Tisk je hotový"))),
  router: type("Elektronika", "Router, síť", /router|wifi|modem/, "router-network", 30, "never", [],
    monitor(stopped("Router přestal brát proud, internet nejede"))),
  server: type("Elektronika", "Server, úložiště", /server|\bnas\b/, "server", 80, "never", [],
    monitor(stopped("Server přestal brát proud"))),
  security: type("Elektronika", "Alarm, kamery", /alarm|kamer|camera|zabezpec/, "cctv", 30, "never", [],
    monitor(stopped("Zabezpečení přestalo brát proud"))),

  aquarium: type("Ostatní", "Akvárium, terárium", /akvar|terar/, "fish", 100, "never", [],
    monitor(stopped("Akvárium přestalo brát proud", 15))),
  light: type("Ostatní", "Světla", /svetl|lamp|light/, "lightbulb", 60, "normal", [[1, "Svítí"]], manual()),
  other: type("Ostatní", "Jiný spotřebič", null, "power-socket-eu", 500, "normal", [], manual()),
};
export function typeOptions(select) {
  for (const group of new Set(Object.values(applianceTypes).map((item) => item.group))) {
    const options = create("optgroup", { label: group });
    for (const [key, item] of Object.entries(applianceTypes)) {
      if (item.group === group) options.append(new Option(item.label, key));
    }
    select.append(options);
  }
}
export function guessType(name) {
  const plain = String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replaceAll("_", " ");
  return Object.keys(applianceTypes).find((key) => applianceTypes[key].match?.test(plain)) ?? "other";
}
export function typeSettings(kind) {
  const type = applianceTypes[kind];
  return { kind, overload: type.overload, sentences: structuredClone(type.rules),
    power_states: type.states.map(([above, label]) => ({ above, label })) };
}

// The charger and the boiler use the same editor with their own verbs and fewer choices.
export class SentenceEditor {
  constructor(box, getEntities, getPhones, device = null) {
    this.device = device;
    this.getPhones = getPhones;
    this.box = box;
    this.getEntities = getEntities;
    this.open = new Set();
  }

  load(model) {
    this.model = model;
    this.open.clear();
    this.thermostatDraft = false;
    this.savedMode = null;
    this.draw();
  }

  // The first mode after loading is the saved one; show it as a rule when a rule can express it.
  adopt(mode) {
    if (this.savedMode !== null) return;
    this.savedMode = mode;
    if (!this.model.sentences.length && (mode === "manual" || mode === "protection")) {
      this.model.sentences.push({ action: mode });
    }
    this.draw();
  }

  select(label, choices, value, change) {
    const element = create("select");
    element.setAttribute("aria-label", label);
    for (const [key, text] of Object.entries(choices)) element.append(new Option(text, key));
    element.value = value;
    element.addEventListener("change", () => change(element.value));
    return element;
  }

  input(label, type, value, change) {
    const element = create("input", { type, value });
    element.setAttribute("aria-label", label);
    if (type === "number") element.step = "any";
    if (type !== "text") element.required = true;
    element.addEventListener("input", () => change(type === "number" ? element.valueAsNumber : element.value.trim()));
    return element;
  }

  line(title, ...children) {
    const row = create("div", { className: "sentence-line" });
    row.append(create("b", { textContent: title }), ...children);
    return row;
  }

  // The rules decide the appliance mode, there is no separate switch for it.
  syncMode() {
    const rules = this.model.sentences;
    const alone = rules.find((rule) => rule.action in aloneActions);
    const switching = rules.some((rule) => rule.action === "on" || rule.action === "off");
    const mode = alone ? alone.action : switching || this.model.rules.length || this.model.schedule?.length ? "rules"
      : this.savedMode === "solar" ? "solar" : "monitor";
    this.box.dispatchEvent(new CustomEvent("rule-mode", { detail: mode, bubbles: true }));
  }

  draw() {
    const rules = this.model.sentences;
    const entities = create("datalist", { id: "sentence-entities" });
    entities.append(...this.getEntities().map((id) => new Option(id)));
    const add = button("+ Přidat pravidlo", () => {
      if (rules.length >= 30) return;
      // Next to "monitor only" and similar, the one thing left to add is a notification.
      rules.push(rules.some((rule) => rule.action in aloneActions)
        ? { action: "notify", text: "Spotřeba je dlouho nízká", match: "all", hold: 720, repeat: 0, until: "conditions",
          when: [newCondition("device"), { kind: "power", op: "lt", value: 100 }] }
        : { action: "on", source: "solar", match: "all", when: [newCondition("surplus")], hold: 0,
          until: "conditions", ...this.device?.start() });
      this.open.add(rules[rules.length - 1]);
      this.syncMode();
      this.draw();
    });

    const hint = create("p", { className: "hint", textContent: rules.length
      ? this.hint ?? "Pravidla se čtou shora, platí první, které sedí."
      : this.model.schedule?.length ? "Spíná se podle časové osy níže."
      : this.savedMode === "solar" ? "Teď se spíná podle přebytků FVE. Přidáním pravidla to nahradíš."
      : "Bez pravidla HEM zařízení nespíná." });
    if (this.device && !rules.length) hint.textContent = this.device.empty;
    // The thermostat values belong to the appliance; the first thermostat rule edits them.
    const thermostat = this.thermostatUsed();
    const host = thermostat ? rules.findIndex((rule) => rule.action === "on") : -1;
    const block = this.overload?.thermostat && host < 0 ? this.thermostatRule(this.overload) : null;
    // "Protection only" already is the overload rule, so it is not listed twice.
    const guarded = rules.some((rule) => rule.action === "protection");
    this.box.replaceChildren(entities, hint, ...rules.map((rule, index) => this.rule(rule, index, index === host)),
      ...(block ? [block] : []), ...(this.overload && !guarded ? [this.overloadRule(this.overload)] : []), add);
  }

  thermostatUsed() {
    return Boolean(this.overload?.thermostat || this.thermostatDraft);
  }

  thermostatName(id) {
    return this.getStates?.()[id]?.attributes.friendly_name ?? id;
  }

  // What a thermostat rule does, in words.
  thermostatText(model, rule) {
    if (!model.thermostat) return "Regulátor (vyber entitu)";
    const name = "Regulátor " + this.thermostatName(model.thermostat);
    if (rule.reg_off) return name + " vypnout";
    const unit = model.thermostat.startsWith("climate.") ? " °C" : " %";
    const value = rule.reg_value ?? (rule.reg_mode ? null : model.thermostat_boost);
    return name + " " + [value != null && "na " + value + unit, rule.reg_mode && "do režimu " + rule.reg_mode].filter(Boolean).join(" a ")
      + " (jinak " + (model.thermostat_normal ?? "?") + unit + ")";
  }

  thermostatModes(model) {
    const attributes = this.getStates?.()[model.thermostat]?.attributes ?? {};
    return (model.thermostat.startsWith("climate.") ? attributes.preset_modes : attributes.available_modes) ?? [];
  }

  modeSelect(label, model, object, key) {
    const modes = [...new Set([...this.thermostatModes(model), ...(object[key] ? [object[key]] : [])])];
    if (!modes.length) return [];
    return [this.line(label, this.select(label, { "": "beze změny", ...Object.fromEntries(modes.map((mode) => [mode, mode])) },
      object[key] ?? "", (value) => {
        if (value) object[key] = value;
        else delete object[key];
      }))];
  }

  // What this one rule asks of the regulator.
  commandFields(model, rule) {
    if (!model.thermostat) return [];
    const what = this.line("Udělá", this.select("Udělá", { set: "nastaví", off: "vypne regulátor" }, rule.reg_off ? "off" : "set", (value) => {
      if (value === "off") {
        rule.reg_off = true;
        rule.source = "any";
      } else {
        delete rule.reg_off;
        rule.source = "solar";
      }
      this.draw();
    }));
    if (rule.reg_off) return [what];
    const input = this.input("Nastav", "number", rule.reg_value ?? (rule.reg_mode ? "" : model.thermostat_boost), (number) => {
      if (Number.isFinite(number)) rule.reg_value = number;
      else delete rule.reg_value;
      this.syncRaised();
    });
    Object.assign(input, { min: 0, max: 100, step: "0.5", required: false, placeholder: "beze změny" });
    return [what, this.line("Nastav", input, model.thermostat.startsWith("climate.") ? "°C" : "% vlhkosti"),
      ...this.modeSelect("Režim", model, rule, "reg_mode")];
  }

  // The ON button and the surplus plan use the value of the first rule that sets one.
  syncRaised() {
    const first = this.model.sentences.find((rule) => rule.action === "on" && !rule.reg_off && rule.reg_value != null);
    if (first && this.overload?.thermostat) this.overload.thermostat_boost = first.reg_value;
  }

  removeThermostat() {
    for (const key of ["thermostat", "thermostat_normal", "thermostat_normal_mode", "thermostat_boost", "thermostat_window", "away_offset"]) delete this.overload[key];
    for (const rule of this.model.sentences) {
      for (const key of ["reg_off", "reg_value", "reg_mode"]) delete rule[key];
      if (rule.action === "on" && rule.source === "any") rule.source = "solar";
    }
    this.thermostatDraft = false;
  }

  // With its own thermostat the plug is left alone and HEM only moves the target value.
  thermostatFields(model) {
    const states = this.getStates?.() ?? {};
    const entities = (label, none, key, domains) => {
      const ids = this.getEntities().filter((id) => domains.includes(id.split(".")[0]));
      if (model[key] && !ids.includes(model[key])) ids.unshift(model[key]);
      const choices = { "": none, ...Object.fromEntries(ids.map((id) => [id, this.thermostatName(id) + " (" + id + ")"])) };
      return this.select(label, choices, model[key] ?? "", () => {});
    };
    const thermostat = entities("Regulátor", "vyber entitu", "thermostat", ["humidifier", "climate"]);
    thermostat.addEventListener("change", () => {
      if (!thermostat.value) {
        for (const key of ["thermostat", "thermostat_normal", "thermostat_boost", "thermostat_window", "away_offset"]) delete model[key];
        this.thermostatDraft = true;
      } else {
        model.thermostat = thermostat.value;
        // Start from what the thermostat aims at now; the surplus value asks for a bit more work.
        const attributes = states[thermostat.value]?.attributes ?? {};
        const climate = thermostat.value.startsWith("climate.");
        const usual = Number(climate ? attributes.temperature : attributes.humidity);
        model.thermostat_normal = Number.isFinite(usual) ? usual : climate ? 21 : 60;
        model.thermostat_boost = model.thermostat_normal
          + (climate ? 2 : attributes.device_class === "humidifier" ? 10 : -10);
      }
      this.draw();
    });
    const lines = [this.line("Regulátor", thermostat)];
    if (!model.thermostat) return lines;
    const unit = model.thermostat.startsWith("climate.") ? "°C" : "% vlhkosti";
    const value = (label, key) => {
      const input = this.input(label, "number", model[key], (number) => { model[key] = number; });
      Object.assign(input, { min: 0, max: 100, step: "0.5" });
      return this.line(label, input, unit);
    };
    const window = entities("Čidlo okna", "žádné", "thermostat_window", ["binary_sensor"]);
    window.addEventListener("change", () => {
      if (window.value) model.thermostat_window = window.value;
      else delete model.thermostat_window;
    });
    const away = [];
    const heats = model.thermostat.startsWith("climate.");
    const step = this.input("Posun hodnoty v PRYČ", "number", model.away_offset ?? "", (number) => {
      if (Number.isFinite(number)) model.away_offset = number;
      else delete model.away_offset;
    });
    Object.assign(step, { min: heats ? -10 : -20, max: heats ? 10 : 20, step: heats ? "0.1" : "1", required: false,
      placeholder: heats ? "jako topení" : "0" });
    away.push(this.line("V PRYČ posun", step, heats ? "°C (0 = neměnit)" : "% (0 = neměnit)"));
    return [...lines, value("Jinak", "thermostat_normal"), ...away, ...this.modeSelect("Režim jinak", model, model, "thermostat_normal_mode"),
      this.line("Okno", window),
      create("p", { className: "hint", textContent: "Zásuvku dál spíná regulátor (termostat, hygrostat…), HEM mu jen nastavuje hodnotu a režim. „Jinak“ platí, když žádné pravidlo neplatí nebo je otevřené okno." })];
  }

  // Left over when no rule uses the thermostat any more.
  thermostatRule(model) {
    const item = create("details", { className: "sentence-rule", open: Boolean(this.thermostatOpen) });
    item.addEventListener("toggle", () => { this.thermostatOpen = item.open; });
    const tools = create("div", { className: "buttons" });
    tools.append(button("Odebrat regulátor", () => { this.removeThermostat(); this.draw(); }));
    item.append(create("summary", { textContent: "Regulátor nemá žádné pravidlo, zůstává na hodnotě „Jinak“." }),
      ...this.thermostatFields(model), tools);
    return item;
  }
  // What happens in an overload reads like one more rule; it always wins over the rules above.
  overloadRule(model) {
    const choices = { first: "vypnout první", normal: "vypnout jako další", never: "nevypínat" };
    const item = create("details", { className: "sentence-rule overload-rule", open: Boolean(this.overloadOpen) });
    const summary = create("summary");
    const describe = () => { summary.textContent = "Při přetížení: " + choices[model.overload ?? "normal"] + "."; };
    describe();
    item.addEventListener("toggle", () => { this.overloadOpen = item.open; });
    const select = this.select("Při přetížení", choices, model.overload ?? "normal", () => {});
    for (const type of ["input", "change"]) {
      select.addEventListener(type, () => { model.overload = select.value; describe(); });
    }
    item.append(summary, this.line("Akce", select));
    return item;
  }

  rule(rule, index, host) {
    const rules = this.model.sentences;
    const item = create("details", { className: "sentence-rule", open: this.open.has(rule) });
    item.dataset.action = rule.action;
    item.classList.toggle("paused", Boolean(rule.paused));
    const verbs = this.device?.verbs;
    const moves = rule.action === "on" && this.thermostatUsed();
    const text = () => {
      const sentence = describeRule(rule, index, verbs);
      if (!moves) return sentence;
      const command = this.thermostatText(this.overload, rule);
      // Replace whatever stands before the conditions with the full regulator wording.
      const source = rule.reg_off ? "" : " v režimu " + sourceLabels[rule.source];
      return sentence.replace(/^(Pravidlo \d+: ).*?(?=, když| vždy)/, "$1" + command + source);
    };
    const summary = create("summary", { textContent: text() });
    item.addEventListener("toggle", () => { if (item.open) this.open.add(rule); else this.open.delete(rule); });
    const describe = () => { summary.textContent = text(); };
    item.addEventListener("input", describe);
    item.addEventListener("change", describe);
    const off = rule.action === "off";
    const others = rules.filter((other) => other !== rule && other.action !== "notify");
    const actions = this.device ? { on: this.device.verbs.on, off: this.device.verbs.off, notify: "Oznam" }
      : others.some((other) => other.action in aloneActions) ? { notify: "Oznam" }
      : { on: "Zapni", off: "Vypni", notify: "Oznam", ...(others.length ? {} : aloneActions) };

    if (this.overload && !(rule.action in aloneActions)) actions.thermostat = "Regulátor";
    const action = this.line("Akce", this.select("Akce", actions, moves ? "thermostat" : rule.action, (value) => {
      if (value === "thermostat") {
        rule.action = "on";
        rule.source ??= "solar";
        rule.when ??= [];
        rule.until ??= "conditions";
        this.thermostatDraft = true;
        this.open.add(rule);
      } else {
        if (value in aloneActions) this.thermostatDraft = false;
        if (value === "on" && moves) this.removeThermostat();
        rule.action = value;
        if (value === "on") rule.source ??= this.device?.sources?.[0] ?? "solar";
        if (value === "notify") { rule.text ??= "Podmínka nastala"; rule.until = "conditions"; delete rule.until_value; }
        if (!(value in aloneActions)) { rule.when ??= []; rule.until ??= "conditions"; }
      }
      this.syncMode();
      this.draw();
    }));
    const remove = button("Smazat", () => { rules.splice(index, 1); this.syncMode(); this.draw(); });
    if (rule.action in aloneActions) {
      const only = create("div", { className: "buttons" });
      only.append(remove);
      const order = [];
      if (rule.action === "protection" && this.overload) {
        const model = this.overload;
        if (model.overload === "never") model.overload = "normal";
        const select = this.select("Při přetížení", { first: "vypnout první", normal: "vypnout jako další" },
          model.overload ?? "normal", (value) => { model.overload = value; });
        order.push(this.line("Při přetížení", select));
      }
      item.append(summary, action, ...order, only);
      return item;
    }
    if (rule.action === "on" && !(moves && rule.reg_off)) action.append("z:", this.select("Zdroj", this.device ? Object.fromEntries((this.device.sources ?? ["solar", "low", "solar_low"]).map((key) => [key, this.device.labels?.[key] ?? sourceLabels[key]]))
      : sourceLabels, rule.source, (value) => { rule.source = value; if (this.device?.labels) this.draw(); }));
    if (rule.action === "notify") {
      const text = this.input("Text oznámení", "text", rule.text ?? "", (value) => { rule.text = value; });
      Object.assign(text, { required: true, maxLength: 250 });
      action.append(text);
    }

    let target = [];
    const thermostat = rule.action === "on" ? this.device?.thermostat?.() : null;
    if (rule.action === "on" && rule.source === "main") {
      const heat = this.input("Teplota vody (prázdné = jak ji má kotel)", "number", rule.target ?? "", (value) => {
        if (Number.isFinite(value)) rule.target = value;
        else delete rule.target;
      });
      Object.assign(heat, { min: 30, max: 60, step: "1", placeholder: "jak má kotel", required: false });
      target = [this.line("Teplota", "ohřát na", heat, "°C")];
    } else if (thermostat) target = [this.thermostatLine(rule, thermostat)];
    if (rule.action === "notify") {
      const { all, preferred } = this.getPhones();
      const line = this.line("Komu", phonePicker(all, rule.to, (value) => {
        rule.to = value;
        this.draw();
      }));
      if (!rule.to && preferred) {
        line.append(create("span", { className: "hint", textContent: "Nic nevybráno = výchozí: " + phoneNames(preferred) }));
      }
      if (!rule.to && !preferred) {
        line.append(create("span", { className: "hint", textContent: all.length
          ? "Vyber, kam oznámit, jinak se nic nepošle."
          : "Home Assistant nemá žádný výstup pro oznámení, nic se nepošle." }));
      }
      target = [line];
    }

    const when = this.line("Když", this.select("Spojení podmínek", { all: "platí všechny", any: "platí kterákoli" },
      rule.match, (value) => { rule.match = value; this.draw(); }));
    rule.when.forEach((condition, position) => when.append(this.condition(rule, condition, position)));

    const adder = create("select");
    adder.setAttribute("aria-label", "Přidat podmínku");
    adder.append(new Option("+ podmínka", ""));
    const rooms = this.getRooms?.() ?? [];
    const offered = Object.entries(sentenceConditions).filter(([kind, spec]) => (!spec.water || this.device?.labels) && (kind !== "room" || rooms.length));
    for (const group of new Set(offered.map(([, spec]) => spec.group))) {
      const options = create("optgroup", { label: group });
      for (const [kind, spec] of offered) {
        if (spec.group === group) options.append(new Option(spec.label, kind));
      }
      adder.append(options);
    }
    adder.addEventListener("change", () => {
      if (adder.value && rule.when.length < 12) rule.when.push(adder.value === "room" ? this.newRoom(rooms) : newCondition(adder.value));
      this.draw();
    });

    const hold = this.duration(rule, "hold", "Jak dlouho musí podmínky platit", 1440);

    const until = this.line(off ? "Drž" : "Dokud", off ? "vypnuté, dokud" : "",
      this.select("Konec", untilLabels, rule.until ?? "conditions", (value) => {
        rule.until = value;
        if (value in untilDefaults) rule.until_value = untilDefaults[value];
        else delete rule.until_value;
        this.draw();
      }));
    if (rule.until in untilDefaults) {
      until.append(this.input("Hodnota konce", rule.until === "time" ? "time" : "number", rule.until_value,
        (value) => { rule.until_value = value; }));
    }

    const earlier = button("↑", () => { [rules[index - 1], rules[index]] = [rules[index], rules[index - 1]]; this.draw(); });
    earlier.disabled = index === 0;
    earlier.setAttribute("aria-label", "Posunout pravidlo výš");
    const tools = create("div", { className: "buttons" });
    tools.append(earlier,
      button(rule.paused ? "Obnovit pravidlo" : "Pozastavit", () => { rule.paused = !rule.paused; delete rule.held; this.draw(); }),
      remove);

    // The entity, the usual value and the window belong to the appliance and show in the first rule.
    const shared = moves && host ? this.thermostatFields(this.overload) : [];
    const own = !moves ? [] : host ? [shared[0], ...this.commandFields(this.overload, rule), ...shared.slice(1)]
      : this.commandFields(this.overload, rule);
    item.append(summary, action, ...own, ...target, when, this.line("", adder), this.line("Trvá", "alespoň", ...hold),
      ...(rule.action === "notify" ? [this.line("Opakuj", "po", ...this.duration(rule, "repeat", "Opakovat oznámení po", 10080), "(0 = jen jednou)")] : []),
      ...(rule.action === "notify" ? [] : [until]), tools);
    return item;
  }

  // Empty choices leave the thermostat as it is.
  thermostatLine(rule, attributes) {
    const choose = (key, label, offered) => {
      const values = [...new Set([...offered, ...(rule[key] ? [rule[key]] : [])])];
      return this.select(label, { "": label + " beze změny",
        ...Object.fromEntries(values.map((value) => [value, label + ": " + value])) }, rule[key] ?? "", (value) => {
        if (value) rule[key] = value;
        else delete rule[key];
      });
    };
    const parts = [choose("mode", "Režim", (attributes.hvac_modes ?? []).filter((mode) => mode !== "off"))];
    if (attributes.preset_modes?.length) parts.push(choose("preset", "Preset", attributes.preset_modes));
    if (attributes.temperature != null) {
      const heat = this.input("Teplota termostatu (prázdné = beze změny)", "number", rule.target ?? "", (value) => {
        if (Number.isFinite(value)) rule.target = value;
        else delete rule.target;
      });
      Object.assign(heat, { min: attributes.min_temp ?? 5, max: attributes.max_temp ?? 95, step: "0.1", placeholder: "beze změny", required: false });
      parts.push("teplota", heat, "°C");
    }
    return this.line("Termostat", ...parts);
  }

  // Minutes are stored; long waits are easier to enter in hours.
  duration(rule, key, label, max) {
    const minutes = rule[key] ?? 0;
    let factor = minutes && minutes % 60 === 0 ? 60 : 1;
    const amount = this.input(label, "number", minutes / factor, (value) => {
      rule[key] = Number.isFinite(value) ? Math.round(value * factor) : 0;
    });
    Object.assign(amount, { min: 0, max: max / factor });
    const unit = this.select(label + ", jednotka", { 1: "min", 60: "hodin" }, String(factor), (value) => {
      factor = Number(value);
      amount.max = max / factor;
      rule[key] = Math.round((amount.valueAsNumber || 0) * factor);
    });
    return [amount, unit];
  }

  // The first room that can say something, humidity before the rest.
  newRoom(rooms) {
    for (const what of Object.keys(roomFacts)) {
      const room = rooms.find((item) => item[what] != null);
      if (room) return roomCondition(room.id, what);
    }
    return roomCondition(rooms[0].id, "humidity");
  }

  roomFields(rule, condition, position) {
    const rooms = this.getRooms?.() ?? [], room = rooms.find((item) => item.id === condition.room);
    const names = { ...(room ? {} : { [condition.room]: roomNames.get(condition.room) ?? "smazaná TH zóna" }), ...Object.fromEntries(rooms.map((item) => [item.id, item.name])) };
    const change = (id, what) => {
      rule.when[position] = what === condition.what ? { ...condition, room: id } : roomCondition(id, what);
      this.draw();
    };
    const facts = Object.fromEntries(Object.entries(roomFacts).filter(([key]) => condition.room !== "*" || key === "window").map(([key, [text]]) => [key, text]));
    const [, unit] = roomFacts[condition.what], now = room?.[condition.what];
    const said = now == null ? "teď nic neměří" : "teď " + (condition.what === "window" ? windowStates[now] : Math.round(now * 10) / 10 + " " + unit);
    return [this.select("TH zóna", names, condition.room, (id) => change(id, id === "*" ? "window" : condition.what)),
      this.select("Co", facts, condition.what, (what) => change(condition.room, what)),
      ...(condition.what === "window" ? [this.select("Okno", windowStates, condition.value, (value) => { condition.value = value; })]
        : [this.select("Porovnání", operatorLabels, condition.op, (value) => { condition.op = value; }),
          this.input("Hodnota", "number", condition.value, (value) => { condition.value = value; }), unit]),
      create("small", { className: "hint", textContent: "(" + said + ")" })];
  }

  condition(rule, condition, position) {
    const spec = sentenceConditions[condition.kind];
    const chip = create("span", { className: "sentence-chip" });
    const join = position ? (rule.match === "any" ? "nebo " : "a ") : "";
    chip.append(join + spec.label);
    const change = (key) => (value) => { condition[key] = value; };
    if (condition.kind === "time") {
      chip.append(this.input("Od", "time", condition.from, change("from")), "a",
        this.input("Do", "time", condition.to, change("to")));
    } else if (condition.kind === "sun") {
      const moment = (label, key) => {
        const offset = this.input(label + ", posun v minutách (minus = před)", "number", condition[key + "_offset"] ?? 0,
          (value) => { condition[key + "_offset"] = Number.isFinite(value) ? Math.round(value) : 0; });
        Object.assign(offset, { min: -720, max: 720, step: "1", title: "Minus = před, plus = po" });
        return [this.select(label, sunEvents, condition[key], change(key)), offset, "min"];
      };
      // Its own element: two neighbouring texts would otherwise run together as "mina".
      chip.append(...moment("Od", "from"), create("span", { textContent: "a" }), ...moment("Do", "to"));
    } else if (condition.kind === "weekdays") {
      for (const [day, [short]] of Object.entries(weekdays)) {
        chip.append(switchRow(short, condition.days.includes(day), (on) => {
          const days = Object.keys(weekdays).filter((key) => key === day ? on : condition.days.includes(key));
          // A condition without a day would never hold, so the last one stays on.
          if (!days.length) {
            this.draw();
            return;
          }
          condition.days = days;
          chip.dispatchEvent(new Event("change", { bubbles: true }));
        }, "day-row"));
      }
    } else if (condition.kind === "room") {
      chip.append(...this.roomFields(rule, condition, position));
    } else if (condition.kind === "entity") {
      const entity = this.input("Entita", "text", condition.entity, change("entity"));
      entity.setAttribute("list", "sentence-entities");
      entity.required = true;
      chip.append(entity, this.select("Porovnání", operatorLabels, condition.op, change("op")),
        this.input("Hodnota", "text", condition.value, change("value")));
    } else if (spec.states) {
      chip.append(this.select(spec.label, spec.states, condition.value, change("value")));
    } else {
      chip.append(this.select("Porovnání " + spec.label, operatorLabels, condition.op, change("op")),
        this.input(spec.label, "number", condition.value, change("value")), spec.unit);
    }
    const remove = button("×", () => { rule.when.splice(position, 1); this.draw(); });
    remove.setAttribute("aria-label", "Odebrat podmínku " + spec.label);
    chip.append(remove);
    return chip;
  }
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
    this.sentenceBox = form.querySelector(".appliance-sentences");
    this.sentenceEditor = new SentenceEditor(this.sentenceBox, () => this.entityIds,
      () => this.getPhones?.() ?? { all: [], preferred: "" });
    for (const type of ["input", "change"]) form.addEventListener(type, () => this.showAxis());
    form.querySelector(".add-appliance-rule").addEventListener("click", () => {
      if (this.model.rules.length >= 30) return;
      this.model.rules.push({ name: "Nové pravidlo", enabled: true, match: "all", running: "keep",
        triggers: [defaults("time")], conditions: [], action: defaults(this.isLinkedBoiler() ? "preset" : "on") });
      this.drawRules(this.model.rules.length - 1);
    });
  }

  load(saved) {
    this.model = structuredClone({ mode: "monitor", solar_only: true, max_on_s: 0, rules: [], blocks: [], sentences: [], power_states: [], schedule: [], ...saved });
    this.entityIds = Object.keys(this.getStates()).sort();
    this.settings.replaceChildren();
    const identity = this.group(this.settings, "Zařízení a měření");
    control(identity, "Odhadovaný příkon bez měřiče (W, 0 nepočítat)", this.model, "estimate_w",
      { type: "number", max: 20000, initial: 0 }).parentElement.title =
      "Spotřebič jen se spínačem: HEM počítá spotřebu po dobu sepnutí a vytvoří entitu kWh pro panel Energie.";
    for (const [label, key, options] of [
      ["Vlastní název", "name"], ["Místnost", "room"], ["Ikona MDI", "icon"],
      ["Energie · entita (dnešní i celková)", "energy", { maxLength: 255, entities: this.entityIds.filter((id) =>
        ["Wh", "kWh", "MWh"].includes(this.getStates()[id].attributes.unit_of_measurement)) }],
      ["Fáze programu · entita", "program", { entities: this.entityIds, maxLength: 255 }],
      ["Popisky fází (např. 10=Doprala, 2=Pere)", "program_labels", { maxLength: 500 }],
    ]) {
      const field = control(identity, label, this.model, key, options);
      if (key === "icon") iconPicker(field);
      if (key === "name" || key === "room") textPicker(field, () => this.haChoices?.()[key] ?? []);
    }
    this.hoursFields(identity);
    this.cycleFields(identity);
    control(identity, "Servis po (h, 0 bez oznámení)", this.model, "service_hours",
      { type: "number", max: 1000000, initial: 0 });
    this.phaseList = create("div", { className: "appliance-phase-list" });
    const phases = create("div", { className: "appliance-phases" });
    phases.append(create("h4", { textContent: "Text stavu podle příkonu" }),
      create("p", { className: "hint", textContent: "Zobrazí se stav s nejvyšší mezí, kterou naměřený příkon dosáhl. Potřebuje senzor příkonu." }),
      this.phaseList, button("+ Přidat stav", () => {
        if (this.model.power_states.length >= 10) return;
        this.model.power_states.push({ above: 10, label: "" });
        this.drawPhases();
      }));
    // The texts by power draw share one fold with the lighting of the icon.
    this.form.querySelector(".phase-slot").replaceChildren(colorPicker(this.model), this.alertFields(), phases);
    this.drawPhases();
    // A program entity names the phases itself; without one they come from the measured power.
    const rows = [...identity.children];
    const labels = rows.find((row) => row.textContent.startsWith("Popisky fází"));
    const program = rows.find((row) => row.textContent.startsWith("Fáze programu"));
    const choose = () => {
      labels.hidden = !this.model.program;
      phases.hidden = Boolean(this.model.program);
    };
    program.addEventListener("input", choose);
    program.addEventListener("change", choose);
    choose();
    // Only name, room and icon stay in sight; the rarely used rest is folded away.
    const more = create("details", { className: "fold appliance-more" });
    const rest = create("div", { className: identity.className });
    rest.append(...[...identity.children].slice(4));
    more.append(create("summary", { textContent: "Další nastavení" }), rest);
    identity.parentElement.append(more);
    // Appliances that can be switched get a time axis of their own.
    // Right under the rules, in sight: not among the settings that are folded away.
    this.axisBox ??= create("section", { className: "appliance-axis" });
    const axis = create("div");
    this.axisBox.replaceChildren(create("h4", { textContent: "Časová osa ON/OFF" }), axis);
    this.sentenceBox.after(this.axisBox);
    switchAxis(axis, this.model.schedule, () => this.getStates(), () => this.sentenceEditor.syncMode());
    this.showAxis();
    const limits = this.group(this.settings, "Blokace a limity");
    this.limits = limits.parentElement;
    this.limits.hidden = true; // Saved limits and blocks keep applying; the panel no longer edits them.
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
    this.sentenceEditor.overload = this.model;
    this.sentenceEditor.getStates = this.getStates;
    this.sentenceEditor.getRooms = () => this.getRooms?.() ?? [];
    this.sentenceEditor.load(this.model);
    this.typeBox ??= create("div", { className: "form-grid appliance-type" });
    this.typeBox.replaceChildren();
    this.typeBox.hidden = Boolean(this.isLinkedBoiler());
    this.typeFields(this.typeBox);
    // The type comes first: it says what the rest of the form is about.
    (this.form.querySelector(".appliance-quick") ?? this.sentenceBox).before(this.typeBox);
  }

  applyType(kind) {
    if (!applianceTypes[kind]) return;
    Object.assign(this.model, typeSettings(kind));
    this.model.icon = applianceTypes[kind].icon;
    this.load(this.model);
    this.sentenceEditor.savedMode = "monitor";
    this.sentenceEditor.syncMode();
    this.form.dispatchEvent(new CustomEvent("appliance-type", { detail: applianceTypes[kind].watts }));
  }

  typeFields(parent) {
    const picker = { value: this.model.kind ?? "" };
    const select = control(parent, "Typ spotřebiče", picker, "value", { choices: { "": "Vyber typ" } });
    typeOptions(select);
    select.value = picker.value;
    select.addEventListener("change", () => this.applyType(picker.value));
  }

  group(parent, title) {
    const group = create("section", { className: "appliance-edit-group" });
    group.dataset.tab = title;
    const fields = create("div", { className: "form-grid" });
    group.append(fields);
    parent.append(group);
    return fields;
  }

  // Washes and other runs; counted, and published as an entity, only where turned on.
  cycleFields(parent) {
    parent.append(switchRow("Počítat cykly (praní, mytí…)", Boolean(this.model.cycles), (on) => {
      this.model.cycles = on;
      show();
    }, "form-row hem-switch-row"));
    const limit = control(parent, "Cyklus běží od (W)", this.model, "cycle_w", { type: "number", max: 100000, initial: 10 });
    const pause = control(parent, "Cyklus končí po klidu (min)", this.model, "cycle_pause_min",
      { type: "number", max: 240, initial: 5 });
    const count = this.counterField(parent, "Napočítáno cyklů", "cycles_offset", () => this.getCycles?.() ?? 0, 1, 1);
    const show = () => {
      limit.parentElement.hidden = pause.parentElement.hidden = count.hidden = !this.model.cycles;
    };
    show();
  }

  // HEM counts the operating hours itself; an already assigned sensor stays editable.
  hoursFields(parent) {
    if (this.model.hours) control(parent, "Motohodiny · entita", this.model, "hours", { entities: this.entityIds, maxLength: 255 });
    const source = control(parent, "Motohodiny počítat", this.model, "hours_source",
      { choices: { off: "nepočítat", on: "když je sepnutý", power: "když odběr přesáhne" },
        initial: this.model.service_hours ? "on" : "off" });
    const limit = control(parent, "Odběr nad (W)", this.model, "hours_w", { type: "number", max: 100000, initial: 10 });
    const total = this.counterField(parent, "Motohodiny (h)", "hours_offset", () => this.getRuntime?.() ?? 0, 3600, 0.1);
    const show = () => {
      limit.parentElement.hidden = source.value !== "power";
      total.hidden = source.value === "off";
    };
    source.addEventListener("input", show);
    show();
  }

  // A counted total can be corrected by hand; HEM keeps the difference from what it has measured.
  counterField(parent, label, key, total, unit, step) {
    const counted = Math.max(0, total() - (this.model[key] ?? 0)) / unit;
    const shown = { value: Number(counted.toFixed(step < 1 ? 1 : 0)) };
    const field = control(parent, label, shown, "value", { type: "number", max: 1000000 });
    field.step = step;
    // Only a finished entry counts, not every typed digit.
    field.addEventListener("change", () => {
      if (field.validity.valid) this.model[key] = Math.round(total() - field.valueAsNumber * unit);
    });
    return field.parentElement;
  }

  // A warning the appliance reports itself, such as a full water tank.
  alertFields() {
    const box = create("div", { className: "appliance-alert" });
    const fields = create("div", { className: "form-grid" });
    box.append(create("h4", { textContent: "Varování" }),
      create("p", { className: "hint", textContent: "Když entita přejde do zadaného stavu, na ikoně se ukáže výstraha a tvoje věta." }),
      fields);
    control(fields, "Entita varování", this.model, "alert_entity", { entities: this.entityIds, maxLength: 255 });
    control(fields, "Když má stav", this.model, "alert_state", { initial: "on", maxLength: 40 });
    control(fields, "Věta (např. Plná nádobka)", this.model, "alert_text", { maxLength: 60 });
    return box;
  }

  drawPhases() {
    this.phaseList.replaceChildren(...this.model.power_states.map((phase, index) => {
      const fields = create("div", { className: "form-grid appliance-test" });
      control(fields, "Od příkonu (W)", phase, "above", { type: "number", max: 100000 });
      control(fields, "Zobraz stav (např. Pere)", phase, "label", { required: true, maxLength: 40 });
      fields.append(button("Odebrat stav", () => { this.model.power_states.splice(index, 1); this.drawPhases(); }));
      return fields;
    }));
  }

  updateMode(mode) {
    this.model.mode = mode;
    this.sentenceEditor.adopt(mode);
    this.showOldRules();
    this.sentenceBox.hidden = Boolean(this.isLinkedBoiler());
    this.showAxis();
  }

  showAxis() {
    if (this.axisBox) this.axisBox.hidden = !/^(switch|light|fan|input_boolean|humidifier|climate)\./.test(this.getEntity?.() ?? "") || this.isLinkedBoiler();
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
      fields.append(switchRow("Pravidlo zapnuto", rule.enabled !== false, (on) => { rule.enabled = on; }, "form-row hem-switch-row"));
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
    this.showOldRules();
    this.ruleList.replaceChildren(...(panels.length ? [tabs, ...panels] : []));
    if (panels.length) tabStrip(tabs, panels, currentTab);
  }

  // Rules with triggers stay editable where they already exist; the HEM boiler needs them for presets.
  showOldRules() {
    const linked = Boolean(this.isLinkedBoiler());
    this.rules.hidden = !linked && !this.model.rules.length;
    this.rules.querySelector(".add-appliance-rule").hidden = !linked;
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
