import { ApplianceEditor, SentenceEditor, phonePicker, switches, applianceTypes, describeRule, guessType, outputTargets, tabStrip, typeOptions, typeSettings, rememberRooms } from "./appliance-editor.js?v=7.6.0";
const numberFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

import { ART, artStyles, showArt } from "./appliance-art.js?v=7.6.0";
import { skyMoves, tellIfOld, applianceAlert, applianceArt, applianceLook, applianceProgram, boilerActionLabels, boilerPressed, boilerPresetLabels, lastReading, setSwitchState, switchFace, switchStyles, thermostatReading, calm, deviceStyles, pageStyles, zonesSky, zonesFrame, paceDraw, SKINS, SKIES, skin, sky } from "./energy-cockpit.js?v=7.6.0";
import "./prices.js?v=7.6.0";
import { entityMatches, heatsTank } from "./heating.js?v=7.6.0";
Object.assign(switches, { face: switchFace, set: setSwitchState });

const layout = `
  <style>
    ${switchStyles}
    :host {
      display: block;
      min-height: 100%;
      color: var(--primary-text-color, #142820);
      background: var(--primary-background-color, #eef4f0);
      font-family: var(--paper-font-body1_-_font-family, system-ui, sans-serif);
      --energy-accent: #16794c;
      --energy-tint: color-mix(in srgb, var(--energy-accent) 15%, transparent);
      --energy-surface: var(--card-background-color, white);
      --energy-line: var(--divider-color, #d7e3db);
    }
    header {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      min-height: 56px;
      padding: 0 max(16px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));
      background: var(--app-header-background-color, var(--energy-surface));
      color: var(--app-header-text-color, inherit);
      box-shadow: 0 1px 0 var(--energy-line);
    }
    .heading, .panel-heading { display: flex; align-items: center; gap: 10px; }
    h1 { margin: 0; font-size: 20px; font-weight: 600; }
    h2 { margin: 0; font-size: 18px; font-weight: 650; }
    ha-icon { --mdc-icon-size: 21px; }
    .panel-heading ha-icon, .tile ha-icon { color: var(--energy-accent); }
    button, a { color: inherit; font: inherit; }
    button { cursor: pointer; }
    .menu { display: none; background: none; border: 0; border-radius: 50%; padding: 8px; }
    :host([narrow]) .menu { display: inline-flex; }
    .page-nav { display: flex; align-items: center; gap: 5px; }
    .settings { text-decoration: none; padding: 7px 10px; border-radius: 8px; white-space: nowrap; }
    .settings[aria-current="page"] { background: var(--energy-surface); box-shadow: inset 0 -2px var(--energy-accent); color:var(--primary-text-color); background:var(--energy-tint); }
    .settings:focus-visible, .menu:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    main { max-width: 1180px; margin: auto; padding: 20px 18px 34px; container-type:inline-size; }
    .mode { font-size: 13px; font-weight: 600; padding: 5px 10px; border-radius: 20px;
      border: 1px solid var(--energy-line); background: var(--energy-surface); white-space: nowrap; }
    .metrics, .detail, .vehicle-columns {
      display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
    .metrics { margin-bottom:12px; }
    .card, .tile { min-width: 0; background: var(--energy-surface); border: 1px solid var(--energy-line); border-radius: 15px; }
    .tile { padding: 13px; display: grid; gap: 7px; align-content: start; }
    .card { padding: 16px; }
    .tile span, dt, th, .hint { color: var(--secondary-text-color, #516259); font-size: 13px; }
    .tile strong { font-size: clamp(19px, 3vw, 27px); font-weight: 620; overflow-wrap: anywhere; }
    .card.full { grid-column: 1 / -1; }
    progress { width: 100%; height: 6px; accent-color: var(--energy-accent); }
    dl { margin: 10px 0 0; }
    dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
      padding: 9px 0; border-bottom: 1px solid var(--energy-line); }
    dd { margin: 0; font-size: 14px; text-align: right; overflow-wrap: anywhere; }
    p { margin: 12px 0 0; font-size: 14px; }
    .error { color: var(--error-color, #b62222); overflow-wrap: anywhere; }
    .table-wrap { overflow-x: auto; margin-top: 8px; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 8px 9px 8px 0; border-bottom: 1px solid var(--energy-line); }
    td { font-size: 14px; }
    th:first-child { min-width: 115px; }
    .outlet-heading { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .outlet-heading[hidden] { display:none; }
    .wallbox-auto { margin-bottom:12px; }
    dl > .ev-cost { grid-column:1 / -1; }
    .wallbox-auto > div:first-child { flex:1 1 260px; }
    .action { padding: 8px 12px; border-radius: 9px; background: transparent; border: 1px solid var(--energy-line); }
    a.action { color:inherit; text-decoration:none; }
    .action.primary { background: var(--energy-accent); color:#fff; border-color:transparent; }
    .action.remove { color: var(--error-color, #b62222); }
    .action:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--energy-accent); outline-offset: 2px; }
    .action:disabled { opacity: .6; cursor: wait; }
    .settings-outlets { container-type:inline-size; }
    .appliance-list { display:grid; gap:8px; margin-top:12px; }
    .outlets-panel > .outlet-heading { margin-top:12px; }
    .appliance-card, .appliance-rule { border:1px solid var(--energy-line); border-radius:12px; }
    .appliance-card[data-active] { border-color:var(--energy-accent); }
    button.appliance-summary { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:12px;
      width:100%; padding:10px 12px; border:0; border-radius:12px; background:none; color:inherit; font:inherit; text-align:start; cursor:pointer; }
    button.appliance-summary:hover, button.appliance-summary[aria-expanded=true] { background:var(--energy-surface); }
    .appliance-side { display:grid; justify-items:center; gap:3px; min-width:56px; }
    .appliance-phase { font-size:11px; color:var(--secondary-text-color); }
    .appliance-phase:empty { display:none; }
    ${artStyles}
    .appliance-emblem { --art-size:36px; --art-ink:var(--primary-text-color); --art-shade:var(--card-background-color,#0b1726); }
    .appliance-emblem ha-icon[hidden] { display:none; }
    .appliance-emblem[data-drawing] ha-icon { animation:drawing 1.2s ease-in-out infinite; }
    @keyframes drawing { 50% { opacity:.25; } }
    @media (prefers-reduced-motion:reduce) { .appliance-emblem[data-drawing] ha-icon { animation:none; } }
    .appliance-emblem { display:grid; place-items:center; width:42px; height:42px; border-radius:11px; color:var(--glyph);
      border:1px solid var(--energy-line); background:color-mix(in srgb, var(--glyph) 14%, transparent); }
    .appliance-emblem ha-icon { --mdc-icon-size:26px; color:var(--glyph); }
    .appliance-emblem { position:relative; }
    .appliance-emblem ha-icon.appliance-warning { display:none; position:absolute; top:-7px; right:-7px; --mdc-icon-size:18px; color:#ffb020; animation:none; }
    .appliance-card[data-alert] ha-icon.appliance-warning { display:block; }
    .appliance-card[data-alert] .appliance-phase { color:#ffb020; }
    .appliance-name, .appliance-state { display:block; overflow-wrap:anywhere; }
    .appliance-name { font-weight:700; }
    .appliance-state { color:var(--secondary-text-color); margin-top:4px; font-size:12px; }
    .appliance-meter { text-align:end; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .appliance-power { display:block; }
    .appliance-today { display:block; margin-top:4px; font-size:12px; color:var(--secondary-text-color); }
    .appliance-card { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; }
    .appliance-switch { display:flex; margin-right:12px; border:1px solid var(--energy-line); border-radius:9px; overflow:hidden; }
    .appliance-switch[hidden] { display:none; }
    .appliance-switch button { border:0; background:none; color:inherit; font:inherit; font-size:12px; padding:8px 10px; cursor:pointer; }
    .appliance-switch button[aria-pressed=true] { background:var(--energy-accent); color:white; font-weight:700; }
    .appliance-switch button:disabled { opacity:.35; cursor:default; }
    .appliance-inline { grid-column:1 / -1; }
    /* All rules of one appliance, shown when the pointer rests on its closed card. */
    .appliance-card { position:relative; }
    .appliance-preview { position:absolute; z-index:5; top:calc(100% - 6px); left:12px; right:12px; padding:10px 12px;
      font-size:12px; line-height:1.45; background:var(--card-background-color, #1c1c1c); border:1px solid var(--energy-accent);
      border-radius:10px; box-shadow:0 8px 24px rgba(0, 0, 0, .45); pointer-events:none; visibility:hidden; opacity:0;
      transition:opacity .12s, visibility .12s; }
    .appliance-preview p { margin:0; }
    .appliance-preview p + p { margin-top:8px; padding-top:8px; border-top:1px solid var(--energy-line); }
    .appliance-preview p[data-active] { color:var(--energy-accent); font-weight:700; }
    @media (hover:hover) {
      button.appliance-summary[aria-expanded=false]:hover ~ .appliance-preview:not(:empty),
      .device-title:hover ~ .appliance-preview:not(:empty),
      .settings-group:not([open]):hover ~ .appliance-preview:not(:empty) { visibility:visible; opacity:1; transition-delay:.7s; }
    }
    .device-rules { border:2px solid var(--energy-accent); border-radius:12px; padding:12px; margin-bottom:12px; }
    .device-rules[hidden] { display:none; }
    .backup-buttons { display:flex; flex-wrap:wrap; gap:8px; margin:8px 0; }
    .backup-buttons button { padding:8px 14px; color:inherit; font:inherit; cursor:pointer; border:1px solid var(--energy-line);
      border-radius:8px; background:var(--energy-surface); }
    .phone-picker { display:grid; gap:6px; width:min(100%, 300px); }
    .phone-row { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:2px 4px 2px 12px;
      border:1px solid var(--energy-line); border-radius:9px; }
    .phone-row > span { min-width:0; overflow-wrap:anywhere; }
    .phone-picker button.phone-remove { flex:none; min-width:36px; min-height:36px; padding:0; border:0; background:none;
      color:var(--secondary-text-color); cursor:pointer; }
    .phone-picker button.phone-remove:hover { color:var(--primary-text-color); }
    .phone-picker select.phone-add { justify-self:start; width:auto; min-width:0; max-width:100%; min-height:36px; padding:6px 12px;
      border:1px solid var(--energy-accent); border-radius:18px; cursor:pointer; }
    /* The day stands above its switch, so seven of them cannot be mistaken for each other. */
    .day-row { display:flex; flex-direction:column; align-items:center; gap:2px; }
    .device-rules.absent, .water-fold.absent, .water-coil.absent, .water-rules.absent, .water-switch.absent { display:none; }
    .device-switches + .outlet-heading { margin-top:10px; }
    /* The rule cards fold away like the other settings groups. */
    .device-rules:is([data-device], [data-fold]) { border:0; padding:0; margin:0; }
    /* The car and the boiler are switched above their rules, in a frame of their own. */
    .device-rules[data-fold] > [data-device] { border:1px solid var(--energy-line); border-radius:8px; padding:12px; margin-top:12px; }
    .device-rules[data-fold] .device-head { margin-bottom:0; }
    .fixed-rules details { border:1px solid var(--energy-line); border-radius:8px; padding:0 12px; margin-top:8px; }
    .fixed-rules details[open] { padding-bottom:12px; }
    .fixed-rules summary { cursor:pointer; padding:10px 0; }
    .fixed-rules summary strong { display:inline-block; min-width:64px; }
    .fixed-rules summary { line-height:1.45; }
    .fixed-rules .sentence-line > b { min-width:56px; }
    .fixed-rules details[open] summary { font-weight:700; }
    .fixed-rules .sentence-line input[type="number"] { width:90px; min-width:0; }
    .fixed-rules details[data-active] { border-color:var(--energy-accent); }
    .device-head { display:grid; grid-template-columns:minmax(0,1fr) auto auto; gap:12px; align-items:center; margin-bottom:8px; }
    .device-head .appliance-state { display:block; font-size:12px; color:var(--secondary-text-color); }
    .device-head { position:relative; }
    @media (max-width:560px) { .device-head { grid-template-columns:minmax(0,1fr) auto; } .device-head > .appliance-switch, .device-head > .source-switches { grid-column:1 / -1; justify-self:start; } }
    .device-rules[data-device=battery] { position:relative; }
    .device-head .appliance-preview, .device-rules > .appliance-preview { left:0; right:0; top:calc(100% + 4px); }
    .appliance-found { margin-bottom:10px; }
    .found-row { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:8px 0; }
    .found-row span { flex:1 1 180px; }
    .appliance-type { margin-bottom:10px; }
    button.appliance-summary { grid-template-columns:12px auto minmax(0,1fr) auto; }
    button.appliance-summary::before { content:"▶"; font-size:12px; color:var(--secondary-text-color); }
    button.appliance-summary[aria-expanded=true] { background:var(--energy-tint); }
    button.appliance-summary[aria-expanded=true]::before { content:"▼"; color:var(--primary-text-color); }
    .appliance-card:has(button.appliance-summary[aria-expanded=true]) { border:2px solid var(--energy-accent); }
    /* On a phone the name gets the width: the figures go under it and the buttons under the whole card. */
    @container (max-width:520px) {
      .appliance-card { grid-template-columns:minmax(0,1fr); }
      button.appliance-summary { grid-template-columns:12px auto minmax(0,1fr); gap:4px 10px; padding:10px; }
      button.appliance-summary::before, .appliance-side { grid-row:1 / span 2; }
      .appliance-side { min-width:44px; }
      .appliance-meter { grid-column:3; text-align:start; white-space:normal; font-size:13px; }
      .appliance-meter > * { display:inline; margin-right:10px; }
      .appliance-state { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden; }
      .appliance-switch { margin:0 10px 10px; }
      .appliance-switch button { flex:1; padding:10px; }
    }
    .appliance-inline:not(:empty) { padding:0 12px 12px; }
    .appliance-inline .outlet-form { margin-top:0; }
    .appliance-inline .form-title { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
    .appliance-edit-group, .appliance-rules { padding:10px 0; border-top:1px solid var(--energy-line); }
    .appliance-edit-group > .form-grid { margin-top:10px; }
    .settings-tabs { display:flex; flex-wrap:wrap; gap:5px; margin:10px 0; border-bottom:1px solid var(--energy-line); }
    .settings-tabs button { background:transparent; color:inherit; border:0; border-radius:8px;
      padding:8px 10px; margin-bottom:3px; white-space:normal; text-align:start; }
    .settings-tabs button[aria-selected="true"] { background:var(--energy-tint);
      box-shadow:inset 0 -2px var(--energy-accent); font-weight:650; }
    .appliance-sort-bar { grid-column:1/-1; margin:0; }
    .entity-suggestions { display:grid; gap:3px; }
    .entity-suggestions button { text-align:start; white-space:normal; overflow-wrap:anywhere; }
    .appliance-rule { padding:10px; margin:8px 0; }
    #heating-zones[data-one] .zone-cards { display:none; }
    ${zonesFrame}
    /* Beside a taller card the tiles share the height, no empty ground stays under them. */
    .overview-zones, .overview-zones > smart-energy-heating-zones { display:flex; flex-direction:column; }
    .overview-zones > smart-energy-heating-zones, .overview-zones .zone-cards { flex:1; }
    .overview-zones .zone-cards { grid-auto-rows:1fr; }
    #heating-zones[data-one] .zone-detail > b:first-child { display:none; }
    .log-details summary { cursor:pointer; }
    .form-head { display:flex; align-items:center; gap:10px; margin-bottom:12px; }
    .form-head ha-icon { --mdc-icon-size:28px; color:var(--energy-accent); }
    .form-head h3 { margin:0; }
    .form-head small { display:block; opacity:.75; }
    .sentence-rule { border:1px solid var(--energy-line); border-radius:10px; padding:10px; margin:8px 0; }
    .sentence-rule summary { cursor:pointer; line-height:1.45; }
    .sentence-rule[open] summary { font-weight:700; margin-bottom:8px; }
    .sentence-rule.paused { border-style:dashed; } .sentence-rule[data-active] { border-color:var(--energy-accent); }
    .sentence-rule.paused summary { opacity:.45; }
    .sentence-line, .sentence-chip { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
    .sentence-line { margin:6px 0; }
    .sentence-line > b:not(:empty) { min-width:56px; }
    .sentence-chip { border:1px solid var(--energy-line); border-radius:10px; padding:4px 6px; }
    .appliance-sentences .sentence-rule :is(input, select) { width:auto; max-width:100%; min-width:0; }
    .appliance-sentences .sentence-rule input[type="number"] { width:90px; }
    smart-energy-zone-rule { display:block; } smart-energy-zone-rule:empty { display:none; }
    /* Where a TH zone decides, the appliance has no axis of its own. */
    [data-zone] .appliance-axis { display:none; } .appliance-axis h4 { margin:12px 0 4px; font-size:13px; }
    /* A head on a radiator draws nothing: no rules, no overload and no meter. */
    .outlet-form[data-head] :is(.appliance-quick, .outlet-rules .appliance-rules, .appliance-sentences, .meter-picker, .meter-suggestion, .outlet-device > .outlet-automation-field, .outlet-device > .fold) { display:none; }
    .outlet-form[data-zone] :is(.appliance-rules, .appliance-quick), .outlet-form[data-zone] .appliance-sentences > :not(.overload-rule) { display:none; }
    .appliance-rule-part { margin:12px 0; border-top:1px solid var(--energy-line); }
    .appliance-rule-part h4 { margin:8px 0; }
    .appliance-test { margin:8px 0; padding:8px; border-radius:8px; background:var(--energy-tint); }
    .appliance-week { display:flex; flex-wrap:wrap; gap:4px; }
    .appliance-week .action { padding-inline:7px; }
    .appliance-quick { margin-bottom:12px; }
    .appliance-quick:empty { display:none; }
    .outlet-form, .entity-form { margin-top: 16px; border-top: 1px solid var(--energy-line); padding-top: 14px; }
    .form-grid, .picker, .setting-switches { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; }
    .form-grid, .picker { margin-top:12px; }
    .form-row, .form-field-suggestions {
      --field-columns:minmax(0, 1fr) minmax(0, 1fr);
      --field-gap:clamp(8px, 2cqi, 16px);
      display:grid; grid-template-columns:var(--field-columns); column-gap:var(--field-gap);
      min-width:0; align-items:center;
    }
    .form-row { min-height:36px; font-size:13px; }
    .form-row > :first-child { min-width:0; overflow-wrap:anywhere; }
    .form-row > .mode-buttons { margin-top:0; }
    .form-field-suggestions > .form-row { grid-column:1/-1; }
    .form-field-suggestions > .entity-suggestions { grid-column:2; margin-top:4px; }
    .form-field-suggestions > .entity-suggestions:empty { display:none; }
    .phase-slot h4 { margin:14px 0 4px; font-size:13px; }
    .icon-color { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px; align-items:center; margin-top:12px; font-size:13px; }
    .icon-color-choices { display:flex; flex-wrap:wrap; gap:6px; }
    .icon-color-choices button { width:28px; height:28px; padding:0; border-radius:50%; cursor:pointer; color:inherit; font-size:10px;
      border:2px solid transparent; background:var(--swatch, var(--energy-surface)); box-shadow:0 0 0 1px var(--energy-line); }
    .icon-color-choices button[aria-pressed=true] { border-color:var(--energy-surface); box-shadow:0 0 0 3px var(--energy-accent); }
    .icon-choices { grid-column:2; display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; max-height:260px; overflow-y:auto; scrollbar-width:thin; scrollbar-color:var(--energy-line) transparent; }
    .icon-choices[hidden], .text-choices[hidden] { display:none; }
    .text-choices { grid-column:2; display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; max-height:140px; overflow-y:auto; }
    .text-choices button { padding:5px 10px; color:inherit; font:inherit; font-size:12px; cursor:pointer;
      border:1px solid var(--energy-line); border-radius:8px; background:var(--energy-surface); }
    .text-choices button:hover, .text-choices button[aria-pressed=true] { background:var(--energy-accent); color:#fff; }
    .icon-choice { display:grid; place-items:center; width:36px; height:36px; padding:0; color:inherit; cursor:pointer;
      border:1px solid var(--energy-line); border-radius:8px; background:var(--energy-surface); }
    .icon-choice:hover, .icon-choice[aria-pressed=true] { background:var(--energy-accent); color:#fff; }
    .form-grid .form-row.hem-switch-row {
      grid-template-columns:var(--field-columns); gap:0 var(--field-gap);
      padding:0; border:0; border-radius:0;
    }
    .form-row > .hem-switch { justify-self:end; }
    .form-row > select[size] { min-width:0; }
    .form-row > input[type="datetime-local"] { min-width:0; max-width:100%; }
    input, select { box-sizing: border-box; width: 100%; color: inherit; font: inherit;
      padding: 8px; border: 1px solid var(--energy-line); border-radius: 7px; background: var(--energy-surface); }
    .enabled { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    .enabled input { width: auto; }
    .form-footer { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
    .form-footer .remove { margin-inline-start: auto; }
    .section-links { display:flex; flex-wrap:wrap; gap:7px; margin:11px 0 16px; }
    .section-links a { text-decoration:none; }
    .page-switch { display:inline-flex; align-items:center; justify-content:center; width:40px; height:40px;
      border-radius:50%; color:inherit; text-decoration:none; background:var(--energy-tint); }
    .page-switch:focus-visible { outline:2px solid currentColor; outline-offset:3px; }
    .settings-top { position:sticky; top:56px; z-index:1; margin:0 0 14px; padding:8px max(18px, calc((100% - 1144px) / 2)) 4px;
      background:var(--primary-background-color, #eef4f0); border-bottom:1px solid var(--energy-line); }
    /* The save message floats so that nothing on the page moves when it comes and goes. */
    .top-row { position:fixed; left:50%; bottom:20px; translate:-50% 0; z-index:20; width:max-content; max-width:calc(100% - 32px); pointer-events:none; }
    .autosave-status { margin:0; padding:8px 16px; font-size:13px; border:1px solid var(--energy-line); border-radius:20px;
      background:var(--card-background-color, #fff); box-shadow:0 2px 10px #0006; }
    .autosave-status:empty { display:none; }
    .settings-links { flex-wrap:nowrap; overflow-x:auto; margin:8px 0 6px; padding-bottom:4px; scrollbar-width:thin; }
    .settings-links a { flex:none; }
    .settings-links a[hidden] { display:none; }
    details[data-absent] { display:none !important; }
    .alert-mark, .settings-links a[data-missing]::after, details[data-missing] > summary::before { display:inline-flex;
      align-items:center; justify-content:center; flex:none; width:18px; height:18px; border-radius:50%; background:#d98a00;
      color:#fff; font-size:12px; font-weight:700; }
    .alert-mark { margin-right:6px; }
    .settings-links a[data-missing]::after { content:"!"; margin-left:6px; }
    details[data-missing] > summary::before { content:"!"; }
    details[data-missing] > summary { justify-content:flex-start; }
    details[data-missing] > summary::after { margin-left:auto; }
    .entity-lines { display:grid; gap:6px; margin-top:10px; }
    .entity-line { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) 90px; gap:6px 12px; align-items:start;
      padding:9px 10px; border:1px solid var(--energy-line); border-radius:10px; }
    .entity-line[data-missing] { border-style:dashed; border-color:#d98a00; }
    .entity-line strong { font-size:13px; font-weight:600; }
    .entity-line .entity-state { display:block; font-size:13px; color:var(--secondary-text-color); overflow-wrap:anywhere; }
    .entity-line .entity-value { align-self:center; text-align:right; font-weight:600; white-space:pre-line; overflow-wrap:anywhere; }
    .entity-line .message { margin-top:4px; font-size:12px; }
    @container (max-width:540px) { .entity-line { grid-template-columns:minmax(0,1fr) auto; }
      .entity-line > .combo { grid-column:1 / -1; grid-row:2; } }
    .missing-banner { display:flex; align-items:center; gap:10px; margin-top:10px; padding:9px 12px; border-radius:10px;
      background:color-mix(in srgb, #d98a00 16%, transparent); font-size:13px; }
    .missing-banner span { flex:1; }
    .optional-entities { margin-top:10px; }
    /* The page of prices: one frame for the electricity, one for the gas. */
    .price-part { padding:14px 14px 12px; border:1px solid var(--energy-line); border-left:4px solid var(--part); border-radius:12px;
      background:linear-gradient(100deg,color-mix(in srgb,var(--part) 9%,transparent),transparent 45%); }
    .price-part[hidden] { display:none; }
    .card .price-part h3 { display:flex; align-items:center; gap:9px; margin:0; font-size:18px; }
    .price-part h3 ha-icon { --mdc-icon-size:24px; color:var(--part); }
    .price-part .price-now { font-size:16px; font-weight:650; margin:8px 0 4px; }
    .price-part .message:empty { display:none; }
    details.fold, .device-entities, .optional-entities, details.settings-group { border:1px solid var(--energy-line); border-radius:8px; padding:0 12px; }
    details.fold, .device-entities, details.settings-group { margin-top:12px; }
    .tuning > details:first-of-type { margin-top:0; }
    details.fold > summary, .device-entities > summary, .optional-entities > summary, details.settings-group > summary { display:flex; align-items:center; justify-content:space-between;
      gap:12px; min-height:48px; cursor:pointer; font-weight:650; font-size:14px; list-style:none; }
    summary::-webkit-details-marker { display:none; }
    details.fold > summary::after, .device-entities > summary::after, .optional-entities > summary::after, details.settings-group > summary::after { content:""; flex:none; width:7px; height:7px;
      margin-right:4px; border-right:2px solid currentColor; border-bottom:2px solid currentColor; transform:translateY(-2px) rotate(45deg); }
    details.fold[open], .device-entities[open], .optional-entities[open], details.settings-group[open] { padding-bottom:12px; }
    details.fold[open] > summary::after, .device-entities[open] > summary::after, .optional-entities[open] > summary::after, details.settings-group[open] > summary::after { transform:translateY(2px) rotate(225deg); }
    
    .entity-slot .entity-form { margin-top:10px; }
    .combo-list { display:grid; max-height:240px; overflow:auto; margin-top:4px; border:1px solid var(--energy-line); border-radius:8px; }
    .combo-list button { min-height:40px; padding:8px 10px; border:0; background:transparent; color:inherit; text-align:start; overflow-wrap:anywhere; }
    .combo-list button:hover, .combo-list button:focus-visible, .combo-list button[aria-pressed=true] { background:var(--energy-tint); }
    .combo-list span { padding:10px; font-size:13px; color:var(--secondary-text-color); }
    @media (max-width:720px) { .settings-top { margin:0 0 12px; padding:8px 10px 4px; } }
    .reading-note { display:block; font-size:12px; color:var(--secondary-text-color); }
    [id] { scroll-margin-top:70px; }
    .mode-buttons { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
    .mode-buttons .action { min-height:40px; }
    .mode-buttons .action[aria-pressed=true], .action[aria-pressed=true] { background:var(--energy-accent); color:#fff; }
    .appliances { margin-top:14px; }
    .overview-status { margin-bottom:10px; }
    .setting-switches:empty { display:none; }

    .detail-dialog { box-sizing:border-box; width:min(calc(100vw - 28px),760px); max-height:calc(100dvh - 28px);
      padding:0; border:1px solid var(--energy-line); border-radius:15px; color:inherit;
      background:var(--energy-surface); overflow:auto; container-type:inline-size; }
    .detail-dialog::backdrop { background:#060b14bd; }
    .detail-dialog > .card { border:0; border-radius:0; }
    .dialog-close { margin-inline-start:auto; flex:none; width:36px; height:36px; min-height:0; padding:0; border-radius:50%; }
    label.hem-switch-row { margin-top:8px; }
    /* The way out stays at hand however far down the window is scrolled. */
    .detail-dialog .panel-heading { position:sticky; top:0; z-index:5; background:#1c2f33; margin:-4px -8px 8px; padding:8px; border-radius:12px; }
    .detail-dialog .panel-heading h2 { margin:0; }
    /* Detail windows share the look of the overview cards. */
    .detail-dialog { border-color:#395c58; border-radius:18px; color:#eaf5ff; box-shadow:0 24px 60px #000c;
      background:radial-gradient(ellipse at 42% 0%,#223d3c,#172c31 45%,#112027); }
    .detail-dialog > .card { background:none; box-shadow:none; }
    .detail-dialog dl { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr)); gap:8px; margin:12px 0; }
    .detail-dialog dl > div { display:block; min-width:0; padding:8px 11px; border-radius:12px; border:1px solid #6d94b544;
      background:linear-gradient(150deg,#22405a,#0e1f2f 70%); box-shadow:inset 0 1px 1px #d8efff33,0 4px 9px #02070d99; }
    .detail-dialog dt { font-size:11px; color:#b8cbdc; }
    .detail-dialog dd { margin:3px 0 0; font-size:16px; font-weight:650; text-align:start; overflow-wrap:anywhere; }
    .detail-dialog .device-controls, .detail-rules { margin-top:12px; padding:10px 12px; border-radius:14px; border:1px solid #456581;
      background:#0b1b2b99; box-shadow:inset 0 2px 6px #02070d88; }
    .detail-rules h3 { margin:0 0 8px; font-size:14px; }
    .detail-rules ol { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
    .detail-rules li { padding:8px 11px; border-radius:10px; border:1px solid #6d94b544; font-size:13px; line-height:1.4;
      background:linear-gradient(150deg,#22405a,#122437 70%); box-shadow:inset 0 1px 1px #d8efff22,0 3px 6px #02070d88; }
    .detail-rules li[data-active] { border-color:#3fbf7f; box-shadow:inset 3px 0 0 #3fbf7f,0 3px 8px #02070d99; }
    .charge-plan .sentence-line :is(input, select) { width:auto; min-width:0; }
    .charge-plan .sentence-line input[type="number"] { width:90px; }
    .charge-plan :is(input, span)[hidden] { display:none; }
    .position-row { display:grid; grid-template-columns:minmax(90px,max-content) 1fr; align-items:center; gap:10px; }
    .position-row > span { font-size:13px; }
    .position-row .position-choice { margin-top:8px; }
    .boiler-now { display:grid; gap:2px; margin:12px 0 0; text-align:center; color:#b8cbdc; font-size:13px; }
    .boiler-now b { font-size:34px; line-height:1.15; color:#f1f7fd; font-variant-numeric:tabular-nums; }
    .detail-modes, .position-choice { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:4px; margin-top:12px; padding:4px; border-radius:14px;
      border:1px solid #456581; background:#0b1b2bcc; box-shadow:inset 0 2px 6px #02070d99; }
    .detail-modes button, .position-choice button { min-height:40px; border:1px solid #55748d; border-radius:10px; font-weight:700; background:#1b344c;
      box-shadow:inset 0 1px 1px #d8efff33,0 2px 5px #02070d99; }
    .detail-modes button[aria-pressed="true"], .position-choice button[aria-pressed="true"] { background:#16794c; border-color:#3fbf7f; }
    .detail-modes[hidden], .source-title[hidden] { display:none; }
    .source-title { display:flex; align-items:center; gap:6px; margin:14px 0 0; font-size:14px; } .source-title + .detail-modes { margin-top:5px; }
    .source-title ha-icon { --mdc-icon-size:18px; color:#ffb37a; }
    .source-switches { display:grid; grid-template-columns:auto auto; align-items:center; gap:6px 10px; font-size:12px; }
    .source-switches > .source-title { margin:0; font-size:12px; } .source-switches > .appliance-switch { margin-right:0; justify-self:start; } .source-switches > [hidden] { display:none; }
    .message { color: var(--secondary-text-color); }
    .message:empty { display: none; }
    .message[data-error] { color: var(--error-color, #b62222); }
    .entity-id { display: block; color: var(--secondary-text-color, #516259); font-size: 12px; overflow-wrap: anywhere; }
    .log-filter { margin-top:12px; }
    .log-details { overflow-wrap: anywhere; }
    .log-time { white-space: nowrap; }
    .device-controls { border-top: 1px solid var(--energy-line); margin-top: 14px; padding-top: 12px; }
    .device-controls h3, .tuning h3 { margin: 0 0 8px; font-size: 15px; }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; margin-top: 8px; }
    .buttons > .form-row { flex: 1 0 100%; }
    .action[aria-pressed="true"] { border-color: var(--energy-accent); font-weight: 650; }
    .rule-group { padding: 12px 0; border-top: 1px solid var(--energy-line); }
    .vehicle-detail { grid-column: 1 / -1; }
    .vehicle-columns { gap:16px; }
    .vehicle-top { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr)); column-gap:16px; }
    .vehicle-top > * { min-width:0; }
    .group-title { font-weight: 650; font-size: 15px; }
    .tuning { scroll-margin-top: 72px; }
    .meter-picker { margin-top: 12px; }
    .settings-group { margin-top: 15px; }
    .settings-group .form-grid { margin-top: 0; }
    .inverter-verdict { margin:0 0 8px; font-weight:700; }
    .inverter-verdict[data-level="warning"] { color:#d98a00; }
    .inverter-verdict[data-level="fault"] { color:#d64545; }
    .inverter-card, .inverter-more { border:1px solid var(--energy-line); border-radius:10px; padding:8px; margin-bottom:12px; }
    .inverter-card h3 { margin:0 0 6px; font-size:14px; }
    .inverter-card .entity-line { border:0; padding-left:0; padding-right:0; }
    .inverter-signal { margin:0 0 4px; font-size:13px; }
    .inverter-more summary { cursor:pointer; }
    .rating-clash { grid-column:1 / -1; margin:0; font-size:12px; color:#d98a00; }
    .rating { border:1px solid var(--energy-line); border-left:5px solid #2e9d63; border-radius:10px; padding:8px 12px; margin-bottom:12px; display:grid; gap:6px; }
    .rating[data-level="warning"] { border-left-color:#d98a00; }
    .rating[data-level="fault"] { border-left-color:#d64545; }
    .rating h3 { margin:0; font-size:15px; }
    .rating .hint { margin:0; font-size:12px; }
    .rating input { width:100%; box-sizing:border-box; min-width:0; }
    [hidden] { display: none !important; }
    @media (max-width: 720px) {
      main { padding: 14px 10px 24px; }
    }
    @container (max-width:540px) {
      .metrics, .detail, .vehicle-columns {
        grid-template-columns:minmax(0,1fr); }
    }
  </style>
  <header>
    <div class="heading">
      <button type="button" class="menu" aria-label="Otevřít postranní nabídku"><ha-icon icon="mdi:menu"></ha-icon></button>
      <h1 aria-label="Home Energy Manager by Frymin">HEM <small>by Frymin</small></h1>
    </div>
    <nav class="page-nav" aria-label="Home Energy Manager by Frymin">
      <a class="page-switch" href="/smart-energy/nastaveni" title="Nastavení" aria-label="Nastavení"><ha-icon icon="mdi:cog-outline"></ha-icon></a>
    </nav>
  </header>
  <main class="overview-page">
    <p class="message mode-message overview-status" role="status"></p>
    <smart-energy-cockpit>
      <section class="overview-zones" slot="none"><h3>TH zóny</h3><smart-energy-heating-zones card></smart-energy-heating-zones></section>
      <smart-energy-appliances slot="extra" id="outlets" class="appliances"></smart-energy-appliances>
    </smart-energy-cockpit>
    <dialog class="detail-dialog" data-detail="solar" aria-labelledby="solar-detail-title">
      <section class="card" id="solar">
        <div class="panel-heading"><ha-icon icon="mdi:solar-power"></ha-icon><h2 id="solar-detail-title">Solár a ATS</h2><button class="action dialog-close" type="button" aria-label="Zavřít" autofocus>✕</button></div>
        <dl>
          <div><dt>Baterie bude nabitá za</dt><dd data-field="eta"></dd></div>
          <div><dt>Poloha ATS</dt><dd data-field="ats_state"></dd></div>
          <div><dt>Alarm měniče</dt><dd data-field="inverter_alarm"></dd></div>
          <div><dt>Proud na síti</dt><dd data-field="grid_current"></dd></div>
          <div><dt>Nízký tarif</dt><dd data-field="tariff"></dd></div>
          <div><dt>Relé GRID</dt><dd data-field="grid_relay"></dd></div>
        </dl>
        <smart-energy-history hidden></smart-energy-history>
        <div class="detail-rules" data-rules="battery"><h3>Nabíjení baterie ze sítě</h3><ol></ol></div>
        <div class="device-controls positions">
          <div class="position-row"><span>Relé sítě</span>
            <div class="position-choice" data-position="grid_mode" role="group" aria-label="Relé sítě na měniči">
              <button type="button" data-value="on">ON</button><button type="button" data-value="auto">RULES</button><button type="button" data-value="off">OFF</button></div></div>
          <div class="position-row"><span>Nabíjení</span>
            <div class="position-choice" data-position="battery_mode" role="group" aria-label="Nabíjení baterie ze sítě">
              <button type="button" data-value="on">ON</button><button type="button" data-value="auto">RULES</button><button type="button" data-value="off">OFF</button></div></div>
          <p class="hint" data-field="battery_reason"></p>
          <div class="position-row"><span>Dům (ATS)</span>
            <div class="position-choice" data-position="ats_mode" role="group" aria-label="Napájení domu">
              <button type="button" data-value="grid">SÍŤ</button><button type="button" data-value="auto">RULES</button><button type="button" data-value="inverter">MĚNIČ</button></div></div>
          <p class="hint" data-field="ats_hint"></p>
          <p class="message ats-message" role="status"></p>
        </div>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="vehicle" aria-labelledby="vehicle-detail-title">
      <section class="card vehicle-detail" id="vehicle">
        <div class="panel-heading"><ha-icon icon="mdi:car-electric-outline"></ha-icon><h2 id="vehicle-detail-title">Auto a wallbox</h2><button class="action dialog-close" type="button" aria-label="Zavřít" autofocus>✕</button></div>
        <div class="detail-modes" data-modes="ev" role="group" aria-label="Režimy nabíjení">
          <button type="button" data-value="on">ON</button><button type="button" data-value="solar">SOLAR</button>
          <button type="button" data-value="night">NT</button><button type="button" data-value="off">OFF</button>
        </div>
        <div class="detail-rules" data-rules="ev"><h3>Pravidla nabíjení</h3><ol></ol></div>
        <div class="vehicle-top">
        <form class="detail-rules charge-plan">
          <h3>Jednorázový plán nabíjení</h3>
          <div class="sentence-line"><b>Začni</b>
            <select name="start" aria-label="Kdy začít"><option value="now">hned</option><option value="at">v čase</option><option value="in">za</option></select>
            <input type="time" name="at" value="22:00" aria-label="Čas startu">
            <input type="number" name="in" min="0.5" max="48" step="0.5" value="2" aria-label="Za kolik hodin"><span data-unit="in">h</span></div>
          <div class="sentence-line"><b>Zastav</b><span>po</span>
            <input type="number" name="hours" min="0" max="48" step="0.5" value="0" aria-label="Zastavit po hodinách"><span>h (0 = nehlídat)</span></div>
          <div class="sentence-line"><b>nebo</b><span>po</span>
            <input type="number" name="kwh" min="0" max="300" step="0.5" value="0" aria-label="Zastavit po kWh"><span>kWh (0 = nehlídat)</span></div>
          <p class="hint plan-sentence"></p>
          <div class="buttons"><button type="submit" class="action primary">Naplánovat</button>
            <button type="button" class="action plan-cancel">Zrušit plán</button></div>
          <p class="message plan-state" role="status"></p>
        </form>
        <div class="device-controls">
          <h3>Příprava vozidla před jízdou</h3>
          <p class="hint">Wallbox časově povolí odběr při 6 A z FVE nebo ze sítě v kterémkoli tarifu. Bez dostatku slunce HEM na tu dobu přepne dům na síť. Klimatizaci spouští auto.</p>
          <div class="buttons">
            <label class="form-row"><span>Doba povolení</span> <select class="departure-minutes">
              <option value="10">10 min</option><option value="20" selected>20 min</option><option value="30">30 min</option>
              <option value="45">45 min</option><option value="60">60 min</option>
            </select></label>
            <label class="form-row"><span>Začátek (volitelný)</span> <input type="datetime-local" class="departure-time"></label>
            <button type="button" class="action primary departure-start">Povolit odběr</button>
            <button type="button" class="action departure-stop" hidden>Ukončit</button>
          </div>
          <p class="hint" data-field="departure_status"></p>
          <p class="message departure-message" role="status"></p>
        </div>
        </div>
        <div class="vehicle-columns"><div>
        <dl><div><dt>Kabel</dt><dd data-field="vehicle_connected"></dd></div>
          <div><dt>Nabití auta</dt><dd data-field="vehicle_soc"></dd></div>
          <div><dt>Klimatizace auta</dt><dd data-field="vehicle_climate"></dd></div></dl>
      </div>
      <div id="wallbox">
        <dl>
          <div><dt>Režim</dt><dd data-field="ev_mode"></dd></div>
          <div><dt>Zdroj</dt><dd data-field="actual_source"></dd></div>
          <div><dt>Příkon nabíječky</dt><dd data-field="ev_power"></dd></div>
          <div><dt>Nastavený / cílový proud</dt><dd data-field="amps"></dd></div>
          <div><dt>Spotřeba</dt><dd data-field="ev_today"></dd></div>
          <div><dt>Poslední relace</dt><dd data-field="ev_last"></dd></div>
          <div class="ev-cost"><dt>Cena nabíjení</dt><dd data-field="ev_cost"></dd></div>
        </dl>
        <smart-energy-history hidden></smart-energy-history>
        <p class="hint" data-field="ev_reason"></p><p class="error" data-field="ev_error" hidden></p>
        </div></div>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="boiler" aria-labelledby="boiler-detail-title">
      <section class="card" id="boiler">
        <div class="panel-heading"><ha-icon icon="mdi:water-boiler"></ha-icon><h2 id="boiler-detail-title">Bojler</h2><button class="action dialog-close" type="button" aria-label="Zavřít" autofocus>✕</button></div>
        <p class="boiler-now"><b data-field="boiler_temp"></b><span data-field="boiler_aim"></span></p>
        <h3 class="source-title" data-source="coil"><ha-icon icon="mdi:lightning-bolt"></ha-icon> Spirála</h3>
        <div class="detail-modes" data-modes="boiler" role="group" aria-label="Ohřev spirálou">
          <button type="button" data-value="on">ON</button><button type="button" data-value="solar">SOLAR</button><button type="button" data-value="night">NT</button><button type="button" data-value="off">OFF</button>
        </div>
        <h3 class="source-title" data-source="main" hidden><ha-icon icon="mdi:fire"></ha-icon> <span></span></h3>
        <div class="detail-modes" data-modes="boiler" data-source="main" role="group" hidden>
          <button type="button" data-value="main">KOTEL</button><button type="button" data-value="main-off">OFF</button>
        </div>
        <smart-energy-heating-boiler></smart-energy-heating-boiler>
        <div class="detail-rules" data-rules="boiler"><h3>Pravidla ohřevu</h3><ol></ol></div>
        <p class="hint" data-field="boiler_reason"></p><p class="error" data-field="boiler_error" hidden></p>
        <div class="device-controls">
          <h3>Termostat ručně</h3>
          <div class="mode-buttons" role="group" aria-label="Režim bojleru">
            <span class="hem-switch-row"><span>Automatika bojleru</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Automatika bojleru" aria-checked="false" data-mode="control_boiler">${switchFace}</button></span>
          </div>
          <p class="hint" data-field="boiler_manual"></p>
          <div class="buttons" role="group" aria-label="Režim termostatu">
            <button type="button" class="action" data-command="boiler_on">Topení</button>
            <button type="button" class="action" data-command="boiler_off">Vypnuto</button>
          </div>
          <div class="buttons boiler-presets" role="group" aria-label="Presety termostatu"></div>
          <p class="message boiler-message" role="status"></p>
        </div>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="heating" aria-labelledby="heating-detail-title">
      <section class="card" id="heating">
        <div class="panel-heading"><ha-icon icon="mdi:radiator"></ha-icon><h2 id="heating-detail-title">Topení</h2><button class="action dialog-close" type="button" aria-label="Zavřít" autofocus>✕</button></div>
        <div class="buttons heating-coil" hidden><button type="button" class="action">Elektrická spirála: pravidla a ruční ovládání</button></div>
        <smart-energy-heating-program></smart-energy-heating-program>
        <smart-energy-heating-detail></smart-energy-heating-detail>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="heating-zones" aria-labelledby="zones-detail-title">
      <section class="card" id="heating-zones">
        <div class="panel-heading"><ha-icon icon="mdi:radiator"></ha-icon><h2 id="zones-detail-title">TH zóny</h2><button class="action dialog-close" type="button" aria-label="Zavřít" autofocus>✕</button></div>
        <smart-energy-heating-zones></smart-energy-heating-zones>
      </section>
    </dialog>
  </main>
    <div class="settings-top" hidden>
      <div class="top-row"><span class="autosave-status message" role="status" aria-live="polite"></span></div>
      <nav class="section-links settings-links" aria-label="Nastavení podle zařízení">
        <a class="settings" href="/smart-energy/nastaveni/solar" data-settings-link="solar">Solární systém</a>
        <a class="settings" href="/smart-energy/nastaveni/wallbox" data-settings-link="wallbox">EV</a>
        <a class="settings" href="/smart-energy/nastaveni/topeni" data-settings-link="topeni">Topení a bojler</a>
        <a class="settings" href="/smart-energy/nastaveni/mistnosti" data-settings-link="mistnosti">TH zóny</a>
        <a class="settings" href="/smart-energy/nastaveni/spotrebice" data-settings-link="spotrebice">Spotřebiče</a>
        <a class="settings" href="/smart-energy/nastaveni/ceny" data-settings-link="ceny">Ceny</a>
        <a class="settings" href="/smart-energy/nastaveni/vyhodnoceni" data-settings-link="vyhodnoceni">Vyhodnocení</a>
        <a class="settings" href="/smart-energy/protokol" data-settings-link="protokol">Protokol</a>
      </nav>
    </div>
  <main class="settings-page" hidden>
    <div class="detail">
      <section class="card full tuning" data-settings-view="solar wallbox topeni spotrebice mistnosti ceny vyhodnoceni">
      <smart-energy-heating-review data-settings-view="vyhodnoceni"></smart-energy-heating-review>
      <smart-energy-prices data-settings-view="ceny"></smart-energy-prices>
      <smart-energy-gas-prices data-settings-view="ceny"></smart-energy-gas-prices>
      <smart-energy-heating-settings data-settings-view="topeni mistnosti"></smart-energy-heating-settings>
      <details class="fold water-fold" data-settings-view="topeni"><summary>Teplá voda</summary>
        <div class="water-switch"></div>
        <div class="water-rules">
        <div class="device-rules" data-fold>
          <div class="device-rules" data-device="boiler"></div>
          <details class="settings-group"><summary>Pravidla ohřevu</summary>
          <div class="appliance-sentences water-sentences"></div>
          <p class="hint water-price"></p>
          <div class="fixed-rules boiler-rules">
            <details data-rule="guard"><summary><strong>EPS</strong> <span></span></summary><div></div></details>
          </div>
          </details>
        </div></div>
        <div class="water-coil water-groups"></div>
        <smart-energy-heating-tank hidden></smart-energy-heating-tank>
      </details>
      <details class="fold mode-setting" data-settings-view="solar">
          <summary>Nastavení systému</summary>
        <p class="hint">Které zařízení máš. Vypnuté zařízení zmizí ze záložek a HEM ho neřídí. Kotel a bojler vybereš v <a href="/smart-energy/nastaveni/topeni">Topení a bojler → Sestava</a>.</p>
        <div class="device-switches setting-switches"></div>
        <span class="hem-switch-row"><span>Úsporné zobrazení na tomto zařízení (bez animací, pro starší tablety)</span>
          <button type="button" class="hem-switch calm-switch" role="switch" aria-label="Úsporné zobrazení na tomto zařízení" aria-checked="false">${switchFace}</button></span>
        <label class="hem-switch-row"><span>Vzhled karet na tomto zařízení</span><select class="skin-choice"></select></label>
        <label class="hem-switch-row"><span>Počasí za obsahem karet</span><select class="sky-choice"></select></label>
        <span class="hem-switch-row sky-move" hidden><span>Pohyblivé počasí a proudění energie i v úsporném zobrazení (na slabém zařízení může zpomalovat)</span>
          <button type="button" class="hem-switch sky-switch" role="switch" aria-label="Pohyblivé počasí a proudění energie v úsporném zobrazení" aria-checked="false">${switchFace}</button></span>
        <div class="outlet-heading">
          <div>
            <p class="hint">Zapnuté řízení povolí povely podle nastavení zařízení a spotřebičů.</p>
          </div>
          <div class="mode-buttons" role="group" aria-label="Zásahy integrace">
            <span class="hem-switch-row"><span>Aktivní řízení HEM</span>
              <button type="button" class="hem-switch" role="switch" aria-label="Aktivní řízení HEM" aria-checked="false" data-mode="interventions_active">${switchFace}</button></span>
          </div>
        </div>
        <p class="message global-mode-message" role="status"></p>
      </details>
      <div class="outlet-heading wallbox-auto" data-settings-view="wallbox">
        <div>
          <p class="hint">Zapnutá: HEM řídí nabíječku podle pravidel. Vypnutá: HEM na ni sám nesahá. Volba SOLAR nebo NT ji zapne.</p>
        </div>
        <div class="mode-buttons" role="group" aria-label="Režim wallboxu">
          <span class="hem-switch-row"><span>Automatika wallboxu</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Automatika wallboxu" aria-checked="false" data-mode="control_ev">${switchFace}</button></span>
        </div>
        <p class="message" role="status"></p>
      </div>
      <div class="device-rules" data-settings-view="wallbox" data-fold>
        <div class="device-rules" data-device="ev"></div>
        <details class="settings-group"><summary>Pravidla nabíjení</summary>
        <div class="fixed-rules">
          <details data-rule="solar"><summary><strong>SOLAR</strong> <span></span></summary><div></div></details>
          <details data-rule="night"><summary><strong>NT</strong> <span></span></summary><div></div></details>
          <details data-rule="on"><summary><strong>ON</strong> <span></span></summary><div></div></details>
        </div>
        </details>
      </div>
      <div class="device-rules" data-settings-view="solar" data-device="battery"></div>
      <details class="fold backup-setting" data-settings-view="solar">
        <summary>Záloha a obnova</summary>
        <p class="hint">Soubor JSON obsahuje celé nastavení HEM: entity, pravidla, spotřebiče a počítadla. Po obnově zůstane Aktivní řízení HEM vypnuté.</p>
        <div class="backup-buttons">
          <button type="button" class="backup-save">Stáhnout zálohu</button>
          <button type="button" class="backup-load">Obnovit ze souboru</button>
          <input type="file" class="backup-file" accept=".json,application/json" hidden>
        </div>
        <p class="message backup-message" role="status"></p>
      </details>
      <div class="outlets-panel" data-settings-view="spotrebice">
        <div class="form-grid appliance-filters">
          <label class="form-row"><span>Najít spotřebič</span> <input class="appliance-search" type="search" placeholder="Název, místnost nebo entita"></label>
          <div class="settings-tabs appliance-sort-bar" role="group" aria-label="Řazení spotřebičů">
            <button type="button" class="action" data-appliance-sort="name" aria-pressed="true">Podle názvu</button>
            <button type="button" class="action" data-appliance-sort="measured_w" aria-pressed="false">Podle příkonu</button>
          </div>
        </div>
        <div class="appliance-found" hidden></div>
          <div class="appliance-list settings-outlets"></div>
        <div class="outlet-heading">
          <button type="button" class="action primary add-outlet">Přidat spotřebič</button>
        </div>
        <div class="outlet-form-home">
        <form class="outlet-form" hidden>
          <div class="form-head"><ha-icon></ha-icon><div><h3 class="form-title"></h3><small class="form-state"></small></div></div>
          <div class="picker">
            <label class="form-row"><span>Vyhledat zařízení</span> <input type="search" name="search" placeholder="Název nebo ID entity"></label>
            <label class="form-row"><span>Ovládací entita</span> <select name="entity" required></select></label>
          </div>
          <div class="form-grid outlet-entity" hidden><label class="form-row"><span>Ovládací entita</span> <select></select></label><p class="hint"></p></div>
          <div class="appliance-quick buttons"></div>
          <p class="hint appliance-readings" hidden></p>
          <smart-energy-zone-rule></smart-energy-zone-rule>
          <div class="outlet-rules">
          <div class="appliance-sentences" hidden></div>
          <section class="appliance-rules">
            <p class="hint">Starší pravidla se spouštěči.</p>
            <div class="appliance-rule-list"></div>
            <button type="button" class="action add-appliance-rule">Přidat pravidlo se spouštěčem</button>
          </section>
          </div>
          <div class="form-grid outlet-automation-field">
            <div class="outlet-enable"></div>
          </div>
          <details class="fold outlet-device">
          <summary>Zařízení a měření</summary>
          <div class="form-grid outlet-automation-field">
            <label class="form-row"><span>Příkon pro start (W)</span> <input type="number" name="watts" min="1" max="20000" required></label>
          </div>
          <div class="picker meter-picker">
            <label class="form-row"><span>Vyhledat senzor příkonu</span> <input type="search" name="meter_search" placeholder="Název nebo ID senzoru"></label>
            <label class="form-row"><span>Senzor aktuálního příkonu (volitelný)</span> <select name="power_sensor"></select></label>
          </div>
          <p class="hint meter-suggestion" role="status"></p>
          <div class="appliance-fields"></div>
          <details class="fold">
          <summary>Ikona a stavy podle příkonu</summary>
          <div class="form-grid">
            <label class="form-row"><span>Rozsvícení od (W)</span> <input type="number" name="indicator_w" min="0" max="50000" step="1" required></label>
            <label class="form-row"><span>Dosvit po vypnutí (s)</span> <input type="number" name="indicator_hold_s" min="0" max="3600" required></label>
          </div>
          <p class="hint">Orientační příkon slouží pro start. Na 0 W se při chybějícím měření použije stav spínače.</p>
          <div class="phase-slot"></div>
          </details>
          </details>
          <div hidden>
            <input type="number" name="min_on_s" min="0" max="86400" required>
            <input type="number" name="min_off_s" min="0" max="86400" required>
          </div>
          <div class="form-footer">
            <button type="submit" class="action primary">Přidat spotřebič</button>
            <button type="button" class="action cancel-outlet">Zrušit</button>
            <button type="button" class="action remove remove-outlet" hidden>Odebrat spotřebič</button>
          </div>
          <p class="message outlet-form-message" role="status"></p>
        </form>
        </div>
        <p class="message outlet-message" role="status"></p>
      </div>
      <div class="watched-card" hidden>
        <div class="outlet-heading">
          <button type="button" class="action primary add-entity" disabled>Přidat sledovanou entitu</button>
        </div>
        <p class="hint">Hodnoty těchto entit slouží jen ke sledování.</p>
        <div class="table-wrap watched-table" hidden>
          <table><thead><tr><th>Entita Home Assistantu</th><th>Aktuální stav</th><th>Úpravy</th></tr></thead><tbody class="watched-rows"></tbody></table>
        </div>
        <div class="entity-slot-home"><div class="entity-slot">
        <form class="entity-form" hidden>
          <h3 class="entity-form-title"></h3>
          <div class="picker">
            <label class="form-row"><span>Vyhledat entitu</span> <input type="search" name="search" placeholder="Název nebo ID entity"></label>
            <label class="form-row"><span>Entita</span> <select name="entity" required></select></label>
          </div>
          <div class="form-footer">
            <button class="action cancel-entity" type="button">Zavřít</button>
            <button class="action remove remove-entity" type="button" hidden>Odebrat ze sledování</button>
          </div>
        </form>
        <p class="message entity-message" role="status"></p>
        </div></div>
      </div>
        <form class="tuning-form" hidden>
          <div class="tuning-fields"></div>
          <p class="hint" data-settings-view="solar wallbox topeni">Původní automatizace mohou ovládat stejné entity. Ruční povely jsou dostupné při vypnutém automatickém řízení daného zařízení v tomto regulátoru.</p>
          <p class="hint" data-settings-view="wallbox">Oznámení: vyber telefony, reproduktory nebo jiné výstupy. Tlačítka umí jen telefon s aplikací Home Assistant, platí 10 minut a pouze pro stejné připojení auta.</p>
          <p class="hint" data-settings-view="solar wallbox topeni ceny">Změny se ukládají samy.</p>
        </form>
        <p class="message tuning-message" role="status"></p>
      </section>
    </div>
  </main>
  <main class="log-page" hidden>
    <section class="card">
      <div class="panel-heading"><ha-icon icon="mdi:clipboard-text-clock-outline"></ha-icon><h2>Protokol činnosti</h2></div>
      <p class="hint">Posledních 1000 záznamů. U povelů je uveden výsledek volání služby Home Assistantu.</p>
      <div class="mode-buttons log-filter" role="group" aria-label="Co zobrazit">
        <button type="button" class="action" data-filter="all" aria-pressed="true">Vše</button>
        <button type="button" class="action" data-filter="settings" aria-pressed="false">Nastavení</button>
        <button type="button" class="action" data-filter="activity" aria-pressed="false">Aktivity</button>
        <button type="button" class="action" data-filter="heating" aria-pressed="false">Topení a bojler</button>
      </div>
      <p class="message log-message" role="status"></p>
      <div class="table-wrap log-table" hidden>
        <table><thead><tr><th>Čas</th><th>Zdroj</th><th>Akce</th><th>Entita</th><th>Výsledek a údaje</th></tr></thead><tbody class="log-rows"></tbody></table>
      </div>
        <button type="button" class="action log-more" hidden>Zobrazit starší</button>
    </section>
  </main>`;

const evModes = { manual: "Ruční", waiting: "Čeká", solar: "SOLAR", night: "NT", departure: "Příprava vozidla" };
const boilerModes = { off: "Vypnutý", heat: "Topení", auto: "Automaticky" };
const unavailable = ["unknown", "unavailable"];
const applianceModes = { monitor: "Jen sledovat", manual: "Ručně", solar: "Podle přebytků FVE",
  rules: "Podle pravidel", protection: "Jen ochrana měniče" };
const applianceModeKeys = { ...Object.fromEntries(Object.entries(applianceModes).map(([key, label]) => [label, key])),
  "Auto z FVE": "solar" };
const outletNumbers = ["watts", "min_on_s", "min_off_s"];
const settingsTitles = { solar: "Solární systém", wallbox: "EV", topeni: "Topení a bojler",
  spotrebice: "Spotřebiče", mistnosti: "TH zóny", notifikace: "Oznámení", ceny: "Ceny", vyhodnoceni: "Vyhodnocení" };
const viewAliases = { bojler: "topeni", auto: "wallbox", notifikace: "wallbox", limity: "solar", kokpit: "spotrebice", entity: "spotrebice" };
const deviceRoles = {
  // Order: solar, battery, EPS, grid, ATS, inverter.
  solar: ["pv", "pv_energy_today", "pv_forecast_today",
    "soc", "battery_power", "battery_charge_today", "battery_discharge_today", "eta",
    "battery_charge_switch", "battery_charge_mode", "battery_charge_current",
    "eps", "overload", "eps_voltage",
    "grid_power", "grid_current", "house_bypass_power", "tariff", "tariff_schedule", "tariff_valid",
    "source", "grid_relay", "ats_feedback",
    "inverter_status", "inverter_status_text", "inverter_temperature", "inverter_alarm", "inverter_alarm_code", "inverter_alarm_text",
    "inverter_warning_code", "inverter_warning_text"],
  wallbox: ["ev_status", "ev_power", "current", "session", "wallbox_source", "ev_energy_today",
    "grid_current_l2", "grid_current_l3",
    "connected", "ev_soc", "ev_target_soc", "ev_range", "vehicle_climate"],
  topeni: ["boiler", "boiler_power", "boiler_energy_today"],
};
// Shown inside the inverter state panel instead of the general entity list.
const inverterGroups = [
  ["Provoz", ["inverter_status", "inverter_temperature"]],
  ["Porucha a alarm", ["inverter_alarm", "inverter_alarm_code", "inverter_alarm_text"]],
  ["Výstrahy (cokoli jiného než prázdno nebo 0 je výstraha)", ["inverter_warning_code", "inverter_warning_text"]],
];
const inverterRoles = inverterGroups.flatMap(([, roles]) => roles);

const devicePresence = { has_battery: "Domácí baterie", has_ats: "ATS (přepínač zdroje)", has_wallbox: "EV", has_boiler: "Elektrický bojler nebo spirála" };
const deviceViews = { has_wallbox: "wallbox" };

// Entities listed inside the panel of the part of the system they belong to.
const groupRoles = {
  "FVE": ["pv", "pv_energy_today", "pv_forecast_today"],
  "Domácí baterie": ["soc", "battery_power", "battery_charge_today", "battery_discharge_today", "eta",
    "battery_charge_switch", "battery_charge_mode", "battery_charge_current"],
  "EPS": ["eps", "overload", "eps_voltage"],
  "Síť a tarif": ["grid_power", "grid_current", "house_bypass_power", "source", "grid_relay"],
  "Tarif HDO": ["tariff", "tariff_schedule", "tariff_valid"],
  "ATS": ["ats_feedback"],
  "Wallbox": ["ev_status", "ev_power", "current", "session", "wallbox_source", "ev_energy_today", "grid_current_l2", "grid_current_l3"],
  "Vozidlo": ["connected", "ev_soc", "ev_target_soc", "ev_range"],
  "Předehřev": ["vehicle_climate"],
  "Spirála": ["boiler", "boiler_power", "boiler_energy_today"],
  "Ochrana podle teploty měniče": ["inverter_temperature"],
};

const chargingRules = {
  solar: ["ev_solar_soc_start", "ev_solar_soc_stop", "ev_solar_eta_min", "ev_solar_discharge_w", "ev_solar_charge_w",
    "ev_solar_start_reserve_w", "solar_max_a", "ev_solar_step_s"],
  night: ["night_a", "ev_night_step_s"],
  on: ["ev_manual_max_a", "ev_manual_step_s"],
};

// Every line: a leading word, then pieces of text and fields by name.
const pace = (amps, step) => ["Pak", "nabíjej nejvýš", amps, "A a přidávej po 1 A každých", step, "s"];
const chargingLines = {
  solar: [
    ["Když", "domácí baterie má aspoň", "ev_solar_soc_start", "% (0 = nehlídat)"],
    ["nebo", "bude nabitá do", "ev_solar_eta_min", "min (0 = nehlídat)"],
    ["a", "na start zbývá navíc", "ev_solar_start_reserve_w", "W"],
    pace("solar_max_a", "ev_solar_step_s"),
    ["Baterie", "smí vybíjet", "ev_solar_discharge_w", "W (0 = řídit podle výroby)"],
    ["", "přidávej, když se nabíjí nad", "ev_solar_charge_w", "W"],
    ["Skonči", "když domácí baterie klesne pod", "ev_solar_soc_stop", "% (0 = nehlídat)"],
  ],
  night: [["Když", "je nízký tarif"], pace("night_a", "ev_night_step_s")],
  on: [["Když", "zapneš ON; bez slunce hned ze sítě i ve vysokém tarifu"], pace("ev_manual_max_a", "ev_manual_step_s")],
};
const boilerLines = {
  guard: [["Když", "odběr z měniče překročí", "boiler_limit_w", "W"], ["Pak", "bojler vypni"],
    ["Zpět", "po přetížení až odběr klesne pod", "boiler_resume_w", "W"],
    ["a", "po každém vypnutí počkej na stabilní stav", "boiler_resume_s", "s"]],
};

// The words of the water rules; the name of the main source depends on the setup.
const waterVerbs = (pump) => ({ on: "Ohřívej", off: "Neohřívej", sources: { solar: "spirálou ze SOLARU", low: "spirálou v NT", solar_low: "spirálou ze SOLARU nebo v NT",
  any: "spirálou kdykoli", main: pump ? "čerpadlem" : "kotlem" } });
const waterSources = (pump) => ({ solar: "SOLAR (spirála)", low: "NT (spirála)", solar_low: "SOLAR nebo NT (spirála)", any: "spirála kdykoli, i ze sítě", main: pump ? "TČ" : "KOTEL" });

function boilerSentence(rule, value) {
  return "Vypni bojler, když odběr z měniče překročí " + value("boiler_limit_w") + " W, a po přetížení ho zapni, až klesne pod "
    + value("boiler_resume_w") + " W a vydrží " + value("boiler_resume_s") + " s.";
}

function chargingSentence(rule, value) {
  const number = (name) => Number(value(name) || 0);
  const speed = (amps, step) => " Nejvýš " + value(amps) + " A, po 1 A každých " + value(step) + " s.";
  if (rule === "night") return "Nabíjej v nízkém tarifu." + speed("night_a", "ev_night_step_s");
  if (rule === "on") return "Nabíjej hned, bez slunce ze sítě i ve vysokém tarifu." + speed("ev_manual_max_a", "ev_manual_step_s");
  const when = [number("ev_solar_soc_start") && "má domácí baterie aspoň " + number("ev_solar_soc_start") + " %",
    number("ev_solar_eta_min") && "bude nabitá do " + number("ev_solar_eta_min") + " min"].filter(Boolean);
  const stop = number("ev_solar_soc_stop");
  const drain = number("ev_solar_discharge_w");
  return "Nabíjej z přebytku FVE" + (when.length ? ", začni, když " + when.join(" nebo ") : "")
    + (stop ? ", a skonči, když baterie klesne pod " + stop + " %" : "") + "."
    + (drain ? " Baterie smí vybíjet nejvýš " + drain + " W." : "") + speed("solar_max_a", "ev_solar_step_s");
}

// "≈ 26 Kč za prosinec · teď 6,58 Kč/kWh": what charging from the grid has cost this month.
function chargingCost(ev) {
  const month = ev.history?.months?.[0];
  if (!Number.isFinite(ev.price_kwh)) return "—";
  const now = "teď " + ev.price_kwh.toLocaleString("cs-CZ", { minimumFractionDigits:2, maximumFractionDigits:2 }) + " Kč/kWh";
  const spent = netCost(month?.kc, month?.saved);
  return spent ? "≈ " + spent + " za "
    + new Date(month.month + "-15").toLocaleDateString("cs-CZ", { month:"long" }) + " · " + now : now;
}

// What was paid less what the sun saved; a minus means the sun gave more than the grid took.
function netCost(kc, saved) {
  if (!Number.isFinite(kc) && !Number.isFinite(saved)) return "";
  const value = (Number.isFinite(kc) ? kc : 0) - (Number.isFinite(saved) ? saved : 0);
  return (value <= -.05 ? "−" : "") + quantity(Math.abs(value), "Kč");
}

const historyPanels = { "Statistika nabíjení": "ev", "Statistika bojleru": "boiler" };
const historyColumns = { solar: "SOLAR", nt: "NT", vt: "VT", away: "Mimo wallbox" };

const settingGroups = [
  ["FVE", {
    pv_capacity_w: "Rozsah budíku FVE (W, 0 = bez stupnice)",
    pv_reserve_w: "Rezerva výkonu FVE (W)",
  }, "solar"],
  ["Domácí baterie", {
    home_battery_capacity_kwh: "Kapacita solární baterie (kWh, pro výpočet „nabitá do“)",
    control_battery: "Nabíjet baterii ze sítě podle pravidel",
    battery_close_relay: "Při nabíjení ze sítě sepnout relé sítě na měniči", battery_grid_a: "Proud nabíjení ze sítě (A, když je přiřazený proud)",
    battery_mode_charge: "Název režimu pro nabíjení (když je přiřazený výběr)",
    battery_mode_idle: "Název režimu po skončení",
  }, "solar"],
  ["EPS", {
    inverter_limit_w: "Limit EPS (W)",
    eps_reserve_w: "Rezerva před limitem EPS (W)",
    eps_recovery_s: "Doba stabilního návratu EPS (s)",
    power_max_age_s: "Maximální stáří měření (s)",
    fixed_source_solar: "Pevný zdroj bez ATS je FVE/EPS",
  }, "solar"],
  ["Síť a tarif", {
    grid_capacity_w: "Rozsah budíku sítě (W, 0 = bez stupnice)",
    grid_limit_a: "Proudový limit síťové větve (A, 0 zakáže start)",
    ats_on_is_solar: "Přepínač zdroje domu zapnutý = FVE",
    grid_estimate: "Bez hlavního elektroměru odhadovat proud ze sítě z odběru domu (jen 1 fáze)",
    grid_reserve_w: "Odhad · rezerva pro neměřené spotřebiče (W)",
  }, "solar"],
  ["Tarif HDO", {}, "solar"],
  ["ATS", {
    control_source: "Automaticky přepínat ATS",
    ats_feedback_on_is_solar: "Snímač polohy ATS zapnutý = FVE",
    ats_switching_verified: "Hardwarové blokování ATS ověřeno",
    ats_switch_confirms: "ATS nemá snímač polohy, platí stav přepínače",
  }, "solar"],
  ["Stav měniče", {
    alarm_status_normal: "Provozní stav: v normě", alarm_status_warning: "Provozní stav: výstraha",
    alarm_status_fault: "Provozní stav: porucha",
    alarm_code_normal: "Kódy: v normě", alarm_code_warning: "Kódy: výstraha", alarm_code_fault: "Kódy: porucha",
    alarm_warn_normal: "Varování: v normě", alarm_warn_warning: "Varování: výstraha", alarm_warn_fault: "Varování: porucha",
    alarm_names_status: "Vlastní texty stavu", alarm_names_warn: "Vlastní texty varování", alarm_names_code: "Vlastní texty alarmu",
  }, "solar"],
  ["Wallbox", {
    phases: "Počet fází nabíječky",
    control_wallbox_source: "Automaticky přepínat zdroj wallboxu",
    wallbox_source_on_is_solar: "Přepínač zdroje wallboxu zapnutý = FVE",
    ev_indicator_w: "Ikona · rozsvícení od (W)",
    ev_indicator_hold_s: "Ikona · dosvit (s)",
  }, "wallbox"],
  ["Nabíjení", {
    ev_solar_soc_start: "SOLAR · start od baterie (%, 0 = nehlídat)",
    ev_solar_soc_stop: "SOLAR · stop pod baterií (%, 0 = nehlídat)",
    ev_solar_eta_min: "SOLAR · nebo start, když bude nabitá do (min, 0 = nehlídat)",
    ev_solar_discharge_w: "SOLAR · řídit podle baterie, povolené vybíjení (W, 0 = podle výroby)",
    ev_solar_charge_w: "SOLAR · podle baterie přidávat, když se nabíjí nad (W)",
    ev_solar_start_reserve_w: "SOLAR · rezerva navíc pro start (W)",
    solar_max_a: "SOLAR · max. proud (A)", ev_solar_step_s: "SOLAR · prodleva pro +1 A (s)",
    night_a: "NT · max. proud (A)", ev_night_step_s: "NT · prodleva pro +1 A (s)",
    ev_manual_max_a: "ON · max. proud (A)", ev_manual_step_s: "ON · prodleva pro +1 A (s)",
  }, "wallbox"],
  ["Vozidlo", {
    vehicle_target_soc: "Cílový stav nabití (%), stejný jako limit v autě (limit jen ke čtení ho omezuje shora)",
    vehicle_battery_capacity_kwh: "Využitelná kapacita baterie auta (kWh, 0 = bez odhadu)",
    vehicle_capacity_auto: "Kapacitu brát z měření nabíjení",
    vehicle_charging_efficiency: "Účinnost nabíjení (%), zbytek jsou ztráty",
  }, "wallbox"],
  ["Předehřev", {
    ev_auto_preheat: "Automatický předehřev při spuštění klimatizace",
    ev_auto_preheat_minutes: "Doba automatického předehřevu (min)",
    ev_preheat_max_a: "Předehřev · max. proud (A)", ev_preheat_step_s: "Předehřev · prodleva pro +1 A (s)",
  }, "wallbox"],
  ["Ochrana podle teploty měniče", {
    ev_thermal_enabled: "Omezit proud podle teploty měniče",
    ev_thermal_limit_c: "Začít omezovat od (°C)", ev_thermal_max_a: "Proud při omezení (A)",
    ev_thermal_stop_c: "Zastavit od (°C)", ev_thermal_resume_c: "Obnovit nejvýše při (°C)",
    ev_thermal_resume_s: "Doba stabilního vychladnutí (s)",
  }, "wallbox"],
  ["Statistika nabíjení", {}, "wallbox"],
  ["Oznámení", {
    ev_notify_service: "Kam oznamovat",
    ev_notify_connected: "Připojení auta", ev_notify_session: "Začátek a konec nabíjení",
    ev_notify_preheat: "Začátek a konec předehřevu", ev_notify_protection: "Porucha nebo omezení měniče",
    ev_notify_actions: "Tlačítka pro volbu režimu při připojení",
    notify_wait_min: "Upozornění sbírat a posílat najednou po (min, 0 = hned)",
  }, "wallbox"],
  ["Spirála", {
    boiler_w: "Orientační příkon spirály (W), SOLAR čeká na takový přebytek",
    boiler_indicator_w: "Ikona · rozsvícení od (W)",
    boiler_indicator_hold_s: "Ikona · dosvit (s)",
  }, "topeni"],
  ["Ochrana EPS", {
    boiler_limit_w: "Ochranný strop EPS pro bojler (W)",
    boiler_resume_w: "Obnovení bojleru pod odběrem (W)",
    boiler_resume_s: "Doba stabilní obnovy bojleru (s)",
  }, "topeni"],
  ["Statistika bojleru", {}, "topeni"],
];

const inputRoles = {
  pv: "Výroba FVE",
  eps: "Odběr EPS",
  overload: "Činný výkon EPS",
  soc: "Nabití domácí baterie",
  eta: "Odhad do nabití",
  ev_power: "Příkon nabíječky",
  ev_status: "Stav nabíječky",
  connected: "Auto připojeno",
  tariff: "Nízký tarif HDO",
  source: "Přepínač zdroje domu (ATS nebo IN Grid relé)",
  grid_relay: "Relé sítě na měniči",
  wallbox_source: "Přepínač zdroje wallboxu (FVE / síť)",
  session: "Spínač nabíjecí relace",
  current: "Nastavený proud nabíječky",
  boiler: "Termostat nebo relé spirály",
  boiler_power: "Senzor příkonu bojleru",
  battery_power: "Výkon domácí baterie (+ nabíjení)",
  battery_charge_switch: "Nabíjení ze sítě · přepínač",
  battery_charge_mode: "Nabíjení ze sítě · výběr režimu",
  battery_charge_current: "Nabíjení ze sítě · proud",
  grid_current: "Proud sítě na zatížené fázi",
  ev_soc: "Nabití vozidla",
  ev_target_soc: "Max. nabití nastavené v autě",
  ev_range: "Dojezd auta",
  tariff_schedule: "HDO rozvrh",
  tariff_valid: "HDO data platná",
  inverter_alarm: "Binární alarm měniče",
  inverter_alarm_code: "Číselný kód alarmu měniče",
  inverter_status_text: "Text provozního stavu",
  inverter_alarm_text: "Text alarmu měniče",
  inverter_warning_code: "Kód výstrahy měniče",
  inverter_warning_text: "Text výstrahy měniče",
  ats_feedback: "Snímač skutečné polohy ATS",
  vehicle_climate: "Klimatizace auta aktivní",
  pv_energy_today: "Počítadlo výroby FVE",
  pv_forecast_today: "Dnešní odhadovaná výroba FVE",
  ev_energy_today: "Počítadlo energie wallboxu",
  boiler_energy_today: "Počítadlo energie bojleru",
  grid_power: "Výkon na síťovém vstupu měniče (+ odběr, − dodávka)",
  house_bypass_power: "Příkon celého domu na síťovém bypassu",
  eps_voltage: "Výstupní napětí EPS měniče",
  battery_charge_today: "Dnes nabito do domácí baterie",
  battery_discharge_today: "Dnes vybito z domácí baterie",
  inverter_status: "Provozní stav měniče",
  inverter_temperature: "Vnitřní teplota měniče",
  grid_current_l2: "Proud sítě na druhé fázi wallboxu",
  grid_current_l3: "Proud sítě na třetí fázi wallboxu",
};
const auditActions = {
  turn_on: "Zapnout", turn_off: "Vypnout", set_value: "Nastavit hodnotu",
  set_temperature: "Nastavit teplotu bojleru",
  set_hvac_mode: "Nastavit režim termostatu", set_preset_mode: "Nastavit preset bojleru",
  entity_assign: "Změna základní entity", watch_add: "Přidání sledované entity",
  watch_change: "Změna sledované entity", watch_remove: "Odebrání sledované entity",
  controls_save: "Změna nastavení regulátoru", outlet_add: "Přidání zásuvky",
  heating_save: "Změna nastavení topení", heating_meter: "Stav plynoměru",
  prices_save: "Změna cen elektřiny",
  heating_start: "Topení: začátek", heating_stop: "Topení: konec", heating_target: "Cílová teplota doma",
  heating_release: "Topení: povel kotli zrušen",
  water_target: "Kotel: teplota vody v bojleru", water_release: "Kotel: vrácena původní teplota vody", water_hand: "Ohřev vody hned",
  backup_restore: "Obnovení ze zálohy", outlet_edit: "Úprava zásuvky", outlet_remove: "Odebrání zásuvky",
  mode_change: "Změna režimu", departure_start: "Povolena příprava před jízdou",
  departure_cancel: "Zrušeno povolení odběru", departure_finished: "Příprava před jízdou ukončena",
  departure_skipped: "Příprava přeskočena kvůli stavu wallboxu", outlet_restart_blocked: "Automatický návrat zásuvky blokován",
  rules_save: "Změna pravidel", appliance_notification: "Oznámení", wallbox_notification: "Oznámení",
};
const auditDevices = { ev: "Auto", boiler: "Bojler", battery: "Domácí baterie" };
const auditOrigins = { automatic: "Automatika", manual: "Ruční povel", settings: "Nastavení" };
const auditKeys = {
  priority_solar_delay_s: "Doba stabilního přebytku (s)",
  ...Object.assign({}, ...settingGroups.map(([, fields]) => fields)),
  previous: "Původní entita", role: "Role", value: "Hodnota", preset_mode: "Preset",
  hvac_mode: "Režim", temperature: "Teplota", enabled: "Automatické řízení", priority: "Priorita",
  watts: "Orientační příkon (W)", min_on_s: "Min. zapnutí (s)", min_off_s: "Min. vypnutí (s)",
  power_sensor: "Senzor příkonu",
  interventions_active: "Aktivní zásahy", minutes: "Minuty", grid: "Odběr ze sítě",
  restart_after_overload: "Automatický návrat po odstavení",
  ev_indicator_w: "Wallbox · rozsvícení od (W)", boiler_indicator_w: "Bojler · rozsvícení od (W)",
  indicator_w: "Práh rozsvícení (W)", indicator_hold_s: "Dosvit po vypnutí (s)",
  reason: "Důvod", device: "Zařízení", sentences: "Pravidla", override: "Ruční volba", mode: "Režim",
  protection_only: "Jen ochrana", name: "Název", room: "Místnost", icon: "Ikona", solar_only: "Jen ze soláru",
  max_on_s: "Max. doba běhu (s)", icon_color: "Barva ikony", estimate_w: "Odhadovaný příkon (W)", cycles: "Počítat cykly", cycle_w: "Cyklus od (W)", cycle_pause_min: "Konec cyklu po (min)", cycles_offset: "Oprava počtu cyklů", hours_offset: "Oprava motohodin", alert_entity: "Entita varování", alert_state: "Varování při stavu", alert_text: "Věta varování", power_states: "Stavy podle příkonu", thermostat: "Regulátor",
  thermostat_normal: "Regulátor · jinak", thermostat_boost: "Regulátor · nastav", thermostat_window: "Čidlo okna", thermostat_normal_mode: "Regulátor · režim jinak",
  battery: "Domácí baterie", boiler: "Bojler", ev: "Auto", rules: "Starší pravidla", blocks: "Blokace",
  ev_solar: "SOLAR", ev_night: "NT", hours_source: "Motohodiny počítat", hours_w: "Motohodiny nad (W)",
};
const hoursSources = { off: "nepočítat", on: "když je sepnutý", power: "když odběr přesáhne" };
// Turns stored log details, also nested ones, into readable Czech parts.
function auditValue(key, value, device) {
  if (value == null || value === "") return "—";
  if (key === "role") return inputRoles[value] ?? value;
  if (key === "hours_source") return hoursSources[value] ?? value;
  if (key === "device") return auditDevices[value] ?? value;
  if (typeof value === "boolean") return value ? "Ano" : "Ne";
  if (key === "sentences") {
    const verbs = device === "boiler" ? waterVerbs()
      : device ? { on: "Nabíjej", off: "Nenabíjej" } : { on: "Zapni", off: "Vypni" };
    return value.length ? value.map((rule, index) => describeRule(rule, index, verbs)).join(" ") : "bez pravidel";
  }
  if (Array.isArray(value)) return value.length ? value.map((entry) => auditValue("", entry, device)).join(", ") : "—";
  if (typeof value === "object") return "{ " + auditLines(value, key in auditDevices ? key : device).join(", ") + " }";
  return value;
}

function auditLines(details, device = details?.device) {
  return Object.entries(details ?? {}).filter(([, value]) => value != null).flatMap(([key, value]) =>
    key === "changed"
      ? Object.entries(value).map(([name, [before, after]]) => (auditKeys[name] ?? name) + ": "
        + (name === "sentences" ? auditValue(name, after ?? [], device) : auditValue(name, before, device) + " → " + auditValue(name, after, device)))
      : [(auditKeys[key] ?? key) + " – " + auditValue(key, value, device)]);
}

const dateFormat = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "short", timeStyle: "medium" });

function entityOption(id, name) {
  const option = document.createElement("option");
  option.value = id;
  option.textContent = id && id !== name ? name + " · " + id : name;
  return option;
}

function quantity(value, unit) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
  return numberFormat.format(Number(value)) + (unit ? " " + unit : "");
}

function stateLabel(state, labels) {
  if (!state || unavailable.includes(state)) return "—";
  return labels[state] ?? state;
}


const energyFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 });

function duration(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  if (seconds < 60) return seconds + " s";
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? minutes + " min" : Math.floor(minutes / 60) + " h " + minutes % 60 + " min";
}

function energy(value, estimated = false) {
  return Number.isFinite(value) ? (estimated ? "≈ " : "") + energyFormat.format(value) + " kWh" : "—";
}


function toggleButtons(container, caption, input, labels, values, onChange) {
  if (!labels) {
    const title = document.createElement("span");
    title.textContent = caption;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hem-switch";
    button.setAttribute("role", "switch");
    button.setAttribute("aria-label", caption);
    button.innerHTML = switchFace;
    input.type = "hidden";
    const select = (value) => {
      input.value = String(value);
      setSwitchState(button, value);
    };
    button.addEventListener("click", () => { select(input.value !== "true"); onChange?.(); });
    container.classList.add("hem-switch-row", "form-row");
    container.append(title, input, button);
    select(false);
    return { input, select };
  }
  const title = document.createElement("span");
  title.className = "group-title";
  title.textContent = caption;
  const row = document.createElement("div");
  row.className = "mode-buttons";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", caption);
  input.type = "hidden";
  const buttons = labels.map((label, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "action";
    button.textContent = label;
    button.addEventListener("click", () => { select(values[index]); onChange?.(); });
    return button;
  });
  const select = (value) => {
    input.value = String(value);
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(value === values[index])));
  };
  row.append(...buttons);
  container.classList.add("form-row");
  container.append(title, input, row);
  return { input, select, buttons };
}

// One field for both searching and choosing; the select stays as the hidden value holder.
function comboBox(input, select) {
  const row = input.closest("label");
  const source = select.closest("label");
  const box = document.createElement("div");
  box.className = "combo";
  const list = document.createElement("div");
  list.className = "combo-list";
  list.hidden = true;
  row.firstElementChild.textContent = source.firstElementChild.textContent;
  row.before(box);
  box.append(row, list, source);
  source.hidden = true;
  select.required = false;
  const sync = () => {
    const chosen = select.value && select.options[select.selectedIndex];
    input.placeholder = chosen ? chosen.textContent : "Vyber nebo napiš název";
  };
  const render = () => {
    const items = [...select.options].filter((option) => option.value).map((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = option.textContent;
      button.setAttribute("aria-pressed", String(option.value === select.value));
      button.addEventListener("click", () => {
        select.value = option.value;
        input.value = "";
        input.dispatchEvent(new Event("input"));
        select.dispatchEvent(new Event("change"));
        // Last: the focused search field opens the list again on its own "input".
        list.hidden = true;
      });
      return button;
    });
    const note = select.options[0] && !select.options[0].value ? select.options[0].textContent : "";
    if (!items.length || note.startsWith("Nic nenalezeno")) {
      const empty = document.createElement("span");
      empty.textContent = note;
      items.unshift(empty);
    }
    list.replaceChildren(...items);
    sync();
  };
  const value = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  Object.defineProperty(select, "value", {
    get() { return value.get.call(this); },
    set(next) { value.set.call(this, next); sync(); },
  });
  new MutationObserver(render).observe(select, { childList: true });
  const open = () => { render(); list.hidden = false; };
  input.addEventListener("focus", open);
  input.addEventListener("click", open);
  input.addEventListener("input", () => { if (input.getRootNode().activeElement === input) list.hidden = false; });
  list.addEventListener("mousedown", (event) => event.preventDefault());
  box.addEventListener("focusout", (event) => { if (!box.contains(event.relatedTarget)) list.hidden = true; });
  box.addEventListener("keydown", (event) => { if (event.key === "Escape") list.hidden = true; });
}

class SmartEnergyPanel extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = deviceStyles + layout + pageStyles + zonesSky;
    const calmSwitch = root.querySelector(".calm-switch");
    setSwitchState(calmSwitch, calm);
    calmSwitch.addEventListener("click", () => {
      try { localStorage.setItem("hem-lite", calm ? "0" : "1"); } catch { return; }
      location.reload();
    });
    for (const [selector, key, choices, current] of [[".skin-choice", "hem-skin", SKINS, skin], [".sky-choice", "hem-sky", SKIES, sky]]) {
      const select = root.querySelector(selector);
      select.append(...Object.entries(choices).map(([value, label]) => new Option(label, value, false, value === current)));
      select.addEventListener("change", () => {
        try { localStorage.setItem(key, select.value); } catch { return; }
        location.reload();
      });
    }
    root.querySelector(".sky-move").hidden = !calm;
    const skySwitch = root.querySelector(".sky-switch");
    setSwitchState(skySwitch, skyMoves);
    skySwitch.addEventListener("click", () => {
      try { localStorage.setItem("hem-sky-move", skyMoves ? "0" : "1"); } catch { return; }
      location.reload();
    });
    this.fields = Object.fromEntries(
      Array.from(root.querySelectorAll("[data-field]"), (el) => [el.dataset.field, el])
    );
    this.cockpit = root.querySelector("smart-energy-cockpit");
    for (const card of this.cockpit.shadowRoot.querySelectorAll("smart-energy-solar, smart-energy-vehicle, smart-energy-boiler, smart-energy-heating")) {
      card.setAttribute("panel-controls", "");
    }
    const detailDialogs = new Map([...root.querySelectorAll(".detail-dialog")].map((dialog) => [dialog.dataset.detail, dialog]));
    for (const dialog of detailDialogs.values()) {
      dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
    }
    this.cockpit.addEventListener("hem-open-detail", (event) => {
      // The thermostat stands at the top of the detail of the heating.
      // "heating-zones:3" opens the window with that one zone alone.
      const [what, one] = event.detail.split(":");
      const dialog = detailDialogs.get(what === "heating-program" ? "heating" : what);
      if (dialog && !dialog.open) {
        dialog.showModal();
        if (["heating", "heating-program"].includes(event.detail)) {
          this.openHeating("program");
          this.openHeating("detail");
        } else if (what === "heating-zones") {
          const section = this.shadowRoot.querySelector("#heating-zones"), view = section.querySelector("smart-energy-heating-zones");
          section.toggleAttribute("data-one", Boolean(one));
          view.chosen = one ?? null;
          section.querySelector("h2").textContent = view.data?.rooms?.find((room) => room.id === one)?.name ?? "TH zóny";
          // Only for reading: the zones are set up in the settings.
          this.openHeating("zones", "#heating-zones ");
        } else {
          if (event.detail === "boiler") this.openHeating("boiler");
          this.loadDetailRules();
        }
      }
    });
    root.querySelector(".settings-page smart-energy-heating-settings").addEventListener("hem-electric-boiler", ({ detail }) => this.setElectricBoiler(detail));
    root.querySelector(".heating-coil button").addEventListener("click", () => {
      this.cockpit.dispatchEvent(new CustomEvent("hem-open-detail", { detail: "boiler" }));
    });
    this.bindChargePlan(root.querySelector(".charge-plan"));
    for (const button of root.querySelectorAll(".detail-modes button")) {
      button.addEventListener("click", async () => {
        const device = button.parentElement.dataset.modes;
        await (device === "ev" ? this.chooseCharging(button.dataset.value) : this.chooseBoiler(button.dataset.value));
        await this.loadDetailRules();
      });
    }
    for (const button of root.querySelectorAll(".position-choice button")) {
      button.addEventListener("click", () => this.sendDeviceCommand(button.parentElement.dataset.position, button.dataset.value));
    }
    this.cockpit.addEventListener("hem-charge-profile", (event) => {
      this.chooseCharging(event.detail);
    });
    this.cockpit.addEventListener("hem-ev-target", (event) => this.currentHass
      .callService("number", "set_value", { entity_id: "number.smart_energy_ev_target", value: event.detail }));
    this.cockpit.addEventListener("hem-ev-climate", (event) => this.currentHass
      .callService("climate", event.detail.service, event.detail.data));
    this.cockpit.addEventListener("hem-boiler-mode", (event) => this.chooseBoiler(event.detail));
    this.appliances = root.querySelector("smart-energy-appliances");
    this.appliances.changeOutletMode = (entity, value) => this.setOutletMode(entity, null, true, value === "rules" ? null : value);
    this.modeButtons = [...root.querySelectorAll("[data-mode]")];
    this.modeMessage = root.querySelector(".mode-message");
    this.globalModeMessage = root.querySelector(".global-mode-message");
    this.departureStart = root.querySelector(".departure-start");
    this.departureStop = root.querySelector(".departure-stop");
    this.departureMinutes = root.querySelector(".departure-minutes");
    this.departureTime = root.querySelector(".departure-time");
    this.departureMessage = root.querySelector(".departure-message");
    this.modeButtons.forEach((button) => button.addEventListener("click", () => this.setMode(button)));
    this.departureStart.addEventListener("click", () => this.setDeparture(Number(this.departureMinutes.value)));
    this.departureStop.addEventListener("click", () => this.setDeparture(0));
    this.applianceList = root.querySelector(".appliance-list");
    this.applianceSearch = root.querySelector(".appliance-search");
    this.applianceSort = "name";
    this.applianceSearch.addEventListener("input", () => this.queueUpdate());
    const sortButtons = [...root.querySelectorAll("[data-appliance-sort]")];
    sortButtons.forEach((button) => button.addEventListener("click", () => {
      this.applianceSort = button.dataset.applianceSort;
      sortButtons.forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));
      this.queueUpdate();
    }));
    this.pages = [root.querySelector(".overview-page"), root.querySelector(".settings-page"), root.querySelector(".log-page")];
    this.pageSwitch = root.querySelector(".page-switch");
    this.settingsTop = root.querySelector(".settings-top");
    this.entityRows = root.querySelector(".entity-rows");
    this.watchedRows = root.querySelector(".watched-rows");
    this.watchedTable = root.querySelector(".watched-table");
    this.entityForm = root.querySelector(".entity-form");
    this.entityMessage = root.querySelector(".entity-message");
    this.addEntity = root.querySelector(".add-entity");
    this.removeEntity = root.querySelector(".remove-entity");
    this.logRows = root.querySelector(".log-rows");
    this.logTable = root.querySelector(".log-table");
    this.logMore = root.querySelector(".log-more");
    this.logMore.addEventListener("click", () => {
      this.logShown += 200;
      this.updateAudit({});
    });
    this.logMessage = root.querySelector(".log-message");
    this.logFilter = "all";
    for (const button of root.querySelectorAll(".log-filter button")) {
      button.addEventListener("click", () => {
        this.logFilter = button.dataset.filter;
        for (const other of button.parentElement.children) other.setAttribute("aria-pressed", String(other === button));
        this.updateAudit({});
      });
    }
    this.addEntity.addEventListener("click", () => this.openEntity(null, null));
    this.entityForm.elements.search.addEventListener("input", () => this.fillEntityPicker());
    this.entitySlot = root.querySelector(".entity-slot");
    comboBox(this.entityForm.elements.search, this.entityForm.elements.entity);
    this.allEntitiesHome = root.querySelector(".watched-card .entity-slot-home");
    this.saveStatus = root.querySelector(".autosave-status");
    this.entityForm.addEventListener("submit", (event) => event.preventDefault());
    this.entityForm.elements.entity.addEventListener("change", () => {
      const value = this.entityForm.elements.entity.value;
      if (value && value !== this.entityEdit?.expected) this.saveEntity(false);
    });
    this.removeEntity.addEventListener("click", () => this.saveEntity(true));
    root.querySelector(".cancel-entity").addEventListener("click", () => this.closeEntityForm());
    this.form = root.querySelector(".outlet-form");
    this.formTitle = root.querySelector(".form-title");
    this.formHome = root.querySelector(".outlet-form-home");
    this.formMessage = root.querySelector(".outlet-form-message");
    this.addOutlet = root.querySelector(".add-outlet");
    this.removeOutlet = root.querySelector(".remove-outlet");
    this.message = root.querySelector(".outlet-message");
    this.picker = this.form.querySelector(".picker");
    this.controls = Object.fromEntries([...this.form.querySelectorAll("input[name], select[name]")]
      .map((input) => [input.name, input]));
    this.outletToggle = toggleButtons(root.querySelector(".outlet-enable"), "Řízení spotřebiče",
      Object.assign(document.createElement("input"), { name: "outlet_mode" }),
      ["Jen sledovat", "Ručně", "Podle přebytků FVE", "Podle pravidel", "Jen ochrana EPS"],
      ["monitor", "manual", "solar", "rules", "protection"], () => this.updateOutletMode());
    this.applianceEditor = new ApplianceEditor(this.form,
      () => this.currentHass?.states ?? {}, () => this.selectedOutlet?.entity ?? this.controls.entity.value,
      () => Boolean(this.entities.boiler && this.entities.boiler === (this.selectedOutlet?.entity ?? this.controls.entity.value)));
    this.applianceEditor.getRooms = () => { rememberRooms(this.heatingNow?.rooms); return this.heatingNow?.rooms ?? []; };
    this.applianceEditor.haChoices = () => this.applianceNames();
    this.modeSelect = this.compactModes(root.querySelector(".outlet-enable"));
    this.form.addEventListener("change", () => this.updateFormHead());
    this.bindBackup();
    this.runtimes = new Map();
    this.cycleCounts = new Map();
    this.applianceEditor.getPhones = () => ({
      all: outputTargets(this.currentHass),
      preferred: this.phone ?? "",
    });
    this.form.addEventListener("appliance-type", (event) => {
      this.controls.watts.value = event.detail;
      const rule = this.form.querySelector("smart-energy-zone-rule");
      rule.kind = this.applianceEditor.model.kind;
      rule.retyped = true;
      rule.show();
      this.fillEntity();
    });
    this.form.addEventListener("hem-zone-rule", (event) => this.form.toggleAttribute("data-zone", event.detail));
    this.applianceEditor.getRuntime = () => this.runtimes.get(this.selectedOutlet?.entity);
    this.applianceEditor.getCycles = () => this.cycleCounts.get(this.selectedOutlet?.entity);
    this.form.addEventListener("rule-mode", (event) => {
      this.outletToggle.select(event.detail);
      this.updateOutletMode();
    });
    // A required value hidden in the closed panel must still be reachable.
    this.form.addEventListener("invalid", (event) => {
      const advanced = event.target.closest("details");
      if (advanced) advanced.open = true;
    }, true);
    comboBox(this.controls.search, this.controls.entity);
    comboBox(this.controls.meter_search, this.controls.power_sensor);
    this.suggestion = root.querySelector(".meter-suggestion");
    this.tuningForm = root.querySelector(".tuning-form");
    this.tuningFields = root.querySelector(".tuning-fields");
    this.tuningMessage = root.querySelector(".tuning-message");
    this.boilerMessage = root.querySelector(".boiler-message");
    this.boilerPresets = root.querySelector(".boiler-presets");
    this.atsMessage = root.querySelector(".ats-message");
    this.deviceButtons = [...root.querySelectorAll("[data-command]")];
    this.deviceButtons.forEach((button) => {
      button.addEventListener("click", () => this.sendDeviceCommand(button.dataset.command));
    });
    this.tuningForm.addEventListener("submit", (event) => {
      event.preventDefault();
      this.queueControlsSave(0);
    });
    this.tuningForm.addEventListener("change", () => this.queueControlsSave(200));
    this.tuningForm.addEventListener("input", (event) => {
      if (event.target.type !== "hidden" && event.target.tagName !== "SELECT") this.queueControlsSave(1200);
    });
    this.addOutlet.addEventListener("click", () => this.openOutlet());
    this.controls.search.addEventListener("input", () => this.fillPicker());
    this.controls.entity.addEventListener("change", () => {
      const picked = this.controls.entity.value;
      // A new appliance starts with the rules of the type its name suggests.
      if (picked && !this.selectedOutlet && !this.applianceEditor.model?.kind) {
        // A thermostat that only heats is a head on a radiator.
        const modes = this.currentHass?.states[picked]?.attributes.hvac_modes ?? [];
        const guess = picked.startsWith("climate.") && modes.includes("heat") && !modes.includes("cool") ? "valve"
          : guessType(this.currentHass?.states[picked]?.attributes.friendly_name ?? picked);
        if (guess !== "other") queueMicrotask(() => this.applianceEditor.applyType(guess));
      }
      this.suggestOutletMeter();
      if (!this.selectedOutlet) this.watchZoneRule(picked);
      this.applianceEditor.drawRules();
    });
    this.controls.power_sensor.addEventListener("change", () => {
      this.lastSuggestion = null;
      this.suggestion.textContent = "";
    });
    this.controls.meter_search.addEventListener("input", () => this.fillMeterPicker(this.controls.power_sensor.value));
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.saveOutlet(false);
    });
    this.removeOutlet.addEventListener("click", () => this.saveOutlet(true));
    const swap = this.form.querySelector(".outlet-entity select");
    // The choice replaces the appliance itself, so the autosave of the form must not see it.
    swap.addEventListener("input", (event) => event.stopPropagation());
    swap.addEventListener("change", (event) => {
      event.stopPropagation();
      this.replaceEntity(swap.value);
    });
    // A saved appliance stores every change by itself; only a new one has to be added.
    for (const type of ["input", "change", "click"]) this.form.addEventListener(type, () => this.queueOutletSave());
    root.querySelector(".cancel-outlet").addEventListener("click", () => {
      if (!this.settingsBusy) this.closeOutlet();
    });
    root.querySelector(".menu").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    });
  }

  connectedCallback() {
    this.showPage();
    this.queueUpdate();
  }

  disconnectedCallback() {
    this.unsubscribe("entity");
    this.unsubscribe("audit");
  }

  set narrow(value) {
    this.toggleAttribute("narrow", Boolean(value));
  }

  set hass(value) {
    const first = !this.currentHass;
    this.currentHass = value;
    tellIfOld(value);
    if (first) {
      this.showPage();
      this.queueUpdate();
    } else {
      paceDraw(this, () => { if (this.isConnected) this.update(); });
    }
  }

  set panel(value) {
    this.panelConfig = value?.config;
    this.showPage();
    this.queueUpdate();
  }

  set route(value) {
    this.currentRoute = value;
    this.showPage();
  }

  showPage() {
    const path = this.currentRoute?.path || window.location.pathname.slice("/smart-energy".length);
    const [main, sub] = path.split("/").filter(Boolean);
    const page = { nastaveni: 1, protokol: 2 }[main] ?? 0;
    this.pages.forEach((element, index) => { element.hidden = page !== index; });
    const onOverview = page === 0;
    const label = onOverview ? "Nastavení" : "Přehled";
    this.pageSwitch.href = onOverview ? "/smart-energy/nastaveni" : "/smart-energy";
    this.pageSwitch.title = label;
    this.pageSwitch.setAttribute("aria-label", label);
    this.pageSwitch.firstElementChild.setAttribute("icon", onOverview ? "mdi:cog-outline" : "mdi:view-dashboard-outline");
    this.settingsTop.hidden = onOverview;
    if (page === 2) {
      this.shadowRoot.querySelectorAll("[data-settings-link]").forEach((link) => {
        if (link.dataset.settingsLink === "protokol") link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }
    if (page === 1) {
      const view = viewAliases[sub] ?? sub;
      this.settingsView = Object.hasOwn(settingsTitles, view) ? view : "solar";
      this.shadowRoot.querySelector(".settings-page smart-energy-heating-settings").toggleAttribute("data-rooms", this.settingsView === "mistnosti");
      this.showSettingsView();
    }
    if (page === 1 && this.settingsView === "ceny" && this.currentHass && this.panelConfig) {
      this.shadowRoot.querySelector("smart-energy-prices").open(this.currentHass,
        (type, changes) => this.callSettings(type, changes));
      this.openHeating("prices");
    }
    if (page === 1 && this.settingsView === "vyhodnoceni" && this.currentHass && this.panelConfig) {
      this.openHeating("review", ".settings-page ");
    }
    if (page === 1 && ["topeni", "mistnosti"].includes(this.settingsView) && this.currentHass && this.panelConfig) {
      this.openHeating("settings", ".settings-page ");
      this.openHeating("tank", ".water-fold ");
    }
    if (page === 1 && this.currentHass && this.panelConfig && !this.controlSnapshot && !this.loadingControls) {
      this.loadControls();
    }
    if (!this.isConnected || !this.currentHass || !this.panelConfig) return;
    this.subscribe("entity", "entities", (settings) => {
      this.entitySettings = settings;
      this.addEntity.disabled = false;
      this.queueUpdate();
    });
    if (page === 2) {
      this.subscribe("audit", "audit", (payload) => this.updateAudit(payload));
    } else {
      this.unsubscribe("audit");
    }
  }

  openHeating(part, inside = "") {
    const element = this.shadowRoot.querySelector(inside + (part === "prices" ? "smart-energy-gas-prices" : "smart-energy-heating-" + part));
    element.open(this.currentHass, (type, changes) => this.callSettings(type, changes));
  }

  bindBackup() {
    const find = (name) => this.shadowRoot.querySelector("." + name);
    const file = find("backup-file");
    const message = find("backup-message");
    const fail = (err) => this.report(message, err.message || "Nepodařilo se to.", true);
    find("backup-save").addEventListener("click", async () => {
      try {
        const backup = await this.callSettings("smart_energy/backup/export");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
        link.download = "hem-zaloha-" + backup.created.slice(0, 10) + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        this.report(message, "Záloha je stažená.");
      } catch (err) {
        fail(err);
      }
    });
    find("backup-load").addEventListener("click", () => file.click());
    file.addEventListener("change", async (event) => {
      event.stopPropagation();
      const chosen = file.files[0];
      file.value = "";
      if (!chosen) return;
      try {
        let backup;
        try {
          backup = JSON.parse(await chosen.text());
        } catch {
          throw new Error("Soubor není platný JSON.");
        }
        const when = String(backup?.created ?? "").slice(0, 10);
        if (!confirm("Obnovit HEM ze zálohy " + when + "?\nSoučasné nastavení, pravidla a spotřebiče se přepíšou.")) return;
        await this.callSettings("smart_energy/backup/import", { backup });
        this.report(message, "Obnoveno. Za chvíli se stránka načte znovu.");
        setTimeout(() => location.reload(), 6000);
      } catch (err) {
        fail(err);
      }
    });
  }

  showSettingsView() {
    const view = this.settingsView ?? "solar";
    if (this.shownView !== view) {
      this.shownView = view;
      this.inputSignature = null;
      if (this.entityEdit && !this.entityBusy) this.closeEntityForm(false);
      this.queueUpdate();
    }
    this.shadowRoot.querySelectorAll("[data-settings-view]").forEach((section) => {
      section.hidden = !section.dataset.settingsView.split(" ").includes(view);
      if (section.classList.contains("settings-group")) {
        section.querySelectorAll("input, select, button").forEach((input) => { input.disabled = section.hidden; });
      }
    });
    if (this.controlSnapshot) this.showDevices(this.controlSnapshot);
    this.shadowRoot.querySelectorAll("[data-settings-link]").forEach((link) => {
      if (link.dataset.settingsLink === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  get entities() {
    return this.entitySettings?.mapping ?? this.panelConfig?.entities ?? {};
  }

  subscribe(key, command, receive) {
    const property = key + "Subscription";
    if (this[property]) return;
    const subscription = this.currentHass.connection.subscribeMessage(
      (payload) => { if (this[property] === subscription) receive(payload); },
      { type: "smart_energy/" + command + "/subscribe", entry_id: this.panelConfig.entry_id },
    );
    this[property] = subscription;
    subscription.catch((err) => {
      if (this[property] !== subscription) return;
      this[property] = null;
      this.report(key === "audit" ? this.logMessage : this.entityMessage,
        err.message || "Data se nepodařilo načíst.", true);
    });
  }

  unsubscribe(key) {
    const property = key + "Subscription";
    this[property]?.then((release) => release()).catch(() => {});
    this[property] = null;
  }

  setMessage(text, error = false) {
    this.report(this.form.hidden ? this.message : this.formMessage, text, error);
  }

  report(element, text, error = false) {
    element.textContent = text;
    element.toggleAttribute("data-error", error);
  }

  callSettings(type, changes = {}) {
    return this.currentHass.callWS({ type, entry_id: this.panelConfig.entry_id, ...changes });
  }

  watchZoneRule(entity) {
    this.form.querySelector("smart-energy-zone-rule").watch(this.currentHass,
        (type, changes) => this.callSettings(type, changes), entity, this.applianceEditor.model?.kind);
  }

  async openOutlet(entity) {
    this.flushOutletSave();
    await this.outletSaving;
    if (this.settingsBusy) return;
    this.settingsBusy = true;
    this.addOutlet.disabled = true;
    this.report(this.message, "Načítám nastavení spotřebiče…");
    try {
      this.shadowRoot.querySelector(".outlets-panel").open = true;
      this.settings = await this.callSettings("smart_energy/outlets");
      this.phone = (await this.callSettings("smart_energy/controls").catch(() => null))?.values?.ev_notify_service ?? "";
      const selected = this.settings.outlets.find((item) => item.entity === entity) ?? null;
      if (entity && !selected) throw new Error("Zásuvka už není v seznamu.");
      this.selectedOutlet = selected;
      const fields = this.selectedOutlet ?? this.settings.defaults;
      this.controls.meter_search.value = "";
      this.fillMeterPicker(fields.power_sensor);
      for (const key of outletNumbers) this.controls[key].value = fields[key];
      this.controls.indicator_w.value = fields.indicator_w ?? 0;
      this.controls.indicator_hold_s.value = fields.indicator_hold_s ?? this.settings.defaults.indicator_hold_s;
      const mode = fields.priority === 3 ? "monitor" :
        fields.automation?.mode ?? (selected ? fields.enabled ? fields.protection_only ? "protection" : "solar" : "manual" : "monitor");
      this.applianceEditor.load(fields.automation);
      // A dehumidifier that a TH zone switches has no rules of its own, only what happens in an overload.
      this.watchZoneRule(entity);
      this.fillEntity();
      this.outletToggle.select(mode);
      this.updateOutletMode();
      this.lastSuggestion = null;
      this.suggestion.textContent = "";
      this.controls.search.value = "";
      this.controls.entity.replaceChildren();
      this.controls.entity.disabled = Boolean(this.selectedOutlet);
      this.picker.hidden = Boolean(this.selectedOutlet);
      this.removeOutlet.hidden = !this.selectedOutlet;
      this.formTitle.textContent = this.selectedOutlet ? fields.automation?.name || this.outletLabel(entity) : "Přidat spotřebič";
      this.updateFormHead();
      if (!this.selectedOutlet) this.fillPicker();
      const row = entity && this.applianceList.querySelector(`[data-outlet="${CSS.escape(entity)}"]`);
      this.applianceList.querySelector('[aria-expanded="true"]')?.setAttribute("aria-expanded", "false");
      if (row) {
        row.querySelector(".appliance-inline").append(this.form);
        row.querySelector(".appliance-summary").setAttribute("aria-expanded", "true");
      } else {
        this.formHome.append(this.form);
      }
      this.drawApplianceActions(selected);
      for (const part of this.form.querySelectorAll(".form-footer [type=submit], .cancel-outlet")) part.hidden = Boolean(selected);
      this.savedOutlet = selected ? JSON.stringify(this.outletSettings()) : null;
      this.form.querySelector(".appliance-readings").hidden = true;
      this.queueUpdate();
      this.form.hidden = false;
      this.report(this.message, "");
      this.setMessage("");
      (this.selectedOutlet ? this.controls.watts : this.controls.search).focus({ preventScroll: true });
      this.form.scrollIntoView({ block: "nearest" });
    } catch (err) {
      this.setMessage(err.message || "Nastavení se nepodařilo načíst.", true);
    } finally {
      this.settingsBusy = false;
      this.addOutlet.disabled = false;
    }
  }

  closeOutlet() {
    this.flushOutletSave();
    const entity = this.selectedOutlet?.entity;
    this.form.hidden = true;
    this.report(this.formMessage, "");
    this.report(this.message, "");
    this.formHome.append(this.form);
    this.selectedOutlet = null;
    const edit = entity && this.applianceList.querySelector(`[data-outlet-edit="${CSS.escape(entity)}"]`);
    edit?.setAttribute("aria-expanded", "false");
    (edit || this.addOutlet).focus({ preventScroll: true });
    this.queueUpdate();
  }

  async loadControls() {
    this.loadingControls = true;
    this.report(this.tuningMessage, "Načítám nastavení…");
    try {
      const settings = await this.callSettings("smart_energy/controls");
      this.drawControls(settings);
      this.report(this.tuningMessage, "");
    } catch (err) {
      this.report(this.tuningMessage, err.message || "Nastavení se nepodařilo načíst.", true);
    } finally {
      this.loadingControls = false;
    }
  }

  drawControls({ values, ranges }) {
    this.controlSnapshot = values;
    this.controlRanges = ranges;
    const water = this.shadowRoot.querySelector(".water-groups");
    const opened = new Map([...this.tuningFields.children, ...water.children].map((item) => [item.dataset.title, item.open]));
    const sections = settingGroups.map(([title, entries, view, advanced]) => {
      const group = document.createElement("details");
      group.className = "settings-group rule-group";
      group.dataset.settingsView = view;
      group.dataset.title = title;
      group.open = opened.get(title) ?? false;
      const heading = document.createElement("summary");
      heading.textContent = title;
      const fields = document.createElement("div");
      fields.className = "form-grid";
      const switches = document.createElement("div");
      switches.className = "setting-switches";
      if (title in groupRoles) fields.append(Object.assign(document.createElement("div"), { className: "entity-lines group-lines" }));
      fields.append(switches);
      if (historyPanels[title]) {
        fields.append(Object.assign(document.createElement("div"), { className: "table-wrap history-" + historyPanels[title] }));
      }
      for (const [key, caption] of Object.entries(entries)) {
        const value = values[key];
        if (typeof value === "boolean") {
          const container = document.createElement("div");
          const input = Object.assign(document.createElement("input"), { name: key });
          toggleButtons(container, caption, input, undefined, undefined, () => this.queueControlsSave(0)).select(value);
          switches.append(container);
          continue;
        }
        if (key === "ev_notify_service") {
          const row = Object.assign(document.createElement("div"), { className: "form-row" });
          const hidden = Object.assign(document.createElement("input"), { type: "hidden", name: key, value });
          const targets = outputTargets(this.currentHass);
          row.append(Object.assign(document.createElement("span"), { textContent: caption }),
            phonePicker(targets, value, (chosen) => { hidden.value = chosen; }), hidden);
          fields.append(row);
          continue;
        }
        const label = document.createElement("label");
        label.className = "form-row";
        // Mode names are picked from the assigned select; without it they are written by hand.
        const modes = key === "battery_mode_charge" || key === "battery_mode_idle"
          ? this.currentHass?.states[this.entities.battery_charge_mode]?.attributes.options ?? [] : [];
        const input = document.createElement(key === "phases" || modes.length ? "select" : "input");
        input.name = key;
        if (key === "phases") {
          for (const count of [1, 3]) input.append(new Option(count, count));
        } else if (modes.length) {
          for (const mode of modes.includes(value) ? modes : [value, ...modes]) input.append(new Option(mode || "—", mode));
        } else if (typeof value === "number") {
          input.type = "number";
          [input.min, input.max] = ranges[key];
          input.step = "1";
          input.required = true;
        } else {
          input.type = "text";
          input.maxLength = 512;
        }
        input.value = value;
        const text = document.createElement("span");
        text.textContent = caption;
        label.append(text, input);
        fields.append(label);
      }
      group.append(heading, fields);
      if ("alarm_code_normal" in entries) this.arrangeAlarms(fields);
      return group;
    });
    // The grid charging rules sit right under the battery panel. Their fields are not settings,
    // so their events must not reach the settings form around them.
    const gridCharge = this.shadowRoot.querySelector('.device-rules[data-device="battery"]');
    if (!gridCharge.dataset.moved) {
      gridCharge.dataset.moved = "true";
      for (const type of ["input", "change"]) gridCharge.addEventListener(type, (event) => event.stopPropagation());
    }
    this.tuningFields.replaceChildren(...sections.filter((group) => !["Nabíjení", "Ochrana EPS", "Spirála", "Statistika bojleru"].includes(group.dataset.title)));
    // The electric boiler belongs to the hot water. Out of the form its fields still save with it.
    water.replaceChildren(...sections.filter((group) => ["Spirála", "Statistika bojleru"].includes(group.dataset.title)));
    water.querySelectorAll("input, select").forEach((input) => { input.setAttribute("form", "tuning-form"); });
    water.onchange = () => this.queueControlsSave(200);
    sections.find((group) => group.dataset.title === "Domácí baterie").after(gridCharge);
    const section = (title) => sections.find((group) => group.dataset.title === title);
    this.arrangeRules(this.shadowRoot.querySelector(".fixed-rules:not(.boiler-rules)"), [section("Nabíjení")],
      chargingLines, chargingSentence);
    this.arrangeRules(this.shadowRoot.querySelector(".boiler-rules"), [section("Ochrana EPS")],
      boilerLines, boilerSentence);
    this.drawDevices(values);
    this.inputSignature = null;
    this.queueUpdate();
    this.tuningForm.hidden = false;
    this.showSettingsView();
  }

  // Each fixed rule holds its own limits; they still save with the other settings.
  arrangeRules(rules, groups, lines, sentence) {
    const fields = new Map(Object.values(lines).flat(2)
      .map((name) => [name, groups.map((group) => group?.querySelector(`[name="${name}"]`)).find(Boolean)])
      .filter(([, input]) => input));
    for (const [name, input] of fields) {
      input.setAttribute("form", "tuning-form");
      input.setAttribute("aria-label", input.closest("label")?.querySelector("span")?.textContent ?? name);
      input.closest("label")?.setAttribute("data-moved", "");
    }
    for (const [rule, rows] of Object.entries(lines)) {
      rules.querySelector(`[data-rule="${rule}"] > div`).replaceChildren(...rows.map(([lead, ...parts]) => {
        const line = Object.assign(document.createElement("div"), { className: "sentence-line" });
        line.append(Object.assign(document.createElement("b"), { textContent: lead }),
          ...parts.map((part) => fields.get(part) ?? Object.assign(document.createElement("span"), { textContent: part })));
        return line;
      }));
    }
    for (const group of groups) for (const label of group?.querySelectorAll("label[data-moved]") ?? []) label.remove();
    const tell = () => {
      for (const rule of Object.keys(lines)) {
        rules.querySelector(`[data-rule="${rule}"] summary span`).textContent =
          sentence(rule, (name) => rules.querySelector(`[name="${name}"]`)?.value ?? "?");
      }
    };
    tell();
    if (!rules.dataset.bound) {
      rules.dataset.bound = "true";
      rules.addEventListener("input", tell);
      rules.addEventListener("change", () => {
        tell();
        this.queueControlsSave(200);
      });
    }
  }

  arrangeAlarms(fields) {
    const input = (name) => fields.querySelector(`[name="${name}"]`);
    const cell = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
    // One block for each verdict, each asking about all three outputs of the inverter.
    const outputs = [["status", "Provozní stav"], ["warn", "Varování"], ["code", "Alarm"]];
    this.ratings = [["normal", "Měnič je OK", "Musí sedět všechny vyplněné řádky."],
      ["warning", "Výstraha", "Stačí, aby seděl jeden řádek."],
      ["fault", "Porucha", "Stačí, aby seděl jeden řádek."]].map(([level, title, hint]) => {
      const block = cell("section", "", "rating");
      block.dataset.level = level;
      block.append(cell("h3", title), cell("p", hint, "hint"));
      for (const [kind, caption] of outputs) {
        const field = input(`alarm_${kind}_${level}`);
        field.setAttribute("aria-label", `${title}: ${caption}`);
        field.placeholder = level === "normal" ? "např. 0" : level === "warning" ? "např. >0 nebo 302" : "např. 401; 402";
        const row = cell("label", "", "form-row");
        row.append(cell("span", caption), field);
        block.append(row);
      }
      return block;
    });
    const lines = cell("div", "", "entity-lines inverter-lines");
    const clash = cell("p", "", "rating-clash");
    // One value in two blocks is usually a mistake; the stricter verdict wins.
    const check = () => {
      const twice = new Set();
      for (const [kind] of outputs) {
        const seen = new Map();
        for (const level of ["normal", "warning", "fault"]) {
          const field = lines.querySelector(`[name="alarm_${kind}_${level}"]`);
          for (const entry of (field?.value ?? "").split(";").map((item) => item.trim().toLowerCase())) {
            if (entry && seen.has(entry) && seen.get(entry) !== level) twice.add(entry);
            seen.set(entry, level);
          }
        }
      }
      clash.textContent = twice.size ? "Hodnota " + [...twice].join(", ") + " je ve více blocích. Platí přísnější (Porucha před Výstrahou před OK)." : "";
      clash.hidden = !twice.size;
    };
    // Own texts for codes, offered where the inverter has no text entity.
    this.codeNames = Object.fromEntries(outputs.map(([kind]) => {
      const field = input(`alarm_names_${kind}`);
      field.placeholder = "302 = Nízký stav baterie; 401 = Ventilátor";
      const row = cell("label", "", "form-row");
      row.append(cell("span", "Vlastní texty ke kódům"), field);
      return [kind, row];
    }));
    lines.addEventListener("input", check);
    lines.append(...this.ratings, clash);
    fields.replaceChildren(lines);
    this.inverterClash = clash;
    check();
  }
  compactModes(container) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Řízení spotřebiče");
    const group = container.querySelector(".mode-buttons");
    group.hidden = true;
    group.after(select);
    select.addEventListener("change", () => [...group.children].find((button) => button.textContent === select.value)?.click());
    return select;
  }

  // The hidden buttons stay the source of truth; the list only mirrors them.
  syncModeSelect() {
    const buttons = [...this.modeSelect.previousElementSibling.children];
    this.modeSelect.replaceChildren(...buttons.filter((button) => !button.hidden).map((button) => {
      const option = new Option(button.textContent, button.textContent);
      option.disabled = button.disabled;
      option.selected = button.getAttribute("aria-pressed") === "true";
      return option;
    }));
    this.modeSelect.disabled = buttons.every((button) => button.disabled);
  }

  drawDevices(values) {
    this.tuningForm.id = "tuning-form";
    const switches = Object.entries(devicePresence).filter(([key]) => key in values).map(([key, caption]) => {
      const container = document.createElement("div");
      const input = Object.assign(document.createElement("input"), { name: key });
      input.setAttribute("form", this.tuningForm.id);
      toggleButtons(container, caption, input, undefined, undefined, () => this.queueControlsSave(0)).select(values[key]);
      return { key, container };
    });
    // The electric boiler is a part of the hot water.
    for (const [name, boiler] of [[".device-switches", false], [".water-switch", true]]) {
      this.shadowRoot.querySelector(name).replaceChildren(...switches.filter(({ key }) => (key === "has_boiler") === boiler).map(({ container }) => container));
    }
    this.showDevices(values);
  }

  showDevices(values) {
    for (const [key, view] of Object.entries(deviceViews)) {
      this.shadowRoot.querySelector(`[data-settings-link="${view}"]`).hidden = values[key] === false;
    }
    for (const [key, title] of [["has_battery", "Domácí baterie"], ["has_ats", "ATS"]]) {
      const panel = this.shadowRoot.querySelector(`details[data-title="${title}"]`);
      panel?.toggleAttribute("data-absent", values[key] === false);
      if (panel && values[key] === false) panel.open = false;
    }
    this.shadowRoot.querySelector(`.device-rules[data-device="battery"]`).classList.toggle("absent", values.has_battery === false);
    this.showWater();
  }

  // Used with the setup of the heating, which knows whether there is a coil.
  setElectricBoiler(on) {
    const button = this.shadowRoot.querySelector(".water-switch button");
    if (button && (button.getAttribute("aria-checked") === "true") !== on) button.click();
  }

  // The hot water has its fold when something heats it. The switch is there only to mend a difference from the setup.
  showWater() {
    const fold = this.shadowRoot.querySelector(".water-fold"), electric = this.controlSnapshot?.has_boiler !== false;
    fold.querySelectorAll(".water-coil").forEach((part) => part.classList.toggle("absent", !electric));
    const shared = this.heatingNow?.enabled === true && this.heatingNow.water === "tank";
    fold.querySelector(".water-rules").classList.toggle("absent", !electric && !shared);
    fold.querySelectorAll('[data-device="boiler"] [data-source="coil"]').forEach((part) => { part.hidden = !electric; });
    fold.querySelector(".boiler-rules").hidden = !electric;
    const { heat_price_nt:heat, coil_price_nt:coil, source } = this.heatingNow ?? {};
    const from = source === "pump" ? "čerpadla" : "kotle";
    const kc = (value) => value.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    fold.querySelector(".water-price").textContent = electric && shared && Number.isFinite(heat) && Number.isFinite(coil)
      ? `V nízkém tarifu stojí teplo z ${from} ${kc(heat)} Kč, spirálou ${kc(coil)} Kč za kWh. Podle ceny vybere podmínka „vodu teď levněji ohřívá“.` : "";
    const heating = this.shadowRoot.querySelector(".settings-page smart-energy-heating-settings").state?.settings ?? this.heatingNow;
    const agreed = heating?.enabled !== true || heating.coil === electric;
    fold.querySelector(".water-switch").classList.toggle("absent", agreed);
    fold.classList.toggle("absent", agreed && !electric && fold.querySelector("smart-energy-heating-tank").hidden);
  }

  queueControlsSave(delay = 0) {
    if (!this.controlSnapshot) return;
    clearTimeout(this.controlsTimer);
    this.controlsTimer = setTimeout(() => this.saveControls(), delay);
  }

  showSaveStatus(text, error = false) {
    this.report(this.saveStatus, text, error);
    clearTimeout(this.saveStatusTimer);
    if (text && !error) this.saveStatusTimer = setTimeout(() => this.report(this.saveStatus, ""), 2500);
  }

  async saveControls() {
    if (!this.controlSnapshot) return;
    if (this.savingControls) {
      this.controlsAgain = true;
      return;
    }
    const form = this.tuningForm;
    if (!form.checkValidity()) {
      const bad = [...form.elements].find((item) => !item.validity.valid);
      const caption = bad?.closest("label")?.firstElementChild?.textContent;
      this.showSaveStatus("Neuloženo: " + (caption ? caption + " má hodnotu mimo rozsah." : "hodnota je mimo rozsah."), true);
      return;
    }
    const elements = form.elements;
    const settings = Object.fromEntries(Object.entries(this.controlSnapshot).map(([key, value]) => [
      key, !elements[key] || elements[key].disabled ? value :
        typeof value === "boolean" ? elements[key].value === "true" :
        typeof value === "number" ? Number(elements[key].value) : elements[key].value.trim(),
    ]));
    if (JSON.stringify(settings) === JSON.stringify(this.controlSnapshot)) return;
    this.savingControls = true;
    this.showSaveStatus("Ukládám…");
    try {
      const saved = await this.callSettings("smart_energy/controls/save", { expected: this.controlSnapshot, settings });
      this.controlSnapshot = saved.values;
      this.showDevices(saved.values);
      this.controlRanges = saved.ranges ?? this.controlRanges;
      this.showSaveStatus("Uloženo");
    } catch (err) {
      this.showSaveStatus(err.message || "Nastavení se nepodařilo uložit.", true);
      if (err.code === "conflict") {
        this.controlSnapshot = null;
        this.loadControls();
      } else {
        this.drawControls({ values: this.controlSnapshot, ranges: this.controlRanges });
      }
    } finally {
      this.savingControls = false;
      if (this.controlsAgain) {
        this.controlsAgain = false;
        this.queueControlsSave(0);
      }
    }
  }
  // The overview buttons do exactly what the ones in the settings do.
  async chooseCharging(value) {
    if (this.commandPending) return;
    const ev = this.currentHass?.states?.[this.panelConfig?.diagnostics?.ev]?.attributes ?? {};
    this.commandPending = true;
    this.chargeProfileMessage = "Přepínám režim…";
    this.queueUpdate();
    try {
      if (value === "solar" || value === "night") {
        const lit = !ev.ev_override && ev.modes?.control_ev !== false && ev[value + "_enabled"] === true;
        await this.callSettings("smart_energy/ev_modes", { [value]: !lit });
      } else {
        const { rules } = await this.callSettings("smart_energy/device_rules");
        const override = ev.ev_override === value ? null : value;
        await this.callSettings("smart_energy/device_rules", { device: "ev", settings: { ...rules.ev, override } });
      }
      // The card in the settings reads the stored choice again when it is opened next.
      delete this.deviceCards?.ev;
      this.chargeProfileMessage = "";
    } catch (err) {
      this.chargeProfileMessage = err.message || "Režim se nepodařilo přepnout.";
    } finally {
      this.commandPending = false;
      this.queueUpdate();
    }
  }

  async loadDetailRules() {
    try {
      this.detailRules = (await this.callSettings("smart_energy/device_rules")).rules;
    } catch {
      this.detailRules = null;
    }
    this.queueUpdate();
  }

  // The sentence rules and the quick choices inside the detail windows.
  bindChargePlan(form) {
    const field = (name) => form.elements.namedItem(name);
    const values = () => {
      const start = field("start").value;
      let delay = 0;
      if (start === "in") delay = Math.round(Number(field("in").value) * 3600);
      if (start === "at" && field("at").value) {
        const [hour, minute] = field("at").value.split(":").map(Number);
        const at = new Date();
        at.setHours(hour, minute, 0, 0);
        if (at <= new Date()) at.setDate(at.getDate() + 1);
        delay = Math.round((at - new Date()) / 1000);
      }
      return { delay_s: delay, stop_s: Math.round(Number(field("hours").value) * 3600), stop_kwh: Number(field("kwh").value) };
    };
    const tell = () => {
      const start = field("start").value;
      field("at").hidden = start !== "at";
      field("in").hidden = form.querySelector('[data-unit="in"]').hidden = start !== "in";
      const amount = (name) => Number(field(name).value).toLocaleString("cs-CZ");
      const stops = [Number(field("hours").value) && "po " + amount("hours") + " h",
        Number(field("kwh").value) && "po " + amount("kwh") + " kWh"].filter(Boolean);
      form.querySelector(".plan-sentence").textContent = "Začni " + (start === "at" ? "v " + field("at").value
        : start === "in" ? "za " + amount("in") + " h" : "hned")
        + (stops.length ? " a zastav " + stops.join(" nebo ") + (stops.length > 1 ? ", co nastane dřív." : ".") : ".");
    };
    const send = async (plan) => {
      const state = form.querySelector(".plan-state");
      state.removeAttribute("data-error");
      try {
        await this.callSettings("smart_energy/charge_plan", plan);
      } catch (error) {
        state.setAttribute("data-error", "");
        state.textContent = error.message || "Plán se nepodařilo uložit.";
      }
    };
    const changed = () => {
      tell();
      const state = form.querySelector(".plan-state");
      if (!state.hasAttribute("data-error")) return;
      // Put the running plan back in place of the message.
      state.removeAttribute("data-error");
      state.textContent = "";
      delete state.dataset.signature;
      this.queueUpdate();
    };
    form.addEventListener("input", changed);
    form.addEventListener("change", changed);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const plan = values();
      if (plan.delay_s || plan.stop_s || plan.stop_kwh) {
        send(plan);
        return;
      }
      const state = form.querySelector(".plan-state");
      state.setAttribute("data-error", "");
      state.textContent = "Není co plánovat. Zadej pozdější start, počet hodin nebo kWh. Hned bez omezení nabíjí tlačítko ON.";
    });
    form.querySelector(".plan-cancel").addEventListener("click", () => send({ delay_s: 0, stop_s: 0, stop_kwh: 0 }));
    tell();
  }

  drawChargePlan(ev) {
    const form = this.shadowRoot.querySelector(".charge-plan");
    const plan = ev.charge_plan;
    form.querySelector(".plan-cancel").hidden = !plan;
    const state = form.querySelector(".plan-state");
    const signature = JSON.stringify([plan, ev.solar_enabled, ev.night_enabled, ev.ev_override]);
    if (state.dataset.signature === signature) return;
    state.dataset.signature = signature;
    state.removeAttribute("data-error");
    if (!plan) {
      state.textContent = "";
      return;
    }
    const clock = (seconds) => new Date(seconds * 1000).toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" });
    const number = (value) => value.toLocaleString("cs-CZ");
    const idle = ev.ev_override === "off" || !ev.ev_override && !ev.solar_enabled && !ev.night_enabled;
    state.textContent = plan.done ? "Hotovo: " + plan.done.toLowerCase() + " (" + number(plan.kwh) + " kWh). Nabíjet se začne až po odpojení auta nebo stisku režimu."
      : (plan.start * 1000 > Date.now() ? "Naplánováno na " + clock(plan.start) : "Běží od " + clock(plan.start) + ", dodáno " + number(plan.kwh) + " kWh")
        + [plan.stop_s && ", konec nejpozději v " + clock(plan.start + plan.stop_s), plan.stop_kwh && ", strop " + number(plan.stop_kwh) + " kWh"]
          .filter(Boolean).join("") + "." + (idle ? " Pozor: je zapnuté OFF, vyber ON, SOLAR nebo NT." : "");
  }

  // Every value on the cards that has a history opens its graph.
  offerGraphs() {
    const root = this.shadowRoot, entities = this.entities;
    const cards = {
      "#solar": { eta:entities.soc, ats_state:entities.ats_feedback, inverter_alarm:entities.inverter_alarm_code || entities.inverter_alarm,
        grid_current:entities.grid_current, tariff:entities.tariff, grid_relay:entities.grid_relay },
      "#vehicle": { vehicle_connected:entities.connected, vehicle_soc:entities.ev_soc, vehicle_climate:entities.vehicle_climate,
        ev_power:entities.ev_power, amps:entities.current, ev_today:entities.ev_energy_today },
    };
    for (const [card, fields] of Object.entries(cards)) {
      const section = root.querySelector(card);
      // The graph is defined by the script of the heating, which may still be loading.
      section.querySelector("smart-energy-history").watch?.(this.currentHass, Object.entries(fields).map(([field, entity]) => {
        const row = section.querySelector(`dd[data-field="${field}"]`)?.parentElement;
        return [row, entity, field === "eta" ? "Nabití baterie" : row?.querySelector("dt").textContent];
      }));
    }
  }

  drawDetail(ev, boiler) {
    const root = this.shadowRoot;
    this.drawChargePlan(ev);
    const relay = root.querySelector('[data-field="grid_relay"]');
    relay.textContent = ev.grid_relay_on === true ? "Sepnuté" : ev.grid_relay_on === false ? "Rozepnuté" : "—";
    for (const group of root.querySelectorAll(".detail-modes")) {
      const forced = ev.ev_override;
      const solar = !forced && ev.modes?.control_ev !== false && ev.solar_enabled === true;
      const night = !forced && ev.modes?.control_ev !== false && ev.night_enabled === true;
      const pressed = group.dataset.modes === "ev"
        ? { on: forced === "on", solar, night, off: forced === "off" || !forced && !solar && !night }
        : boilerPressed(ev);
      for (const button of group.children) {
        button.setAttribute("aria-pressed", String(Boolean(pressed[button.dataset.value])));
      }
    }
    this.nameMain(root.querySelector("#boiler"), ev.boiler_main_name);
    for (const box of root.querySelectorAll(".detail-rules[data-rules]")) {
      const device = box.dataset.rules;
      // The charger has the fixed SOLAR and NT rules; sentences stored for it are ignored.
      const rules = device === "ev" ? [] : this.detailRules?.[device]?.sentences ?? [];
      const winner = device === "battery" ? ev.battery_charge?.rule_index : device === "ev" ? ev.rule_index : boiler.rule_index;
      const verbs = device === "boiler" ? waterVerbs(this.heatingNow?.source === "pump") : { on: "Nabíjej", off: "Nenabíjej" };
      const lines = rules.map((rule, index) => [describeRule(rule, index, verbs), device === "boiler" ? boiler.rules_active?.includes(index) === true : winner === index]);
      if (device === "ev") {
        const lit = (key) => !ev.ev_override && ev.modes?.control_ev !== false && ev[key] === true;
        lines.unshift(["SOLAR: nabíjí z přebytku FVE.", lit("solar_enabled")], ["NT: nabíjí v nízkém tarifu.", lit("night_enabled")]);
      }
      if (!lines.length) lines.push([this.detailRules ? "Zatím bez pravidel. Přidáš je v Nastavení." : "Načítám pravidla…", false]);
      const signature = JSON.stringify(lines);
      if (box.dataset.signature === signature) continue;
      box.dataset.signature = signature;
      box.querySelector("ol").replaceChildren(...lines.map(([text, active]) => {
        const item = Object.assign(document.createElement("li"), { textContent: text });
        item.toggleAttribute("data-active", active);
        return item;
      }));
    }
  }

  async chooseBoiler(value) {
    if (this.commandPending) return;
    this.commandPending = true;
    this.queueUpdate();
    try {
      const ev = this.currentHass?.states?.[this.panelConfig?.diagnostics?.ev]?.attributes ?? {};
      if (value === "main-off") {
        await this.callSettings("smart_energy/ev_modes", { device: "boiler", main: false });
      } else if (["solar", "night", "main"].includes(value)) {
        await this.callSettings("smart_energy/ev_modes", { device: "boiler", [value]: !boilerPressed(ev)[value] });
      } else {
        const { rules } = await this.callSettings("smart_energy/device_rules");
        const override = ev.boiler_override === value && boilerPressed(ev)[value] ? null : value;
        await this.callSettings("smart_energy/device_rules", { device: "boiler", settings: { ...rules.boiler, override } });
      }
      delete this.deviceCards?.boiler;
      this.refreshTank();
      this.chargeProfileMessage = "";
    } catch (err) {
      this.chargeProfileMessage = err.message || "Režim bojleru se nepodařilo přepnout.";
    } finally {
      this.commandPending = false;
      this.queueUpdate();
    }
  }

  async sendDeviceCommand(command, value) {
    if (this.commandPending) return;
    const message = command.startsWith("boiler_") ? this.boilerMessage : this.atsMessage;
    const entities = this.entities;
    this.commandPending = true;
    this.queueUpdate();
    this.report(message, "Odesílám povel…");
    try {
      const data = value === undefined ? { command, mapping: entities } : { command, value, mapping: entities };
      await this.callSettings("smart_energy/device/command", data);
      this.report(message, "Povel byl odeslán.");
    } catch (err) {
      const reason = err.message || "Povel se nepodařilo odeslat.";
      this.report(message, reason, true);
    } finally {
      this.commandPending = false;
      this.queueUpdate();
    }
  }

  async setMode(button) {
    if (this.modeBusy || button.disabled) return;
    const message = button.dataset.mode === "interventions_active" ? this.globalModeMessage
      : button.closest(".wallbox-auto")?.querySelector(".message") ?? this.modeMessage;
    this.modeBusy = true;
    this.queueUpdate();
    try {
      await this.callSettings("smart_energy/mode/set", { key: button.dataset.mode, enabled: button.getAttribute("aria-checked") !== "true" });
      this.controlSnapshot = null;
      this.report(message, "");
    } catch (err) {
      this.report(message, err.message || "Režim se nepodařilo změnit.", true);
      message.scrollIntoView({ block: "nearest" });
    } finally {
      this.modeBusy = false;
      this.queueUpdate();
    }
  }

  async setDeparture(minutes) {
    if (this.departureBusy) return;
    this.departureBusy = true;
    this.queueUpdate();
    try {
      const request = { minutes };
      if (minutes && this.departureTime.value) request.start = Math.floor(new Date(this.departureTime.value).getTime() / 1000);
      await this.callSettings("smart_energy/vehicle/prepare", request);
      this.departureTime.value = "";
      this.report(this.departureMessage, "");
    } catch (err) {
      this.report(this.departureMessage, err.message || "Povel se nepodařilo uložit.", true);
    } finally {
      this.departureBusy = false;
      this.queueUpdate();
    }
  }

  updateDeviceControls(states, entities, ev, boiler) {
    const thermostat = states[entities.boiler];
    const thermostatAvailable = Boolean(thermostat && !unavailable.includes(thermostat.state));
    const boilerMode = thermostatAvailable ? thermostat.state : null;
    const modes = thermostat?.attributes?.hvac_modes ?? [];
    const heatMode = ["heat", "auto", "heat_cool"].find((mode) => modes.includes(mode));
    const choices = thermostat?.attributes?.preset_modes ?? [];
    const signature = JSON.stringify(choices);
    if (this.presetSignature !== signature) {
      this.presetSignature = signature;
      this.boilerPresets.replaceChildren(...choices.map((choice) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "action";
        button.value = choice;
        button.textContent = boilerPresetLabels[choice] ?? choice;
        button.addEventListener("click", () => this.sendDeviceCommand("boiler_preset", choice));
        return button;
      }));
    }
    const active = ev.interventions_active === true;
    const boilerDisabled = !active || !this.entitySettings || this.commandPending
      || !thermostatAvailable;
    for (const button of this.boilerPresets.children) {
      const selected = button.value === thermostat?.attributes?.preset_mode;
      button.setAttribute("aria-pressed", String(selected));
      button.disabled = boilerDisabled || selected;
    }
    const preparing = ev.departure_until != null;
    for (const button of this.deviceButtons) {
      const command = button.dataset.command;
      const mode = command === "boiler_off" ? "off" : heatMode;
      const selected = boilerMode !== null && boilerMode === mode;
      button.setAttribute("aria-pressed", String(selected));
      button.disabled = boilerDisabled || !modes.includes(mode) || selected;
    }
    for (const button of this.modeButtons) {
      const current = button.dataset.mode === "interventions_active" ? ev.interventions_active : ev.modes?.[button.dataset.mode];
      button.disabled = this.modeBusy || current == null;
      setSwitchState(button, current);
    }
    for (const group of this.shadowRoot.querySelectorAll(".position-choice")) {
      const name = group.dataset.position;
      const usable = name === "ats_mode" ? ev.ats_manual_available && !preparing
        : name === "grid_mode" ? ev.grid_relay_assigned : ev.battery_mode_available;
      for (const button of group.children) {
        button.disabled = !active || !this.entitySettings || this.commandPending || !usable;
        button.setAttribute("aria-pressed", String(ev[name] === button.dataset.value));
      }
    }
    this.departureStart.hidden = preparing;
    this.departureStop.hidden = !preparing;
    this.departureStart.disabled = this.departureBusy || !active || ev.vehicle_connected !== true
      || !ev.actual_source || ev.wallbox_source_confirmed === false;
    this.departureStop.disabled = this.departureBusy || ev.departure_until === 0;
    this.departureMinutes.disabled = preparing;
    this.departureTime.disabled = preparing;
  }

  outletLabel(entity) {
    return this.currentHass?.states[entity]?.attributes.friendly_name || entity;
  }

  // Icon, state and usual readings above the rules; a saved appliance already shows them on its card.
  updateFormHead() {
    const head = this.form.querySelector(".form-head");
    head.hidden = Boolean(this.selectedOutlet);
    const states = this.currentHass?.states ?? {};
    const config = this.applianceEditor.model ?? {};
    const state = states[this.controls.entity.value];
    const meter = states[this.controls.power_sensor.value];
    const energy = states[config.energy];
    const known = (item) => item && !unavailable.includes(item.state);
    const value = (item) => [item.state, item.attributes.unit_of_measurement].filter(Boolean).join(" ");
    head.querySelector("ha-icon").setAttribute("icon", config.icon || "mdi:power-socket-eu");
    head.querySelector(".form-state").textContent = [
      !state ? "Vyber ovládací entitu" : !known(state) ? "Nedostupný" : state.state === "off" ? "Vypnutý" : "Zapnutý",
      known(meter) ? value(meter) : null,
      known(energy) ? "Energie " + value(energy) : null,
    ].filter(Boolean).join(" · ");
  }

  updateOutletMode() {
    const mode = this.outletToggle.input.value;
    this.applianceEditor.updateMode(mode);
    this.syncModeSelect();
    // Rules replace the mode switch; only the boiler driven by HEM still needs it.
    this.form.querySelector(".outlet-enable").hidden = !this.applianceEditor.isLinkedBoiler();
    this.updateFormHead();
    this.form.querySelector(".appliance-quick").hidden = !["manual", "rules"].includes(mode);
  }

  suggestOutletMeter() {
    const entity = this.controls.entity.value;
    const current = this.controls.power_sensor.value;
    if (current && current !== this.lastSuggestion) return;
    this.suggestion.textContent = "";
    this.controls.meter_search.value = "";
    this.fillMeterPicker();
    const registry = this.settings.devices ?? this.currentHass.entities ?? {};
    const device = (id) => typeof registry[id] === "string" ? registry[id] : registry[id]?.device_id;
    const outletDevice = device(entity);
    const candidates = [...this.controls.power_sensor.options].map((option) => option.value).filter(Boolean);
    const suffixes = ["_power", "_active_power", "_current_power", "_power_w", "_leistung", "_vykon"];
    const objectId = entity.split(".")[1];
    const equalNames = candidates.filter((id) => suffixes.some((suffix) => id === "sensor." + objectId + suffix)
      && (!outletDevice || !device(id) || outletDevice === device(id)));
    const sameDevice = outletDevice ? candidates.filter((id) => device(id) === outletDevice) : [];
    const otherSwitches = outletDevice && Object.keys(this.currentHass.states)
      .some((id) => id.startsWith("switch.") && id !== entity && device(id) === outletDevice);
    this.lastSuggestion = equalNames.length === 1 ? equalNames[0] :
      !equalNames.length && sameDevice.length === 1 && !otherSwitches ? sameDevice[0] : null;
    if (this.lastSuggestion) {
      this.controls.power_sensor.value = this.lastSuggestion;
      this.suggestion.textContent = "Navržený senzor příkonu · " + this.outletLabel(this.lastSuggestion);
    } else if (equalNames.length > 1 || sameDevice.length > 1 || (sameDevice.length && otherSwitches)) {
      this.suggestion.textContent = "Zařízení má více možných přiřazení. Vyber senzor příkonu ručně.";
    }
  }

  fillMeterPicker(previous) {
    const select = this.controls.power_sensor;
    const entities = this.entities;
    const excluded = new Set([entities.pv, entities.eps, entities.overload, entities.ev_power, entities.boiler_power, entities.grid_power, entities.battery_power, entities.house_bypass_power,
      ...this.settings.outlets.filter((item) => item.entity !== this.selectedOutlet?.entity).map((item) => item.power_sensor)]);
    const search = this.controls.meter_search.value;
    const measurement = this.entitySettings?.measurements?.pv ?? { units: ["W", "kW", "MW"], classes: ["power"] };
    const list = Object.keys(this.currentHass.states)
      .filter((id) => id.startsWith("sensor.") && !excluded.has(id)
        && this.matchesMeasurement(id, measurement)
        && entityMatches(id, this.outletLabel(id), search))
      .map((id) => [id, this.outletLabel(id)])
      .sort((left, right) => left[1].localeCompare(right[1], "cs") || left[0].localeCompare(right[0]));
    if (previous && !list.some(([id]) => id === previous)) list.unshift([previous, this.outletLabel(previous)]);
    select.replaceChildren(...[["", "Pouze orientační příkon"], ...list].map(([id, name]) => entityOption(id, name)));
    select.value = previous ?? "";
  }

  // Which entity a saved appliance switches; another one can be put in its place.
  fillEntity() {
    const row = this.form.querySelector(".outlet-entity"), current = this.selectedOutlet?.entity;
    row.hidden = !current || this.applianceEditor.isLinkedBoiler();
    if (row.hidden) return;
    // The type says which entities fit, so it comes first.
    this.form.querySelector(".appliance-type")?.after(row);
    const kind = this.applianceEditor.model?.kind;
    const taken = new Set([...this.settings.excluded, ...this.settings.outlets.map((item) => item.entity)]);
    // A radiator head and an air conditioner are thermostats; anything else is switched.
    const fits = ["valve", "ac"].includes(kind) ? /^climate\./ : kind ? /^(switch|humidifier|fan|light)\./ : /^(switch|climate|humidifier|fan|light)\./;
    const found = Object.keys(this.currentHass.states).filter((id) => fits.test(id) && !taken.has(id))
      .map((id) => [id, this.outletLabel(id)]).sort((left, right) => left[1].localeCompare(right[1], "cs"));
    row.querySelector("select").replaceChildren(...[[current, this.outletLabel(current)], ...found]
      .map(([id, label]) => entityOption(id, label)));
    row.querySelector("select").value = current;
    row.querySelector(".hint").textContent = kind === "valve" ? "Termostat (climate) hlavice, kterou HEM nastavuje." : "Tuhle entitu HEM spíná.";
  }

  async replaceEntity(entity) {
    const old = this.selectedOutlet?.entity;
    if (!old || entity === old) return;
    this.flushOutletSave();
    await this.outletSaving;
    if (this.settingsBusy) return;
    this.settingsBusy = true;
    try {
      const current = (await this.callSettings("smart_energy/outlets")).outlets.find((item) => item.entity === old);
      const { entity: _old, ...settings } = current;
      // A meter that sits on the old device does not measure the new one.
      const registry = this.currentHass.entities ?? {};
      if (registry[old]?.device_id && registry[settings.power_sensor]?.device_id === registry[old].device_id) delete settings.power_sensor;
      await this.callSettings("smart_energy/outlets/save", { entity: old, expected: current, settings: null });
      try {
        await this.callSettings("smart_energy/outlets/save", { entity, expected: null, settings });
      } catch (err) {
        const { entity: _back, ...before } = current;
        await this.callSettings("smart_energy/outlets/save", { entity: old, expected: null, settings: before });
        throw err;
      }
      // The TH zone that held the old one holds the new one, if it can.
      const { settings: heating } = await this.callSettings("smart_energy/heating");
      const next = structuredClone(heating), domain = entity.split(".")[0];
      for (const zone of next.control.zones) {
        const fits = zone.output === "valve" ? domain === "climate" : ["switch", "input_boolean"].includes(domain);
        zone.heads = zone.heads.flatMap((id) => id !== old ? [id] : fits ? [entity] : []);
        if (zone.ac === old) Object.assign(zone, domain === "climate" ? { ac: entity } : { ac: "", ac_auto: false });
        if (zone.dryer === old) Object.assign(zone, ["switch", "input_boolean", "humidifier", "fan"].includes(domain) ? { dryer: entity, dry_tank: "" } : { dryer: "", dry: false, dry_tank: "" });
      }
      if (JSON.stringify(next) !== JSON.stringify(heating)) await this.callSettings("smart_energy/heating/save", { expected: heating, settings: next });
      this.settingsBusy = false;
      this.closeOutlet();
      // The list learns of the new appliance in a moment.
      for (let tries = 0; tries < 20 && !this.applianceList.querySelector(`[data-outlet="${CSS.escape(entity)}"]`); tries++)
        await new Promise((done) => setTimeout(done, 250));
      await this.openOutlet(entity);
    } catch (err) {
      this.report(this.formMessage, err.message || "Entitu se nepodařilo vyměnit.", true);
      this.form.querySelector(".outlet-entity select").value = old;
    } finally {
      this.settingsBusy = false;
    }
  }

  fillPicker() {
    const select = this.controls.entity;
    const previous = select.value;
    const search = this.controls.search.value;
    const excluded = new Set([...this.settings.excluded, ...this.settings.outlets.map((item) => item.entity)]);
    const candidates = Object.entries(this.currentHass?.states ?? {})
      .filter(([id]) => /^(switch|climate|humidifier|fan|light)\./.test(id) && !excluded.has(id))
      .map(([id, state]) => ({
        id,
        label: this.outletLabel(id),
        outlet: state.attributes.device_class === "outlet",
      }))
      .filter(({ id, label }) => entityMatches(id, label, search))
      .sort((left, right) => left.label.localeCompare(right.label, "cs") || left.id.localeCompare(right.id));

    const prompt = document.createElement("option");
    prompt.value = "";
    prompt.textContent = candidates.length ? "Vyber zařízení" : "Žádná odpovídající zařízení";
    select.replaceChildren(prompt);
    for (const [isOutlet, label] of [[true, "Chytré zásuvky"], [false, "Další zařízení"]]) {
      const group = document.createElement("optgroup");
      group.label = label;
      for (const item of candidates.filter((candidate) => candidate.outlet === isOutlet)) {
        group.append(entityOption(item.id, item.label));
      }
      if (group.childElementCount) select.append(group);
    }
    if (candidates.some((item) => item.id === previous)) select.value = previous;
  }

  // What Home Assistant calls the appliance and where it stands; all rooms follow its own.
  applianceNames() {
    const hass = this.currentHass ?? {};
    const id = this.selectedOutlet?.entity ?? this.controls.entity.value;
    const entry = hass.entities?.[id];
    const device = hass.devices?.[entry?.device_id];
    const area = hass.areas?.[entry?.area_id ?? device?.area_id]?.name;
    const rooms = Object.values(hass.areas ?? {}).map((item) => item.name).sort((a, b) => a.localeCompare(b, "cs"));
    const unique = (list) => [...new Set(list.filter(Boolean))];
    return { name: unique([device?.name_by_user ?? device?.name, hass.states?.[id]?.attributes.friendly_name]),
      room: unique([area, ...rooms]) };
  }

  outletSettings() {
    const mode = this.outletToggle.input.value;
    const settings = {
      priority: -1,
      ...Object.fromEntries(outletNumbers.map((key) => [
        key, this.controls[key].disabled
          ? this.selectedOutlet?.[key] ?? this.settings.defaults[key]
          : this.controls[key].valueAsNumber,
      ])),
      indicator_w: this.controls.indicator_w.valueAsNumber,
      indicator_hold_s: this.controls.indicator_hold_s.valueAsNumber,
      automation: structuredClone(this.applianceEditor.model),
      enabled: !["manual", "monitor"].includes(mode),
      protection_only: mode === "protection",
      restart_after_overload: ["rules", "solar"].includes(mode) && Boolean(this.selectedOutlet?.restart_after_overload),
    };
    if (this.controls.power_sensor.value) settings.power_sensor = this.controls.power_sensor.value;
    return settings;
  }

  queueOutletSave() {
    if (!this.selectedOutlet || this.form.hidden) return;
    clearTimeout(this.outletTimer);
    this.outletTimer = setTimeout(() => this.flushOutletSave(), 900);
  }

  // Reads the form right away, so it may be closed or switched while the save is on its way.
  flushOutletSave() {
    clearTimeout(this.outletTimer);
    this.outletTimer = undefined;
    const entity = this.selectedOutlet?.entity;
    if (!entity || this.form.hidden || this.savedOutlet === null) return;
    const settings = this.outletSettings();
    const snapshot = JSON.stringify(settings);
    if (snapshot === this.savedOutlet) return;
    if (!this.form.checkValidity()) {
      this.report(this.formMessage, "Neuloženo: zkontroluj vyplněné hodnoty.", true);
      return;
    }
    this.savedOutlet = snapshot;
    this.outletSaving = Promise.resolve(this.outletSaving).then(async () => {
      try {
        const { outlets } = await this.callSettings("smart_energy/outlets");
        const current = outlets.find((item) => item.entity === entity);
        if (!current) return;
        // ON and OFF may have been pressed meanwhile; the form does not edit them.
        if (settings.automation) {
          delete settings.automation.override;
          if (current.automation?.override) settings.automation.override = current.automation.override;
        }
        const result = await this.callSettings("smart_energy/outlets/save", { entity, expected: current, settings });
        this.settings = { ...this.settings, ...result };
        if (this.selectedOutlet?.entity === entity) {
          this.selectedOutlet = result.outlets.find((item) => item.entity === entity) ?? this.selectedOutlet;
          this.report(this.formMessage, "Uloženo.");
        }
      } catch (err) {
        if (this.selectedOutlet?.entity === entity) this.savedOutlet = "";
        this.report(this.formMessage, err.message || "Změnu se nepodařilo uložit.", true);
      }
    });
  }

  async saveOutlet(remove) {
    if (this.settingsBusy) return;
    const entity = this.selectedOutlet?.entity ?? this.controls.entity.value;
    if (!entity || (remove && !this.selectedOutlet)) return;
    // Enter in a field of a saved appliance is just another change.
    if (!remove && this.selectedOutlet) return this.flushOutletSave();
    clearTimeout(this.outletTimer);
    this.savedOutlet = null;
    await this.outletSaving;
    const settings = remove ? null : this.outletSettings();
    this.settingsBusy = true;
    this.addOutlet.disabled = true;
    this.setMessage(remove ? "Odebírám zásuvku…" : "Ukládám nastavení…");
    try {
      this.settings = await this.callSettings("smart_energy/outlets/save", {
        entity,
        // Read again: a save just finished may have changed the stored value.
        expected: this.selectedOutlet && (await this.callSettings("smart_energy/outlets")).outlets.find((item) => item.entity === entity),
        settings,
      });
      this.closeOutlet();
      this.setMessage(remove ? "Spotřebič byl odebrán z HEM." : "Nastavení spotřebiče bylo uloženo.");
    } catch (err) {
      this.setMessage(err.message || "Změnu se nepodařilo uložit.", true);
      if (this.selectedOutlet) this.savedOutlet = "";
    } finally {
      this.settingsBusy = false;
      this.addOutlet.disabled = false;
    }
  }

  async setOutletMode(entity, mode, showInDetail = false, override = undefined) {
    if (this.settingsBusy || this.outletModeBusy) {
      if (showInDetail) throw new Error("Probíhá ukládání nastavení.");
      return;
    }
    this.outletModeBusy = true;
    try {
      const { outlets } = await this.callSettings("smart_energy/outlets");
      const current = outlets.find((item) => item.entity === entity);
      if (!current) throw new Error("Zásuvka už není v seznamu.");
      if (current.priority === 3) throw new Error("Tento spotřebič je v režimu Jen sledovat. Režim změníš v nastavení spotřebiče.");
      const nextMode = override === undefined ? applianceModeKeys[mode] ?? "manual"
        : current.automation?.mode ?? (current.enabled ? current.protection_only ? "protection" : "solar" : "manual");
      const settings = { priority: -1, enabled: !["manual", "monitor"].includes(nextMode), protection_only: nextMode === "protection",
        ...Object.fromEntries(outletNumbers.map((key) => [key, current[key]])) };
      settings.indicator_w = current.indicator_w ?? 0;
      settings.indicator_hold_s = current.indicator_hold_s ?? 30;
      settings.restart_after_overload = !settings.protection_only && Boolean(current.restart_after_overload);
      if (current.power_sensor) settings.power_sensor = current.power_sensor;
      if (current.automation || override !== undefined) settings.automation = { ...current.automation, mode: nextMode };
      if (override === null) delete settings.automation.override;
      else if (override) settings.automation.override = override;
      await this.callSettings("smart_energy/outlets/save", { entity, expected: current, settings });
    } catch (err) {
      if (showInDetail) throw err;
      this.report(this.modeMessage, err.message || "Režim zásuvky se nepodařilo uložit.", true);
      this.modeMessage.scrollIntoView({ block: "nearest" });
    } finally {
      this.outletModeBusy = false;
    }
  }

  queueUpdate() {
    if (!this.isConnected || this.renderQueued) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      if (this.isConnected) this.update();
    });
  }

  update() {
    const states = this.currentHass?.states ?? {};
    const entities = this.entities;
    const diagnostics = this.panelConfig?.diagnostics ?? {};
    const boilerEntity = states[entities.boiler];
    const tariff = states[entities.tariff]?.state;
    const ev = states[diagnostics.ev]?.attributes ?? {};
    const boiler = states[diagnostics.boiler]?.attributes ?? {};
    const outlets = states[diagnostics.outlets]?.attributes ?? {};
    const heating = states[diagnostics.heating ?? "sensor.smart_energy_heating"]?.attributes ?? {};
    for (const element of this.shadowRoot.querySelectorAll(["detail", "program", "zones", "settings", "review"].map((part) => "smart-energy-heating-" + part).join())) element.update(this.currentHass, heating);
    // The card of the zones takes its place on the overview once there is a zone to show.
    const zones = this.shadowRoot.querySelector(".overview-zones"), place = heating.rooms?.some((room) => room.id !== "*") ? "zones" : "none";
    if (zones.slot !== place) zones.slot = place;
    this.heatingNow = heating;
    const used = boiler.statistics ?? {};
    this.shadowRoot.querySelector("smart-energy-heating-boiler").update(this.currentHass, heating, { entity:entities.boiler, power:boiler.power_sensor, watts:boiler.boiler_w, words:[
      ["Dnes", energy(used.today_kwh, used.estimated) + " · " + duration(used.today_s)],
      ...netCost(boiler.cost_today, boiler.saved_today) ? [["Cena dnes", netCost(boiler.cost_today, boiler.saved_today)]] : [],
      ["Poslední ohřev", energy(used.last?.kwh, true) + " · " + duration(used.last?.seconds)],
      ["Režim termostatu", [stateLabel(boilerEntity?.state, boilerModes), boilerEntity?.attributes?.preset_mode && stateLabel(boilerEntity.attributes.preset_mode, boilerPresetLabels)].filter(Boolean).join(" · ")],
    ] });
    this.shadowRoot.querySelector(".water-fold smart-energy-heating-tank").update(this.currentHass, heating);
    this.showWater();
    this.shadowRoot.querySelector("#heating-detail-title").textContent = ["Topení", heating.model].filter(Boolean).join(" · ");
    this.shadowRoot.querySelector(".heating-coil").hidden = !heatsTank(heating, ev);
    this.cockpit.readings = { ev, boiler, outlets, heating, states, hass: this.currentHass, powerEntities: { thermostat: entities.boiler, climate: entities.vehicle_climate }, chargeProfiles: {
      available: Boolean(this.entitySettings), pending: this.commandPending,
      message: this.chargeProfileMessage,
    } };
    this.appliances.hass = this.currentHass;
    this.drawDetail(ev, boiler);
    const outletDecision = ev.inverter_alarm_status === "fault"
      ? "Porucha měniče omezuje automatické řízení."
      : ev.inverter_alarm_status === "unknown"
        ? "Dokud HEM neověří stav měniče, nové spotřebiče z FVE nespustí." : "";
    this.appliances.readings = { ev, boiler, outlets, states, outletDecision, powerEntities: { ev: entities.ev_power, boiler: entities.boiler_power } };
    const until = ev.departure_until;
    const departureStatus = until === 0 ? "Ukončuji relaci. Čekám na potvrzení wallboxu."
      : until ? (ev.departure_session ? "Wallbox povolil odběr do " : (ev.departure_automatic ? "Automatické okno " : "Okno ")
          + dateFormat.format(new Date(ev.departure_start * 1000)) + " až ") + dateFormat.format(new Date(until * 1000))
      : ev.interventions_active !== true ? ""
      : ev.vehicle_connected !== true ? "Připoj auto k wallboxu."
      : !ev.actual_source || ev.wallbox_source_confirmed === false ? "Zdroj napájení není potvrzený." : ev.auto_preheat_reason ?? "";

    const values = {
      eta: quantity(ev.battery_eta_min, "min"),
      ev_mode: stateLabel(states[diagnostics.ev]?.state, evModes),
      actual_source: (ev.wallbox_source_switch ? ev.wallbox_actual_source : ev.actual_source) ?? "—",
      grid_current: ev.grid_estimate_a != null ? "≈ " + quantity(ev.grid_estimate_a, "A") : quantity(ev.grid_current_a, "A"),
      vehicle_connected: ev.vehicle_connected == null ? "Neznámý stav" : ev.vehicle_connected ? "Připojen" : "Odpojen",
      vehicle_soc: ev.vehicle_soc == null && Number.isFinite(ev.vehicle_soc_last)
        ? "Naposledy " + quantity(ev.vehicle_soc_last, "%") : quantity(ev.vehicle_soc, "%"),
      departure_status: departureStatus,
      vehicle_climate: ev.vehicle_climate == null ? "—" : ev.vehicle_climate ? "Aktivní" : "Vypnutá",
      inverter_alarm: [
        { normal: "V normě", unknown: "Neznámý stav", warning: "Výstraha", fault: "Porucha" }[ev.inverter_alarm_status],
        ev.inverter_alarm_code, ev.inverter_alarm_text, ev.inverter_warning,
      ].filter((value) => value != null && value !== "").join(" · ") || "—",
      ats_hint: ev.ats_mode === "grid" ? "Dům je ručně na síti. HEM ho nepřepne, dokud nezvolíš RULES."
        : ev.ats_mode === "inverter" ? "Dům je ručně na měniči. HEM ho nepřepne, dokud nezvolíš RULES."
        : ev.ats_manual_available ? "Dům se přepíná až po zastavení nabíjení auta."
        : "Pro přepnutí potvrď polohu ATS a ověř hardwarové blokování v nastavení.",
      battery_reason: ev.battery_charge?.reason || "",
      ev_today: energy(ev.statistics?.today_kwh, ev.statistics?.estimated) + " · " + duration(ev.statistics?.today_s)
        + (netCost(ev.cost_today, ev.saved_today) ? " · " + netCost(ev.cost_today, ev.saved_today) : ""),
      ev_last: energy(ev.statistics?.last?.kwh, true) + " · " + duration(ev.statistics?.last?.seconds),
      ev_cost: chargingCost(ev),
      ats_state: !entities.source ? "Pevný zdroj · " + (ev.actual_source ?? "—")
        : ev.ats_confirmed ? ev.actual_source : ev.ats_command_solar == null ? "Neznámá"
          : "Nepotvrzena · povel " + (ev.ats_command_solar ? "FVE" : "síť"),
      tariff: stateLabel(tariff, { on: "Aktivní", off: "Vypnutý" }),
      ev_power: lastReading(ev.ev_w, ev.ev_w_last, (value) => quantity(value, "W")),
      amps: [lastReading(ev.current_setpoint_a, ev.current_setpoint_a_last, (value) => quantity(value, "A")),
        quantity(ev.target_current_a, "A")].join(" / "),
      ev_reason: ev.reason ?? "",
      ev_error: ev.last_error ?? "",
      boiler_temp: quantity(boilerEntity?.attributes?.current_temperature ?? boiler.current_temperature, "°C"),
      boiler_aim: (boilerEntity?.attributes?.temperature ?? boiler.target_temperature) == null ? ""
        : "termostat drží " + quantity(boilerEntity?.attributes?.temperature ?? boiler.target_temperature, "°C"),
      boiler_reason: boiler.reason ?? "",
      boiler_error: boiler.last_error ?? "",
      boiler_manual: ev.interventions_active !== true ? ""
        : ev.modes?.control_boiler === true || boiler.control_enabled === true ? "Ruční volba níže vypne automatiku bojleru. Zpátky ji zapneš tady nebo tlačítkem SOLAR či NT."
          : "Spirálu řídíš ručně, pravidla pro ni stojí. Zpátky je pustíš zapnutím automatiky.",
    };
    for (const [key, value] of Object.entries(values)) {
      const target = this.fields[key];
      const label = String(value);
      if (target.textContent !== label) target.textContent = label;
      if (target.classList.contains("error")) target.hidden = !value;
    }
    this.drawCapacity(ev.battery_capacity_measured_kwh);
    this.drawTariff(ev.tariff_plan);
    this.offerGraphs();
    this.drawHistory("ev", ev.history, ev.battery_capacity_measured_kwh);
    this.drawHistory("boiler", boiler.history);
    this.updateOutlets(outlets.outlets ?? [], states);
    this.updateDeviceRules(states, { ev, boiler });
    this.updateInputs(entities, states);
    this.updateDeviceControls(states, entities, ev, boiler);
  }

  // What HEM has measured stands right under the capacity it can replace.
  drawCapacity(measured) {
    const fields = this.shadowRoot.querySelector('details[data-title="Vozidlo"] .form-grid');
    if (!fields) return;
    let note = fields.querySelector(".measured-capacity");
    if (!note) fields.append(note = Object.assign(document.createElement("p"), { className: "hint measured-capacity" }));
    note.textContent = Number.isFinite(measured) ? "Změřená kapacita: " + quantity(measured, "kWh") + "."
      : "Kapacita zatím není změřená. Spočítá se po nabíjení aspoň o 20 % bez puštěné klimatizace.";
  }

  drawTariff(plan) {
    const fields = this.shadowRoot.querySelector('details[data-title="Tarif HDO"] .form-grid');
    if (!fields) return;
    let note = fields.querySelector(".tariff-plan");
    if (!note) fields.append(note = Object.assign(document.createElement("p"), { className: "hint tariff-plan" }));
    const at = (seconds) => new Date(seconds * 1000).toLocaleString("cs-CZ", { weekday: "short", hour: "2-digit", minute: "2-digit" });
    const text = !plan ? "S přiřazeným HDO rozvrhem tu uvidíš, kdy bude nízký tarif a dokdy data platí."
      : plan.state === "expired" ? "Rozvrh neplatí, HEM se na nízký tarif nespoléhá."
        : [plan.low ? "Teď nízký tarif do " + at(plan.until) : "Teď vysoký tarif do " + at(plan.until),
          plan.next_low_start ? "Další nízký tarif " + at(plan.next_low_start) + " až " + at(plan.next_low_end) : null,
          "Data platí do " + at(plan.valid_until) + (plan.state === "soon" ? " (brzy vyprší)" : "")].filter(Boolean).join(". ") + ".";
    if (note.textContent !== text) note.textContent = text;
  }

  drawHistory(device, history, capacity) {
    for (const target of this.shadowRoot.querySelectorAll(".history-" + device)) this.fillHistory(target, device, history, capacity);
  }

  fillHistory(target, device, history, capacity) {
    const signature = JSON.stringify([history, capacity]);
    if (target.dataset.signature === signature) return;
    target.dataset.signature = signature;
    const note = (text) => Object.assign(document.createElement("p"), { className: "hint", textContent: text });
    const nodes = [];
    if (device === "ev") {
      nodes.push(note(capacity ? "Skutečná kapacita baterie auta: " + quantity(capacity, "kWh")
        : "Skutečnou kapacitu baterie spočítám po nabití aspoň o 20 % na domácím wallboxu."));
    }
    if (!history?.months?.length) {
      nodes.push(note("Zatím nejsou žádná data. Sbírají se od instalace verze 1.5.0."));
    } else {
      const columns = Object.keys(history.total);
      const table = document.createElement("table");
      const row = (cells, tag) => {
        const line = document.createElement("tr");
        for (const text of cells) line.append(Object.assign(document.createElement(tag), { textContent: text }));
        return line;
      };
      const values = (item) => columns.map((key) => quantity(item[key], "kWh"));
      // Money only with a price list: what the grid was paid, less what the sun saved.
      const priced = history.months.some((item) => Number.isFinite(item.kc));
      const total = (rows, key) => rows.reduce((sum, item) => sum + (item[key] ?? 0), 0);
      const money = (rows) => priced ? [netCost(total(rows, "kc"), total(rows, "saved"))] : [];
      table.append(row(["Měsíc", ...columns.map((key) => historyColumns[key]), ...(priced ? ["Cena"] : [])], "th"),
        ...history.months.map((item) => row([item.month, ...values(item), ...money([item])], "td")),
        row(["Celkem", ...values(history.total), ...money(history.months)], "th"));
      nodes.push(table);
    }
    target.replaceChildren(...nodes);
  }

  updateInputs(entities, states) {
    const watched = this.entitySettings?.watched ?? [];
    const describe = (id) => {
      const state = states[id];
      const value = state?.state;
      const unit = state?.attributes.unit_of_measurement;
      return [state?.attributes.friendly_name, unit && Number.isFinite(Number(value))
        ? quantity(value, unit)
        : stateLabel(value, { ...boilerModes, on: "Zapnuto", off: "Vypnuto" })];
    };
    const values = Object.keys(inputRoles).map((key) => [key, entities[key] ?? null, ...describe(entities[key])]);
    // A meter may count for ever; show next to it what HEM worked out for today.
    const diagnostics = this.panelConfig?.diagnostics ?? {};
    const car = states[diagnostics.ev]?.attributes;
    const today = { pv_energy_today: car?.pv_statistics, ev_energy_today: car?.statistics,
      boiler_energy_today: states[diagnostics.boiler]?.attributes.statistics };
    for (const row of values) {
      const counted = today[row[0]];
      if (row[1] && Number.isFinite(counted?.today_kwh) && !counted.estimated) {
        row[3] = "dnes " + quantity(counted.today_kwh, "kWh") + "\nstav " + row[3];
      }
    }
    const additional = watched.map((id) => [null, id, ...describe(id)]);
    const signature = JSON.stringify([Boolean(this.entitySettings), values, additional, this.settingsView]);
    if (signature === this.inputSignature) return;
    this.inputSignature = signature;
    const focused = this.shadowRoot.activeElement?.dataset.entityEdit;
    this.renderDeviceEntities(values);
    const render = ([role, id, name, value]) => {
      const row = document.createElement("tr");
      if (role) row.insertCell().textContent = inputRoles[role];
      const entity = row.insertCell();
      entity.textContent = name || id || "Nepřiřazena";
      if (name && id) {
        const label = document.createElement("span");
        label.className = "entity-id";
        label.textContent = id;
        entity.append(label);
      }
      row.insertCell().textContent = value;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "action";
      button.textContent = id ? "Upravit" : "Přiřadit";
      button.dataset.entityEdit = role ?? id;
      button.setAttribute("aria-label", button.textContent + " · " + (inputRoles[role] ?? name ?? id));
      button.disabled = !this.entitySettings;
      button.addEventListener("click", () => this.openEntity(role, id));
      row.insertCell().append(button);
      return row;
    };
    this.entityRows?.replaceChildren(...values.map(render));
    this.watchedRows.replaceChildren(...additional.map(render));
    this.watchedTable.hidden = !additional.length;
    if (focused) this.shadowRoot.querySelector(`[data-entity-edit="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  renderDeviceEntities(values) {
    const optional = this.entitySettings?.optional ?? [];
    const byRole = Object.fromEntries(values.map((item) => [item[0], item]));
    for (const [view, list] of Object.entries(deviceRoles)) {
      const link = this.shadowRoot.querySelector(`[data-settings-link="${view}"]`);
      const missing = this.entitySettings ? list.filter((role) => !optional.includes(role) && !byRole[role]?.[1]) : [];
      link?.toggleAttribute("data-missing", missing.length > 0);
    }
    // Do not rebuild the rows under an open list.
    if (this.shadowRoot.activeElement?.closest(".entity-line, .rating")) {
      this.inputSignature = null;
      return;
    }
    const line = (role) => this.entityLine(byRole[role], optional.includes(role));
    for (const [title, group] of Object.entries(groupRoles)) {
      const panel = this.shadowRoot.querySelector(`details[data-title="${title}"]`);
      panel?.querySelector(".group-lines").replaceChildren(...group.map(line));
      panel?.toggleAttribute("data-missing", Boolean(this.entitySettings)
        && group.some((role) => !optional.includes(role) && !byRole[role]?.[1]));
    }
    this.drawInverter(line, byRole);
  }

  // Each evaluated entity sits in one card with its ratings; the rest stays out of the way.
  drawInverter(line, byRole) {
    const box = this.shadowRoot.querySelector(".inverter-lines");
    if (!box) return;
    const element = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });
    const card = (title, ...children) => {
      const section = element("section", "inverter-card");
      section.append(element("h3", "", title), ...children.filter(Boolean));
      return section;
    };
    const status = this.currentHass?.states[this.panelConfig?.diagnostics?.ev]?.attributes.inverter_alarm_status;
    const verdict = { normal: "V normě", warning: "Výstraha", fault: "Porucha", unknown: "Neznámý stav",
      unconfigured: "Nic se nehlídá" }[status] ?? "Zatím neznámé";
    const summary = element("p", "inverter-verdict", "Teď HEM vyhodnocuje: " + verdict);
    summary.dataset.level = status ?? "";
    const published = this.currentHass?.states[this.panelConfig?.diagnostics?.ev]?.attributes.inverter_signals ?? [];
    const signal = (title, code, text, kind) => card(title, line(code), line(text),
      this.codeNames?.[kind]);
    box.replaceChildren(summary,
      ...published.map((text) => element("p", "inverter-signal", text)),
      signal("Provozní stav", "inverter_status", "inverter_status_text", "status"),
      signal("Varování", "inverter_warning_code", "inverter_warning_text", "warn"),
      signal("Alarm", "inverter_alarm_code", "inverter_alarm_text", "code"),
      // Kept only so that an already assigned on/off alarm can still be seen and removed.
      ...(byRole.inverter_alarm?.[1] ? [card("Binární alarm (zapnutý = porucha)", line("inverter_alarm"))] : []),
      ...this.ratings, this.inverterClash,
      element("p", "hint", "Piš hodnoty kódu, víc jich odděl středníkem, jde i >0 nebo <5. Prázdný řádek se nehlídá. Hodnota, která nepatří do žádného bloku, pozastaví spouštění."));
  }
  entityLine([role, id, name, value], removable) {
    const row = document.createElement("div");
    row.className = "entity-line";
    row.toggleAttribute("data-missing", !id && !removable);
    const text = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = inputRoles[role];
    const state = document.createElement("span");
    state.className = "entity-state";
    state.textContent = id || "Nepřiřazeno";
    const current_value = document.createElement("span");
    current_value.className = "entity-value";
    current_value.textContent = id && value ? value : "—";
    text.append(title, state);
    if (!id && !removable) {
      const mark = document.createElement("span");
      mark.className = "alert-mark";
      mark.textContent = "!";
      mark.title = "Důležitá entita není vyplněná";
      title.prepend(mark);
    }
    const box = document.createElement("div");
    box.className = "combo";
    const input = document.createElement("input");
    const current = id ? name || id : "";
    input.type = "search";
    input.value = current;
    input.placeholder = current || "Vyber nebo napiš název";
    input.disabled = !this.entitySettings;
    input.dataset.entityEdit = role;
    input.setAttribute("aria-label", inputRoles[role]);
    const list = document.createElement("div");
    list.className = "combo-list";
    list.hidden = true;
    const message = document.createElement("p");
    message.className = "message";
    message.setAttribute("role", "status");
    const choose = async (entity) => {
      list.hidden = true;
      if (entity === id) { input.blur(); return; }
      input.disabled = true;
      try {
        await this.callSettings("smart_energy/entities/save", { role, expected: id, entity });
        this.showSaveStatus("Uloženo");
        input.blur();
        this.inputSignature = null;
        this.queueUpdate();
      } catch (err) {
        input.disabled = false;
        input.value = current;
        this.report(message, err.message || "Entitu se nepodařilo uložit.", true);
      }
    };
    const option = (label, entity) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-pressed", String(entity === id));
      button.addEventListener("click", () => choose(entity));
      return button;
    };
    const render = (query) => {
      const found = this.entityCandidates(role, id, query);
      const items = found.map((item) => option(entityOption(item, this.outletLabel(item)).textContent, item));
      if (!found.length) {
        const empty = document.createElement("span");
        empty.textContent = query.trim() ? "Nic nenalezeno, zkus jiný výraz" : "Žádné odpovídající entity";
        items.push(empty);
      }
      if (id && removable) items.unshift(option("Bez entity", null));
      list.replaceChildren(...items);
      list.hidden = false;
    };
    input.addEventListener("focus", () => { input.value = ""; this.report(message, ""); render(""); });
    input.addEventListener("click", () => { if (list.hidden) render(input.value); });
    input.addEventListener("input", () => render(input.value));
    list.addEventListener("mousedown", (event) => event.preventDefault());
    box.addEventListener("focusout", (event) => {
      if (box.contains(event.relatedTarget)) return;
      list.hidden = true;
      input.value = current;
    });
    box.addEventListener("keydown", (event) => { if (event.key === "Escape") input.blur(); });
    box.append(input, list, message);
    row.append(text, box, current_value);
    return row;
  }

  entityCandidates(role, expected, query) {
    const configured = this.entitySettings.domains[role];
    const domains = Array.isArray(configured) ? configured : configured ? [configured] : [];
    const measurement = this.entitySettings.measurements?.[role];
    const excluded = new Set(role ? [] : this.entitySettings.watched.filter((id) => id !== expected));
    return Object.keys(this.currentHass.states)
      .filter((id) => !excluded.has(id)
        && (!domains.length || domains.includes(id.split(".")[0]))
        && (!measurement || this.matchesMeasurement(id, measurement))
        && entityMatches(id, this.outletLabel(id), query))
      .sort((a, b) => this.outletLabel(a).localeCompare(this.outletLabel(b), "cs") || a.localeCompare(b));
  }

  openEntity(role, id, anchor = null) {
    if (!this.entitySettings || this.entityBusy) return;
    this.entityEdit = { role, expected: id };
    if (anchor) anchor.after(this.entitySlot);
    else this.allEntitiesHome.append(this.entitySlot);
    const fields = this.entityForm.elements;
    fields.search.value = "";
    this.entityForm.querySelector(".entity-form-title").textContent = role ? inputRoles[role]
      : id ? "Upravit sledovanou entitu" : "Přidat sledovanou entitu";
    this.removeEntity.hidden = !id || Boolean(role && !this.entitySettings.optional?.includes(role));
    this.removeEntity.textContent = role ? "Odebrat přiřazení" : "Odebrat ze sledování";
    this.fillEntityPicker(id);
    this.report(this.entityMessage, "");
    this.entityForm.hidden = false;
    fields.search.focus();
  }

  fillEntityPicker(previous = this.entityForm.elements.entity.value) {
    const { role, expected } = this.entityEdit;
    const fields = this.entityForm.elements;
    const measurement = this.entitySettings.measurements?.[role];
    const candidates = this.entityCandidates(role, expected, fields.search.value);
    const found = candidates.length;
    if (previous && !candidates.includes(previous)) candidates.unshift(previous);
    const empty = fields.search.value.trim() ? "Nic nenalezeno, zkus jiný výraz"
      : measurement ? "Žádná odpovídající měření (" + measurement.label + ")" : "Žádné odpovídající entity";
    fields.entity.replaceChildren(entityOption("", found ? "Vyber entitu" : empty),
      ...candidates.map((id) => entityOption(id, this.outletLabel(id))));
    fields.entity.value = previous ?? "";
  }

  matchesMeasurement(id, measurement) {
    const attrs = this.currentHass.states[id]?.attributes;
    return measurement.units.includes(attrs?.unit_of_measurement)
      && (!attrs?.device_class || measurement.classes.includes(attrs.device_class));
  }

  closeEntityForm(focus = true) {
    if (this.entityBusy) return;
    this.entityForm.hidden = true;
    const key = this.entityEdit?.role ?? this.entityEdit?.expected;
    this.entityEdit = null;
    if (!focus) return;
    const button = key && [...this.shadowRoot.querySelectorAll(`[data-entity-edit="${CSS.escape(key)}"]`)]
      .find((item) => !item.closest("[hidden]"));
    (button || this.addEntity).focus();
  }

  async saveEntity(remove) {
    if (this.entityBusy || !this.entityEdit) return;
    const entity = remove ? null : this.entityForm.elements.entity.value;
    this.entityBusy = true;
    const buttons = this.entityForm.querySelectorAll("button");
    buttons.forEach((button) => { button.disabled = true; });
    let saved = false;
    try {
      await this.callSettings("smart_energy/entities/save", { ...this.entityEdit, entity });
      saved = true;
      this.report(this.entityMessage, remove ? "Entita byla odebrána." : "Uloženo");
      clearTimeout(this.entityMessageTimer);
      this.entityMessageTimer = setTimeout(() => this.report(this.entityMessage, ""), 3000);
    } catch (err) {
      this.report(this.entityMessage, err.message || "Entitu se nepodařilo uložit.", true);
      this.fillEntityPicker(this.entityEdit?.expected ?? "");
    } finally {
      this.entityBusy = false;
      buttons.forEach((button) => { button.disabled = false; });
      if (saved) this.closeEntityForm();
    }
  }

  // Commands to the boiler and the water heater, and changes of their settings.
  aboutHeating({ action = "", entity, details }) {
    const heating = this.currentHass?.states?.[this.panelConfig?.diagnostics?.heating ?? "sensor.smart_energy_heating"]?.attributes ?? {};
    const own = new Set(["climate.smart_energy_heating", this.entities?.boiler, ...Object.values(heating.entities ?? {})]);
    const named = [...Object.keys(details ?? {}), ...Object.keys(details?.changed ?? {}), details?.device ?? "", details?.role ?? ""].join(" ");
    return /^(heating|water)_/.test(action) || Boolean(entity) && own.has(entity) || /boiler|heating/.test(named);
  }

  updateAudit({ history, record }) {
    if (history) this.auditHistory = history;
    if (record) this.auditHistory = [record, ...(this.auditHistory ?? [])].slice(0, 1000);
    // Everything that is not a change of settings is activity: commands of the automation and by hand.
    const rows = (this.auditHistory ?? []).filter((item) =>
      this.logFilter === "all" || (this.logFilter === "heating" ? this.aboutHeating(item) : (this.logFilter === "settings") === (item.origin === "settings")));
    this.logTable.hidden = !rows.length;
    this.report(this.logMessage, rows.length ? "" : "Zatím žádné záznamy.");
    // Hundreds of rows at once would hold an old tablet up, the newest come first.
    this.logShown ??= 100;
    this.logMore.hidden = rows.length <= this.logShown;
    this.logRows.replaceChildren(...rows.slice(0, this.logShown).map((item) => {
      const row = document.createElement("tr");
      row.insertCell().textContent = dateFormat.format(new Date(item.time));
      row.cells[0].className = "log-time";
      row.insertCell().textContent = auditOrigins[item.origin] ?? item.origin;
      row.insertCell().textContent = auditActions[item.action] ?? item.action;
      const entity = row.insertCell();
      entity.textContent = item.entity ? (this.outletLabel(item.entity) || item.entity) : "—";
      if (item.entity && entity.textContent !== item.entity) {
        const id = document.createElement("span");
        id.className = "entity-id";
        id.textContent = item.entity;
        entity.append(id);
      }
      const details = auditLines(item.details);
      const outcome = item.error ? "Chyba · " + item.error : item.origin === "settings" ? "Uloženo" : "Povel přijat";
      const cell = row.insertCell();
      cell.className = item.error ? "log-details error" : "log-details";
      const text = [outcome, ...details].join(" · ");
      // A save of the whole settings is too long to stand in a row of a table; it unfolds on a click.
      if (text.length > 240) {
        const full = document.createElement("details"), summary = document.createElement("summary");
        summary.textContent = outcome + " · podrobnosti";
        full.append(summary, details.join(" · "));
        cell.append(full);
      } else cell.textContent = text;
      return row;
    }));
  }

  drawApplianceActions(item) {
    const row = this.form.querySelector(".appliance-quick");
    row.replaceChildren();
    if (!item || item.priority === 3 || !item.automation) return;
    const config = item.automation;
    const call = (label, action, fields = {}) => {
      const button = Object.assign(document.createElement("button"), { type: "button", className: "action", textContent: label });
      button.addEventListener("click", async () => {
        if (this.applianceCommandBusy) return;
        this.applianceCommandBusy = true;
        this.report(this.formMessage, "");
        try {
          await this.callSettings("smart_energy/appliance/manual", { entity: item.entity, action, ...fields });
          this.report(this.formMessage, "Povel byl odeslán.");
        } catch (error) {
          this.report(this.formMessage, error.message || "Povel se nepodařilo odeslat.", true);
        } finally {
          this.applianceCommandBusy = false;
        }
      });
      row.append(button);
    };
    if (config.mode === "manual") {
      call("Zapnout", "on");
      call("Vypnout", "off");
      for (const preset of this.currentHass.states[item.entity]?.attributes?.preset_modes ?? []) {
        call(boilerPresetLabels[preset] ?? preset, "preset", { value: preset });
      }
    }
    if (config.timer && ["manual", "rules"].includes(config.mode)) {
      call("30 min", "timer", { seconds: 1800 });
      call("60 min", "timer", { seconds: 3600 });
      call("Ukončit", "finish");
    }
  }

  // Sentence rules of the charger and the boiler; every change is saved by itself.
  async updateDeviceRules(states, published) {
    const view = this.settingsView;
    const device = view === "wallbox" ? "ev" : view === "topeni" ? "boiler" : (view ?? "solar") === "solar" ? "battery" : null;
    if (!device) return;
    this.deviceCards ??= {};
    let card = this.deviceCards[device];
    if (!card) {
      card = this.deviceCards[device] = { loading: true };
      try {
        const { rules } = await this.callSettings("smart_energy/device_rules");
        this.phone ??= (await this.callSettings("smart_energy/controls").catch(() => null))?.values?.ev_notify_service ?? "";
        this.buildDeviceCard(card, device, rules[device] ?? {});
      } catch {
        delete this.deviceCards[device];
        return;
      }
    }
    if (card.loading) return;
    const battery = device === "battery";
    const shared = published.ev ?? {};
    const values = device === "boiler" ? { ...published.boiler, boiler_solar: shared.boiler_solar,
      boiler_night: shared.boiler_night, boiler_main: shared.boiler_main, boiler_main_name: shared.boiler_main_name, boiler_rules: shared.boiler_rules, modes: shared.modes } : published[battery ? "ev" : device] ?? {};
    card.values = values;
    rememberRooms(this.heatingNow?.rooms);
    if (device === "boiler") {
      // A button on the overview, or somebody else, has changed the rules since they were read.
      const lit = JSON.stringify([values.boiler_solar, values.boiler_night, values.boiler_main, shared.boiler_override]);
      if (card.lit !== undefined && card.lit !== lit) card.reload();
      card.lit = lit;
      for (const [index, item] of [...this.shadowRoot.querySelectorAll(".water-sentences > .sentence-rule")].entries()) {
        item.toggleAttribute("data-active", values.rules_active?.includes(index) === true);
      }
    }
    const power = battery ? values.battery_power_w : device === "ev" ? values.ev_w : values.boiler_w;
    const info = battery
      ? Number.isFinite(values.battery_soc) ? "Baterie " + Math.round(values.battery_soc) + " %" : ""
      : device === "ev"
      ? Number.isFinite(values.vehicle_soc) ? "Auto " + Math.round(values.vehicle_soc) + " %" : ""
      : Number.isFinite(states[this.entities.boiler]?.attributes.current_temperature)
        ? "Voda " + states[this.entities.boiler].attributes.current_temperature + " °C" : "";
    const rules = card.model.sentences;
    const winner = battery ? values.battery_charge?.rule_index : values.rule_index;
    const index = rules[winner] ? winner : 0;
    let summary;
    if (device !== "battery") {
      const active = this.pressCharging(card, device);
      const main = active.main && values.boiler_main_name;
      summary = card.override && !(main && card.override === "off") ? "Ručně " + (card.override === "on" ? "zapnuto" : "vypnuto") + (main ? " + " + main : "")
        : [active.solar && "SOLAR", active.night && "NT", main].filter(Boolean).join(" + ")
          || (device === "boiler" && values.boiler_solar == null ? "Zatím bez volby" : "Vypnuto");
      if (device === "ev" && info && Number.isFinite(values.vehicle_target_soc)) summary += " · cíl " + values.vehicle_target_soc + " %";
    } else {
      summary = card.override ? "Ručně " + (card.override === "on" ? "zapnuto" : "vypnuto")
        : rules.length ? describeRule(rules[index], index, card.verbs) : "Bez pravidel";
    }
    const text = [...new Set([info, summary, battery ? values.battery_charge?.reason : device === "boiler" && values.boiler_main && card.override === "off" ? "" : values.reason,
      shared.interventions_active === false && "Aktivní řízení HEM je vypnuté, volba se jen uloží"])]
      .filter(Boolean).join(" · ");
    for (const [target, value] of [[card.state, text], [card.power, Number.isFinite(power) ? quantity(power, "W") : "—"]]) {
      if (target.textContent !== value) target.textContent = value;
    }
  }

  buildDeviceCard(card, device, saved) {
    const ev = device === "ev";
    const battery = device === "battery";
    const element = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });
    const root = this.shadowRoot.querySelector(`.device-rules[data-device="${device}"]`);
    const head = element("div", "device-head");
    const title = element("div", "");
    card.state = element("span", "appliance-state");
    title.append(element("strong", "", ev ? "Auto (EV)" : battery ? "Nabíjení solární baterie ze sítě" : "Bojler"), card.state);
    card.power = element("strong", "appliance-power");
    const control = element("div", "appliance-switch");
    control.setAttribute("role", "group");
    control.setAttribute("aria-label", ev ? "Ovládání auta" : battery ? "Ovládání baterie" : "Ohřev spirálou");
    const second = element("div", "appliance-switch"), switches = element("div", "source-switches");
    if (!ev && !battery) {
      const names = [["coil", "Spirála"], ["main", ""]].map(([source, text]) => {
        const name = element("strong", "source-title");
        name.dataset.source = source;
        name.append(element("span", "", text));
        return name;
      });
      control.dataset.source = "coil";
      second.dataset.source = "main";
      second.setAttribute("role", "group");
      second.setAttribute("aria-label", "Ohřev kotlem");
      switches.append(names[0], control, names[1], second);
    }
    head.append(title, card.power, ev || battery ? control : switches);
    if (!battery) {
      title.className = "device-title";
      // The fixed rules of the car and the boiler stand in their own fold below.
      this.previewRules(head, title, () => device === "boiler" ? card.model.sentences.map((rule, index) =>
        [describeRule(rule, index, card.verbs), card.values?.rules_active?.includes(index) === true]) : [...root.parentElement.querySelectorAll(".fixed-rules [data-rule]:not([hidden])")].map((rule) =>
        [rule.querySelector("summary strong").textContent + ": " + rule.querySelector("summary span").textContent,
          rule.hasAttribute("data-active")]));
    }
    const water = device === "boiler";
    const box = water ? this.shadowRoot.querySelector(".water-sentences").cloneNode(false) : element("div", "appliance-sentences");
    const message = element("p", "message");
    message.setAttribute("role", "status");
    // The car has only its switches, the rules are fixed. The rules of the water have a fold of their own below.
    if (!battery) {
      root.replaceChildren(head, message);
      if (water) this.shadowRoot.querySelector(".water-sentences").replaceWith(box);
    } else {
      const fold = element("details", "settings-group");
      fold.open = root.querySelector("details.settings-group")?.open ?? false;
      fold.append(element("summary", "", battery ? title.firstChild.textContent : "Pravidla ohřevu"), head, box, message);
      title.firstChild.remove();
      root.replaceChildren(fold);
      this.previewRules(root, fold, () => card.model.sentences.length
        ? card.model.sentences.map((rule, index) =>
          [describeRule(rule, index, card.verbs), index === card.values?.battery_charge?.rule_index])
        : [["Bez pravidla HEM baterii ze sítě nenabíjí.", false]]);
    }
    card.verbs = water ? waterVerbs(this.heatingNow?.source === "pump") : { on: "Nabíjej", off: "Nenabíjej" };
    card.model = { sentences: structuredClone(saved.sentences ?? []), rules: [] };
    card.override = saved.override ?? null;
    const snapshot = () => JSON.stringify({ sentences: card.model.sentences, override: card.override });
    let stored = snapshot();
    let timer;
    const press = () => {
      if (!battery) {
        this.pressCharging(card, device);
        return;
      }
      for (const choice of control.children) {
        choice.setAttribute("aria-pressed", String(choice.dataset.value === (card.override ?? "auto")));
      }
    };
    const save = async () => {
      const next = snapshot();
      // A half-filled rule stays on screen until it can be saved.
      if (next === stored || ![...box.querySelectorAll("input, select")].every((input) => input.checkValidity())) return;
      try {
        await this.callSettings("smart_energy/device_rules", { device, settings: JSON.parse(next) });
        stored = next;
        if (device === "boiler") this.refreshTank();
        message.textContent = "Uloženo.";
        message.classList.remove("error");
      } catch (err) {
        message.textContent = err.message || "Pravidla se nepodařilo uložit.";
        message.classList.add("error");
      }
    };
    let editor;
    // The buttons change the rules on the server, so what is on the screen is read again.
    card.reload = async () => {
      clearTimeout(timer);
      if (snapshot() !== stored) await save();
      try {
        const saved = (await this.callSettings("smart_energy/device_rules")).rules[device] ?? {};
        const next = JSON.stringify({ sentences: saved.sentences ?? [], override: saved.override ?? null });
        if (next === stored || box.contains(this.shadowRoot.activeElement)) return;
        card.model.sentences = structuredClone(saved.sentences ?? []);
        card.override = saved.override ?? null;
        stored = snapshot();
        editor?.load(card.model);
        press();
      } catch { /* The next change of a button reads them again. */ }
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 700);
    };
    const choices = !battery ? [["on", "ON"], ["solar", "SOLAR"], ["night", "NT"], ["off", "OFF"], ...ev ? [] : [["main", "KOTEL"], ["main-off", "OFF"]]]
      : [["on", "ON"], ["auto", "RULES"], ["off", "OFF"]];
    for (const [value, label] of choices) {
      const choice = element("button", "", label);
      choice.type = "button";
      choice.dataset.value = value;
      choice.addEventListener("click", async () => {
        if (value.startsWith("main")) {
          const boiler_main = value === "main" && choice.getAttribute("aria-pressed") !== "true";
          try {
            await this.callSettings("smart_energy/ev_modes", { device, main: boiler_main });
            card.values = { ...card.values, boiler_main };
            await card.reload();
            this.refreshTank();
            message.textContent = "Uloženo.";
            message.classList.remove("error");
          } catch (err) {
            message.textContent = err.message || "Režim se nepodařilo přepnout.";
            message.classList.add("error");
          }
        } else if (value === "solar" || value === "night") {
          const enabled = choice.getAttribute("aria-pressed") !== "true";
          try {
            await this.callSettings("smart_energy/ev_modes", { device, [value]: enabled });
            card.override = null;
            if (water) await card.reload();
            else stored = snapshot();
            card.values = { ...card.values, [ev ? value + "_enabled" : "boiler_" + value]: enabled,
              modes: { ...card.values?.modes, ["control_" + device]: true } };
            message.textContent = "Uloženo.";
            message.classList.remove("error");
          } catch (err) {
            message.textContent = err.message || "Režim se nepodařilo přepnout.";
            message.classList.add("error");
          }
        } else {
          const lit = choice.getAttribute("aria-pressed") === "true";
          card.override = value === "auto" || !battery && lit ? null : value;
          await save();
          if (water) await card.reload();
        }
        press();
      });
      (value.startsWith("main") ? second : control).append(choice);
    }
    if (ev) {
      press();
      card.loading = false;
      return;
    }
    const pump = this.heatingNow?.source === "pump", electric = this.controlSnapshot?.has_boiler !== false;
    const shared = this.heatingNow?.enabled === true && this.heatingNow.water === "tank";
    for (const type of ["input", "change", "click"]) box.addEventListener(type, later);
    editor = new SentenceEditor(box, () => Object.keys(this.currentHass?.states ?? {}).sort(),
      () => ({ all: outputTargets(this.currentHass), preferred: this.phone ?? "" }),
      { verbs: card.verbs,
        sources: battery ? ["low", "high", "any"] : [...electric ? ["solar", "low", "solar_low", "any"] : [], ...shared ? ["main"] : []],
        labels: water ? waterSources(pump) : undefined,
        // A bare relay has no water temperature and no modes to choose.
        start: () => battery ? { source: "low", when: [{ kind: "soc", op: "lt", value: 80 }], until: "soc", until_value: 80 }
          : { source: electric ? "solar" : "main", when: [] },
        thermostat: () => battery ? null : this.thermostat(),
        empty: battery ? "Bez pravidla HEM baterii ze sítě nenabíjí." : "Bez pravidla HEM ohřev neřídí, jen hlídá přetížení." });
    if (water) {
      editor.hint = "Pravidla se čtou shora. Spirála i kotel berou každý první pravidlo, které pro něj platí. Kotel počká, když vodu ohřívá spirála podle pravidla nad ním. „Neohřívej“ zastaví všechna pravidla pod sebou."
        + (this.heatingNow?.enabled && this.heatingNow.source !== "none" && this.heatingNow.water === "electric" ? " Ohřívá bojler i kotel? Nastav to v Sestavě." : "");
    }
    editor.getRooms = () => this.heatingNow?.rooms ?? [];
    editor.load(card.model);
    press();
    card.loading = false;
  }

  // Rules shown while the pointer rests on a name or a closed fold.
  previewRules(host, trigger, lines) {
    const preview = Object.assign(document.createElement("div"), { className: "appliance-preview" });
    preview.setAttribute("role", "tooltip");
    host.append(preview);
    // Read at the moment of pointing, so the limits and the lit rules are the current ones.
    trigger.addEventListener("pointerenter", () => {
      preview.replaceChildren(...lines().map(([text, active]) => {
        const line = Object.assign(document.createElement("p"), { textContent: text });
        line.toggleAttribute("data-active", active);
        return line;
      }));
    });
  }

  thermostat() {
    const entity = this.entities.boiler;
    return entity?.startsWith("climate.") ? this.currentHass?.states[entity]?.attributes ?? null : null;
  }

  // The button is there only when the boiler or the heat pump heats the same water.
  // The coil and the boiler have their own row of buttons once both heat the same water.
  nameMain(box, name) {
    const title = box.querySelector('.source-title[data-source="coil"]');
    if (title) title.hidden = !name;
    box.querySelectorAll('[data-source="main"]').forEach((part) => { part.hidden = !name; });
    if (!name) return;
    const button = box.querySelector('[data-value="main"]'), label = box.querySelector('.source-title[data-source="main"] span');
    if (button.textContent !== name) button.textContent = name;
    if (label) label.textContent = name === "TČ" ? "Čerpadlo" : "Kotel";
  }

  // The button has changed the rules of the hot water shown below it.
  refreshTank() {
    this.shadowRoot.querySelectorAll("smart-energy-heating-tank").forEach((tank) => tank.refresh());
  }

  // SOLAR and NT can be lit together; ON and OFF replace them while pressed.
  pressCharging(card, device = "ev") {
    const root = this.shadowRoot.querySelector(`.device-rules[data-device="${device}"]`);
    if (device === "boiler") {
      const lit = boilerPressed({ ...card.values, boiler_override: card.override });
      for (const button of root.querySelectorAll(".appliance-switch button")) {
        button.setAttribute("aria-pressed", String(lit[button.dataset.value]));
      }
      this.nameMain(root, card.values?.boiler_main_name);
      return lit;
    }
    const allowed = !card.override && card.values?.modes?.control_ev !== false;
    const active = {
      solar: allowed && card.values?.solar_enabled === true,
      night: allowed && card.values?.night_enabled === true,
    };
    const pressed = { on: card.override === "on", ...active,
      off: card.override === "off" || !card.override && !active.solar && !active.night };
    for (const button of root.querySelectorAll(".appliance-switch button")) {
      button.setAttribute("aria-pressed", String(pressed[button.dataset.value]));
    }
    for (const rule of this.shadowRoot.querySelectorAll(".fixed-rules:not(.boiler-rules) [data-rule]")) rule.toggleAttribute("data-active", pressed[rule.dataset.rule]);
    return active;
  }

  // Switches with a power meter on the same device that HEM does not know yet.
  async updateFound(published, states) {
    const box = this.shadowRoot.querySelector(".appliance-found");
    if (!box || this.foundBusy) return;
    const known = published.map((item) => item.entity).sort().join();
    if (!this.found || this.found.known !== known || Date.now() - this.found.at > 60000) {
      this.foundBusy = true;
      try {
        const counted = await this.currentHass.callWS({ type: "energy/get_prefs" })
          .then((prefs) => prefs.device_consumption ?? [], () => []);
        this.found = { ...(await this.callSettings("smart_energy/outlets")), counted, known, at: Date.now() };
      } catch {
        return;
      } finally {
        this.foundBusy = false;
      }
    }
    const { outlets = [], excluded = [], ignored = [], devices = {}, counted = [] } = this.found;
    const used = new Set([...published.map((item) => item.entity), ...outlets.map((item) => item.entity),
      ...excluded, ...ignored, ...Object.values(this.entities ?? {})]);
    const meters = new Map(Object.entries(devices)
      .filter(([id]) => states[id]?.attributes.device_class === "power").map(([id, device]) => [device, id]));
    const offered = new Map(Object.entries(devices).filter(([id, device]) => id.startsWith("switch.") && !used.has(id)
      && states[id] && meters.has(device)).map(([id, device]) => [id, { id, meter: meters.get(device),
      name: states[id].attributes.friendly_name ?? id }]));
    // What the Energy dashboard counts is offered too, when its device has exactly one switch to control.
    const registry = this.currentHass.entities ?? {};
    const measured = new Set([...published, ...outlets].map((item) => item.power_sensor).filter(Boolean));
    const taken = new Set([...measured].map((id) => registry[id]?.device_id).filter(Boolean));
    for (const row of counted) {
      const device = registry[row.stat_consumption]?.device_id;
      if (!device || taken.has(device) || measured.has(row.stat_rate) || ignored.includes(row.stat_consumption)) continue;
      const switches = Object.keys(devices).filter((id) => id.startsWith("switch.") && devices[id] === device);
      const [id] = switches;
      if (switches.length !== 1 || used.has(id) || !states[id]) continue;
      offered.set(id, { id, meter: meters.get(device) ?? (states[row.stat_rate] ? row.stat_rate : undefined),
        name: row.name || (states[id].attributes.friendly_name ?? id), energy: true });
    }
    const list = [...offered.values()];
    const signature = list.map((item) => item.id + (item.energy ? "+" : "")).join();
    if (box.dataset.signature === signature) return;
    box.dataset.signature = signature;
    box.hidden = !list.length;
    box.replaceChildren();
    if (!list.length) return;
    const fold = document.createElement("details");
    fold.className = "fold";
    fold.append(Object.assign(document.createElement("summary"), { textContent: "Nalezená nová zařízení (" + list.length + ")" }),
      Object.assign(document.createElement("p"), { className: "hint",
        textContent: "Přidají se jako Jen sledovat. Spínání zapneš u každého výběrem typu." }));
    for (const item of list) {
      const row = document.createElement("div");
      row.className = "found-row";
      const type = document.createElement("select");
      type.setAttribute("aria-label", "Typ: " + item.name);
      typeOptions(type);
      type.value = guessType(item.name);
      const button = (text, work) => {
        const element = Object.assign(document.createElement("button"), { type: "button", className: "action", textContent: text });
        element.addEventListener("click", () => work(element));
        return element;
      };
      const title = item.name + (item.energy ? " · z Energie" : "");
      row.append(Object.assign(document.createElement("span"), { textContent: title }), type,
        button("Přidat", (element) => this.addFound(item, type.value, element)),
        button("Ignorovat", async () => {
          try {
            this.found = { ...this.found, ...(await this.callSettings("smart_energy/discovery/ignore", { entity: item.id })) };
            row.remove();
          } catch (err) {
            this.setMessage(err.message || "Nepodařilo se uložit.", true);
          }
        }));
      fold.append(row);
    }
    box.append(fold);
  }

  async addFound(item, kind, element) {
    element.disabled = true;
    const defaults = this.found.defaults;
    const preset = typeSettings(kind);
    // Watching only: the type keeps its notices, its switching rules wait for the user.
    preset.sentences = [{ action: "monitor" }, ...preset.sentences.filter((rule) => rule.action === "notify")];
    const settings = { ...defaults, priority: -1, enabled: false, protection_only: false, restart_after_overload: false,
      watts: applianceTypes[kind].watts, power_sensor: item.meter,
      automation: { ...preset, mode: "monitor", icon: applianceTypes[kind].icon, solar_only: true, rules: [], blocks: [] } };
    try {
      this.settings = await this.callSettings("smart_energy/outlets/save", { entity: item.id, expected: null, settings });
      element.closest(".found-row").remove();
      this.found = null;
    } catch (err) {
      element.disabled = false;
      this.setMessage(err.message || "Spotřebič se nepodařilo přidat.", true);
    }
  }

  updateOutlets(outlets, states) {
    this.updateFound(outlets, states);
    const key = this.applianceSort;
    const search = this.applianceSearch.value;
    const entries = outlets.map((item) => {
      const config = item.automation ?? {};
      const state = states[item.entity];
      const timer = config.timer && states[config.timer];
      const finishes = timer?.state === "active" ? Date.parse(timer.attributes.finishes_at) : NaN;
      const seconds = Number.isFinite(finishes) ? Math.max(0, (finishes - Date.now()) / 1000) : item.remaining_s;
      const program = applianceProgram(config, states, item.on ? item.measured_w : null);
      const alert = applianceAlert(config, states);
      const energy = item.statistics?.today_kwh;
      const hours = config.hours && states[config.hours];
      const mode = config.mode ?? (item.protection_only ? "protection" : item.enabled ? "solar" : "manual");
      // A running appliance has a green frame, so only the other states are written out.
      this.runtimes?.set(item.entity, item.runtime_s);
      this.cycleCounts?.set(item.entity, item.cycles);
      const status = item.on == null ? "Nedostupný" : !item.on ? "Vypnutý" :
        boilerActionLabels[state?.attributes?.hvac_action] || "";
      const phase = (item.on && program) || (item.on && state?.attributes.preset_mode
        ? boilerPresetLabels[state.attributes.preset_mode] ?? state.attributes.preset_mode : "");
      const sentences = config.sentences ?? [];
      const index = sentences[item.rule_index] ? item.rule_index : 0;
      const control = config.override && mode !== "monitor" ? "Ručně " + (config.override === "on" ? "zapnuto" : "vypnuto")
        : sentences.length && ["rules", "monitor", "manual", "protection"].includes(mode) ? describeRule(sentences[index], index)
        : applianceModes[mode];
      const extra = seconds != null ? "Zbývá " + duration(Math.ceil(seconds / 10) * 10)
        
        : item.error || (/^(Pravidlo|Ručně)/.test(item.rule_reason ?? "") ? "" : item.rule_reason) || item.decision;
      const readings = [["Motohodiny", hours]]
        .filter(([, value]) => value && !unavailable.includes(value.state)).map(([label, value]) =>
          [label, value.state, value.attributes.unit_of_measurement].filter(Boolean).join(" "));
      if (config.energy && Number.isFinite(energy)) {
        readings.unshift("Energie dnes " + energy.toLocaleString("cs-CZ", { maximumFractionDigits: 3 }) + " kWh");
      }
      if (config.cycles && item.cycles != null) readings.push("Cykly " + Math.max(0, item.cycles - (config.cycles_offset ?? 0)));
      if (item.entity === this.selectedOutlet?.entity) {
        const detail = this.form.querySelector(".appliance-readings");
        detail.textContent = readings.join(" · ");
        detail.hidden = !readings.length;
      }
      const rules = sentences.length && ["rules", "monitor", "manual", "protection"].includes(mode)
        ? sentences.map((rule, number) => [describeRule(rule, number), number === item.rule_index]) : [];
      return {
        ...item, rules, name: config.name || this.outletLabel(item.entity), room: config.room ?? "",
        look: applianceLook(config.name || this.outletLabel(item.entity), state?.attributes ?? {}), customIcon: config.icon, iconColor: config.icon_color,
        art: applianceArt(config, config.name || this.outletLabel(item.entity), state?.attributes ?? {}),
        alert, detail: [alert && "⚠ " + alert, status, extra || config.room, item.always_on ? "Mimo řízení" : control]
          .filter(Boolean).join(" · "),
        phase: alert || thermostatReading(config, states) || phase, drawing: item.meter_status === "fresh" && item.measured_w > 5, override: mode === "monitor" ? "auto" : config.override ?? "auto", locked: mode === "monitor", switchable: !item.always_on && !item.linked_boiler,
        power: item.measured_w != null ? (item.estimated ? "≈ " : "") + quantity(item.measured_w, "W") : "—",
        today: Number.isFinite(energy) ? (item.statistics.estimated ? "≈ " : "") + quantity(energy, "kWh") : "—",
        cost: netCost(item.cost_today, item.saved_today),
      };
    }).filter((item) => entityMatches(item.entity, [item.name, item.room].join(" "), search));
    entries.sort((a, b) => {
      const byName = a.name.localeCompare(b.name, "cs") || a.entity.localeCompare(b.entity);
      return key === "name" ? byName
        : (b[key] ?? -Infinity) - (a[key] ?? -Infinity) || byName;
    });
    const mounted = new Map([...this.applianceList.querySelectorAll(".appliance-card")].map((row) => [row.dataset.outlet, row]));
    const retained = new Set();
    let position = this.applianceList.firstElementChild;
    for (const item of entries) {
      let row = mounted.get(item.entity);
      if (!row) {
        row = document.createElement("article");
        row.className = "appliance-card";
        row.dataset.outlet = item.entity;
        row.innerHTML = '<button type="button" class="appliance-summary" aria-expanded="false"><span class="appliance-side"><span class="appliance-emblem"><ha-icon></ha-icon><span class="art" hidden></span><ha-icon class="appliance-warning" icon="mdi:alert"></ha-icon></span><span class="appliance-phase"></span></span><span><span class="appliance-name"></span><span class="appliance-state"></span></span><span class="appliance-meter"><strong class="appliance-power"></strong><span class="appliance-today"></span></span></button><div class="appliance-switch" role="group"></div><div class="appliance-inline"></div><div class="appliance-preview" role="tooltip"></div>';
        for (const [value, label] of [["on", "ON"], ["auto", "RULES"], ["off", "OFF"]]) {
          const choice = Object.assign(document.createElement("button"), { type: "button", textContent: label });
          choice.dataset.value = value;
          choice.addEventListener("click", () => this.setOutletMode(item.entity, null, false, value === "auto" ? null : value));
          row.querySelector(".appliance-switch").append(choice);
        }
        const toggle = row.querySelector(".appliance-summary");
        toggle.dataset.outletEdit = item.entity;
        toggle.addEventListener("click", () => {
          if (this.settingsBusy) return;
          if (this.selectedOutlet?.entity === item.entity && !this.form.hidden) this.closeOutlet();
          else this.openOutlet(item.entity);
        });
      }
      retained.add(row);
      row.toggleAttribute("data-active", item.on === true);
      const control = row.querySelector(".appliance-switch");
      control.hidden = !item.switchable;
      control.setAttribute("aria-label", "Ovládání " + item.name);
      control.title = item.locked ? "Jen sledovat: HEM tento spotřebič nespíná." : "";
      for (const choice of control.children) {
        choice.disabled = item.locked;
        choice.setAttribute("aria-pressed", String(!item.locked && choice.dataset.value === item.override));
      }
      row.querySelector(".appliance-emblem").style.setProperty("--glyph", item.iconColor || (item.art ? ART[item.art][0] : item.look[1]));
      row.querySelector(".appliance-emblem").toggleAttribute("data-drawing", item.drawing);
      row.toggleAttribute("data-alert", Boolean(item.alert));
      row.querySelector("ha-icon").setAttribute("icon", item.customIcon || item.look[0]);
      row.querySelector("ha-icon").hidden = Boolean(item.art);
      showArt(row.querySelector(".art"), item.art);
      for (const [part, value] of [["power", item.power], ["state", item.detail], ["name", item.name], ["today", [item.today, item.cost].filter(Boolean).join(" · ")], ["phase", item.phase]]) {
        const target = row.querySelector(".appliance-" + part);
        if (target.textContent !== value) target.textContent = value;
      }
      const preview = row.querySelector(".appliance-preview");
      const signature = JSON.stringify(item.rules);
      if (preview.dataset.signature !== signature) {
        preview.dataset.signature = signature;
        preview.replaceChildren(...item.rules.map(([line, active]) => {
          const paragraph = Object.assign(document.createElement("p"), { textContent: line });
          paragraph.toggleAttribute("data-active", active);
          return paragraph;
        }));
      }
      if (row !== position && this.form.hidden) {
        const focused = row.contains(this.shadowRoot.activeElement);
        this.applianceList.insertBefore(row, position);
        if (focused) row.querySelector("button").focus({ preventScroll: true });
      } else if (!row.isConnected) this.applianceList.append(row);
      position = row.nextElementSibling;
    }
    for (const row of mounted.values()) {
      if (!retained.has(row) && !row.contains(this.form)) row.remove();
    }
    const empty = this.applianceList.querySelector(".appliance-empty");
    if (entries.length || this.applianceList.contains(this.form)) empty?.remove();
    else if (!empty) {
      const note = Object.assign(document.createElement("p"), { className: "hint appliance-empty",
        textContent: search ? "Žádný odpovídající spotřebič." : "Přidej první spotřebič." });
      this.applianceList.append(note);
    }
  }

}

if (!customElements.get("smart-energy-panel")) {
  customElements.define("smart-energy-panel", SmartEnergyPanel);
}
