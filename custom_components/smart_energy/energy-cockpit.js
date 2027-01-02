import { ART, artStyles, showArt } from "./appliance-art.js?v=7.7.0";
import { applianceTypes, describeRule, guessType } from "./appliance-editor.js?v=7.7.0";
import { heatingFacts, heatingScene, heatsTank, sceneStyles, SOURCE_NAMES, takesPower, gasMeter, heatingNews, newsBox, newsStyles, readWeather, runNews, weatherFacts, weatherScene, weatherStyles, roomFacts, homeFacts } from "./heating.js?v=7.7.0";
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

// An old tablet cannot keep pictures moving, so it shows them still. The choice is kept on the device itself.
export const calm = (() => {
  let chosen = null;
  try { chosen = localStorage.getItem("hem-lite"); } catch { /* storage is not allowed */ }
  return chosen ? chosen === "1" : Number(/Android (\d+)/.exec(navigator.userAgent)?.[1] ?? 99) < 10;
})();
// How the cards look on this device: a skin, and a little weather behind what they show. Both are chosen in the
// settings of the system and kept on the device, so an old tablet can stay plain.
export const SKINS = { classic:"Původní", neon:"Neon modrý", violet:"Neon fialový", emerald:"Neon smaragdový", glass:"Sklo" };
export const SKIES = { off:"Vypnuté", auto:"Podle počasí venku", snow:"Vločky", rain:"Déšť", sun:"Slunce" };
const chosenOf = (key, choices) => {
  try {
    const value = localStorage.getItem(key);
    if (Object.hasOwn(choices, value)) return value;
  } catch { /* storage is not allowed */ }
  return Object.keys(choices)[0];
};
export const skin = chosenOf("hem-skin", SKINS);
export const sky = chosenOf("hem-sky", SKIES);
const [edge, second] = { neon:["#22d3ee", "#a855f7"], violet:["#b77bff", "#ff3ea5"], emerald:["#2df59b", "#22c3ee"],
  glass:["#d6ecff", "#9db9d8"], classic:["", ""] }[skin];
const glows = skin !== "glass";

// Raised glass on a dark ground with a lit edge.
const skinStyles = skin === "classic" ? "" : `<style>
  .card, .overview-zones, dialog, .detail-dialog { color:#eaf5ff;
    background:linear-gradient(135deg,#ffffff26,#ffffff0a 22%,#ffffff00 40%),
      radial-gradient(120% 80% at 0% 0%,${edge}30,${edge}00 62%), radial-gradient(120% 80% at 100% 100%,${second}30,${second}00 62%),
      ${glows ? "#05070f" : "#0d1522"} !important;
    border:1px solid ${edge}${glows ? "b3" : "55"} !important;
    box-shadow:0 0 ${glows ? `14px ${edge}55` : "1px #ffffff30"}, inset 0 1px 0 #ffffff66, inset 0 -3px 8px #000c,
      inset 0 0 24px ${edge}${glows ? "1f" : "10"}, 0 14px 28px #000b !important; }
  .overview-zones .zone-cards, .card > ul.panel, .garage, .diagram, .tank-view, .stats > div, .usage li, .day-tile, .news, .rules-panel,
  .detail-dialog dl > div, .card-button:not([aria-pressed="true"]),
  /* The boxes inside the windows: of the heating, of the rules and of the figures. */
  .heat-box, .heat-part, .heat-readings button, .zone-detail, .heat-preview, .heat-sky, .heat-plans-box, .heat-room-heat,
  .heat-house-windows, .device-controls, .detail-rules, .detail-rules li, .rules-panel li, .mode-panel, .usage .system div,
  .detail-dialog details.fold, .detail-dialog details.settings-group, .mode-button:not([aria-pressed="true"]),
  dialog button:not([aria-pressed="true"]):not([role="switch"]):not(.plan-round):not(.combo-list button) {
    background:linear-gradient(150deg,#ffffff24,#ffffff0a 30%,#ffffff00 58%),${edge}12 !important;
    border-color:${second}${glows ? "80" : "4d"} !important;
    box-shadow:inset 0 1px 0 #ffffff40, inset 0 -3px 0 #00000066, 0 0 ${glows ? "9px" : "0"} ${second}38, 0 5px 11px #000a !important; }
  /* The tiles of the zones are raised like the boxes of the other cards; the coloured edge below stays theirs. */
  .zone-tile:not([data-open]) { background:linear-gradient(150deg,#ffffff24,#ffffff0a 30%,#ffffff00 58%),#0d1522 !important;
    box-shadow:inset 0 1px 0 #ffffff40, inset 0 -3px 0 #00000066, 0 5px 11px #000a !important; }
  /* An opened box takes the colour of the edge of its card, so one sees where it begins and ends. */
  details.fold[open], details.settings-group[open], .device-entities[open], .optional-entities[open], details.heat-box[open],
  details.heat-part[open], details.heat-house[open], details.heat-inner[open], details.zone-rule[open], details.zone-part[open],
  .fixed-rules details[open] { border-color:${edge}${glows ? "b3" : "55"} !important; }
  /* The heading that stays at the top of a window is of the colour of the window. */
  .detail-dialog .panel-heading { background:#152032 !important; box-shadow:0 1px 0 ${second}4d; }
  .card-button[aria-pressed="true"] { border-color:${edge} !important;
    box-shadow:inset 0 1px 0 #ffffff59, 0 0 14px ${edge}99 !important; }
  /* The symbols of the diagram stand free on its ground, without a box of their own. */
  .diagram .node { background:none !important; border-color:transparent !important; box-shadow:none !important;
    text-shadow:0 1px 3px #000, 0 0 6px #000; }
  h2, .overview-zones h3 { text-shadow:${glows ? `0 0 9px ${edge}b3` : "0 1px 2px #000d"}; }
</style>`;

// The whole page of the HEM panel goes dark with a skin, whatever the theme of Home Assistant is.
export const pageStyles = skin === "classic" ? "" : `<style>
  :host { color-scheme:dark; --primary-background-color:#02040a; --card-background-color:#0a101d; --primary-text-color:#eaf5ff;
    --secondary-text-color:#a9bdd4; --divider-color:#ffffff24; --app-header-background-color:#070b15;
    --app-header-text-color:#eaf5ff; --energy-surface:#0a101d; --energy-line:#ffffff24;
    color:#eaf5ff; background:radial-gradient(ellipse at 50% 0%,${edge}17,${edge}00 60%),#02040a !important; }
</style>`;

export const deviceStyles = skinStyles + (calm ? `<style>*, *::before, *::after { animation:none !important; transition:none !important;
  filter:none !important; backdrop-filter:none !important; }
  .news-text { transition:opacity .6s ease !important; } .sky .drop { opacity:1 !important; }</style>` : "");

// The weather behind the cards. Only a transform moves, which is light work; in calm mode it is a still picture
// unless the device is told to move the weather and the flow of energy anyway.
export const skyMoves = (() => {
  try { return localStorage.getItem("hem-sky-move") === "1"; } catch { return false; }
})();
export const skyStyles = sky === "off" ? "" : `<style>
  .card { position:relative; isolation:isolate; overflow:hidden; }
  .card::after { content:""; position:absolute; z-index:-1; pointer-events:none; bottom:0; left:var(--hem-sky-side,0);
    right:var(--hem-sky-side,0); top:var(--hem-sky-top,0); background-image:var(--hem-sky-image,none);
    background-position:right top; background-repeat:var(--hem-sky-repeat,repeat); animation:${calm && !skyMoves ? "none" : "var(--hem-sky-run,none)"}${calm && skyMoves ? " !important" : ""}; }
  @keyframes hem-fall { to { transform:translateY(320px); } }
  @keyframes hem-glow { from { opacity:.65; } to { opacity:1; } }
  @keyframes hem-drift { from { transform:translateX(-18px); } to { transform:translateX(18px); } }
  @media (prefers-reduced-motion: reduce) { .card::after { content:none; } }
</style>`;

// The card of the zones, the same on the overview and on a dashboard: a frame and the panel of the tiles within.
export const zonesFrame = `.overview-zones { box-sizing:border-box; padding:12px 14px; border:1px solid #395c58; border-radius:16px; border-top-right-radius:0; color:#eaf5ff;
  background:radial-gradient(ellipse at 42% 0%,#223d3c,#172c31 48%,#13242b); box-shadow:inset 0 1px 0 #b5d7ff32, 0 8px 18px #07131d60; }
  .overview-zones h3 { margin:0; font-size:15px; }
  .overview-zones .zone-cards { align-content:start; padding:9px; border:1px solid #456581; border-radius:14px; }
  /* A tile taller than its content keeps the name up, the advice down and the figures in between. */
  .overview-zones button.zone-tile { grid-template-rows:24px minmax(36px,1fr) 20px; }
  .overview-zones button.zone-tile > span:nth-child(2) { align-self:center; }`;

// The card of the zones on the overview is not a .card of its own, so the weather is given to it by name.
export const zonesSky = skyStyles.replaceAll(".card", ".overview-zones");

const picture = (width, height, body) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'>${body}</svg>`)}")`;
// Places spread evenly yet without a visible order, kept clear of the edges so the tile repeats without a seam.
const spread = (count, width, height, from = 1) => Array.from({ length:count }, (_, index) => [
  Math.round(10 + ((index + from) * .7548776662 % 1) * (width - 20)), Math.round(14 + ((index + from) * .5698402909 % 1) * (height - 28))]);
const flakes = spread(9, 320, 320).map(([x, y], index) =>
  `<path transform='translate(${x} ${y}) scale(${[1, .65, .9, .5][index % 4]}) rotate(${index * 23})' d='M0-5V5M-4.3-2.5 4.3 2.5M-4.3 2.5 4.3-2.5'/>`);
const dots = (places, sizes) => places.map(([x, y], index) => `<circle cx='${x}' cy='${y}' r='${sizes[index % sizes.length]}'/>`).join("");
const SKY_LOOKS = {
  snow: { top:"-320px", run:"hem-fall 34s linear infinite", image:picture(320, 320,
    `<g stroke='#fff' stroke-width='1' stroke-linecap='round' opacity='.38'>${flakes.join("")}</g>` +
    `<g fill='#fff' opacity='.28'>${dots(spread(10, 320, 320, 40), [1.4, 1, 1.2])}</g>`) },
  rain: { top:"-320px", run:"hem-fall 3.2s linear infinite", image:picture(320, 320,
    `<g stroke='#7fd0ff' stroke-width='1' stroke-linecap='round' opacity='.24'>${spread(18, 320, 320, 7).map(([x, y]) => `<path d='M${x} ${y - 5}l-2 10'/>`).join("")}</g>`) },
  sun: { top:"0", repeat:"no-repeat", run:"hem-glow 9s ease-in-out infinite alternate", image:picture(240, 180,
    "<radialGradient id='g' cx='.5' cy='.5' r='.5'><stop stop-color='#ffe27a' stop-opacity='.45'/><stop offset='.35' stop-color='#ffb52e' stop-opacity='.18'/><stop offset='1' stop-color='#ffb52e' stop-opacity='0'/></radialGradient>" +
    "<circle cx='205' cy='30' r='140' fill='url(#g)'/><g stroke='#ffd35c' stroke-width='2.5' stroke-linecap='round' opacity='.18'>" +
    "<path d='M168 46 120 66M178 64 144 108M196 72 186 128M160 26 108 26M214 70 232 108'/></g>") },
  stars: { top:"0", run:"hem-glow 6s ease-in-out infinite alternate", image:picture(320, 320,
    `<g fill='#fff' opacity='.5'>${dots(spread(14, 320, 320, 3), [1.2, .7, .9])}</g>`) },
  clouds: { top:"0", side:"-20px", run:"hem-drift 24s ease-in-out infinite alternate", image:picture(320, 220,
    "<g fill='#bcd6ee' opacity='.06'><ellipse cx='74' cy='46' rx='62' ry='20'/><ellipse cx='104' cy='34' rx='36' ry='24'/>" +
    "<ellipse cx='238' cy='140' rx='68' ry='20'/><ellipse cx='216' cy='128' rx='34' ry='24'/></g>") },
};
const SKY_OF = { snowy:"snow", "snowy-rainy":"snow", hail:"snow", rainy:"rain", pouring:"rain", lightning:"rain",
  "lightning-rainy":"rain", sunny:"sun", partlycloudy:"sun", "clear-night":"stars", cloudy:"clouds", fog:"clouds",
  windy:"clouds", "windy-variant":"clouds", exceptional:"clouds" };

let shownSky = "";
// The picture reaches every card as CSS variables of the document.
export function showSky(states) {
  if (!skyStyles) return;
  let kind = sky;
  if (kind === "auto") {
    const facts = weatherFacts(states ?? {});
    if (!facts) return;
    kind = SKY_OF[facts.kind];
    if (kind === "sun" && facts.night) kind = facts.kind === "sunny" ? "stars" : "clouds";
  }
  if (kind === shownSky) return;
  shownSky = kind;
  const look = SKY_LOOKS[kind] ?? {};
  for (const name of ["image", "top", "side", "repeat", "run"]) {
    if (look[name]) document.documentElement.style.setProperty("--hem-sky-" + name, look[name]);
    else document.documentElement.style.removeProperty("--hem-sky-" + name);
  }
}

let touched = -Infinity;
for (const type of ["pointerdown", "keydown"]) {
  window.addEventListener(type, () => { touched = performance.now(); }, { capture:true, passive:true });
}

// A busy Home Assistant changes states many times a second, and drawing each of them would leave an old tablet no
// time to answer a touch. Changes are drawn at most once a second; right after a touch sooner, so that what was
// pressed answers, but still with a gap between two drawings. Where drawing takes long, the gaps grow.
export function paceDraw(owner, draw) {
  const run = () => {
    clearTimeout(owner.paceTimer);
    owner.paceTimer = null;
    const from = performance.now();
    draw();
    const took = performance.now() - from;
    owner.paceDrawn = from;
    owner.paceRest = Math.min(5000, Math.max(calm ? 2000 : 1000, took * 20));
    owner.paceSoon = Math.min(2000, Math.max(calm ? 500 : 200, took * 5));
  };
  const now = performance.now();
  const due = owner.paceDrawn === undefined ? now : owner.paceDrawn + (now - touched < 5000 ? owner.paceSoon : owner.paceRest);
  if (due <= now) run();
  else if (!owner.paceTimer || due < owner.paceDue) {
    clearTimeout(owner.paceTimer);
    owner.paceDue = due;
    owner.paceTimer = setTimeout(run, due - now);
  }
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
  .hem-switch-row[hidden] { display:none; }
  .hem-switch-row > span { overflow-wrap:anywhere; }
  @media (prefers-reduced-motion: reduce) { button.hem-switch::before { transition:none; } }
`;

export function setSwitchState(button, enabled) {
  button.setAttribute("aria-checked", String(enabled === true));
  button.querySelector(".hem-switch-state").textContent = enabled === true ? "ON" : "OFF";
}

export const switchFace = '<span class="hem-switch-state" aria-hidden="true">OFF</span>';

// HEM's own house in the sidebar. Home Assistant draws menu icons in one colour, so the icon
// set gives the plain shape and the full brand picture is laid over it in the sidebar.
const HEM_MARK = "M12 1.6L23 10.5H20.3V22.3H3.7V10.5H1Z M12 5.7L6.4 10.4V19.7H17.6V10.4Z "
  + "M13.2 8.4L8.2 14.3H11.4L10.5 18.8L15.9 12.3H12.9Z";
window.customIcons = window.customIcons ?? {};
window.customIcons.hem = { getIcon: async () => ({ path:HEM_MARK, viewBox:"0 0 24 24" }) };

const HEM_PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
  + '<linearGradient id="a" x2="0" y2="1"><stop stop-color="#266453"/><stop offset="1" stop-color="#13252e"/></linearGradient>'
  + '<rect x="8" y="8" width="496" height="496" rx="112" fill="url(#a)" stroke="#6fae92" stroke-width="12"/>'
  + '<path fill="#d9f5e6" d="M256 105L404 225H368V384H145V225H108Z"/>'
  + '<path fill="#102e33" d="M256 160L332 224V348H181V224Z"/>'
  + '<path fill="#adf29a" d="M272 197L205 276H248L236 336L308 249H268Z"/></svg>';

// Should a new Home Assistant build its sidebar differently, the one-colour icon simply stays.
function paintSidebar(tries = 0) {
  const sidebar = document.querySelector("home-assistant")?.shadowRoot?.querySelector("home-assistant-main")
    ?.shadowRoot?.querySelector("ha-sidebar")?.shadowRoot;
  if (!sidebar) {
    if (tries < 60) setTimeout(() => paintSidebar(tries + 1), 500);
    return;
  }
  const paint = () => {
    const icon = sidebar.querySelector("#sidebar-panel-smart-energy > ha-icon");
    if (!icon || icon.parentElement.querySelector(".hem-logo")) return;
    const picture = document.createElement("img");
    picture.className = "hem-logo";
    picture.slot = "start";
    picture.alt = "";
    picture.src = "data:image/svg+xml," + encodeURIComponent(HEM_PICTURE);
    // Two pixels wider than an icon on each side, so the house inside stays readable.
    picture.style.cssText = "width:28px;height:28px;margin:-2px;flex:none";
    icon.style.display = "none";
    icon.after(picture);
  };
  paint();
  new MutationObserver(paint).observe(sidebar, { childList:true, subtree:true });
}
paintSidebar();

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
  .card [data-history] { cursor:pointer; } .card [data-history] dt { text-decoration:underline dotted; text-underline-offset:3px; }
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

const wire = (id, path) => `<g data-wire="${id}">
  <path class="track" d="${path}"/><path class="pulse" d="${path}"/></g>`;

// What a battery holds of its whole capacity.
const kwhText = (value) => value.toLocaleString("cs-CZ", { maximumFractionDigits:1 });
const stored = (soc, capacity) => Number.isFinite(soc) && capacity > 0
  ? "≈ " + kwhText(soc / 100 * capacity) + " z " + kwhText(capacity) + " kWh" : "";

// When the home battery will be full or empty, from HEM's ten minute average. Only the way
// it goes just now, and to ten minutes: more would change the line all the time.
function batteryEta(data, now = Date.now()) {
  const watts = data.battery_power_w;
  const [minutes, reached, far] = watts > 50 ? [data.battery_eta_min, "plná", "plná za víc než den"]
    : watts < -100 ? [data.battery_empty_min, "dojde", "vydrží přes den"] : [null];
  if (!(minutes > 0)) return "";
  if (minutes >= 1440) return far;
  const at = new Date(Math.round((now + minutes * 60000) / 600000) * 600000);
  return reached + " asi " + (at.toDateString() === new Date(now).toDateString() ? "v " : "zítra v ")
    + at.toLocaleTimeString("cs-CZ", { hour:"numeric", minute:"2-digit" });
}

// A battery of both cards: a prism of thin slices seen a little from above. Lit slices are the charge, silver ones the room left.
const STACK_STEP = 34.5;
const batteryStack = (extra = "") => `<svg class="stack" viewBox="112 70 350 460" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="stack-shade" gradientUnits="userSpaceOnUse" x1="118" x2="455" y1="0" y2="0">
    <stop offset="0" stop-color="#000" stop-opacity=".14"/><stop offset=".16" stop-color="#fff" stop-opacity=".05"/>
    <stop offset=".28" stop-color="#fff" stop-opacity=".72"/><stop offset=".4" stop-color="#fff" stop-opacity=".03"/>
    <stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
  <path class="casing" d="M118 468 212 495 455 462V480Q452 499 425 504L240 527Q220 529 198 523L138 508Q118 502 118 488Z"/>
  ${Array.from({ length:10 }, (_, index) => {
    const y = (base) => base - index * STACK_STEP;
    return `<path class="slice" d="M118 ${y(468)} 212 ${y(495)} 455 ${y(462)}V${y(462 - STACK_STEP)}L212 ${y(495 - STACK_STEP)} 118 ${y(468 - STACK_STEP)}Z"/>`;
  }).join("")}
  <path class="shade" d="M118 123 212 150 455 117V462L212 495 118 468Z"/>
  <path class="casing" d="M118 123V96Q120 79 150 76L425 72Q453 72 455 92V117L212 150Z"/>
  ${extra}</svg>`;

const stackStyles = `
  .stack { display:block; width:50px; height:64px; overflow:visible; filter:drop-shadow(0 3px 5px #02070dcc); }
  .stack .casing { fill:#0b0c0f; }
  .stack .slice { fill:#c6c3c6; stroke:#575257; stroke-width:4.5; stroke-linejoin:round; }
  .stack .slice[data-lit] { fill:var(--battery-color); stroke:#3f5c0d; stroke-opacity:.8; }
  .stack [data-lit] ~ .shade { opacity:1; }
  .stack .shade { fill:url(#stack-shade); pointer-events:none; }
  [data-level] { --battery-color:#a9d53a; } [data-level="low"] { --battery-color:#ff5a52; } [data-level="medium"] { --battery-color:#ffb52e; }
`;

function fillStack(element, soc) {
  element.dataset.level = soc === null || soc > 40 ? "high" : soc <= 20 ? "low" : "medium";
  // What little is left still shows as one slice.
  const lit = soc > 0 ? Math.max(1, Math.round(soc / 10)) : 0;
  element.querySelectorAll(".slice").forEach((slice, index) => slice.toggleAttribute("data-lit", index < lit));
}

class SmartEnergySolar extends HTMLElement {
  // The clock above the diagram wakes only when the minute turns.
  connectedCallback() {
    const tick = () => {
      const clock = this.shadowRoot?.querySelector(".clock"), now = new Date();
      if (clock) clock.textContent = now.toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" });
      this.clockTimer = setTimeout(tick, clock ? 60050 - now.getTime() % 60000 : 500);
    };
    clearTimeout(this.clockTimer);
    tick();
  }

  disconnectedCallback() {
    clearTimeout(this.clockTimer);
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode:"open" });
    root.innerHTML = deviceStyles + `<style>
      ${cardSurface}
      .stage { position:relative; height:clamp(290px,72cqi,320px); }
      .clock { position:absolute; top:6px; left:50%; transform:translateX(-50%); font-size:clamp(30px,10cqi,42px); font-weight:700; line-height:1;
        font-variant-numeric:tabular-nums; color:#fff; text-shadow:0 2px 4px #000, 0 0 8px #000a; white-space:nowrap; pointer-events:none; }
      .loads { position:relative; height:136px; margin:-18px 0 0; }
      ${newsStyles}
      .loads .node { top:88px; height:106px; align-content:start; }
      .loads .heater { --x:10%; }
      /* The gas meter stands above the boiler it feeds, beside the battery. */
      .loads .gas { --x:10%; top:-12px; height:76px; white-space:nowrap; padding-block:0; z-index:1; }
      .loads .gas-meter { display:block; width:58px; height:40px; filter:drop-shadow(0 3px 3px #02070d); }
      .loads g[data-wire="gas"] { --flow:#4fa8ff; }
      .stage[data-gas] .node.battery { --x:24%; }
      /* A dark cell with metal caps standing on its end, a glowing charge at its bottom; the figures are beside it. */
      .node.battery { left:calc(var(--x) - 14px); transform:translateY(-50%); width:auto; padding:0; grid-template-columns:auto auto;
        column-gap:7px; justify-items:start; align-content:center; text-align:left; white-space:nowrap; }
      .node.battery .cell { grid-row:1 / span 6; align-self:center; }
      .cell { position:relative; width:50px; height:64px; margin:6px 0 0; --battery-color:#a6d832; }
      ${stackStyles}
      .cell .bolt { fill:color-mix(in srgb,var(--battery-color) var(--bolt,20%),#fff); stroke:#0b0d0e; stroke-width:7; filter:drop-shadow(0 0 4px var(--battery-color)); }
      /* Above a low charge the bolt has a dark ground, so it can keep the colour. */
      .cell[data-low-charge] { --bolt:85%; }
      /* The slices speak for themselves; the bolt comes only while the battery charges. */
      .cell:not([data-charging]) .bolt { display:none; }
      .cell[data-charging] .bolt { animation:cell-charge 1.6s ease-in-out infinite; }
      @keyframes cell-charge { 50% { opacity:.45; } }
      @media (prefers-reduced-motion: reduce) { .cell .bolt { animation:none !important; } }
      .loads[data-five] .node { width:19.5%; padding-inline:1px; }
      .loads .boiler { --x:13%; }
      .loads .wallbox { --x:36.5%; }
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
      .usage header .close { flex:none; width:36px; height:36px; padding:0; border-radius:50%; }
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
      .usage .periods { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; margin-bottom:9px; }
      .usage .periods button[aria-pressed=true] { background:#147747; border-color:#57b584; }
      .usage .note { margin:0 2px 8px; font-size:11px; color:#b8cbdc; }
      .usage .note:empty { display:none; }
      .usage .system { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px; margin:0 0 9px; }
      .usage .system[hidden] { display:none; }
      .usage .system div { padding:7px 11px; border-radius:10px; border:1px solid #6d94b544; background:#122437; }
      .usage .system dt { font-size:11px; color:#b8cbdc; }
      .usage .system dd { margin:0; font-size:13px; font-weight:700; font-variant-numeric:tabular-nums; }
      .usage li.stored { grid-template-columns:22px minmax(0,1fr) 96px 22px; }
      .usage li .drop { grid-column:4; grid-row:1 / span 2; width:22px; height:22px; padding:0; border:none;
        background:none; opacity:.55; }
      .usage .skipped { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:9px 2px 0; font-size:11px; color:#b8cbdc; }
      .usage .skipped[hidden] { display:none; }
      .usage .skipped button { font-size:11px; padding:3px 8px; }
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
      /* The house figure stays on one line, a second one would lie across the wires below it. */
      .node small[data-field="house-today"] { white-space:nowrap; max-width:none; }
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
      /* The inverter is the heart of the picture: its frame stays in every skin, so it is not lost among the wires. */
      .diagram .node.inverter { border:2px solid var(--tone) !important; box-shadow:0 0 10px -2px var(--tone) !important; }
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
      .chip-house { left:81%; top:65.5%; border-color:#ffd38b99; }
      .inverter-status { color:#d5ecff; font-weight:650; overflow-wrap:anywhere; }
      .inverter-alarm { color:#ffd59e; overflow-wrap:anywhere; }
      .inverter[data-alarm="fault"] .inverter-status, .inverter[data-alarm="fault"] .inverter-alarm { color:#ffc27a; }
      .battery-daily { display:grid; }
      .battery-daily small { color:#c6e8cb; }
      .house .eps-detail { color:#baddf3; font-variant-numeric:tabular-nums; }
      .house .eps-detail:empty { display:none; }
      .card[data-warning] .house .eps-detail { color:#ffc084; }
      @media (prefers-reduced-motion: reduce) { g[data-direction] .pulse, .ats[data-flow] .blade-pulse { animation:none; } }
      ${calm && skyMoves ? `g[data-direction] .pulse { animation:flow .95s linear infinite !important; }
      g[data-direction="reverse"] .pulse { animation-direction:reverse !important; }
      .ats[data-flow] .blade-pulse { animation:ats-flow .8s linear infinite !important; }` : ""}
      </style>${skyStyles}<section class="card" aria-label="Solár, měnič a ATS">
      <div class="diagram" data-detail="solar" tabindex="0" role="group" aria-label="Toky energie v domě, otevřít detail">
        <div class="stage">
        <time class="clock" aria-label="Aktuální čas"></time>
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
        <span class="chip chip-house" data-field="chip-house"></span>
        <div class="node battery"><span class="cell" aria-hidden="true">${batteryStack('<path class="bolt" d="M318 200 230 330h50L258 440 360 295h-55Z"/>')}</span>
          <span class="name">Baterie</span><strong data-field="soc"></strong><small data-field="battery-stored" title="Energie v baterii z celé kapacity"></small><small data-field="battery"></small>
          <small data-field="battery-eta" title="Odhad z průměru posledních deseti minut"></small>
          <div class="battery-daily"><small title="Dnes do baterie" data-field="battery-plus"></small>
          <small title="Dnes z baterie" data-field="battery-minus"></small></div></div>
        <div class="node house">${gauge("house", "mdi:home-lightning-bolt-outline")}
          <span class="name">Dům</span><strong data-field="house"></strong><small data-field="house-today"></small>
          <small class="eps-detail" data-field="eps"></small>
          <small class="eps-detail" data-field="limit"></small></div>
      </div>
      <div class="loads">
        <svg class="circuit" viewBox="0 0 100 136" preserveAspectRatio="none" aria-hidden="true">
          ${wire("load-heater","M81 0 V38")}
          ${wire("gas","M10 25 V39")}
          ${wire("load-boiler","M81 0 V22 Q81 28 75 28 H19 Q13 28 13 34 V38")}
          ${wire("load-wallbox","M81 0 V22 Q81 28 75 28 H42.5 Q36.5 28 36.5 34 V38")}
          ${wire("load-monitored","M81 0 V22 Q81 28 75 28 H66 Q60 28 60 34 V38")}
          ${wire("load-other","M81 0 V22 Q81 28 82.5 29 Q84 31 84 34 V38")}
        </svg>
        <div class="node gas" data-detail="heating" tabindex="0" role="button" hidden><span class="meter"></span>
          <strong data-field="gas"></strong><span class="name" data-field="gas-cost"></span></div>
        <div class="node heater" data-detail="heating" tabindex="0" role="button" hidden>${gauge("heater", "mdi:water-boiler")}
          <strong data-field="heater"></strong><span class="name" data-field="heater-name"></span><small data-field="heater-today"></small><small data-field="heater-now"></small></div>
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
      ${newsBox}
      </div>
      </section>
      <dialog class="usage" aria-labelledby="usage-title">
        <header><h3 id="usage-title">Dnešní spotřeba zařízení</h3><button type="button" class="close" aria-label="Zavřít">✕</button></header>
        <div class="periods" role="group" aria-label="Období">
          <button type="button" data-period="day">Dnes</button><button type="button" data-period="month">Měsíc</button>
          <button type="button" data-period="year">Rok</button></div>
        <p class="note" role="status"></p>
        <dl class="system" hidden></dl>
        <ol></ol>
        <p class="skipped" hidden></p>
        <p class="total"><span>Celkem</span><span class="sum"></span></p>
      </dialog>`;
    bindCardDetail(this, "solar");
    this.usage = root.querySelector(".usage");
    const monitored = root.querySelector(".node.monitored");
    // The list is for reading only, so it opens without the panel's controls too.
    const openUsage = (event) => {
      event.stopPropagation();
      event.preventDefault();
      this.showPeriod("day");
      if (!this.usage.open) this.usage.showModal();
    };
    for (const button of this.usage.querySelectorAll("[data-period]")) {
      button.addEventListener("click", () => this.showPeriod(button.dataset.period));
    }
    monitored.addEventListener("click", openUsage);
    monitored.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") openUsage(event);
    });
    this.usage.querySelector("button").addEventListener("click", () => this.usage.close());
    this.usage.addEventListener("click", (event) => { if (event.target === this.usage) this.usage.close(); });
    this.wires = Object.fromEntries([...root.querySelectorAll("[data-wire]")].map((item) => [item.dataset.wire, item]));
  }

  // Four loads side by side, five with the heating.
  placeLoads(five) {
    if (this.five === five) return;
    this.five = five;
    const box = this.shadowRoot.querySelector(".loads");
    box.toggleAttribute("data-five", five);
    const places = five ? { heater:10, boiler:30, wallbox:50, monitored:70, other:90 } : { boiler:13, wallbox:36.5, monitored:60, other:84 };
    for (const [id, x] of Object.entries(places)) {
      box.querySelector("." + id).style.setProperty("--x", x + "%");
      const path = x < 80 ? `M81 0 V22 Q81 28 75 28 H${x + 6} Q${x} 28 ${x} 34 V38` : `M81 0 V22 Q81 28 ${(81 + x) / 2} 29 Q${x} 31 ${x} 34 V38`;
      for (const line of this.wires["load-" + id].children) line.setAttribute("d", path);
    }
  }

  set readings({ ev, boiler, outlets, heating, states = {}, powerEntities = {}, hass }) {
    showSky(states);
    const data = ev ?? {};
    const root = this.shadowRoot;
    this.ha = hass;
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
      return { key:item.entity, name, icon:config.icon || look[0], color:config.icon_color || look[1], sensor:item.power_sensor,
        watts:item.measured_w, cost:item.cost_today, saved:item.saved_today, ...usedToday(item) };
    });
    // The car and the boiler are named as HEM names them in the stored history too.
    this.named = [
      { key:"ev", sensor:data.power_sensor ?? powerEntities.ev, name:"Auto", icon:"mdi:ev-station", color:"#91e9a1" },
      { key:"boiler", sensor:boiler?.power_sensor ?? powerEntities.boiler, name:"Bojler", icon:"mdi:water-boiler", color:"#ffbd83" },
      ...this.watched,
    ].filter((item) => item.sensor);
    const monitoredToday = watched.length ? add(this.watched.map((item) => item.kwh)) : null;
    if (this.usage.open && (this.period ?? "day") === "day") this.drawUsage();
    // A meter resting at zero stops reporting, yet an idle wallbox or boiler takes nothing.
    const carWatts = data.ev_w ?? (data.vehicle_charging === false ? 0 : null);
    const boilerWatts = boiler?.boiler_w ?? (boiler?.heating === false ? 0 : null);
    // The heating: what burns gas has a meter of its own, what takes electricity hangs on the house.
    const heats = heating?.enabled === true && heating.source !== "none", burnsGas = heats && heating.source === "gas", burns = heats && !takesPower(heating.source);
    const heaterWatts = heats && !burns && Number.isFinite(heating.power) ? heating.power : null;
    // Only a metered house has a rest; from an estimate or from nothing it is zero.
    const metered = source === "síť" ? data.house_bypass_w : source === "FVE" ? data.eps_w : null;
    const otherWatts = rest(metered, has("has_wallbox") ? carWatts : 0, has("has_boiler") ? boilerWatts : 0,
      monitoredWatts ?? 0, heaterWatts ?? 0) ?? 0;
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
      heater: heats ? { watts:heaterWatts, max:12000 } : null,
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
    this.placeLoads(heats);
    this.wires["load-heater"].style.display = heats && !burns ? "" : "none";
    const heater = root.querySelector(".heater");
    heater.querySelector(".dial ha-icon").setAttribute("icon", heating?.source === "district" ? "mdi:pipe-valve" : burns ? "mdi:fire" : heating?.source === "pump" ? "mdi:heat-pump" : "mdi:water-boiler");
    // Gas: the meter above, the boiler with its burner below it.
    const metersGas = burnsGas && Boolean(heating.entities?.gas_meter || heating.gas_counted);
    const burning = burns && (heating.burner ?? ["heating", "water"].includes(heating.mode));
    const gas = root.querySelector(".gas");
    gas.hidden = !metersGas;
    root.querySelector(".stage").toggleAttribute("data-gas", metersGas);
    const cellAt = metersGas ? 24 : 19;
    for (const line of this.wires.battery.children) line.setAttribute("d", `M50 64 V66 Q50 70 44 70 H${cellAt + 7} Q${cellAt} 70 ${cellAt} 73 V74`);
    this.wires.gas.style.display = metersGas ? "" : "none";
    if (burning) this.wires.gas.dataset.direction = "forward";
    else this.wires.gas.removeAttribute("data-direction");
    if (metersGas && this.meterDrawn !== heating.gas_total) {
      this.meterDrawn = heating.gas_total;
      gas.querySelector(".meter").innerHTML = gasMeter(heating.gas_total);
    }
    if (burns) {
      heater.dataset.tone = burning ? "alert" : "idle";
      updateGauge(root, "heater", burning ? heating.modulation ?? 100 : 0, 100);
    }
    const burnt = heating?.today ?? {};
    const gasShown = heating?.show_unit === "kwh" ? [burnt.gas_kwh, "kWh"] : [burnt.gas, heating?.gas_unit ?? "m³"];
    const amount = (value, digits) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits:digits }).format(value ?? 0);
    const spent = Number.isFinite(burnt.kc) ? amount(burnt.kc, burnt.kc < 10 ? 1 : 0) + " Kč" : "";
    const heaterFields = !heats ? {} : {
      gas: amount(gasShown[0], 2) + " " + gasShown[1], "gas-cost": spent ? "Plyn " + spent : "Plyn",
      heater: !burns ? power(heaterWatts) : Number.isFinite(heating.modulation) ? amount(heating.modulation, 0) + " %" : burning ? (burnsGas || heating.source === "solid" ? "Hoří" : "Topí") : "—",
      "heater-name": SOURCE_NAMES[heating.source],
      "heater-today": burns ? (Number.isFinite(heating.supply) ? amount(heating.supply, 0) + " °C" : "") : [amount(burnt.kwh, 1) + " kWh", spent].filter(Boolean).join(" · "),
      "heater-now": { heating:"topí", water:"ohřívá vodu", idle:"stojí" }[heating.mode] ?? "",
    };
    root.querySelector(".loads").hidden = !loads.wallbox && !loads.boiler && !loads.monitored && !heats;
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
    const drawn = add([loads.heater?.watts, loads.wallbox?.watts, loads.boiler?.watts, loads.monitored?.watts]);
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
      faultWords(data);
    const cell = root.querySelector(".cell"), soc = Number.isFinite(data.battery_soc) ? data.battery_soc : null;
    fillStack(cell, soc);
    cell.toggleAttribute("data-low-charge", soc === null || soc < 35);
    // The bolt pulses only while the battery charges.
    cell.toggleAttribute("data-charging", battery > 0);
    updateGauge(root, "pv", pv, data.pv_capacity_w);
    // Without a grid meter the bypass shows what the house takes from the grid.
    updateGauge(root, "grid", gridWatts ?? (fromGrid ? bypass : null), data.grid_capacity_w);
    updateGauge(root, "house", fromGrid ? null : eps, limit);
    root.querySelector(".card").toggleAttribute("data-warning", warning);
    inverter.querySelector(".inverter-status").title = data.inverter_status || alarmLabel;
    inverter.querySelector(".inverter-alarm").title = alarmInfo;
    root.querySelector(".tariff-now").toggleAttribute("data-low", data.tariff_low === true);
    updateFields(root, {
      ...heaterFields,
      tariff: tariffText(data),
      wallbox: power(carWatts), boiler: power(boilerWatts), other: power(otherWatts),
      monitored: power(monitoredWatts),
      "monitored-today": itemized(today(monitoredToday, true), known_sum(this.watched.map((item) => item.cost)),
        known_sum(this.watched.map((item) => item.saved))),
      "wallbox-today": priced(today(data.statistics?.today_kwh, data.statistics?.estimated), data.cost_today, data.saved_today),
      "boiler-today": priced(today(boiler?.statistics?.today_kwh, boiler?.statistics?.estimated), boiler?.cost_today,
        boiler?.saved_today),
      "other-today": priced(today(data.other_statistics?.today_kwh, true), data.other_cost_today, data.other_saved_today),
      car: [Number.isFinite(carSoc) ? display(carSoc, "%") : "", carState].filter(Boolean).join(" · "),
      "boiler-temp": tankText,
      "chip-pv": flows(pv) ? power(pv) : "",
      "chip-grid": flows(Math.abs(grid)) ? power(Math.abs(grid)) : "",
      "chip-house": flows(houseWatts) ? power(houseWatts) : "",
      pv: power(pv),
      "pv-today": Number.isFinite(data.pv_statistics?.today_kwh)
        ? priced(energy(data.pv_statistics.today_kwh, data.pv_statistics.estimated), null,
          data.grid_today?.saved > 0 ? data.grid_today.saved : null) : "",
      "pv-forecast": Number.isFinite(data.pv_forecast_today_kwh) ? "Odhad " + energy(data.pv_forecast_today_kwh, false) : "",
      grid: about(gridWatts),
      "grid-detail": gridToday(data),
      "house-today": !incomplete && Number.isFinite(data.house_statistics?.today_kwh)
        ? priced(energy(data.house_statistics.today_kwh, data.house_statistics.estimated), data.house_cost_today,
          data.house_saved_today) : "",
      "inverter-status": data.inverter_status || alarmLabel || "Stav neznámý",
      "inverter-alarm": alarmInfo || (data.inverter_status && data.inverter_alarm_status !== "normal" ? alarmLabel : ""),
      soc: display(data.battery_soc, "%"),
      "battery-stored": stored(data.battery_soc, data.home_battery_capacity_kwh),
      battery: Number.isFinite(battery) ? (battery > 0 ? "▼ " : battery < 0 ? "▲ " : "") + power(Math.abs(battery)) : "Výkon neznámý",
      "battery-eta": batteryEta(data),
      "battery-plus": Number.isFinite(data.battery_charge_today_kwh) ? "↓ " + energy(data.battery_charge_today_kwh, false) : "",
      "battery-minus": Number.isFinite(data.battery_discharge_today_kwh) ? "↑ " + energy(data.battery_discharge_today_kwh, false) : "",
      ats: inferredGrid ? "Bypass · odhad" : fromGrid ? "Bypass · síť" : inferredInverter ? "Měnič · odhad"
        : position === "FVE" ? "Měnič / EPS" : "—",
      house: about(houseWatts),
      eps: "",
      limit: hasLoad && !fromGrid
        ? (eps > limit ? "Překročen limit EPS" : "") : "",
    });
    this.newsFacts = [data, boiler, outlets, states[powerEntities.thermostat]?.attributes,
      { sun:states["sun.sun"], states, heating }];
    this.readForecast(hass);
    this.drawNews();
  }

  // Tomorrow's sun from the forecast the Energy dashboard uses; asked at most twice an hour.
  readForecast(hass) {
    if (!hass?.callWS || Date.now() - (this.forecastAt ?? 0) < 1800000) return;
    this.forecastAt = Date.now();
    hass.callWS({ type:"energy/solar_forecast" }).then((found) => {
      const next = new Date();
      next.setDate(next.getDate() + 1);
      const hours = Object.values(found ?? {}).flatMap((item) => Object.entries(item.wh_hours ?? {}))
        .filter(([at]) => new Date(at).toDateString() === next.toDateString());
      this.tomorrowKwh = hours.length ? hours.reduce((sum, [, wh]) => sum + wh, 0) / 1000 : null;
      this.drawNews();
    }).catch(() => {});
  }

  // The message on show is only touched when its words change.
  drawNews() {
    if (!this.newsFacts) return;
    const [data, boiler, outlets, tank, around] = this.newsFacts;
    const lines = newsLines(data, boiler, outlets, tank, { ...around, tomorrowKwh:this.tomorrowKwh });
    const box = this.shadowRoot.querySelector(".news");
    runNews(box, lines);
  }

  async showPeriod(period) {
    this.period = period;
    this.stored = null;
    const token = this.storedRequest = (this.storedRequest ?? 0) + 1;
    for (const button of this.usage.querySelectorAll("[data-period]")) {
      button.setAttribute("aria-pressed", String(button.dataset.period === period));
    }
    const now = new Date();
    this.usage.querySelector("h3").textContent = period === "day" ? "Dnešní spotřeba zařízení"
      : period === "month" ? "Spotřeba za " + new Intl.DateTimeFormat("cs-CZ", { month: "long" }).format(now)
        : "Spotřeba za rok " + now.getFullYear();
    const note = this.usage.querySelector(".note");
    note.textContent = period === "day" ? "" : "Načítám uložené hodnoty…";
    this.drawUsage();
    if (period === "day") return;
    try {
      // Only an administrator may ask what is left out; anybody else simply sees everything.
      const [stored, ignored] = await Promise.all([storedEnergy(this.ha, period, now), this.askIgnored().catch(() => [])]);
      if (token !== this.storedRequest) return;
      this.stored = stored;
      this.ignored = ignored;
      note.textContent = "Uložené hodnoty z Energie v Home Assistantu. Cena je jen za dobu, kdy ji HEM počítá.";
    } catch (error) {
      if (token !== this.storedRequest) return;
      note.textContent = error?.code === "not_found" ? "V Home Assistantu není nastavená Energie."
        : "Uložené hodnoty se nepodařilo načíst.";
    }
    this.drawUsage();
  }

  // Stored meters the user told HEM not to count, for instance a second meter of the same appliance.
  askIgnored(changes) {
    const entry_id = this.ha.panels?.["smart-energy"]?.config?.entry_id;
    return this.ha.callWS({ type:"smart_energy/" + (changes ? "discovery/ignore" : "outlets"), entry_id, ...changes })
      .then((result) => result.ignored ?? []);
  }

  async setCounted(entity, counted) {
    try {
      this.ignored = await this.askIgnored({ entity, restore:counted });
    } catch (error) {
      this.usage.querySelector(".note").textContent = error.message || "Nepodařilo se uložit.";
      return;
    }
    this.drawUsage();
  }

  // The devices of the Energy dashboard, called and drawn like the same ones in HEM.
  storedItems() {
    const registry = this.ha?.entities ?? {};
    const deviceOf = (id) => registry[id]?.device_id;
    return (this.stored?.devices ?? []).map((row) => {
      const device = deviceOf(row.id);
      const match = this.named.find((item) => row.power && item.sensor === row.power)
        ?? (device && this.named.find((item) => deviceOf(item.sensor) === device));
      const title = row.name || this.ha.states[row.id]?.attributes.friendly_name || row.id.split(".")[1];
      // HEM's own price of the device, found by the meter, its hardware or HEM's estimated energy.
      const key = (match ?? this.watched.find((item) => device && deviceOf(item.key) === device
        || row.id === "sensor.smart_energy_" + item.key.split(".")[1] + "_energy"))?.key;
      return { id:row.id, kwh:row.kwh, part:row.part, kc:key ? this.stored.costs[costSensor(key)] : null,
        saved:key ? this.stored.costs[costSensor(key, "savings")] : null,
        icon:match?.icon ?? "mdi:power-plug", color:match?.color ?? "#85deff",
        name:match?.name ?? title.replace(/[ _](energie|energy)$/i, "").replaceAll("_", " ") };
    });
  }

  // The watched appliances of today, or what is stored for the month and the year; the biggest consumer first.
  drawUsage() {
    const day = (this.period ?? "day") === "day";
    const all = day ? this.watched ?? [] : this.storedItems();
    const left = new Set(day ? [] : this.ignored ?? []);
    const items = all.filter((item) => !left.has(item.id)).sort((a, b) =>
      (b.kwh ?? -1) - (a.kwh ?? -1) || (b.watts ?? -1) - (a.watts ?? -1) || a.name.localeCompare(b.name, "cs"));
    const most = Math.max(0, ...items.map((item) => item.kwh ?? 0));
    const amount = (item) => !Number.isFinite(item.kwh) ? "—"
      : day ? energy(item.kwh, item.estimated) : display(Math.round(item.kwh * 10) / 10, "kWh");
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
        element("span", "used", amount(item)),
        share, element("span", "now", [priced("", day ? item.cost : item.kc, item.saved),
          Number.isFinite(item.watts) ? display(Math.round(item.watts), "W") : ""].filter(Boolean).join(" · ")));
      if (!day && this.ha.user?.is_admin) {
        row.className = "stored";
        const drop = element("button", "drop", "×");
        drop.type = "button";
        drop.title = "Nepočítat " + item.name + " (například druhé měření téhož spotřebiče)";
        drop.setAttribute("aria-label", drop.title);
        drop.addEventListener("click", () => this.setCounted(item.id, false));
        row.append(drop);
      }
      return row;
    }));
    const skipped = this.usage.querySelector(".skipped");
    const out = all.filter((item) => left.has(item.id));
    skipped.hidden = !out.length;
    skipped.replaceChildren(...(out.length ? ["Nepočítá se:", ...out.map((item) => {
      const back = element("button", "", item.name + " ↺");
      back.type = "button";
      back.title = "Znovu počítat";
      back.addEventListener("click", () => this.setCounted(item.id, true));
      return back;
    })] : []));
    const system = this.usage.querySelector(".system");
    system.hidden = day || !this.stored?.system.length;
    system.replaceChildren(...(system.hidden ? [] : this.stored.system).map((item) => {
      const box = document.createElement("div");
      box.append(element("dt", "", item.label), element("dd", "", priced(amount(item), item.kc, item.saved)));
      return box;
    }));
    // A device counted inside another one must not be added twice.
    const known = items.filter((item) => Number.isFinite(item.kwh) && !item.part);
    const total = known.reduce((sum, item) => sum + item.kwh, 0);
    this.usage.querySelector(".sum").textContent = !day && !this.stored ? "—"
      : !items.length ? "Žádné sledované zařízení"
        : (day ? itemized : priced)(amount({ kwh:total, estimated:known.some((item) => item.estimated) }),
          known_sum(known.map((item) => day ? item.cost : item.kc)), known_sum(known.map((item) => item.saved)));
  }
}

// What the Energy dashboard of Home Assistant has stored for this month or this year, in kWh.
async function storedEnergy(hass, period, now) {
  const prefs = await hass.callWS({ type: "energy/get_prefs" });
  const system = new Map();
  const labels = { solar:["Solár – výroba"], battery:["Baterie – vybito", "Baterie – nabito"],
    grid:["Síť – odběr", "Síť – dodávka"], home:["Dům – spotřeba", "Dům – spotřeba"] };
  for (const source of prefs.energy_sources ?? []) {
    const given = source.stat_energy_from ?? source.flow_from?.map((flow) => flow.stat_energy_from);
    const taken = source.stat_energy_to ?? source.flow_to?.map((flow) => flow.stat_energy_to);
    [given, taken].forEach((ids, index) => {
      const label = labels[source.type]?.[index];
      const list = [ids].flat().filter(Boolean);
      if (label && list.length) system.set(label, [...system.get(label) ?? [], ...list]);
    });
  }
  const devices = prefs.device_consumption ?? [];
  // What the grid was paid, as the Energy dashboard counts it, and HEM's price of each device.
  const paid = (prefs.energy_sources ?? []).filter((source) => source.type === "grid")
    .flatMap((source) => source.flow_from ?? [source]).filter((flow) => flow.stat_energy_from)
    .map((flow) => flow.stat_cost ?? flow.stat_energy_from + "_cost");
  const priceOf = Object.keys(hass.states).filter((id) => /^sensor\.smart_energy_.+_(cost|savings)$/.test(id));
  const ids = [...new Set([...[...system.values()].flat(), ...devices.map((row) => row.stat_consumption), ...paid, ...priceOf])];
  const start = new Date(now.getFullYear(), period === "month" ? now.getMonth() : 0, 1);
  const rows = ids.length ? await hass.callWS({ type: "recorder/statistics_during_period",
    start_time: start.toISOString(), statistic_ids: ids, period: period === "month" ? "day" : "month",
    types: ["change"], units: { energy: "kWh" } }) : {};
  const sum = (list) => {
    const values = list.flatMap((id) => rows[id] ?? []).map((row) => row.change).filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  };
  return {
    costs: Object.fromEntries(priceOf.map((id) => [id, sum([id])])),
    // Beside the sun's production stands what the whole house has saved with its own supply.
    system: [...system].map(([label, list]) => ({ label, kwh:sum(list), kc:label === "Síť – odběr" ? sum(paid) : null,
      saved:label === "Solár – výroba" && sum(["sensor.smart_energy_pv_savings"]) > 0
        ? sum(["sensor.smart_energy_pv_savings"]) : null })),
    devices: devices.map((row) => ({ id:row.stat_consumption, name:row.name, power:row.stat_rate,
      part:Boolean(row.included_in_stat), kwh:sum([row.stat_consumption]) })),
  };
}

// Today's energy of one appliance: its own meter when one is assigned, otherwise HEM's estimate.
// HEM works the day out itself, also from an energy entity that counts for ever.
function usedToday(item) {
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
function crowns(value, digits) {
  // A hard space keeps the figure with its currency when a narrow card wraps the line.
  return value.toLocaleString("cs-CZ", { minimumFractionDigits:digits, maximumFractionDigits:digits }) + "\u00a0Kč";
}

// The Kč sensor HEM keeps for a device: "ev", "boiler" or the appliance's switch; "cost" or "savings".
function costSensor(key, what = "cost") {
  return "sensor.smart_energy_" + (key.split(".")[1] ?? key) + "_" + what;
}

// "4,5 kWh · −8 Kč": a consumption and what it came to, what was paid less what the sun saved.
function priced(text, kc, saved) {
  if (!Number.isFinite(kc) && !Number.isFinite(saved)) return text;
  const value = (Number.isFinite(kc) ? kc : 0) - (Number.isFinite(saved) ? saved : 0);
  const size = Math.abs(value) < .05 ? 0 : Math.abs(value);
  const money = (value < 0 && size ? "−" : "") + crowns(size, size > 0 && size < 10 ? 1 : 0);
  return [text, money].filter(Boolean).join(" · ");
}

// "4,5 kWh · 12 · −8 Kč": today's total of the appliances is written out, paid and saved apart.
function itemized(text, kc, saved) {
  if (!(Number.isFinite(saved) && saved >= .05)) return priced(text, kc);
  const money = (value) => crowns(value, value > 0 && value < 10 ? 1 : 0);
  // The currency is written once, the small tile has no room for more.
  const paid = Number.isFinite(kc) && kc >= .05 ? money(kc).replace("\u00a0Kč", "") : "";
  return [text, paid, "−" + money(saved)].filter(Boolean).join(" · ");
}

// The sum of the numbers that are known, or null when none is.
function known_sum(values) {
  const found = values.filter(Number.isFinite);
  return found.length ? found.reduce((sum, value) => sum + value, 0) : null;
}

// "VT 6,58 Kč do 23:10": the tariff, what a kWh costs in it and how long it lasts.
function tariffText(data) {
  const price = Number.isFinite(data.price_kwh) ? crowns(data.price_kwh, 2) : "";
  if (typeof data.tariff_low !== "boolean") return price;
  const until = data.tariff_plan?.low === data.tariff_low ? data.tariff_plan.until : null;
  return (data.tariff_low ? "NT" : "VT") + (price ? " " + price : "") + (until
    ? " do " + new Date(until * 1000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" }) : "");
}

// What was taken from the grid today and what it cost; HEM's estimate, so the two figures belong together.
function gridToday(data) {
  const today = data.grid_today;
  if (today) return "≈ " + energy(today.kwh, false) + " · " + crowns(today.kc, today.kc < 10 ? 1 : 0);
  return Number.isFinite(data.grid_statistics?.today_kwh)
    ? energy(data.grid_statistics.today_kwh, data.grid_statistics.estimated) : "";
}

// What the house is about to do, in words. Warnings come first, then everything with a time,
// the soonest first, and at the end how things stand now.
export function newsLines(data, boiler, outlets, tank = {}, around = {}, now = Date.now() / 1000) {
  const number = Number.isFinite;
  const has = (key) => data.devices?.[key] !== false;
  const kwh = (value) => value.toLocaleString("cs-CZ", { maximumFractionDigits:1 }) + " kWh";
  const sameDay = (at) => new Date(at * 1000).toDateString() === new Date(now * 1000).toDateString();
  const clock = (at) => (sameDay(at) ? "" : "zítra ")
    + new Date(at * 1000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" });
  // An estimate is not worth a minute's precision, and would change the line all the time.
  const around10 = (at) => Math.round(at / 600) * 600;
  const warnings = [], events = [], state = [];
  const event = (at, text, about) => {
    if (number(at) && at > now && at - now < 86400) events.push({ at, time:(about ? "≈ " : "") + clock(at), text });
  };
  const plan = data.tariff_plan;
  const low = data.tariff_low;
  const nextLow = plan?.next_low_start > now ? plan.next_low_start : null;
  const lowEnd = low === true && plan?.low === true ? plan.until : null;

  if (data.inverter_alarm_status === "fault") {
    const words = faultWords(data);
    // An overloaded output stays switched off until the load is gone, so say what helps.
    warnings.push(/přetíž|overload/i.test(words) ? `⚠ Měnič: ${words}. Odpoj velké spotřebiče od EPS a pak měnič restartuj.`
      : `⚠ Porucha měniče${words ? ": " + words : ""}, automatika je omezená`);
  }
  for (const text of around.heating?.warnings ?? []) warnings.push("⚠ " + text);
  if (plan?.state === "expired") warnings.push("⚠ Rozvrh nízkého tarifu neplatí");
  if (data.interventions_active === false) warnings.push("HEM je vypnutý a sám nic nespíná");

  if (nextLow) {
    event(nextLow, "začne nízký tarif");
    event(plan.next_low_end, "skončí nízký tarif");
  }
  if (lowEnd) event(lowEnd, "skončí nízký tarif");

  const sun = around.sun?.attributes ?? {};
  const rise = Date.parse(sun.next_rising) / 1000;
  const set = Date.parse(sun.next_setting) / 1000;
  const tomorrow = number(around.tomorrowKwh) ? "ze soláru asi " + kwh(around.tomorrowKwh) : "";
  event(rise, "vyjde slunce" + (!sameDay(rise) && tomorrow ? ", " + tomorrow : ""));
  const up = around.sun?.state === "above_horizon";
  if (up) event(set, "zapadne slunce, solár skončí");
  const made = data.pv_statistics?.today_kwh;
  const forecast = data.pv_forecast_today_kwh;
  const evening = new Date(now * 1000).getHours() >= 16 && !(data.pv_w > 50);
  if (evening && number(made)) state.push("Ze soláru dnes bylo " + kwh(made));
  else if (number(forecast)) {
    state.push("Ze soláru dnes asi " + kwh(forecast) + (number(made) ? ", zatím " + kwh(made) : ""));
  } else if (number(made)) state.push("Ze soláru dnes zatím " + kwh(made));

  if (data.devices && has("has_wallbox")) {
    const soc = data.vehicle_soc ?? data.vehicle_soc_last;
    const target = data.vehicle_target_soc;
    const forced = data.ev_override;
    const solar = !forced && data.solar_enabled === true;
    const night = !forced && data.night_enabled === true;
    const efficiency = (data.vehicle_charging_efficiency ?? 90) / 100;
    const capacity = data.vehicle_battery_capacity_kwh;
    const missing = number(soc) && number(target) && capacity > 0 ? Math.max(0, target - soc) / 100 * capacity * 1000 : null;
    const level = number(soc) ? " (" + Math.round(soc) + " %)" : "";
    const planned = data.charge_plan && !data.charge_plan.done ? data.charge_plan.start : null;
    event(planned, "začne odložené nabíjení auta");
    if (data.departure_until) {
      event(data.departure_start, "začne příprava auta");
      event(data.departure_until, "skončí okno pro auto");
    }
    if (data.vehicle_fault) warnings.push("⚠ Wallbox hlásí poruchu");
    else if (data.vehicle_connected === false) state.push("Auto není připojené" + level);
    else if (data.vehicle_connected === true) {
      let text = "Auto je připojené" + level;
      if (data.vehicle_charging === true) {
        text += " a nabíjí se";
        if (missing && data.ev_w > 0) event(around10(now + missing * 3600 / (data.ev_w * efficiency)),
          "auto bude nabité na " + target + " %", true);
      } else if (missing === 0) text += " a má nabito na cílových " + target + " %";
      else if (forced === "off" || !forced && !solar && !night) text += ", nabíjení je vypnuté";
      else if (data.modes?.control_ev === false) text += ", HEM teď nabíjení neřídí";
      else {
        if (solar) text += ", čeká na solár" + (data.reason ? " (" + data.reason + ")" : "");
        if (forced === "on") text += ", zapnuto ON a čeká na wallbox" + (data.reason ? " (" + data.reason + ")" : "");
        const speed = (data.vehicle_night_w ?? 0) * efficiency;
        // The night charge waits ten minutes for the low tariff to settle.
        const start = night && low === false && nextLow ? nextLow + 600 : night && low === true ? now : null;
        const end = low === true ? lowEnd : plan?.next_low_end;
        if (night && low === false && nextLow) event(start, "auto se začne nabíjet");
        if (night && low === true) text += ", noční nabíjení se spustí během chvíle";
        if (start && end > start && missing && speed > 0) {
          const full = start + missing * 3600 / speed;
          if (full <= end) event(around10(full), "auto bude nabité na " + target + " %", true);
          else event(end, "auto bude mít asi "
            + Math.round(soc + speed * (end - start) / 3600 / 1000 / capacity * 100) + " %", true);
        }
      }
      state.push(text);
    }
  }

  if (boiler && data.devices && has("has_boiler")) {
    const degrees = (value) => value != null && number(Number(value)) ? Math.round(Number(value)) : null;
    const water = degrees(tank.current_temperature);
    const aim = degrees(tank.temperature);
    const off = data.boiler_override === "off" || data.boiler_solar === false && data.boiler_night === false && !data.boiler_rules;
    const byMain = data.boiler_main === true && data.boiler_override !== "on";
    let text = "Bojler" + (water === null ? "" : " má " + water + " °C");
    if (boiler.heating === true) text += (water === null ? "" : " a") + " hřeje" + (aim > water ? " na " + aim + " °C" : "");
    else if (data.boiler_override === "on") text += ", je zapnutý na ON" + (aim === null ? "" : " a termostat drží " + aim + " °C");
    else if (off) text += byMain ? ", ohřívá ho " + (data.boiler_main_name === "TČ" ? "čerpadlo" : "kotel") : ", ohřev je vypnutý";
    else {
      if (data.boiler_night === true && nextLow && !around.heating?.coil_waits) event(nextLow, "bojler se může ohřát v nízkém tarifu");
      if (data.boiler_solar === true) text += ", z přebytku ze soláru se ohřeje sám";
    }
    if (text !== "Bojler") state.push(text);
  }

  const heating = around.heating;
  if (heating?.mode === "heating" || heating?.mode === "water") {
    state.push(SOURCE_NAMES[heating.source] + (heating.mode === "water" ? " ohřívá vodu" : " topí")
      + (number(heating.supply) ? ", výstup " + Math.round(heating.supply) + " °C" : ""));
  }

  if (has("has_battery") && number(data.battery_soc)) {
    const watts = data.battery_power_w;
    const charge = (data.agenda ?? []).find((item) => item.kind === "battery_charge");
    let text = "Domácí baterie " + Math.round(data.battery_soc) + " %";
    if (data.battery_charge?.charging) text += ", nabíjí se ze sítě";
    else if (watts > 50) text += ", nabíjí se";
    else if (watts < -50) text += ", vybíjí se";
    if (watts > 50 && data.battery_eta_min > 0) {
      event(around10(now + data.battery_eta_min * 60), "domácí baterie bude plná", true);
    }
    // Charging from the grid that starts sooner keeps the battery from running out; then only say how far it reaches.
    const empty = data.battery_empty_min > 0 ? around10(now + data.battery_empty_min * 60) : null;
    if (empty && charge && charge.at <= empty) text += ", vydržela by asi do " + clock(empty);
    else if (empty) event(empty, "domácí baterie dojde", true);
    state.push(text);
    if (charge) event(charge.at, "domácí baterie se začne nabíjet ze sítě" + (charge.soc ? " do " + charge.soc + " %" : ""));
  }

  const named = (item) => item.name || item.automation?.name
    || around.states?.[item.entity]?.attributes?.friendly_name || item.entity;
  for (const item of data.agenda ?? []) {
    if (item.kind === "appliance_on") event(item.at, "zapne se " + named(item));
    if (item.kind === "appliance_off") event(item.at, "vypne se " + named(item));
  }
  for (const item of outlets?.outlets ?? []) {
    if (item.on && item.remaining_s > 0) event(now + item.remaining_s, "vypne se " + named(item));
  }

  events.sort((first, second) => first.at - second.at);
  return [...warnings.map((text) => ({ text })), ...events.map(({ time, text }) => ({ time, text })),
    ...state.map((text) => ({ text }))];
}

class SmartEnergyVehicle extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = deviceStyles + `<style>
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
      ${stackStyles}
      .soc-top { display:flex; align-items:center; gap:12px; } .soc-top .soc-heading { flex:1; }
      .soc-heading small { display:block; font-size:11px; opacity:.8; }
      .battery-track { --battery-color:#a6d832; }
      .stack .battery-limit { fill:none; stroke:#ff3b30; stroke-width:1.5px; vector-effect:non-scaling-stroke; stroke-linejoin:round; } .stack .battery-limit[hidden] { display:none; }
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
      /* The other pictures of the car's figures are left out, this one says something. */
      .card.vehicle-card .stats dt ha-icon.frost { display:inline-block; --mdc-icon-size:16px; width:16px; height:16px; margin:0 0 0 5px;
        color:#9fdcff; filter:drop-shadow(0 0 4px #6cc8ff); }
      .card.vehicle-card .stats dt ha-icon.frost[hidden] { display:none; }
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
      </style>${skyStyles}<section class="card vehicle-card" aria-label="Auto a wallbox">
      <div class="garage" data-detail="vehicle" tabindex="0" role="button" aria-label="Auto a wallbox, otevřít detail">
        <p class="car-updated" hidden></p>
        <svg class="car-art" viewBox="0 0 360 150" aria-hidden="true">
          <defs>
            <linearGradient id="wallbox" x2="1" y2="1"><stop stop-color="#99b8ce"/><stop offset=".23" stop-color="#4f6b85"/><stop offset="1" stop-color="#1e2d40"/></linearGradient>
          </defs>
          <ellipse cx="230" cy="129" rx="126" ry="10" fill="#060d19" opacity=".69"/>
          <path d="M37 128 H331" stroke="#688ca3" opacity=".20"/>
          <image href="/smart_energy_assets/vehicle-silver.webp?v=7.7.0" x="102" y="28" width="256" height="101"/>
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
          <div class="soc-top">
            <div class="battery-track" role="progressbar" aria-label="Nabití auta" aria-valuemin="0" aria-valuemax="100">
              ${batteryStack('<path class="battery-limit" d="M118 468 212 495 455 462" hidden><title></title></path>')}
            </div>
            <div class="soc-heading"><span>Nabití auta<small class="car-stored"></small><small class="car-measured"></small></span><strong data-field="soc"></strong></div>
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
        <div class="amps-tile"><dt><ha-icon icon="mdi:current-ac"></ha-icon>Proud</dt><dd><span data-field="amps"></span></dd></div>
            <div><dt><ha-icon icon="mdi:battery-charging-high"></ha-icon>Nabíjet do</dt><dd><span data-field="target"></span><span class="step">
              <button type="button" class="card-button" data-target="-5" aria-label="Snížit cílové nabití">−</button>
              <button type="button" class="card-button" data-target="5" aria-label="Zvýšit cílové nabití">+</button></span></dd></div>
        <div><dt><ha-icon icon="mdi:fan"></ha-icon>Klimatizace<ha-icon class="frost" icon="mdi:snowflake" hidden></ha-icon></dt><dd><span data-field="climate"></span><span class="step climate-step" hidden>
          <button type="button" class="card-button" data-climate="power" aria-label="Zapnout nebo vypnout klimatizaci">⏻</button>
          <button type="button" class="card-button" data-climate="-1" aria-label="Snížit teplotu">−</button>
          <button type="button" class="card-button" data-climate="1" aria-label="Zvýšit teplotu">+</button></span></dd></div>
      </dl>
      <div class="charge-profiles" role="group" aria-label="Režimy nabíjení">
        <button type="button" class="card-button" aria-pressed="false" data-charge-profile="on" title="Nabíjí hned, bez slunce ze sítě i ve vysokém tarifu">ON</button>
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
  }

  set readings({ ev, heating, chargeProfiles, states = {}, powerEntities = {} }) {
    showSky(states);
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
    const [lowest, highest] = data.vehicle_target_range ?? [5, data.vehicle_car_limit ?? 100];
    for (const button of root.querySelectorAll("[data-target]")) {
      const step = Number(button.dataset.target);
      button.disabled = target === null || (step > 0 ? target >= highest : target <= lowest);
      button.title = step > 0 && data.vehicle_car_limit != null && target >= data.vehicle_car_limit ? "Výš nedovolí limit v autě" : "";
    }
    const battery = root.querySelector(".battery-track");
    fillStack(battery, soc);
    root.querySelector(".car-stored").textContent = stored(soc, capacity);
    const measured = data.battery_capacity_measured_kwh;
    root.querySelector(".car-measured").textContent = capacity > 0
      ? "Odhad celé baterie: " + (measured > 0 ? kwhText(measured) + " kWh" : "zatím se měří") : "";
    if (soc === null) battery.removeAttribute("aria-valuenow");
    else battery.setAttribute("aria-valuenow", soc);
    const socText = lastReading(liveSoc, soc, (value) => display(value, "%"));
    battery.setAttribute("aria-valuetext", soc === null ? "Neznámý stav" : socText);
    const marker = root.querySelector(".battery-limit");
    marker.toggleAttribute("hidden", target === null);
    marker.style.transform = `translateY(${-(target ?? 0) / 10 * STACK_STEP}px)`;
    marker.querySelector("title").textContent = target === null ? "" : "Limit HEM " + display(target, "%");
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
    const frost = carFrost(states, heating), flake = root.querySelector(".frost");
    flake.hidden = !frost;
    flake.title = frost;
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
      today: priced(energy(data.statistics?.today_kwh, data.statistics?.estimated), data.cost_today, data.saved_today),
      "charge-time": duration(data.statistics?.today_s),
      night: plan?.state === "expired" ? "Rozvrh neplatí" : need === null ? ""
        : (need <= span ? "✓ " : "⚠ ") + hours(need) + " z " + hours(span) + " h",
      climate: [climateText(usable ? state : null, data.vehicle_climate),
        Number.isFinite(temperature) ? display(temperature, "°C") : ""].filter(Boolean).join(" · "),
    });
  }
}

// Is the glass of a parked car likely iced over, so that warming it up first pays off? Glass cools below the air, so
// ice comes in damp air a little above zero too; rain above zero leaves it only wet. The sensors of the house go
// before the weather forecast.
export function carFrost(states = {}, heating) {
  const weather = Object.keys(states).filter((id) => id.startsWith("weather.")).sort().map((id) => states[id])[0];
  const first = (...values) => values.find((value) => Number.isFinite(value));
  const air = first(heating?.enabled ? heating.outdoor : null, weather?.attributes.temperature);
  const damp = first(heating?.enabled ? heating.control?.outside_humidity : null, weather?.attributes.humidity);
  const rain = ["rainy", "pouring", "lightning-rainy"].includes(weather?.state);
  const snow = ["snowy", "snowy-rainy"].includes(weather?.state);
  if (air === undefined || !(air <= 0 || (air <= 3 && !rain && (damp >= 80 || snow)))) return "";
  return "Venku " + display(air, "°C") + (damp === undefined ? "" : ", vlhkost " + Math.round(damp) + " %")
    + ": na autě může být námraza, hodí se ho předehřát.";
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
  // The boiler of the heating is a choice of its own, but ON is the coil alone.
  const main = data?.boiler_main === true && forced !== "on";
  return { on: forced === "on", solar, night, main, "main-off": data?.boiler_main === false,
    off: (forced === "off" || !forced && !solar && !night && !data?.boiler_rules && data?.boiler_solar != null) };
}

class SmartEnergyBoiler extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = deviceStyles + `<style>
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
      </style>${skyStyles}<section class="card boiler-card" aria-label="Přehled bojleru">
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
    showSky(states);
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
      today: priced(energy(data.statistics?.today_kwh, data.statistics?.estimated), data.cost_today, data.saved_today),
      "today-duration": duration(data.statistics?.today_s),
      power: display(data.boiler_w, "W"),
    });
  }
}


class SmartEnergyHeating extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = deviceStyles + `<style>
      ${cardSurface}
      ${sceneStyles}
      ${newsStyles}
      /* The news close the card, below the tiles. */
      .heating-card > .news { flex:none; margin:9px 0 0; }
      .garage { position:relative; display:flex; flex-direction:column; border-radius:14px; padding:9px 10px 0;
        background:radial-gradient(ellipse at 60% 60%,#243f56, #121f30 76%); border:1px solid #456581; box-shadow:inset 0 0 22px #09131fb0; }
      .heating-card { min-height:0; }
      .picture { flex:1 0 auto; display:grid; align-items:center; }
      .picture .heat-scene { max-height:132px; }
      ${weatherStyles}
      /* The weather in the corner, above the radiators; the picture makes room for it. */
      .weather { position:absolute; right:8px; top:6px; z-index:1; display:flex; align-items:center; gap:7px; padding:0; border:0; background:none;
        color:#eaf5ff; font:inherit; text-align:left; cursor:pointer; border-radius:10px; }
      .weather[hidden] { display:none; } .weather:focus-visible { outline:2px solid #94dbff; outline-offset:2px; }
      .weather b { display:block; font-size:15px; line-height:18px; font-variant-numeric:tabular-nums; white-space:nowrap; } .weather small { display:none; }
      .weather:not([hidden]) + .picture { padding-top:20px; } .home-now:not([hidden]) ~ .picture { padding-top:30px; }
      .home-now { position:absolute; left:10px; top:8px; z-index:1; display:flex; align-items:center; gap:6px; } .home-now[hidden] { display:none; }
      :host([panel-controls]) .home-now { cursor:pointer; } .home-now:focus-visible { outline:2px solid #94dbff; outline-offset:2px; }
      .home-now svg { width:20px; height:20px; fill:none; stroke:#ffb37a; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
      .home-now b { font-size:15px; line-height:18px; font-variant-numeric:tabular-nums; white-space:nowrap; }
      .soc { display:grid; gap:6px; font-size:12px; color:#c1d9e8; padding:4px 5px 9px; }
      .soc-heading { display:flex; align-items:center; justify-content:space-between; gap:8px; }
      .soc strong { color:#f0ffe7; }
      .power-track { height:12px; padding:2px; border:1px solid #87a7ae; border-radius:7px;
        background:linear-gradient(#263b48,#0a1926 35%,#102631); box-shadow:inset 0 1px 2px #cce5e544,0 2px 4px #07111b99; }
      .power-track[hidden] { display:none; }
      .power-track > span { display:block; height:100%; width:var(--power,0%); border-radius:4px; transition:width .4s ease;
        background:linear-gradient(#ffffff60,transparent 55%,#0003),linear-gradient(90deg,#ffc45e,#ff7a3d); }
      dt,dd { margin:0; overflow-wrap:anywhere; }
      dt { font-size:11px; color:#b8cbdc; }
      dd { font-size:13px; margin-top:3px; font-weight:650; }
      .charge-stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; margin:0; }
      .charge-stats dd { color:#f0ffe7; }
      /* The tiles say it too. */
      :host(:not([hide-tiles])) .charge-stats { display:none; }
      .stats { margin:11px 0 0; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,92px),1fr)); gap:7px; }
      .stats > div { min-width:0; }
      .card .stats dt { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; line-height:16px; }
      .card .stats dd { display:block; font-size:15px; line-height:19px; font-weight:700; min-height:0; }
      .stats small { display:block; line-height:15px; } .stats small:empty { display:none; }
      /* The name stands beside the temperature and the figures of today two in a row. */
      .stats > div { display:grid; grid-template-columns:auto 1fr; column-gap:6px; align-content:start; align-items:baseline; }
      .stats > div > dd { margin:0; text-align:end; white-space:nowrap; } .stats > div > small { grid-column:1 / -1; }
      .stats .chips { display:grid; grid-template-columns:repeat(auto-fill,minmax(64px,1fr)); gap:1px 4px; }
      .stats .chips + .chips:not(:empty) { margin-top:5px; padding-top:4px; border-top:1px solid #6d94b544; }
      .stats .chips span { display:flex; align-items:center; gap:3px; white-space:nowrap; line-height:16px; font-variant-numeric:tabular-nums; }
      .stats .chips ha-icon { flex:none; --mdc-icon-size:13px; color:#8fc3e8; }
      :host([panel-controls]) .stats [data-detail] { cursor:pointer; }
      /* One line: what does not fit, the next change of the program, wraps out of sight. */
      .room-heat { box-sizing:border-box; height:32px; flex:none; margin:0 0 9px; display:flex; flex-wrap:wrap; justify-content:space-around; gap:8px 6px; padding:4px 8px; overflow:hidden;
        border:1px solid #ff9a5c; border-radius:12px; background:linear-gradient(180deg,#3a2415cc,#1c1512cc); }
      .room-heat[hidden] { display:none; } :host([panel-controls]) .room-heat { cursor:pointer; }
      .room-heat[data-off] { border-color:#456581; background:#0b1b2b80; }
      .room-heat span { display:flex; align-items:center; gap:4px; height:22px; white-space:nowrap; font-variant-numeric:tabular-nums; }
      .room-heat ha-icon { --mdc-icon-size:17px; color:#ffb37a; } .room-heat b { font-size:14px; color:#fff3e8; } .room-heat small { font-size:11px; color:#b8cbdc; }
      .note { margin:0; color:#c1d9e8; font-size:11px; }
      .note[data-warning] { color:#ffc45e; font-weight:650; }
      .note:empty { display:none; }
      .card .stats > div { padding:7px 10px; }
      @media (prefers-reduced-motion: reduce) { .power-track > span { transition:none; } }
      </style>${skyStyles}<section class="card heating-card" aria-label="Topení">
      <div class="garage" data-detail="heating" tabindex="0" role="button" aria-label="Topení, otevřít detail">
        <div class="home-now" data-detail="heating-program" tabindex="0" role="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.5 12 4l8.5 7.5M6 10v9.5h12V10M10 19.5v-5h4v5"/></svg><b></b></div>
        <button type="button" class="weather" hidden><span class="weather-sky"></span><span><b data-field="weather-now"></b><small data-field="weather-name"></small></span></button>
        <div class="picture"></div>
        <div class="soc">
          <div class="soc-heading"><span data-field="power-name"></span><strong data-field="power"></strong></div>
          <div class="power-track" role="progressbar" aria-label="Výkon topení" aria-valuemin="0" aria-valuemax="100"><span></span></div>
          <dl class="charge-stats"></dl>
          <p class="note"></p>
        </div>
        <div class="room-heat" data-detail="heating-program" tabindex="0" role="button" hidden></div>
      </div>
      <dl class="stats"></dl>
      ${newsBox}
      </section>`;
    bindCardDetail(this, "heating");
    this.shadowRoot.querySelector(".weather").addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info",
      { detail:{ entityId:this.weather }, bubbles:true, composed:true })));
  }

  // Rebuilt only when something in it has changed, so the animations run on.
  draw(selector, facts, build) {
    const key = JSON.stringify(facts);
    this.drawn ??= {};
    if (this.drawn[selector] === key) return;
    this.drawn[selector] = key;
    build(this.shadowRoot.querySelector(selector));
  }

  set readings({ ev, boiler, heating, states = {}, hass, powerEntities = {} }) {
    showSky(states);
    const root = this.shadowRoot;
    const data = heating?.enabled ? heating : { source:"gas", water:"none", emitter:"radiator" };
    const shared = heatsTank(data, ev);
    const facts = heatingFacts(data, shared, boiler, states[powerEntities.thermostat]?.attributes);
    const sky = weatherFacts(states, heating?.enabled ? data.outdoor : null, heating?.enabled ? data.control?.outside_humidity : null), corner = root.querySelector(".weather");
    this.weather = sky?.entity;
    corner.hidden = !sky;
    if (sky) {
      if (corner.title !== sky.title) { corner.title = sky.title; corner.setAttribute("aria-label", "Počasí: " + sky.title); }
      this.draw(".weather-sky", [sky.kind, sky.night], (box) => { box.innerHTML = weatherScene(sky.kind, sky.night); });
    }
    // The small text in the tank says what the coil may do; a click on the tank opens its buttons.
    const pressed = boilerPressed(ev);
    facts.live.coilAim = !shared ? null : pressed.on ? "ON" : pressed.solar && pressed.night ? "SOL+NT" : pressed.solar ? "SOLAR" : pressed.night ? "NT" : pressed.main ? ev.boiler_main_name : pressed.off ? "OFF" : null;
    if (data.tank?.enabled && data.tank.state !== "blocked" && !pressed.on && (data.tank.hand || pressed.main && (pressed.solar || pressed.night))) {
      facts.live.coilAim = data.tank.hand ? ev?.boiler_main_name ?? "KOTEL" : "AUTO";
    }
    const setup = { source:data.source, water:data.water, emitter:data.emitter, coil:data.coil };
    const home = heating?.enabled ? homeFacts(data) : [], inside = root.querySelector(".home-now");
    inside.hidden = !home.length;
    this.draw(".home-now b", home, (box) => {
      box.textContent = home.join(" · ");
      inside.setAttribute("aria-label", "Doma " + home.join(", vlhkost ") + ". Otevřít termostat");
    });
    this.draw(".picture", [setup, facts.live], (box) => {
      const focused = box.contains(root.activeElement) && root.activeElement.dataset.detail;
      box.innerHTML = heatingScene(setup, facts.live);
      if (focused) box.querySelector(`[data-detail="${focused}"]`)?.focus();
    });
    const row = ([name, value, ...details]) => {
      const tile = document.createElement("div");
      // The picture above tells the temperatures, so the figures of today stand alone; the name is left for a screen reader.
      const heading = [Object.assign(document.createElement("dt"), { textContent:name }), Object.assign(document.createElement("dd"), { textContent:value })];
      const alone = details.some((detail) => detail?.chips?.length);
      if (alone) tile.setAttribute("aria-label", name + " " + value);
      tile.append(...alone ? [] : heading,
        ...details.map((detail) => {
          const line = document.createElement("small");
          const icon = (name) => { const image = document.createElement("ha-icon"); image.setAttribute("icon", name); return image; };
          if (detail?.chips) {
            line.className = "chips";
            line.append(...detail.chips.flatMap(([name, title, value]) => {
              const chip = Object.assign(document.createElement("span"), { title:(detail.source ? detail.source + ": " : "") + title });
              chip.append(icon(name), value);
              return [chip, " "];
            }));
          } else line.textContent = detail || "";
          return line;
        }));
      return tile;
    };
    this.draw(".charge-stats", facts.stats, (box) => box.replaceChildren(...facts.stats.map(row)));
    const room = heating?.enabled ? roomFacts(data) : null;
    root.querySelector(".room-heat").hidden = !room;
    if (room) this.draw(".room-heat", room, (box) => {
      box.toggleAttribute("data-off", room.off);
      box.setAttribute("aria-label", "Termostat: " + room.parts.map(([, name, ...values]) => name + " " + values.join(" ")).join(", ") + ". Otevřít termostat");
      box.replaceChildren(...room.parts.flatMap(([icon, name, value, later]) => {
        const part = Object.assign(document.createElement("span"), { title:name }), image = document.createElement("ha-icon");
        image.setAttribute("icon", icon);
        part.append(image, Object.assign(document.createElement("b"), { textContent:value }));
        if (!later) return [part];
        const next = document.createElement("span");
        next.append(Object.assign(document.createElement("small"), { textContent:later }));
        return [part, next];
      }));
    });
    this.draw(".stats", [facts.tiles, shared], (box) => {
      const focused = [...box.children].indexOf(root.activeElement);
      box.replaceChildren(...facts.tiles.map((facts, index) => {
        const tile = row(facts);
        tile.dataset.detail = index && shared ? "boiler" : "heating";
        tile.tabIndex = 0;
        tile.setAttribute("role", "button");
        return tile;
      }));
      box.children[focused]?.focus();
    });
    const track = root.querySelector(".power-track");
    track.hidden = facts.power === null;
    track.style.setProperty("--power", (facts.power ?? 0) + "%");
    track.setAttribute("aria-valuenow", String(Math.round(facts.power ?? 0)));
    const note = root.querySelector(".note");
    const warning = data.warnings?.[0];
    const text = !heating?.enabled ? "Zdroj tepla vybereš v HEM: Nastavení → Topení a bojler → Sestava." : warning ? "⚠ " + warning
      : data.coil_waits && shared && ev?.boiler_night === true ? "Vodu levněji ohřívá " + (data.source === "pump" ? "čerpadlo" : "kotel") + ", spirála v NT čeká." : "";
    if (note.textContent !== text) note.textContent = text;
    note.toggleAttribute("data-warning", Boolean(warning));
    const news = () => runNews(root.querySelector(".news"), heating?.enabled ? heatingNews(data, facts, ev, states[this.weather], this.forecast) : []);
    // The forecast is asked at most twice an hour.
    if (sky && hass?.callWS && Date.now() - (this.forecastAt ?? 0) > 1800000) {
      this.forecastAt = Date.now();
      readWeather(hass, states[sky.entity]).then((found) => { this.forecast = found; news(); });
    }
    news();
    updateFields(root, { "power-name":facts.status, power:facts.powerText, "weather-now":sky?.now, "weather-name":sky?.name });
  }
}

// A fault says more than a warning that stands beside it.
function faultWords(data) {
  const alarm = data.inverter_alarm_text || (data.inverter_alarm_code ? String(data.inverter_alarm_code) : "");
  return data.inverter_alarm_status === "fault" ? alarm || data.inverter_warning || "" : data.inverter_warning || alarm;
}

// The order of the overview cards is a personal choice of this browser.
const CARD_ORDER_KEY = "hem-card-order";
const CARD_IDS = ["solar", "vehicle", "boiler", "heating", "zones", "extra"];

function storedCardOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(CARD_ORDER_KEY));
    if (Array.isArray(saved)) {
      const order = saved.filter((id) => CARD_IDS.includes(id));
      // The heating takes the place of the boiler it may replace, also in an order stored before it existed.
      if (order.includes("boiler") && !order.includes("heating")) order.splice(order.indexOf("boiler") + 1, 0, "heating");
      return [...new Set([...order, ...CARD_IDS])];
    }
  } catch { /* Storage may be blocked; the default order then applies. */ }
  return [...CARD_IDS];
}

class SmartEnergyCockpit extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" }).innerHTML = deviceStyles + `<style>
      :host { display:block; container-type:inline-size; }
      .layout > div { position:relative; min-width:0; }
      .layout > div:has(> [hidden]), .layout > .extra:not(.filled) { display:none; }
      .layout > div > :not(.grip) { height:100%; }
      .layout > div[data-dragged] { opacity:.65; }
      .grip { position:absolute; top:0; right:0; z-index:5; width:16px; height:16px; padding:0; border:0; border-radius:0;
        background:none; color:#9db8d0; font:13px/1 sans-serif; cursor:grab; touch-action:none; opacity:.6; }
      .grip:hover, .grip:focus-visible { opacity:1; }
      .grip:active { cursor:grabbing; }
      .layout { isolation:isolate; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; grid-auto-rows:auto; align-items:stretch; }
      ::slotted(*) { height:100%; margin:0 !important; }
      @container (max-width:620px) { .layout { grid-template-columns:minmax(0,1fr); } }
      </style><div class="layout">
      <div data-card="solar"><smart-energy-solar></smart-energy-solar></div>
      <div data-card="vehicle"><smart-energy-vehicle></smart-energy-vehicle></div>
      <div data-card="boiler"><smart-energy-boiler></smart-energy-boiler></div>
      <div data-card="heating"><smart-energy-heating hidden></smart-energy-heating></div>
      <div data-card="zones" class="extra"><slot name="zones"></slot></div>
      <div data-card="extra" class="extra"><slot name="extra"></slot></div>
</div>`;
    for (const slot of this.shadowRoot.querySelectorAll("slot"))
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
    root.querySelector("smart-energy-heating").readings = readings;
    const devices = readings.ev?.devices;
    root.querySelector("smart-energy-vehicle").hidden = devices?.has_wallbox === false;
    root.querySelector("smart-energy-boiler").hidden = devices?.has_boiler === false || heatsTank(readings.heating, readings.ev);
    root.querySelector("smart-energy-heating").hidden = readings.heating?.enabled !== true || readings.heating.source === "none";
  }
}


function diagnosticsReadings(hass, config) {
  const states = hass?.states ?? {};
  return {
    ev: states[config?.entity ?? "sensor.smart_energy_ev"]?.attributes,
    boiler: states[config?.boiler_entity ?? "sensor.smart_energy_boiler"]?.attributes,
    outlets: states[config?.outlets_entity ?? "sensor.smart_energy_outlets"]?.attributes,
    heating: states[config?.heating_entity ?? "sensor.smart_energy_heating"]?.attributes,
    states,
  };
}

// One panel built out of sight serves the windows of all cards on dashboards. It is built while the page is quiet
// and then kept, so a window opens at once; while none is open it is not drawn and hears no news.
let spare = null;
function sparePanel(hass) {
  if (spare?.holder && !spare.holder.isConnected) spare = null;
  if (spare) return spare.ready;
  const made = spare = {};
  made.ready = (async () => {
    await import("./energy-panel.js?v=7.7.0");
    const panel = document.createElement("smart-energy-panel");
    panel.route = { path: "/" };
    panel.narrow = window.matchMedia("(max-width: 870px)").matches;
    panel.panel = hass.panels["smart-energy"];
    panel.hass = hass;
    const holder = made.holder = document.createElement("div");
    holder.style.cssText = "position:fixed; width:0; height:0; overflow:hidden";
    holder.hidden = true;
    holder.append(panel);
    // Inside home-assistant, so that its own windows (more info) open from here.
    (document.querySelector("home-assistant")?.shadowRoot ?? document.body).append(holder);
    const dialogs = [...panel.shadowRoot.querySelectorAll(".detail-dialog")];
    for (const dialog of dialogs) {
      dialog.addEventListener("close", () => { holder.hidden = !dialogs.some((other) => other.open); });
    }
    // Another page has no use for a window of the last one. The history also moves when a window of Home Assistant
    // closes over this one, so only a change of the address counts.
    for (const type of ["location-changed", "popstate"]) {
      window.addEventListener(type, () => {
        if (location.pathname !== made.path) dialogs.forEach((dialog) => dialog.open && dialog.close());
      });
    }
    return panel;
  })().catch((error) => {
    if (spare === made) spare = null;
    throw error;
  });
  return made.ready;
}

function buildWhenQuiet(card) {
  if (spare || card.spareTimer) return;
  card.spareTimer = setTimeout(() => {
    card.spareTimer = null;
    if (spare || !card.isConnected || !card.panel) return;
    if (performance.now() - touched < 4000) buildWhenQuiet(card);
    else sparePanel(card.currentHass).catch((error) => console.error(error));
  }, 5000);
}

// A card on a dashboard does for itself what the HEM panel does for the same views.
// After an update an open page keeps running the old code, which may undo what the new one set; it says so and offers a reload.
const LOADED = new URL(import.meta.url).searchParams.get("v");

export function tellIfOld(hass) {
  const url = hass?.panels?.["smart-energy"]?.config?._panel_custom?.module_url;
  const current = url && new URL(url, location.origin).searchParams.get("v");
  if (!LOADED || !current || current === LOADED || document.getElementById("hem-reload")) return;
  const bar = document.createElement("div"), button = document.createElement("button");
  bar.id = "hem-reload";
  bar.setAttribute("role", "alert");
  bar.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;gap:12px;align-items:center;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 16px;border-radius:12px;background:#152032;color:#eaf5ff;box-shadow:0 6px 24px rgba(0,0,0,.45);font:14px/1.4 sans-serif;";
  bar.textContent = `HEM byl aktualizován na ${current}, tahle stránka je ještě stará.`;
  button.type = "button";
  button.textContent = "Obnovit";
  button.style.cssText = "flex:none;border:0;border-radius:8px;padding:8px 14px;background:#177c4a;color:#fff;font:600 14px sans-serif;cursor:pointer;";
  button.addEventListener("click", () => location.reload());
  bar.append(button);
  document.body.append(bar);
}

class SmartEnergyCard extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    // With a height set in a sections view the content scrolls inside the card.
    root.innerHTML = deviceStyles + `<style>:host {display:block; height:100%} ha-card {height:100%; overflow:auto; background:transparent; border:none; box-shadow:none} h2 {margin:0 0 8px; font-size:18px; font-weight:600} h2[hidden] {display:none}</style><ha-card><h2 hidden></h2></ha-card>`;
    this.heading = root.querySelector("h2");
    this.view = document.createElement(this.constructor.viewTag);
    root.querySelector("ha-card").append(this.view);
    const listen = (type, run) => this.view.addEventListener(type, (event) => this.run(() => run(event.detail)));
    listen("hem-charge-profile", (value) => this.choose("ev", value));
    listen("hem-boiler-mode", (value) => this.choose("boiler", value));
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
    this.view.filter = { entities: config.entities ?? [], hide: config.hide ?? [], activeOnly: config.active_only === true, sort: config.sort };
    const columns = Math.round(Number(config.columns) || 0);
    // The chosen number of columns is kept while a row still has room for its name and watts;
    // without one the smallest width of a row decides.
    this.view.style.setProperty("--tile-min", (columns > 0 ? 180 : Math.max(300, Number(config.tile_width) || 300)) + "px");
    if (columns > 0) this.view.style.setProperty("--columns", columns);
    else this.view.style.removeProperty("--columns");
    this.update();
  }

  set hass(value) {
    this.currentHass = value;
    tellIfOld(value);
    if (this.detail && !this.detail.parentElement.hidden) this.detail.hass = value;
    if (this.constructor.viewTag !== "smart-energy-appliances") buildWhenQuiet(this);
    paceDraw(this, () => this.update());
  }

  get panel() {
    return this.currentHass?.panels?.["smart-energy"]?.config;
  }

  // The very dialogs of the HEM panel.
  async openDetail(name) {
    if (this.opening || !this.panel) return;
    this.opening = true;
    try {
      const panel = await sparePanel(this.currentHass);
      const dialog = panel.shadowRoot.querySelector('.detail-dialog[data-detail="' + (name === "heating-program" ? "heating" : name.split(":")[0]) + '"]');
      if (!dialog) throw new Error("Neznámý detail: " + name);
      this.detail = panel;
      spare.path = location.pathname;
      panel.parentElement.hidden = false;
      panel.hass = this.currentHass;
      panel.cockpit.dispatchEvent(new CustomEvent("hem-open-detail", { detail: name }));
    } catch (error) {
      console.error(error);
      history.pushState(null, "", "/smart-energy");
      window.dispatchEvent(new CustomEvent("location-changed"));
    } finally {
      this.opening = false;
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
      heating_entity: panel?.diagnostics?.heating,
    });
    // Buttons are offered to whoever may use them; the server refuses everybody else anyway.
    const inner = this.view.shadowRoot?.querySelectorAll("smart-energy-solar, smart-energy-vehicle, smart-energy-boiler, smart-energy-heating") ?? [];
    for (const part of inner.length ? inner : [this.view]) {
      part.toggleAttribute("panel-controls", this.config.controls !== false && Boolean(panel?.entry_id)
        && this.currentHass.user?.is_admin !== false);
    }
    this.view.data = readings;
    this.view.hass = this.currentHass;
    this.view.readings = { ...readings, hass: this.currentHass,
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
  columns: { label: "Nejvíc sloupců vedle sebe (0 = podle šířky)", initial: 0,
    selector: { number: { min: 0, max: 8, step: 1, mode: "slider" } } },
  tile_width: { label: "Nejmenší šířka řádku (když sloupce nejsou dané)", selector: { number: { min: 300, max: 600, step: 10, mode: "slider", unit_of_measurement: "px" } }, initial: 300 },
  zones: { label: "Jen vybrané TH zóny (prázdné = všechny)" },
  zone_sort: { label: "Řazení", initial: "default", selector: { select: { mode: "dropdown", options: [
    { value: "default", label: "Jako v HEM" }, { value: "name", label: "Podle názvu" },
    { value: "humidity", label: "Nejvlhčí první" }, { value: "temperature", label: "Nejchladnější první" },
    { value: "chosen", label: "V pořadí výběru" }] } } },
  advice: { label: "Rada k větrání a stav okna", selector: { boolean: {} }, initial: true },
  dryer_icon: { label: "Ikona odvlhčovače", selector: { boolean: {} }, initial: true },
  airing_time: { label: "Čas posledního větrání", selector: { boolean: {} }, initial: true },
  ai_lines: { label: "Věty od AI o domě nad zónami", selector: { boolean: {} }, initial: true },
  ai_show: { label: "Jak se věty mění", initial: "roll", selector: { select: { mode: "dropdown", options: [
    { value: "roll", label: "Rotující text" }, { value: "blink", label: "Přeblikávání" },
    { value: "all", label: "Všechny najednou" }] } } },
};
const cardFields = {
  "smart-energy-solar-card": ["title"],
  "smart-energy-vehicle-card": ["title", "controls", "stats", "tiles"],
  "smart-energy-boiler-card": ["title", "controls", "tiles"],
  "smart-energy-heating-card": ["title", "controls", "tiles"],
  "smart-energy-zones-card": ["title", "zones", "zone_sort", "columns", "advice", "dryer_icon", "airing_time", "ai_lines", "ai_show"],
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
    const zones = (this.currentHass.states["sensor.smart_energy_heating"]?.attributes.rooms ?? [])
      .filter(({ id }) => id !== "*").map(({ id, name }) => ({ value: id, label: name }));
    this.form.schema = names.map((name) => ({ name,
      selector: name === "zones" ? { select: { multiple: true, mode: "list", options: zones } }
        : name === "hide" ? { select: { multiple: true, mode: "dropdown", options: all } } : name === "entities" && outlets.length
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

class SmartEnergyHeatingCard extends SmartEnergyCard {
  static viewTag = "smart-energy-heating";
  getCardSize() { return 5; }
}

class SmartEnergyZonesCard extends SmartEnergyCard {
  static viewTag = "smart-energy-zones";
  getCardSize() { return 3; }

  // The same card as on the overview; in the footer of a view it floats over the other cards and hides them.
  constructor() {
    super();
    const look = document.createElement("template"), frame = document.createElement("section");
    look.innerHTML = deviceStyles + `<style>${zonesFrame} .overview-zones { position:relative; z-index:0; padding:6px; } .overview-zones .zone-ai { margin:6px 6px 0; } .overview-zones .zone-cards { padding:6px; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); }</style>` + zonesSky;
    frame.className = "overview-zones";
    frame.append(...this.view.shadowRoot.childNodes);
    this.view.shadowRoot.append(look.content, frame);
  }

  setConfig(config) {
    super.setConfig(config);
    this.view.options = config;
  }
}

for (const [view, viewClass, type, cardClass, name, description] of [
  ["smart-energy-solar", SmartEnergySolar, "smart-energy-solar-card", SmartEnergySolarCard,
    "HEM · Solár, měnič a ATS", "Toky FVE, baterie, sítě a bypassu celého domu."],
  ["smart-energy-vehicle", SmartEnergyVehicle, "smart-energy-vehicle-card", SmartEnergyVehicleCard,
    "HEM · Auto a wallbox", "Stav baterie auta, kabel, tok energie a údaje wallboxu."],
  ["smart-energy-boiler", SmartEnergyBoiler, "smart-energy-boiler-card", SmartEnergyBoilerCard,
    "HEM · Bojler", "Teplota vody, příkon a animace ohřevu."],
  ["smart-energy-heating", SmartEnergyHeating, "smart-energy-heating-card", SmartEnergyHeatingCard,
    "HEM · Topení", "Kotel nebo tepelné čerpadlo, teplá voda a topení."],
  ["smart-energy-zones", null, "smart-energy-zones-card", SmartEnergyZonesCard,
    "HEM · TH zóny", "Teplota, vlhkost, okna, větrání a odvlhčovače po místnostech."],
]) {
  if (viewClass && !customElements.get(view)) customElements.define(view, viewClass);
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

// Drawings for names the types do not cover, told apart by the icon HEM would otherwise show.
const ART_OF_ICON = { "mdi:washing-machine":"washer", "mdi:air-humidifier":"dehumidifier", "mdi:kettle":"kettle", "mdi:dishwasher":"dishwasher",
  "mdi:tumble-dryer":"tumbler", "mdi:fridge-outline":"fridge", "mdi:stove":"oven", "mdi:satellite-variant":"satellite", "mdi:toaster":"toaster",
  "mdi:pump":"pump", "mdi:radiator":"heating" };

// Which of HEM's drawings stands for an appliance; null where someone chose an icon of their own, which then stays.
export function applianceArt(config, name, attributes) {
  const kind = config.kind !== "other" && Object.hasOwn(ART, config.kind) ? config.kind : null;
  // The editor stores an icon by the type or by the name, so such an icon stands for a drawing.
  if (config.icon && config.icon !== "mdi:power-socket-eu") {
    if (kind && (applianceTypes[kind]?.icon === config.icon || ART_OF_ICON[config.icon] === kind)) return kind;
    return ART_OF_ICON[config.icon] ?? Object.keys(applianceTypes).find((key) => applianceTypes[key].icon === config.icon) ?? null;
  }
  if (kind) return kind;
  const guessed = guessType(name);
  if (guessed !== "other") return guessed;
  const [icon] = applianceLook(name, attributes);
  return ART_OF_ICON[icon] ?? (icon === "mdi:power-socket-eu" ? "other" : null);
}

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

// Since the given moment: how often the appliance started, when last, how long it ran and its highest power.
// Without a meter the graph is drawn from when the device ran and the draw HEM's estimate gives it.
export function estimateStates(states, watts) {
  return states.map(({ state, last_changed }) => ({ last_changed,
    state:["unavailable", "unknown"].includes(state) ? "" : state === "off" ? "0" : String(watts) }));
}

export function powerRuns(points, from, to, threshold = 5) {
  let on = false, starts = 0, last = null, peak = null, peakAt = null, ran = 0;
  for (const [index, [time, watts]] of points.entries()) {
    if (watts === null) continue;
    const now = watts > threshold;
    if (now) ran += Math.max(0, Math.min(to, points[index + 1]?.[0] ?? to) - Math.max(from, time));
    if (time >= from) {
      if (now && !on) { starts += 1; last = time; }
      if (peak === null || watts > peak) { peak = watts; peakAt = time; }
    }
    on = now;
  }
  return { starts, last, peak, peakAt, seconds:ran / 1000 };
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
  const left = 78;
  const bottom = height - 31;
  const right = width - 18;
  const maximum = points.reduce((max, [, watts]) => Math.max(max, watts ?? 0), 0);
  const targetStep = (maximum > 0 ? Math.max(maximum, 0.001) : 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = ([1, 2, 2.5, 5].find((factor) => factor * magnitude >= targetStep) ?? 10) * magnitude;
  const tickCount = Math.ceil(maximum / step) || 4;
  const ceiling = tickCount * step;
  const unit = ceiling >= 1000 ? 1000 : 1;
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
    ctx.fillText(axisFormat.format(watts / unit) + (unit === 1 ? " W" : " kW"), 3, row + 5, left - 11);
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

// "≈ zbývá 42 min" under a washer at work; nothing until one of its programmes was seen to the end.
export function jobLeft(job) {
  if (job?.running_s == null || job.remaining_s == null) return "";
  return job.remaining_s < 60 ? "≈ končí" : "≈ zbývá " + duration(Math.round(job.remaining_s / 60) * 60);
}

// How full the ring round an appliance is: the share of a programme, all of it while it just draws.
function ringOf(job, drawing) {
  if (job?.running_s != null && job.remaining_s != null) {
    return Math.round(job.running_s / Math.max(1, job.running_s + job.remaining_s) * 100);
  }
  return drawing ? 100 : 0;
}

// What the window of an appliance with a meter says: how long the run going on still takes and how the last one went.
export function jobView(job, now = new Date()) {
  const last = job.last;
  const time = (at) => new Date(at * 1000).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" });
  const day = (at) => {
    const ago = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at * 1000).setHours(0, 0, 0, 0)) / 86400000);
    return ago === 0 ? "dnes" : ago === 1 ? "včera" : new Date(at * 1000).toLocaleDateString("cs-CZ", { day:"numeric", month:"numeric" });
  };
  let left = null, note = "";
  if (job.running_s != null) {
    note = "Běží " + (job.running_s < 60 ? "< 1 min" : duration(Math.floor(job.running_s / 60) * 60));
    if (job.remaining_s != null) {
      const minutes = Math.round(job.remaining_s / 60);
      if (job.remaining_s < 60) left = ["končí", ""];
      else {
        left = minutes < 60 ? [String(minutes), "min do konce"]
          : [Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0"), "h do konce"];
        note += " · hotovo kolem " + time(now.getTime() / 1000 + job.remaining_s);
      }
    } else if (job.programme) note += " · kolik zbývá, ukáže po prvním doběhnutém cyklu";
  } else if (!last) note = "Poslední " + (job.programme ? "cyklus" : "běh") + " se ukáže po prvním doběhnutí.";
  return {
    left, note, lastTitle: job.programme ? "Poslední cyklus" : "Poslední běh",
    last: !last ? [] : [day(last.end) + " " + time(last.start), duration(last.seconds),
      ...(last.kwh == null ? [] : [energy(last.kwh)]), ...(last.kc == null ? [] : [crowns(last.kc, last.kc < 10 ? 1 : 0)])],
  };
}

class SmartEnergyAppliances extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = deviceStyles + `
      <style>
        :host { display:block; min-width:0; color:#f1f7fd; font:inherit; }
        *, *::before, *::after { box-sizing:border-box; }
        .card { padding:16px; border:1px solid #2b3544; border-radius:16px; background:#10151d; box-shadow:0 12px 24px #070d1840; }
        header { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:2px 8px; }
        .card > header { padding-bottom:8px; border-bottom:1px solid #ffffff2b; }
        h2 { font-size:16px; margin:0; }
        .count, .note { color:#93a8bf; font-size:12px; }
        ul { display:grid; grid-template-columns:repeat(auto-fill,minmax(max(min(100%,var(--tile-min,300px)),
          calc((100% - (var(--columns,99) - 1) * 16px) / var(--columns,99))),1fr));
          align-content:start; column-gap:16px; list-style:none; margin:0; padding:0; }
        li { min-width:0; }
        .card > ul.panel { padding:2px 9px; border:1px solid #456581; border-radius:14px; background:radial-gradient(ellipse at 60% 40%,#243f56,#121f30 76%); box-shadow:inset 0 0 22px #09131fb0; }
        .card > header + ul.panel { margin-top:8px; }
        li.group { grid-column:1 / -1; padding:10px 0 2px; font-size:10px; letter-spacing:.09em; text-transform:uppercase; color:#93a8bf; }
        /* As the fourth overview card: the others give the height, more appliances than fit are scrolled. */
        :host([slot]) .card { position:relative; height:100%; min-height:300px; padding:10px; border-top-right-radius:0; }
        :host([slot]) .card > header { flex-wrap:nowrap; padding-right:18px; }
        :host([slot]) .count { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        :host([slot]) .card > ul { position:absolute; margin:0; top:44px; right:10px; bottom:10px; left:10px; overflow-y:auto; overscroll-behavior:contain;
          scrollbar-width:thin; scrollbar-color:#456581 transparent; }
        :host([slot][hide-header]) .card > ul { top:10px; }
        :host([hide-header]) .card > header { display:none; }
        /* One appliance, one row: its drawing, what it does, what it takes. The line under it is the programme. */
        .appliance { position:relative; display:flex; align-items:center; gap:10px; width:100%; min-height:52px; padding:6px 4px 8px;
          border:0; border-bottom:1px solid #ffffff17; color:inherit; background:none; font:inherit; text-align:left; cursor:pointer; }
        .appliance:hover { background:#ffffff0d; }
        .appliance:focus-visible, .close:focus-visible { outline:2px solid #93dfff; outline-offset:-2px; }
        .emblem { position:relative; flex:none; display:grid; place-items:center; width:40px; height:40px; color:var(--glyph); --art-size:38px; }
        ha-icon { --mdc-icon-size:28px; }
        @keyframes drawing { 50% { opacity:.25; } }
        .appliance[data-drawing] .emblem > ha-icon:not(.warning) { animation:drawing 1.2s ease-in-out infinite; }
        @media (prefers-reduced-motion:reduce) { .appliance .emblem > ha-icon { animation:none !important; } }
        ${artStyles}
        .mid { flex:1; min-width:0; }
        .name, .sub { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .name { font-size:14px; font-weight:500; }
        .sub { font-size:11px; line-height:15px; color:#93a8bf; }
        .appliance[data-drawing] .phase::before { content:""; display:inline-block; width:6px; height:6px; margin-right:5px;
          border-radius:50%; background:var(--glyph); vertical-align:1px; }
        .run:not(:empty)::before, .reading:not(:empty)::before, .cost:not(:empty)::before { content:"·"; margin:0 4px; }
        .figures { flex:none; text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
        .demand { display:block; font-size:18px; line-height:22px; font-weight:300; }
        .demand[data-stale] { color:#b9cadb; }
        .money { display:block; font-size:11px; line-height:15px; color:#93a8bf; }
        .bar { position:absolute; left:0; bottom:-1px; width:calc(var(--ring,0) * 1%); height:2px; background:var(--glyph); }
        .appliance[data-rest] .name, .appliance[data-rest] .demand, .appliance[data-rest] .emblem { color:#8493a5; }
        .appliance[data-rest] .art { --glyph:#6f7d8f; --art-ink:#8493a5; }
        .emblem .warning { display:none; position:absolute; top:-5px; right:-5px; --mdc-icon-size:17px; color:#ffb020; }
        .appliance[data-alert] .emblem .warning { display:block; }
        .appliance[data-alert] .phase { color:#ffb020; }
        .mode-panel { margin:0 0 14px; }
        dialog .mode-panel { border:0 !important; background:none !important; box-shadow:none !important; }
        .buttons { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; border:1px solid #ffffff2b; border-radius:30px; overflow:hidden; }
        .mode-button { padding:9px; border:0; color:#dcebf8; background:none; cursor:pointer; font:inherit; font-weight:500; }
        .mode-button[aria-pressed="true"] { background:#eaf5ff; color:#10151d; }
        .mode-button:disabled { cursor:default; opacity:.6; }
        .mode-note { margin:6px 0 0; font-size:11px; text-align:center; color:#93a8bf; }
        .mode-note:empty, .history-note:empty { display:none; }
        dialog { width:min(calc(100vw - 28px),420px); max-height:calc(100dvh - 28px); overflow:auto; box-sizing:border-box;
          padding:20px 18px; color:#f1f7fd; border:1px solid #2b3544; border-radius:10px; box-shadow:0 24px 60px #000c; background:#10151d; }
        .top { display:flex; align-items:center; gap:12px; margin:0 0 16px; }
        .top > div { flex:1; min-width:0; }
        .badge { flex:none; display:grid; place-items:center; width:56px; height:56px; color:var(--glyph); --art-size:52px; }
        .badge ha-icon { --mdc-icon-size:40px; }
        .rules-panel { margin:0 0 14px; padding:10px 12px; border-radius:14px; border:1px solid #456581; background:#0b1b2b99;
          box-shadow:inset 0 2px 6px #02070d88; }
        .rules-panel h4 { margin:0 0 8px; font-size:13px; }
        .rules-panel ol { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
        .rules-panel li { padding:8px 11px; border-radius:10px; border:1px solid #6d94b544; font-size:13px; line-height:1.4;
          background:linear-gradient(150deg,#22405a,#122437 70%); box-shadow:inset 0 1px 1px #d8efff22,0 3px 6px #02070d88; }
        .rules-panel li[data-active] { border-color:#3fbf7f; box-shadow:inset 3px 0 0 #3fbf7f,0 3px 8px #02070d99; }
        dialog::backdrop { background:#060b14bd; }
        dialog h3 { margin:0; font-size:19px; overflow-wrap:anywhere; }
        .close { flex:none; align-self:flex-start; width:36px; height:36px; padding:0; border-radius:50%; background:#16263a;
          color:inherit; border:1px solid #46617c; cursor:pointer; font:inherit; }
        .appliance-summary { display:flex; flex-wrap:wrap; gap:2px 6px; margin:4px 0 0; color:#93a8bf; font-size:13px; }
        .live-power:not(:empty)::before { content:"· "; }
        .live-power { font-weight:400; }
        .decision { color:#ffd69b; }
        canvas { display:block; width:100%; height:auto; }
        .hero { margin:0 0 6px; }
        .hero p { margin:0; }
        .hero strong { margin-right:10px; font-size:70px; line-height:1; font-weight:200; color:var(--glyph);
          font-variant-numeric:tabular-nums; }
        .hero-top span { color:#93a8bf; font-size:13px; }
        .job-bar { height:3px; margin:6px 0 0; overflow:hidden; background:#ffffff1f; }
        .job-bar i { display:block; height:100%; background:var(--glyph,#85deff); }
        .hero .job-note { margin:6px 0 0; font-size:12px; color:#b8cbdc; }
        .job-note:empty, .week-note:empty { display:none; }
        .facts div, .last-run { display:flex; justify-content:space-between; align-items:baseline; gap:12px; padding:8px 0;
          border-bottom:1px solid #ffffff17; font-size:13px; }
        .facts span { color:#93a8bf; }
        .facts b { font-weight:500; white-space:nowrap; font-variant-numeric:tabular-nums; }
        .facts { margin:0; }
        .last-run { margin:0; }
        .last-run div { text-align:right; font-variant-numeric:tabular-nums; }
        .plot, .week-panel { margin:14px 0 14px; }
        dialog h4 { display:flex; justify-content:space-between; gap:8px; margin:0 0 6px; font-size:11px; letter-spacing:.08em;
          text-transform:uppercase; color:#93aac1; }
        dialog .last-run h4 { margin:0; font-size:13px; font-weight:400; letter-spacing:0; text-transform:none; white-space:nowrap; }
        dialog h4 em { font-style:normal; font-weight:400; letter-spacing:0; text-transform:none; color:#f1f7fd; }
        .week { display:grid; grid-template-columns:repeat(7,1fr); gap:8px; align-items:end; text-align:center; font-size:10px; color:#93aac1; }
        .week i { display:block; margin:2px 0 3px; border-radius:4px; background:#ffffff2b; }
        .week div:last-child i { background:var(--glyph,#85deff); }
        .week-note { margin:6px 0 0; font-size:12px; color:#b8cbdc; }
        [hidden] { display:none !important; }
      </style>${skyStyles}
      <section class="card" aria-label="Přehled spotřebičů">
        <header><h2>Spotřebiče</h2><span class="count"></span></header>
        <ul class="panel"></ul>
      </section>
      <dialog aria-labelledby="appliance-title">
        <header class="top">
          <span class="badge"><ha-icon aria-hidden="true"></ha-icon><span class="art" hidden></span></span>
          <div><h3 id="appliance-title"></h3><p class="appliance-summary"><span class="live-phase"></span><strong class="live-power"></strong></p></div>
          <button class="close" type="button" aria-label="Zavřít">✕</button>
        </header>
        <section class="hero" hidden>
          <p class="hero-top"><strong></strong><span></span></p>
          <div class="job-bar"><i></i></div>
          <p class="job-note"></p>
        </section>
        <div class="facts" hidden></div>
        <section class="last-run" hidden><h4></h4><div></div></section>
        <section class="plot">
          <h4><span>Příkon za 24 hodin</span><em></em></h4>
          <p class="note history-note" role="status"></p>
          <canvas width="720" height="250" role="img" aria-label="Historie příkonu ve wattech" hidden></canvas>
        </section>
        <section class="week-panel" hidden><h4><span>Posledních 7 dní</span><em></em></h4><div class="week"></div><p class="week-note"></p></section>
        <section class="mode-panel" aria-label="Řízení zásuvky" hidden>
          <div class="buttons" role="group" aria-label="Ovládání spotřebiče">
            ${[["on", "ON"], ["rules", "RULES"], ["off", "OFF"]].map(([value, label]) =>
              `<button class="mode-button" type="button" data-mode="${value}">${label}</button>`).join("")}
          </div>
          <p class="mode-note current-mode"></p><p class="mode-note decision"></p><p class="mode-note save-status" role="status"></p>
        </section>
        <section class="rules-panel" hidden><h4>Pravidla</h4><ol></ol></section>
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
    showSky(states);
    this.outletDecision = outletDecision;
    this.outletAutomationPaused = ev?.interventions_active === false || ev?.modes?.control_outlets === false;
    const entries = [];
    if (ev?.indicator && ev.devices?.has_wallbox !== false) entries.push({
      id: "ev", name: "Wallbox", look: ["mdi:ev-station", "#91e9a1"], art: "wallbox",
      indicator: ev.indicator, watts: ev.ev_w ?? ev.ev_w_last, stats: ev.statistics, sensor: ev.power_sensor ?? powerEntities.ev,
      meterStatus: ev.ev_w == null && Number.isFinite(ev.ev_w_last) ? "stale" : undefined,
    });
    const showBoiler = ev?.devices?.has_boiler !== false;
    if (showBoiler && boiler?.indicator && boiler.heating != null) entries.push({
      id: "boiler", name: "Bojler", look: ["mdi:water-boiler", "#ffbd83"], art: "heater",
      indicator: boiler.indicator, watts: boiler.boiler_w, stats: boiler.statistics, sensor: boiler.power_sensor ?? powerEntities.boiler,
      cost: boiler.cost_today, saved: boiler.saved_today,
    });
    for (const device of outlets?.outlets ?? []) {
      if (device.linked_boiler && boiler?.indicator && boiler.heating != null) continue;
      const attributes = states[device.entity]?.attributes ?? {};
      const config = device.automation ?? {};
      const name = config.name || attributes.friendly_name || device.entity;
      const look = applianceLook(name, attributes);
      if (config.icon) look[0] = config.icon;
      const art = applianceArt(config, name, attributes);
      if (art) look[1] = ART[art][0];
      if (config.icon_color) look[1] = config.icon_color;
      entries.push({
        id: device.entity, name, device, look, art, program: applianceProgram(config, states, device.on ? device.measured_w : null),
        indicator: device.indicator ?? { active: Boolean(device.on), glow: Boolean(device.on) },
        watts: device.measured_w ?? device.last_measured_w, stats: device.statistics, sensor: device.power_sensor,
        meterStatus: device.meter_status, age: device.power_age_s, reading: thermostatReading(config, states),
        alert: applianceAlert(config, states), cost: device.cost_today, saved: device.saved_today,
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
    // Without an order of its own the list says first what runs, then what rests, then what is off.
    const drawing = (entry) => !["stale", "waiting"].includes(entry.meterStatus) && entry.watts > 5;
    const groupOf = (entry) => drawing(entry) ? 0 : ["Vypnuto", "Nedostupné"].includes(appliancePhase(entry)[0]) ? 2 : 1;
    this.states = states;
    const kwhToday = (entry) => entry.stats?.today_kwh;
    // What has used the most today leads its group.
    const most = (entry) => { const value = kwhToday(entry); return Number.isFinite(value) ? value : 0; };
    if (!order) entries.sort((a, b) => groupOf(a) - groupOf(b) || most(b) - most(a) || byName(a, b));
    this.entries = new Map(entries.map((entry) => [entry.id, entry]));
    const kwh = known_sum(entries.map(kwhToday));
    this.count.textContent = !total ? "Čekám na stavy" : activeOnly && !entries.length ? "Vše v klidu" : [
      "běží " + entries.filter(drawing).length + " z " + total, Number.isFinite(kwh) ? "dnes " + energy(kwh) : "",
      priced("", known_sum(entries.map((entry) => entry.cost)), known_sum(entries.map((entry) => entry.saved))),
    ].filter(Boolean).join(" · ");
    for (const [id, row] of this.tiles) {
      if (!this.entries.has(id)) {
        row.item.remove();
        this.tiles.delete(id);
      }
    }
    const wanted = [];
    let group = null;
    for (const entry of entries) {
      if (!this.tiles.has(entry.id)) this.tiles.set(entry.id, this.makeTile(entry.id));
      const { item, button, icon, drawn, name, demand, phase, today, cost, run, reading } = this.tiles.get(entry.id);
      if (!order && groupOf(entry) !== group) {
        group = groupOf(entry);
        wanted.push(this.heading(group));
      }
      wanted.push(item);
      const [status] = appliancePhase(entry);
      name.textContent = entry.name;
      phase.textContent = status === "Měření chybí" ? "---" : status;
      reading.textContent = entry.reading || jobLeft(entry.device?.job);
      const stale = entry.meterStatus === "stale" || entry.meterStatus === "waiting";
      const watts = display(entry.watts, "W");
      const used = Number.isFinite(entry.stats?.today_kwh) ? energy(entry.stats.today_kwh, entry.stats.estimated) : "—";
      today.textContent = used === "—" && !entry.sensor ? "bez měření" : used;
      cost.textContent = priced("", entry.cost, entry.saved);
      const running = Number.isFinite(entry.stats?.today_s) ? duration(entry.stats.today_s) : "";
      // The time left or the humidity says more than how long it has run today, and both do not fit.
      run.textContent = !reading.textContent && entry.stats?.today_s > 0 ? "v provozu " + running : "";
      button.title = [entry.name, status, ...(entry.reading ? [entry.reading] : []), (stale ? "Naposledy " : "") + watts,
        ...(used === "—" ? [] : ["dnes " + priced(used, entry.cost, entry.saved)]), ...(running ? ["v provozu " + running] : [])].join(" · ");
      button.setAttribute("aria-label", button.title + " · zobrazit detail");
      button.style.setProperty("--glyph", entry.look[1]);
      button.toggleAttribute("data-alert", Boolean(entry.alert));
      icon.setAttribute("icon", entry.look[0]);
      icon.hidden = Boolean(entry.art);
      showArt(drawn, entry.art);
      demand.toggleAttribute("data-stale", stale);
      button.toggleAttribute("data-drawing", drawing(entry));
      button.toggleAttribute("data-rest", !drawing(entry));
      button.style.setProperty("--ring", ringOf(entry.device?.job, drawing(entry)));
      demand.textContent = (stale && Number.isFinite(entry.watts) ? "~ " : entry.device?.estimated ? "≈ " : "") + watts;
    }
    wanted.forEach((node, index) => {
      if (this.list.children[index] !== node) this.list.insertBefore(node, this.list.children[index] ?? null);
    });
    while (this.list.children.length > wanted.length) this.list.lastElementChild.remove();
    if (this.dialog.open) this.updateDetailState(this.entries.get(this.openId));
  }

  heading(group) {
    this.headings ??= ["Právě běží", "V klidu", "Vypnuto"].map((text) =>
      Object.assign(document.createElement("li"), { className:"group", textContent:text }));
    return this.headings[group];
  }

  makeTile(id) {
    const item = document.createElement("li");
    const make = (tag, className, ...children) => {
      const element = Object.assign(document.createElement(tag), { className });
      element.append(...children);
      return element;
    };
    const icon = document.createElement("ha-icon");
    icon.setAttribute("aria-hidden", "true");
    const drawn = make("span", "art");
    drawn.hidden = true;
    const warning = make("ha-icon", "warning");
    warning.setAttribute("icon", "mdi:alert");
    const [name, phase, run, reading, demand, today, cost] = ["name", "phase", "run", "reading", "demand", "used", "cost"]
      .map((part) => make("span", part));
    const button = make("button", "appliance", make("span", "emblem", icon, drawn, warning),
      make("span", "mid", name, make("span", "sub", phase, run, reading)),
      make("span", "figures", demand, make("span", "money", today, cost)), make("span", "bar"));
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => this.openDetails(this.entries.get(id)));
    item.append(button);
    return { item, button, icon, drawn, name, demand, phase, today, cost, run, reading };
  }

  updateDetailState(entry) {
    const [phase] = entry ? appliancePhase(entry) : ["Spotřebič už není dostupný"];
    const watts = entry?.watts;
    const last = ["stale", "waiting"].includes(entry?.meterStatus);
    const powerLabel = Number.isFinite(watts) ? (last ? "Naposledy " : "") + display(watts, "W") : "";
    const power = this.dialog.querySelector(".live-power");
    power.textContent = powerLabel;
    power.title = last && Number.isFinite(entry?.age) ? "Stáří měření " + duration(entry.age) : "";
    this.dialog.querySelector(".live-phase").textContent = phase;
    if (entry) {
      const badge = this.dialog.querySelector(".badge");
      const icon = badge.querySelector("ha-icon");
      icon.setAttribute("icon", entry.look[0]);
      icon.hidden = Boolean(entry.art);
      showArt(badge.querySelector(".art"), entry.art);
      badge.toggleAttribute("data-drawing", !last && watts > 5);
    }
    this.drawJob(entry);
    this.drawDay(entry);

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
    this.dialog.querySelector(".buttons").hidden = !canChange;
    this.modeButtons.forEach((button) => {
      button.hidden = !canChange;
      button.disabled = locked || this.savingMode === true;
      button.setAttribute("aria-pressed", String(canChange && !locked && button.dataset.mode === current));
    });
  }

  drawJob(entry) {
    const hero = this.dialog.querySelector(".hero");
    const last = this.dialog.querySelector(".last-run");
    const job = entry?.device?.job;
    const view = job ? jobView(job) : null;
    hero.hidden = !entry;
    last.hidden = !view?.last.length;
    if (!entry) return;
    const stale = ["stale", "waiting"].includes(entry.meterStatus);
    const watts = entry.watts;
    // The time left is what one wants to know of a programme, otherwise what it takes.
    const [big, unit] = view?.left ?? (Number.isFinite(watts)
      ? [Math.round(watts).toLocaleString("cs-CZ"), stale ? "W naposledy" : "W právě teď"] : ["—", "bez měření příkonu"]);
    hero.querySelector("strong").textContent = big;
    hero.querySelector(".hero-top span").textContent = unit;
    hero.querySelector(".job-note").textContent = view?.note ?? "";
    hero.querySelector(".job-bar i").style.width = ringOf(job, !stale && watts > 5) + "%";
    if (!view) return;
    last.querySelector("h4").textContent = view.lastTitle;
    last.querySelector("div").textContent = view.last.join(" · ");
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

  // Seven days of consumption from the recorder: an energy meter where there is one, else the power average.
  async loadWeek(entry, hasPower, token) {
    try {
      let meter = entry.device?.automation?.energy;
      if (!meter) {
        const prefs = await this.hass.callWS({ type:"energy/get_prefs" });
        meter = (prefs.device_consumption ?? []).find((row) =>
          entry.sensor && row.stat_rate === entry.sensor || row.name === entry.name)?.stat_consumption;
      }
      if (!meter && !hasPower) return;
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - 6);
      const id = meter ?? entry.sensor;
      const rows = await this.hass.callWS({ type:"recorder/statistics_during_period", start_time:start.toISOString(),
        statistic_ids:[id], period:"day", types:[meter ? "change" : "mean"],
        units:meter ? { energy:"kWh" } : { power:"W" } });
      const costId = costSensor(entry.id), savedId = costSensor(entry.id, "savings");
      const spent = await this.hass.callWS({ type:"recorder/statistics_during_period", start_time:start.toISOString(),
        statistic_ids:[costId, savedId], period:"day", types:["change"] }).catch(() => ({}));
      const onDay = (list, day) => (list ?? []).find((item) => new Date(item.start).toDateString() === day.toDateString());
      const costs = [], savings = [];
      const week = Array.from({ length:7 }, (_, index) => {
        const day = new Date(start);
        day.setDate(day.getDate() + index);
        costs.push(onDay(spent[costId], day)?.change ?? null);
        savings.push(onDay(spent[savedId], day)?.change ?? null);
        const row = onDay(rows[id], day);
        if (!row) return null;
        if (meter) return Number.isFinite(row.change) ? Math.max(0, row.change) : null;
        const hours = index === 6 ? (Date.now() - day.getTime()) / 3600000 : 24;
        return Number.isFinite(row.mean) ? row.mean * hours / 1000 : null;
      });
      if (token !== this.request || week.every((value) => value === null)) return;
      this.day.week = week;
      this.day.costs = costs;
      this.day.savings = savings;
      this.day.estimated = !meter;
      this.drawDay(this.entries.get(this.openId) ?? entry);
    } catch {
      // Without statistics the tile is simply not shown.
    }
  }

  drawDay(entry) {
    if (!entry) return;
    const { runs, week, costs, savings, estimated } = this.day ?? {};
    const number = (value, digits) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits:digits }).format(value);
    const kwh = (value) => number(value, value < 10 ? 2 : 1);
    const clock = (time) => new Date(time).toLocaleTimeString("cs-CZ", { hour:"2-digit", minute:"2-digit" });
    const make = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
    // The plug's own energy meter is better than HEM's estimate from the power.
    const metered = week && !estimated && week[6] !== null;
    const used = metered ? { kwh:week[6], estimated:false }
      : entry.device ? usedToday(entry.device)
        : { kwh:entry.stats?.today_kwh, estimated:entry.stats?.estimated };
    const ran = runs ? runs.seconds : entry.stats?.today_s;
    const money = priced("", entry.cost, entry.saved);
    const facts = [
      ...(Number.isFinite(used.kwh) ? [["Dnes", (used.estimated ? "≈ " : "") + kwh(used.kwh) + " kWh"]] : []),
      ...(money ? [["Cena dnes", money]] : []),
      ...(Number.isFinite(ran) && ran > 0 ? [["V provozu", duration(Math.round(ran))]] : []),
      ...(runs ? [["Sepnutí", number(runs.starts, 0) + " ×"]] : []),
      // What the appliance's own power has taught its notices so far.
      ...(entry.device?.learned?.seen ? [["Naučeno", [`běžně ${number(entry.device.learned.work, 0)} W`,
        entry.device.learned.pauses?.length ? `pauzy do ${duration(Math.max(...entry.device.learned.pauses))}` : "",
        entry.device.learned.seen < 3600 ? "ještě se učí" : ""].filter(Boolean).join(" · ")]] : []),
    ];
    const strip = this.dialog.querySelector(".facts");
    strip.hidden = !facts.length;
    strip.replaceChildren(...facts.map(([label, value]) => {
      const box = document.createElement("div");
      box.append(make("span", label), make("b", value));
      return box;
    }));
    this.dialog.querySelector(".plot em").textContent = runs?.peak > 0
      ? "nejvíc " + number(runs.peak, 0) + " W v " + clock(runs.peakAt) : "";
    const panel = this.dialog.querySelector(".week-panel");
    panel.hidden = !week;
    if (!week) return;
    const total = week.reduce((sum, value) => sum + (value ?? 0), 0);
    const high = Math.max(...week.map((value) => value ?? 0));
    panel.querySelector("em").textContent = (estimated ? "≈ " : "") + kwh(total) + " kWh";
    panel.querySelector(".week").replaceChildren(...week.map((value, index) => {
      const column = document.createElement("div");
      const bar = document.createElement("i");
      bar.style.height = Math.max(3, high > 0 ? (value ?? 0) / high * 40 : 0) + "px";
      column.append(make("span", value === null ? "—" : kwh(value)), bar, make("div", index === 6 ? "dnes"
        : new Date(Date.now() - (6 - index) * 86400000).toLocaleDateString("cs-CZ", { weekday:"short" })));
      return column;
    }));
    const spent = priced("", known_sum(costs ?? []), known_sum(savings ?? []));
    panel.querySelector(".week-note").textContent = [spent && "Za týden " + spent,
      week[5] === null ? "" : priced("včera " + kwh(week[5]) + " kWh", costs?.[5], savings?.[5])].filter(Boolean).join(" · ");
  }

  async openDetails(entry) {
    if (!entry || this.dialog.open) return;
    const token = ++this.request;
    this.openId = entry.id;
    this.day = {};
    this.dialog.style.setProperty("--glyph", entry.look[1]);
    this.dialog.querySelector(".save-status").textContent = "";
    this.updateDetailState(entry);
    this.dialog.querySelector("h3").textContent = entry.name;
    const meter = this.states[entry.sensor];
    this.canvas.hidden = true;
    const unit = meter?.attributes?.unit_of_measurement;
    const supported = ["W", "kW", "MW"].includes(unit);
    const estimate = !entry.sensor && entry.device?.estimated ? entry.device.automation.estimate_w : 0;
    const source = supported ? entry.sensor : estimate ? entry.id : null;
    this.note.textContent = source ? "Načítám historii…" : "Graf nemá přiřazený senzor příkonu.";
    this.dialog.showModal();
    this.loadWeek(entry, supported, token);
    if (!source) return;

    try {
      const end = Date.now();
      const start = end - 24 * 60 * 60 * 1000;
      const query = new URLSearchParams({
        filter_entity_id: source, end_time: new Date(end).toISOString(),
        minimal_response: "", no_attributes: "", significant_changes_only: "0",
      });
      const response = await this.hass.callApi("GET", "history/period/" + new Date(start).toISOString() + "?" + query);
      if (token !== this.request || !this.dialog.open) return;
      const history = response?.[0] ?? [];
      const points = historyWatts(estimate ? estimateStates(history, estimate) : history, estimate ? "W" : unit);
      if (!points.some(([, watts]) => watts != null)) {
        this.note.textContent = "Za posledních 24 hodin nejsou v historii platná měření příkonu.";
        return;
      }
      const midnight = new Date(end).setHours(0, 0, 0, 0);
      // A small device may draw less than the threshold that tells running from standby on a meter.
      this.day.runs = powerRuns(points, midnight, end, estimate ? 0 : undefined);
      this.drawDay(this.entries.get(this.openId) ?? entry);
      drawPower(this.canvas, points, start, end);
      this.canvas.hidden = false;
      this.note.textContent = estimate ? `Virtuální odhad: ${estimate} W, když běží.` : "";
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
