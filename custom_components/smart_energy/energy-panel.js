const numberFormat = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 1 });

import { boilerActionLabels, boilerPresetLabels, lastReading, setSwitchState, switchFace, switchStyles } from "./energy-cockpit.js?v=1.2.3";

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
    .overview { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
    .mode { font-size: 13px; font-weight: 600; padding: 5px 10px; border-radius: 20px;
      border: 1px solid var(--energy-line); background: var(--energy-surface); white-space: nowrap; }
    .metrics, .detail, .form-grid, .picker, .setting-switches, .vehicle-columns {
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
    .action { padding: 8px 12px; border-radius: 9px; background: transparent; border: 1px solid var(--energy-line); }
    .action.primary { background: var(--energy-accent); color:#fff; border-color:transparent; }
    .action.remove { color: var(--error-color, #b62222); }
    .action:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--energy-accent); outline-offset: 2px; }
    .action:disabled { opacity: .6; cursor: wait; }
    .settings-outlets { container-type:inline-size; }
    .outlet-edit-row td { padding:0; }
    .outlet-edit-row .outlet-form { position:sticky; left:0; max-width:calc(100cqi - 16px); margin:0; padding:14px 0; border-top:0; }
    .outlet-form, .entity-form { margin-top: 16px; border-top: 1px solid var(--energy-line); padding-top: 14px; }
    .form-grid, .picker { margin-top:12px; }
    .form-grid > label, .picker > label { grid-template-rows:1fr auto; }
    label { display: grid; gap: 5px; min-width: 0; font-size: 13px; }
    input, select { box-sizing: border-box; width: 100%; color: inherit; font: inherit;
      padding: 8px; border: 1px solid var(--energy-line); border-radius: 7px; background: var(--energy-surface); }
    .enabled { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    .enabled input { width: auto; }
    .form-footer { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
    .form-footer .remove { margin-inline-start: auto; }
    .section-links { display:flex; flex-wrap:wrap; gap:7px; margin:11px 0 16px; }
    .section-links a { text-decoration:none; }
    .settings-links { margin:12px 0 16px; }
    .mode-setting .hint { margin-top:5px; }
    .reading-note { display:block; font-size:12px; color:var(--secondary-text-color); }
    [id] { scroll-margin-top:70px; }
    .mode-buttons { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
    .mode-buttons .action { min-height:40px; }
    .mode-buttons .action[aria-pressed=true], .action[aria-pressed=true] { background:var(--energy-accent); color:#fff; }
    .appliances { margin-top:14px; }
    .overview-status { margin-bottom:10px; }
    .priority-strategy { display:grid; gap:5px; background:var(--energy-tint); padding:12px; border-radius:10px; }
    .priority-strategy h3, .priority-strategy .hint { margin:0; }
    .setting-switches { grid-column:1/-1; }
    .setting-switches:empty { display:none; }
    .form-grid .hem-switch-row { min-height:44px; padding:5px 9px; font-size:13px;
      border:1px solid var(--energy-line); border-radius:8px; }

    .detail-dialog { box-sizing:border-box; width:min(calc(100vw - 28px),760px); max-height:calc(100dvh - 28px);
      padding:0; border:1px solid var(--energy-line); border-radius:15px; color:inherit;
      background:var(--energy-surface); overflow:auto; container-type:inline-size; }
    .detail-dialog::backdrop { background:#060b14bd; }
    .detail-dialog > .card { border:0; border-radius:0; }
    .dialog-close { margin-inline-start:auto; }
    .message { color: var(--secondary-text-color); }
    .message:empty { display: none; }
    .message[data-error] { color: var(--error-color, #b62222); }
    .entity-id { display: block; color: var(--secondary-text-color, #516259); font-size: 12px; overflow-wrap: anywhere; }
    .log-details { overflow-wrap: anywhere; }
    .log-time { white-space: nowrap; }
    .device-controls { border-top: 1px solid var(--energy-line); margin-top: 14px; padding-top: 12px; }
    .device-controls h3, .tuning h3 { margin: 0 0 8px; font-size: 15px; }
    .buttons { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; margin-top: 8px; }
    .buttons label { max-width: 180px; }
    .action[aria-pressed="true"] { border-color: var(--energy-accent); font-weight: 650; }
    .sort-header { background: none; border: 0; padding: 0; font-weight: inherit; text-align: left; }
    th[aria-sort="ascending"] .sort-header::after { content: " ↑"; }
    th[aria-sort="descending"] .sort-header::after { content: " ↓"; }
    .rule-group { padding: 12px 0; border-top: 1px solid var(--energy-line); }
    summary { cursor: pointer; font-weight: 650; }
    details.settings-group .form-grid { margin-top: 12px; }
    .vehicle-detail { grid-column: 1 / -1; }
    .vehicle-columns { gap:16px; }
    .group-title { font-weight: 650; font-size: 15px; }
    .priority-explanation { font-size: 13px; white-space: pre-line; }
    .priority-list td:last-child { min-width: 180px; }
    .priority-overview { margin:12px 0; padding:10px 12px; border:1px solid var(--energy-line); border-radius:10px; }
    .priority-overview ul { margin:10px 0 0; padding-inline-start:20px; }
    .priority-overview li + li { margin-top:5px; }
    .rule-editor { display:grid; gap:8px; margin-top:16px; }
    .priority-rule-list.rule-editor { margin-top:0; }
    .rule-card { border:1px solid var(--energy-line); border-radius:10px; padding:11px 12px; }
    .rule-card summary { list-style:none; }
    .rule-card summary::-webkit-details-marker { display:none; }
    .rule-card summary:focus-visible { outline:2px solid var(--energy-accent); outline-offset:3px; }
    .rule-title { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; }
    .rule-title strong { flex:1 1 155px; }
    .rule-points { font-size:12px; font-variant-numeric:tabular-nums; }
    .rule-chevron { --mdc-icon-size:18px; }
    .rule-card[open] .rule-chevron { transform:rotate(180deg); }
    .rule-condition, .rule-scope { display:block; font-size:12px; font-weight:400; margin-top:4px; color:var(--secondary-text-color); }
    .rule-card .form-grid { border-top:1px solid var(--energy-line); padding-top:10px; }

    .tuning { scroll-margin-top: 72px; }
    .settings-page .tuning { grid-row: 1; }
    .meter-picker { margin-top: 12px; }
    .settings-group { margin-top: 15px; }
    .settings-group .form-grid { margin-top: 0; }
    .range-label { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .range-label output { font-weight: 700; font-size: 15px; white-space: nowrap; }
    input[type="range"] { padding-inline: 0; accent-color: var(--energy-accent); border: 0; }
    [hidden] { display: none !important; }
    @media (max-width: 720px) {
      main { padding: 14px 10px 24px; }
    }
    @container (max-width:540px) {
      .metrics, .detail, .form-grid, .picker, .setting-switches, .vehicle-columns {
        grid-template-columns:minmax(0,1fr); }
    }
  </style>
  <header>
    <div class="heading">
      <button type="button" class="menu" aria-label="Otevřít postranní nabídku"><ha-icon icon="mdi:menu"></ha-icon></button>
      <h1 aria-label="Home Energy Manager by Frymin">HEM <small>by Frymin</small></h1>
    </div>
    <nav class="page-nav" aria-label="Home Energy Manager by Frymin">
      <a class="settings overview-link" href="/smart-energy" aria-current="page">Přehled</a>
      <a class="settings settings-link" href="/smart-energy/nastaveni">Nastavení</a>
      <a class="settings log-link" href="/smart-energy/protokol">Protokol</a>
    </nav>
  </header>
  <main class="overview-page">
    <div class="overview"><h2>Energie domácnosti</h2>
    </div>
    <p class="message mode-message overview-status" role="status"></p>
    <smart-energy-cockpit></smart-energy-cockpit>
    <smart-energy-appliances id="outlets" class="appliances"></smart-energy-appliances>
    <dialog class="detail-dialog" data-detail="solar" aria-labelledby="solar-detail-title">
      <section class="card" id="solar">
        <div class="panel-heading"><ha-icon icon="mdi:solar-power"></ha-icon><h2 id="solar-detail-title">Solár a ATS</h2><button class="action dialog-close" type="button" autofocus>Zavřít</button></div>
        <dl>
          <div><dt>Odhad do nabití baterie</dt><dd data-field="eta"></dd></div>
          <div><dt>Poloha ATS</dt><dd data-field="ats_state"></dd></div>
          <div><dt>Alarm měniče</dt><dd data-field="inverter_alarm"></dd></div>
          <div><dt>Proud na síti</dt><dd data-field="grid_current"></dd></div>
          <div><dt>Nízký tarif</dt><dd data-field="tariff"></dd></div>
        </dl>
        <div class="device-controls mode-buttons" role="group" aria-label="Režim ATS">
          <span class="hem-switch-row"><span>Automatické přepínání ATS</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Automatické přepínání ATS" aria-checked="false" data-mode="control_source">${switchFace}</button></span>
        </div>
        <div class="buttons mode-buttons" role="group" aria-label="Ruční volba zdroje">
          <span class="hem-switch-row"><span>Napájení ze sítě</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Napájení ze sítě přes ATS"
              aria-checked="false" data-command="ats_select">${switchFace}</button></span>
        </div>
        <p class="hint" data-field="ats_hint"></p>
        <p class="message ats-message" role="status"></p>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="vehicle" aria-labelledby="vehicle-detail-title">
      <section class="card vehicle-detail" id="vehicle">
        <div class="panel-heading"><ha-icon icon="mdi:car-electric-outline"></ha-icon><h2 id="vehicle-detail-title">Auto a wallbox</h2><button class="action dialog-close" type="button" autofocus>Zavřít</button></div>
        <div class="vehicle-columns"><div>
        <dl><div><dt>Kabel</dt><dd data-field="vehicle_connected"></dd></div>
          <div><dt>Nabití auta</dt><dd data-field="vehicle_soc"></dd></div>
          <div><dt>Klimatizace auta</dt><dd data-field="vehicle_climate"></dd></div></dl>
        <div class="device-controls mode-buttons" role="group" aria-label="Režim auta">
          <span class="hem-switch-row"><span>Pravidla vozidla</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Pravidla vozidla" aria-checked="false" data-mode="control_vehicle">${switchFace}</button></span>
        </div>
        <div class="device-controls">
          <h3>Příprava vozidla před jízdou</h3>
          <p class="hint">Wallbox časově povolí odběr při 6 A z FVE nebo ze sítě v nízkém tarifu. Klimatizaci spouští auto.</p>
          <div class="buttons">
            <label>Doba povolení <select class="departure-minutes">
              <option value="10">10 min</option><option value="20" selected>20 min</option><option value="30">30 min</option>
              <option value="45">45 min</option><option value="60">60 min</option>
            </select></label>
            <label>Začátek (volitelný) <input type="datetime-local" class="departure-time"></label>
            <button type="button" class="action primary departure-start">Povolit odběr</button>
            <button type="button" class="action departure-stop" hidden>Ukončit</button>
          </div>
          <p class="hint" data-field="departure_status"></p>
          <p class="message departure-message" role="status"></p>
        </div>
      </div>
      <div id="wallbox">
        <dl>
          <div><dt>Režim</dt><dd data-field="ev_mode"></dd></div>
          <div><dt>Zdroj</dt><dd data-field="actual_source"></dd></div>
          <div><dt>Příkon nabíječky</dt><dd data-field="ev_power"></dd></div>
          <div><dt>Nastavený / cílový proud</dt><dd data-field="amps"></dd></div>
          <div><dt>Základní → aktuální priorita</dt><dd data-field="ev_priority"></dd></div>
          <div><dt>Dnes</dt><dd data-field="ev_today"></dd></div>
          <div><dt>Poslední relace</dt><dd data-field="ev_last"></dd></div>
        </dl>
        <p class="hint" data-field="ev_reason"></p><p class="error" data-field="ev_error" hidden></p>
        <div class="device-controls">
          <h3>Ovládání nabíječky</h3>
          <div class="mode-buttons" role="group" aria-label="Režim wallboxu">
            <span class="hem-switch-row"><span>Automatika wallboxu</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Automatika wallboxu" aria-checked="false" data-mode="control_ev">${switchFace}</button></span>
          </div>
          <div class="buttons">
            <label>Ruční cílový proud (A) <input class="charge-amps" type="number" step="1" min="6" required></label>
            <button type="button" class="action" data-command="ev_current">Nastavit proud</button>
            <button type="button" class="action" data-command="ev_limit">Omezit na 6 A</button>
          </div>
          <div class="buttons">
            <button type="button" class="action primary" data-command="ev_start">Spustit nabíjení</button>
            <button type="button" class="action" data-command="ev_stop">Zastavit nabíjení</button>
          </div>
          <p class="hint" data-field="ev_manual"></p>
          <p class="message ev-message" role="status"></p>
        </div>
        </div></div>
      </section>
    </dialog>
    <dialog class="detail-dialog" data-detail="boiler" aria-labelledby="boiler-detail-title">
      <section class="card" id="boiler">
        <div class="panel-heading"><ha-icon icon="mdi:water-boiler"></ha-icon><h2 id="boiler-detail-title">Bojler</h2><button class="action dialog-close" type="button" autofocus>Zavřít</button></div>
        <dl>
          <div><dt>Režim termostatu</dt><dd data-field="boiler_mode"></dd></div>
          <div><dt>Stav ohřevu</dt><dd data-field="boiler_action"></dd></div>
          <div><dt>Preset termostatu</dt><dd data-field="boiler_preset"></dd></div>
          <div><dt>Základní → aktuální priorita</dt><dd data-field="boiler_priority"></dd></div>
          <div><dt>Poslední ohřev</dt><dd data-field="boiler_last"></dd></div>
        </dl>
        <p class="hint" data-field="boiler_reason"></p><p class="error" data-field="boiler_error" hidden></p>
        <div class="device-controls">
          <h3>Ovládání bojleru</h3>
          <div class="mode-buttons" role="group" aria-label="Režim bojleru">
            <span class="hem-switch-row"><span>Automatika bojleru</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Automatika bojleru" aria-checked="false" data-mode="control_boiler">${switchFace}</button></span>
          </div>
          <div class="buttons" role="group" aria-label="Režim termostatu">
            <button type="button" class="action" data-command="boiler_on">Topení</button>
            <button type="button" class="action" data-command="boiler_off">Vypnuto</button>
          </div>
          <div class="buttons boiler-presets" role="group" aria-label="Presety termostatu"></div>
          <p class="hint" data-field="boiler_manual"></p>
          <p class="message boiler-message" role="status"></p>
        </div>
      </section>
    </dialog>
  </main>
  <main class="settings-page" hidden>
    <section class="card mode-setting" aria-label="Zásahy integrace">
      <div class="outlet-heading">
        <div>
          <h2>Zásahy integrace</h2>
          <p class="hint">Zapnuté řízení povolí povely podle nastavení spotřebičů.</p>
        </div>
        <div class="mode-buttons" role="group" aria-label="Zásahy integrace">
          <span class="hem-switch-row"><span>Aktivní řízení HEM</span>
            <button type="button" class="hem-switch" role="switch" aria-label="Aktivní řízení HEM" aria-checked="false" data-mode="interventions_active">${switchFace}</button></span>
        </div>
      </div>
      <p class="message global-mode-message" role="status"></p>
    </section>
    <nav class="section-links settings-links" aria-label="Podstránky nastavení">
      <a class="settings" href="/smart-energy/nastaveni/priority" data-settings-link="priority">Priority a reakce</a>
      <a class="settings" href="/smart-energy/nastaveni/limity" data-settings-link="limity">Solár a ATS</a>
      <a class="settings" href="/smart-energy/nastaveni/spotrebice" data-settings-link="spotrebice">Spotřebiče</a>
      <a class="settings" href="/smart-energy/nastaveni/notifikace" data-settings-link="notifikace">Notifikace</a>
      <a class="settings" href="/smart-energy/nastaveni/entity" data-settings-link="entity">Entity</a>
    </nav>
    <div class="detail">
      <section class="card full" data-settings-view="spotrebice">
        <div class="outlet-heading">
          <div class="panel-heading"><ha-icon icon="mdi:power-socket-eu"></ha-icon><h2>Zásuvky a spínače</h2></div>
          <button type="button" class="action primary add-outlet">Přidat zásuvku</button>
        </div>
        <p class="hint">Každý spotřebič má vlastní prioritu v pořadí s nabíječkou EV a bojlerem.</p>
        <div class="table-wrap settings-outlets" hidden>
          <table><thead><tr><th>Spotřebič</th><th>Základ → aktuální</th><th>Orientační příkon</th><th>Aktuální příkon</th><th>Stav</th><th>Cíl</th><th>Režim a úpravy</th></tr></thead><tbody></tbody></table>
        </div>
        <div class="outlet-form-home">
        <form class="outlet-form" hidden>
          <h3 class="form-title"></h3>
          <div class="picker">
            <label>Vyhledat zařízení <input type="search" name="search" placeholder="Název nebo ID entity"></label>
            <label>Zásuvka nebo spínač <select name="entity" required></select></label>
          </div>
          <div class="form-grid">
            <label><span class="range-label">Priorita <output class="outlet-priority"></output></span>
              <input type="range" name="priority" min="-3" max="3" step="1"></label>
            <label>Orientační příkon (W) <input type="number" name="watts" min="1" max="20000" required></label>
            <label class="outlet-automation-field">Min. zapnutí (s) <input type="number" name="min_on_s" min="0" max="86400" required></label>
            <label class="outlet-automation-field">Min. vypnutí (s) <input type="number" name="min_off_s" min="0" max="86400" required></label>
            <label>Rozsvícení od (W) <input type="number" name="indicator_w" min="0" max="50000" step="1" required></label>
            <label>Dosvit po vypnutí (s) <input type="number" name="indicator_hold_s" min="0" max="3600" required></label>
          </div>
          <div class="picker meter-picker">
            <label>Vyhledat senzor příkonu <input type="search" name="meter_search" placeholder="Název nebo ID senzoru"></label>
            <label>Senzor aktuálního příkonu (volitelný) <select name="power_sensor"></select></label>
          </div>
          <p class="hint meter-suggestion" role="status"></p>
          <p class="hint">Orientační příkon slouží pro start. Na 0 W se při chybějícím měření použije stav spínače. Priorita +3 vyřadí zásuvku z ovládání HEM.</p>
          <div class="form-grid outlet-automation-field">
            <div class="outlet-enable"></div>
            <div class="outlet-restart"></div>
          </div>
          <div class="form-footer">
            <button type="submit" class="action primary">Uložit zásuvku</button>
            <button type="button" class="action cancel-outlet">Zrušit</button>
            <button type="button" class="action remove remove-outlet" hidden>Odebrat z řízení</button>
          </div>
          <p class="message outlet-form-message" role="status"></p>
        </form>
        </div>
        <p class="message outlet-message" role="status"></p>
      </section>
      <section class="card full tuning" data-settings-view="priority limity spotrebice notifikace">
        <h2 class="settings-title">Priority a reakce</h2>
        <div data-settings-view="priority">
          <p class="hint"><strong>Vyšší číslo má přednost.</strong> Při shodě má přednost běžící zátěž, potom vyšší základní priorita a delší čekání.</p>
          <details class="priority-overview">
            <summary>Co má přednost před body</summary>
            <ul>
              <li><strong>Přetížení EPS nebo porucha měniče.</strong> HEM může omezit řízené zátěže. Obnova čeká, až odběr stabilně klesne pod limit s rezervou.</li>
              <li><strong>Chybějící údaje.</strong> Neznámý alarm nebo chybějící měření EPS pozdrží start. Wallbox čeká také na potvrzený a ustálený zdroj.</li>
              <li><strong>Málo solární energie.</strong> Při běžném nedostatku se výkon uvolňuje od nižší aktuální priority mezi zařízeními se zápornou základní prioritou.</li>
            </ul>
          </details>
          <details class="priority-overview">
            <summary>Pořadí spotřebičů a důvody</summary>
            <div class="table-wrap priority-list">
              <table><thead><tr><th>Spotřebič</th><th>Základ</th><th>Aktuální</th><th>Platná pravidla a stav</th></tr></thead>
                <tbody class="priority-rows"></tbody></table>
            </div>
          </details>
        </div>
        <form class="tuning-form" hidden>
          <div class="tuning-fields"></div>
          <p class="hint" data-settings-view="limity">Původní automatizace mohou ovládat stejné entity. Ruční povely jsou dostupné při vypnutém automatickém řízení daného zařízení v tomto regulátoru.</p>
          <p class="hint" data-settings-view="limity">Kódy a celé texty alarmů odděluj středníkem. Senzory alarmu a snímač polohy ATS přiřadíš v části Entity.</p>
          <p class="hint" data-settings-view="spotrebice">Ikona bojleru s kladným prahem vyžaduje senzor příkonu v části Entity.</p>
          <p class="hint" data-settings-view="spotrebice">Rezervu FVE pro celý dům nastav v části Solár a ATS. Pro omezení wallboxu podle teploty přiřaď senzor měniče v Entitách.</p>
          <p class="hint" data-settings-view="notifikace">Vyber telefon s aplikací Home Assistant. Tlačítka platí 10 minut a pouze pro stejné připojení auta.</p>
          <div class="form-footer"><button class="action primary" type="submit">Uložit nastavení</button></div>
        </form>
        <p class="message tuning-message" role="status"></p>
      </section>
      <section class="card full" data-settings-view="entity">
        <div class="panel-heading"><ha-icon icon="mdi:lan-connect"></ha-icon><h2>Základní entity</h2></div>
        <div class="table-wrap">
          <table><thead><tr><th>Role v regulátoru</th><th>Entita Home Assistantu</th><th>Aktuální stav</th><th>Úpravy</th></tr></thead><tbody class="entity-rows"></tbody></table>
        </div>
        <div class="outlet-heading form-footer">
          <h3>Sledované entity</h3>
          <button type="button" class="action primary add-entity" disabled>Přidat sledovanou entitu</button>
        </div>
        <p class="hint">Hodnoty těchto entit slouží jen ke sledování.</p>
        <div class="table-wrap watched-table" hidden>
          <table><thead><tr><th>Entita Home Assistantu</th><th>Aktuální stav</th><th>Úpravy</th></tr></thead><tbody class="watched-rows"></tbody></table>
        </div>
        <form class="entity-form" hidden>
          <h3 class="entity-form-title"></h3>
          <div class="picker">
            <label>Vyhledat entitu <input type="search" name="search" placeholder="Název nebo ID entity"></label>
            <label>Entita Home Assistantu <select name="entity" required></select></label>
          </div>
          <div class="form-footer">
            <button class="action primary" type="submit">Uložit entitu</button>
            <button class="action cancel-entity" type="button">Zrušit</button>
            <button class="action remove remove-entity" type="button" hidden>Odebrat ze sledování</button>
          </div>
        </form>
        <p class="message entity-message" role="status"></p>
      </section>
    </div>
  </main>
  <main class="log-page" hidden>
    <section class="card">
      <div class="panel-heading"><ha-icon icon="mdi:clipboard-text-clock-outline"></ha-icon><h2>Protokol činnosti</h2></div>
      <p class="hint">Posledních 300 záznamů od aktualizace. U povelů je uveden výsledek volání služby Home Assistantu.</p>
      <p class="message log-message" role="status"></p>
      <div class="table-wrap log-table" hidden>
        <table><thead><tr><th>Čas</th><th>Zdroj</th><th>Akce</th><th>Entita</th><th>Výsledek a údaje</th></tr></thead><tbody class="log-rows"></tbody></table>
      </div>
    </section>
  </main>`;

const evModes = { manual: "Ruční", waiting: "Čeká", solar: "FVE", night: "Nízký tarif", departure: "Příprava vozidla" };
const boilerModes = { off: "Vypnutý", heat: "Topení", auto: "Automaticky" };
const unavailable = ["unknown", "unavailable"];
const outletNumbers = ["priority", "watts", "min_on_s", "min_off_s"];
const settingsTitles = { priority: "Priority a reakce", limity: "Solár, ATS a EPS", spotrebice: "Spotřebiče",
  entity: "Entity", notifikace: "Mobilní notifikace" };
const settingGroups = [
  ["Solár a ATS", {
    control_source: "Automaticky přepínat ATS",
    ats_on_is_solar: "IN Grid relé zapnuté = FVE",
    ats_feedback_on_is_solar: "Snímač polohy ATS zapnutý = FVE",
    ats_switching_verified: "Hardwarové blokování ATS ověřeno",
    fixed_source_solar: "Pevný zdroj bez ATS je FVE/EPS",
    has_battery: "V systému je domácí baterie",
    pv_reserve_w: "Rezerva výkonu FVE (W)",
    grid_limit_a: "Proudový limit síťové větve (A, 0 zakáže start)",
  }, "limity"],
  ["EPS a alarm měniče", {
    inverter_limit_w: "Limit EPS (W)",
    pv_capacity_w: "Rozsah budíku FVE (W, 0 = bez stupnice)",
    eps_reserve_w: "Rezerva před limitem EPS (W)",
    eps_recovery_s: "Doba stabilního návratu EPS (s)",
    power_max_age_s: "Maximální stáří měření (s)",
    alarm_code_normal: "Běžné kódy",
    alarm_code_warning: "Kódy výstrahy",
    alarm_code_fault: "Kódy poruchy",
    alarm_text_normal: "Běžné texty",
    alarm_text_warning: "Texty výstrahy",
    alarm_text_fault: "Texty poruchy",
  }, "limity"],
  ["Wallbox", {
    control_ev: "Automatické řízení relace a proudu",
    control_vehicle: "Použít pravidla režimu vozidla",
    ev_priority: "Základní priorita",
    phases: "Počet fází nabíječky",
    ev_auto_preheat: "Automatický předehřev při spuštění klimatizace",
    ev_auto_preheat_minutes: "Doba automatického předehřevu (min)",
    vehicle_target_soc: "Cílový stav nabití vozidla (%)",
    vehicle_battery_capacity_kwh: "Využitelná kapacita baterie auta (kWh, 0 = bez odhadu)",
    ev_indicator_w: "Rozsvícení od (W)",
    ev_indicator_hold_s: "Dosvit (s)",
  }, "spotrebice"],
  ["Wallbox · proud a náběh", {
    solar_max_a: "Solár · max. proud (A)", ev_solar_step_s: "Solár · prodleva pro +1 A (s)",
    night_a: "NT · max. proud (A)", ev_night_step_s: "NT · prodleva pro +1 A (s)",
    ev_preheat_max_a: "Předehřev · max. proud (A)", ev_preheat_step_s: "Předehřev · prodleva pro +1 A (s)",
    ev_manual_max_a: "Manuál · max. proud (A)", ev_manual_step_s: "Manuál · prodleva pro +1 A (s)",
    ev_solar_start_reserve_w: "Solár · rezerva navíc pro start (W)",
  }, "spotrebice"],
  ["Wallbox · teplota měniče", {
    ev_thermal_enabled: "Zapnout omezení podle teploty měniče",
    ev_thermal_limit_c: "Začít omezovat od (°C)", ev_thermal_max_a: "Proud při omezení (A)",
    ev_thermal_stop_c: "Zastavit od (°C)", ev_thermal_resume_c: "Obnovit nejvýše při (°C)",
    ev_thermal_resume_s: "Doba stabilního vychladnutí (s)",
  }, "spotrebice"],
  ["Wallbox", {
    ev_notify_service: "Telefon",
    ev_notify_connected: "Připojení auta", ev_notify_session: "Začátek a konec nabíjení",
    ev_notify_preheat: "Začátek a konec předehřevu", ev_notify_protection: "Porucha nebo omezení měniče",
    ev_notify_actions: "Tlačítka pro volbu režimu při připojení",
  }, "notifikace"],
  ["Bojler", {
    control_boiler: "Automatické řízení bojleru",
    boiler_priority: "Základní priorita",
    boiler_w: "Orientační příkon bojleru (W)",
    boiler_limit_w: "Ochranný strop EPS pro bojler (W)",
    boiler_resume_w: "Obnovení bojleru pod odběrem (W)",
    boiler_resume_s: "Doba stabilní obnovy bojleru (s)",
    boiler_indicator_w: "Rozsvícení od (W)",
    boiler_indicator_hold_s: "Dosvit (s)",
  }, "spotrebice"],
  ["Automatika zásuvek", { control_outlets: "Řídit solární zásuvky" }, "spotrebice"],
  ["Stabilní přebytek FVE · solární zátěže", {
    priority_solar_enabled: "Započítat pravidlo",
    priority_solar_ev: "Wallbox", priority_solar_boiler: "Bojler", priority_solar_outlets: "Zásuvky a spínače",
    priority_solar_points: "Změna priority",
  }, "priority"],
  ["Malá rezerva EPS · zátěže na EPS", {
    priority_eps_enabled: "Započítat pravidlo",
    priority_eps_ev: "Wallbox", priority_eps_boiler: "Bojler", priority_eps_outlets: "Zásuvky a spínače",
    priority_eps_points: "Změna priority",
    priority_eps_band_w: "Předstih před limitem EPS s rezervou (W)",
  }, "priority"],
  ["Nízký tarif · wallbox na síti", {
    priority_tariff_enabled: "Započítat pravidlo", priority_tariff_points: "Změna priority",
  }, "priority"],
  ["Aktivní ohřev · bojler", {
    priority_heat_enabled: "Započítat pravidlo", priority_heat_points: "Změna priority",
  }, "priority"],
  ["Příprava před odjezdem · wallbox", {
    priority_departure_enabled: "Započítat pravidlo", priority_departure_points: "Změna priority",
  }, "priority"],
];
const priorityConditions = {
  solar: { describe: (value) => "Když dostupný výkon stačí spotřebiči alespoň " + value.priority_solar_delay_s + " s. U wallboxu musí být povolené nabíjení z FVE a potvrzený zdroj EPS." },
  eps: { describe: (value) => "Když odběr EPS dosáhne " + quantity(value.inverter_limit_w - value.eps_reserve_w - value.priority_eps_band_w, "W") + ". U wallboxu platí při napájení z měniče." },
  tariff: { describe: () => "Když je povolené nabíjení v nízkém tarifu, tarif je potvrzený a wallbox je na síti.", scope: "Wallbox" },
  heat: { describe: () => "Když termostat hlásí aktivní ohřev.", scope: "Bojler" },
  departure: { describe: () => "Když je nastavená příprava vozidla před odjezdem.", scope: "Wallbox" },
};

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
  solar_enabled: "Nabíjení z FVE",
  night_enabled: "Nabíjení v nízkém tarifu",
  source: "ATS přepínač",
  session: "Spínač nabíjecí relace",
  current: "Nastavený proud nabíječky",
  boiler: "Termostat bojleru",
  boiler_power: "Senzor příkonu bojleru",
  battery_power: "Výkon domácí baterie (+ nabíjení)",
  grid_current: "Proud sítě na zatížené fázi",
  ev_soc: "Nabití vozidla",
  inverter_alarm: "Binární alarm měniče",
  inverter_alarm_code: "Číselný kód alarmu měniče",
  inverter_alarm_text: "Text alarmu měniče",
  ats_feedback: "Snímač skutečné polohy ATS",
  vehicle_climate: "Klimatizace auta aktivní",
  pv_energy_today: "Dnešní výroba FVE",
  ev_energy_today: "Dnešní energie wallboxu",
  boiler_energy_today: "Dnešní energie bojleru",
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
  outlet_edit: "Úprava zásuvky", outlet_remove: "Odebrání zásuvky",
  mode_change: "Změna režimu", departure_start: "Povolena příprava před jízdou",
  departure_cancel: "Zrušeno povolení odběru", departure_finished: "Příprava před jízdou ukončena",
  departure_skipped: "Příprava přeskočena kvůli stavu wallboxu", outlet_restart_blocked: "Automatický návrat zásuvky blokován",
};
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
};
const dateFormat = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "short", timeStyle: "medium" });

function entityMatches(id, name, query) {
  const normalize = (value) => value.toLocaleLowerCase("cs").normalize("NFD").replace(/\p{M}/gu, "");
  const searchable = normalize(id + " " + name);
  const prefixes = [normalize(id), normalize(name), ...searchable.split(/[\s._-]+/)];
  return normalize(query.trim()).split(/\s+/).every((part) => prefixes.some((prefix) => prefix.startsWith(part)));
}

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

function priorityLabel(value) {
  if (value == null || value === "") return "—";
  return value > 0 ? "+" + value : value < 0 ? "−" + Math.abs(value) : "0";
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

function prioritySummary(details, fallback) {
  return details ? priorityLabel(details.base) + " → " + priorityLabel(details.score) : priorityLabel(fallback);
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
    container.classList.add("hem-switch-row");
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
  container.append(title, input, row);
  return { input, select, buttons };
}

class SmartEnergyPanel extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = layout;
    this.fields = Object.fromEntries(
      Array.from(root.querySelectorAll("[data-field]"), (el) => [el.dataset.field, el])
    );
    this.cockpit = root.querySelector("smart-energy-cockpit");
    for (const card of this.cockpit.shadowRoot.querySelectorAll("smart-energy-solar, smart-energy-vehicle, smart-energy-boiler")) {
      card.setAttribute("panel-controls", "");
    }
    const detailDialogs = new Map([...root.querySelectorAll(".detail-dialog")].map((dialog) => [dialog.dataset.detail, dialog]));
    for (const dialog of detailDialogs.values()) {
      dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
    }
    this.cockpit.addEventListener("hem-open-detail", (event) => {
      const dialog = detailDialogs.get(event.detail);
      if (dialog && !dialog.open) dialog.showModal();
    });
    this.cockpit.addEventListener("hem-charge-profile", (event) => {
      this.sendDeviceCommand("charge_profile_" + event.detail);
    });
    this.appliances = root.querySelector("smart-energy-appliances");
    this.appliances.changeOutletMode = (entity, mode) => this.setOutletMode(entity, mode, true);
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
    this.outletTables = [root.querySelector(".settings-outlets")];
    this.sorts = this.outletTables.map(() => ({ key: "priority", direction: -1 }));
    const keys = ["name", "priority", "watts", "measured_w", "on", "target", "mode"];
    this.outletTables.forEach((table, index) => {
      table.querySelectorAll("th").forEach((heading, column) => {
        const key = keys[column];
        const button = document.createElement("button");
        button.className = "sort-header";
        button.type = "button";
        button.textContent = heading.textContent;
        heading.replaceChildren(button);
        button.addEventListener("click", () => {
          const previous = this.sorts[index];
          this.sorts[index] = { key, direction: previous.key === key ? -previous.direction : key === "priority" ? -1 : 1 };
          this.queueUpdate();
        });
      });
    });
    this.pages = [root.querySelector(".overview-page"), root.querySelector(".settings-page"), root.querySelector(".log-page")];
    this.pageLinks = [...root.querySelectorAll(".page-nav a")];
    this.entityRows = root.querySelector(".entity-rows");
    this.watchedRows = root.querySelector(".watched-rows");
    this.watchedTable = root.querySelector(".watched-table");
    this.entityForm = root.querySelector(".entity-form");
    this.entityMessage = root.querySelector(".entity-message");
    this.addEntity = root.querySelector(".add-entity");
    this.removeEntity = root.querySelector(".remove-entity");
    this.logRows = root.querySelector(".log-rows");
    this.logTable = root.querySelector(".log-table");
    this.logMessage = root.querySelector(".log-message");
    this.addEntity.addEventListener("click", () => this.openEntity(null, null));
    this.entityForm.elements.search.addEventListener("input", () => this.fillEntityPicker());
    this.entityForm.addEventListener("submit", (event) => {
      event.preventDefault();
      this.saveEntity(false);
    });
    this.removeEntity.addEventListener("click", () => this.saveEntity(true));
    root.querySelector(".cancel-entity").addEventListener("click", () => this.closeEntityForm());
    this.form = root.querySelector(".outlet-form");
    this.formTitle = root.querySelector(".form-title");
    this.formHome = root.querySelector(".outlet-form-home");
    this.formMessage = root.querySelector(".outlet-form-message");
    this.inlineOutletRow = document.createElement("tr");
    this.inlineOutletRow.className = "outlet-edit-row";
    this.inlineOutletCell = this.inlineOutletRow.insertCell();
    this.inlineOutletCell.colSpan = this.outletTables[0].querySelectorAll("th").length;
    this.outletSignatures = [];
    this.addOutlet = root.querySelector(".add-outlet");
    this.removeOutlet = root.querySelector(".remove-outlet");
    this.message = root.querySelector(".outlet-message");
    this.picker = this.form.querySelector(".picker");
    this.controls = this.form.elements;
    this.outletPriority = root.querySelector(".outlet-priority");
    this.outletToggle = toggleButtons(root.querySelector(".outlet-enable"), "Řízení zásuvky",
      Object.assign(document.createElement("input"), { name: "outlet_mode" }),
      ["Ručně", "Auto z FVE", "Jen ochrana EPS"], ["manual", "solar", "protection"], () => this.updateOutletPriority());
    this.restartToggle = toggleButtons(root.querySelector(".outlet-restart"), "Automatická obnova po odstavení",
      Object.assign(document.createElement("input"), { name: "restart_after_overload" }));
    this.suggestion = root.querySelector(".meter-suggestion");
    this.priorityRows = root.querySelector(".priority-rows");
    this.tuningForm = root.querySelector(".tuning-form");
    this.tuningFields = root.querySelector(".tuning-fields");
    this.tuningMessage = root.querySelector(".tuning-message");
    this.evMessage = root.querySelector(".ev-message");
    this.boilerMessage = root.querySelector(".boiler-message");
    this.ampInput = root.querySelector(".charge-amps");
    this.boilerPresets = root.querySelector(".boiler-presets");
    this.atsMessage = root.querySelector(".ats-message");
    this.deviceButtons = [...root.querySelectorAll("[data-command]")];
    this.deviceButtons.forEach((button) => {
      button.addEventListener("click", () => this.sendDeviceCommand(button.dataset.command));
    });
    this.tuningForm.addEventListener("submit", (event) => {
      event.preventDefault();
      this.saveControls();
    });
    this.controls.priority.addEventListener("input", () => {
      this.updateOutletPriority();
    });
    this.addOutlet.addEventListener("click", () => this.openOutlet());
    this.controls.search.addEventListener("input", () => this.fillPicker());
    this.controls.entity.addEventListener("change", () => this.suggestOutletMeter());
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
    if (first) this.showPage();
    this.queueUpdate();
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
    this.pageLinks.forEach((element, index) => {
      if (page === index) element.setAttribute("aria-current", "page");
      else element.removeAttribute("aria-current");
    });
    if (page === 1) {
      this.settingsView = sub === "kokpit" ? "spotrebice" : Object.hasOwn(settingsTitles, sub) ? sub : "priority";
      this.showSettingsView();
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

  showSettingsView() {
    const view = this.settingsView ?? "priority";
    this.shadowRoot.querySelector(".settings-title").textContent = settingsTitles[view];
    this.shadowRoot.querySelectorAll("[data-settings-view]").forEach((section) => {
      section.hidden = !section.dataset.settingsView.split(" ").includes(view);
      if (section.classList.contains("settings-group") || section.classList.contains("rule-editor")) {
        section.querySelectorAll("input, select, button").forEach((input) => { input.disabled = section.hidden; });
      }
    });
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

  async openOutlet(entity) {
    if (this.settingsBusy) return;
    this.settingsBusy = true;
    this.addOutlet.disabled = true;
    this.setMessage("Načítám nastavení zásuvek…");
    try {
      this.settings = await this.callSettings("smart_energy/outlets");
      const selected = this.settings.outlets.find((item) => item.entity === entity) ?? null;
      if (entity && !selected) throw new Error("Zásuvka už není v seznamu.");
      this.selectedOutlet = selected;
      const fields = this.selectedOutlet ?? this.settings.defaults;
      this.controls.meter_search.value = "";
      this.fillMeterPicker(fields.power_sensor);
      for (const key of outletNumbers) this.controls[key].value = fields[key];
      this.controls.indicator_w.value = fields.indicator_w ?? 0;
      this.controls.indicator_hold_s.value = fields.indicator_hold_s ?? this.settings.defaults.indicator_hold_s;
      this.outletToggle.select(fields.enabled ? fields.protection_only ? "protection" : "solar" : "manual");
      this.restartToggle.select(Boolean(fields.restart_after_overload));
      this.updateOutletPriority();
      this.lastSuggestion = null;
      this.suggestion.textContent = "";
      this.controls.search.value = "";
      this.controls.entity.replaceChildren();
      this.controls.entity.disabled = Boolean(this.selectedOutlet);
      this.picker.hidden = Boolean(this.selectedOutlet);
      this.removeOutlet.hidden = !this.selectedOutlet;
      this.formTitle.textContent = this.selectedOutlet ? this.outletLabel(entity) : "Přidat zásuvku";
      if (!this.selectedOutlet) this.fillPicker();
      const row = entity ? this.outletTables[0].querySelector(`tr[data-outlet="${CSS.escape(entity)}"]`) : null;
      if (row) {
        this.inlineOutletCell.append(this.form);
        row.after(this.inlineOutletRow);
      } else {
        this.formHome.append(this.form);
        this.inlineOutletRow.remove();
      }
      this.form.hidden = false;
      this.report(this.message, "");
      this.setMessage("");
      (this.selectedOutlet ? this.controls.priority : this.controls.search).focus({ preventScroll: true });
      this.form.scrollIntoView({ block: "nearest" });
    } catch (err) {
      this.setMessage(err.message || "Nastavení se nepodařilo načíst.", true);
    } finally {
      this.settingsBusy = false;
      this.addOutlet.disabled = false;
    }
  }

  closeOutlet() {
    const entity = this.selectedOutlet?.entity;
    this.form.hidden = true;
    this.report(this.formMessage, "");
    this.report(this.message, "");
    this.formHome.append(this.form);
    this.inlineOutletRow.remove();
    this.selectedOutlet = null;
    const edit = entity && this.outletTables[0].querySelector(`[data-outlet-edit="${CSS.escape(entity)}"]`);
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
    const previouslyOpen = new Set([...this.tuningFields.querySelectorAll("details[open]")].map((item) => item.dataset.title));
    const rules = document.createElement("div");
    rules.className = "rule-editor";
    rules.dataset.settingsView = "priority";
    rules.innerHTML = '<div class="priority-strategy"><h3>Způsob přidělování přebytků</h3><div class="priority-strategy-toggle"></div><p class="hint strategy-description"></p><div class="form-grid"><label>Doba stabilního přebytku pro start zásuvky (s)<input name="priority_solar_delay_s" type="number" step="1" required></label></div></div><div class="priority-rule-list rule-editor"><h3>Pravidla pro změnu priority</h3></div>';
    const ruleList = rules.querySelector(".priority-rule-list");
    const delayInput = rules.querySelector('[name="priority_solar_delay_s"]');
    [delayInput.min, delayInput.max] = ranges.priority_solar_delay_s;
    delayInput.value = values.priority_solar_delay_s;
    const strategyInput = Object.assign(document.createElement("input"), { name: "priority_fixed_order" });
    const describeStrategy = () => {
      const fixed = strategyInput.value === "true";
      ruleList.hidden = fixed;
      rules.querySelector(".strategy-description").textContent = fixed
        ? "Přebytky dostane přednostně spotřebič s vyšší základní prioritou, pokud je dost výkonu na jeho spuštění."
        : "Platná pravidla přičítají nebo odečítají body. Aktuální priorita zůstává mezi −3 a +3.";
    };
    toggleButtons(rules.querySelector(".priority-strategy-toggle"), "Pevné pořadí", strategyInput,
      null, null, describeStrategy).select(values.priority_fixed_order ?? false);
    describeStrategy();
    const sections = settingGroups.flatMap(([title, entries, view]) => {
      const group = document.createElement(view === "spotrebice" ? "details" : "div");
      group.className = "settings-group rule-group";
      group.dataset.settingsView = view;
      group.dataset.title = title;
      if (group.tagName === "DETAILS") group.open = previouslyOpen.has(title);
      const heading = document.createElement(group.tagName === "DETAILS" ? "summary" : "h3");
      heading.textContent = title;
      const fields = document.createElement("div");
      fields.className = "form-grid";
      const switches = document.createElement("div");
      switches.className = "setting-switches";
      fields.append(switches);
      for (const [key, title] of Object.entries(entries)) {
        const value = values[key];
        if (typeof value === "boolean") {
          const container = document.createElement("div");
          const input = Object.assign(document.createElement("input"), { name: key });
          const caption = view === "priority" && key.endsWith("_enabled") ? "Použít pravidlo" : title;
          toggleButtons(container, caption, input, null, null, () => fields.dispatchEvent(new Event("input"))).select(value);
          switches.append(container);
          continue;
        }
        const label = document.createElement("label");
        const input = document.createElement(["phases", "ev_notify_service"].includes(key) ? "select" : "input");
        input.name = key;
        if (key === "phases") {
          for (const count of [1, 3]) input.append(new Option(count, count));
        } else if (key === "ev_notify_service") {
          const targets = Object.keys(this.currentHass?.services?.notify ?? {})
            .filter((name) => name.startsWith("mobile_app_")).map((name) => "notify." + name);
          if (value && !targets.includes(value)) targets.push(value);
          input.append(new Option("Bez telefonu", ""));
          for (const target of targets.sort()) {
            input.append(new Option(target.replace(/^notify\.mobile_app_/, "").replaceAll("_", " "), target));
          }
        } else if (typeof value === "number") {
          input.type = key.endsWith("_priority") || key.endsWith("_points") ? "range" : "number";
          [input.min, input.max] = ranges[key];
          input.step = "1";
          input.required = true;
        } else {
          input.type = "text";
          input.maxLength = 512;
        }
        input.value = value;
        const caption = document.createElement("span");
        caption.textContent = title;
        if (input.type === "range") {
          const output = document.createElement("output");
          output.value = priorityLabel(value);
          caption.className = "range-label";
          caption.append(output);
          input.addEventListener("input", () => { output.value = priorityLabel(input.valueAsNumber); });
        }
        label.append(caption, input);
        fields.append(label);
      }
      if (view === "priority") {
        const prefix = Object.keys(entries)[0].replace(/_enabled$/, "");
        const info = priorityConditions[prefix.slice("priority_".length)];
        const rule = document.createElement("details");
        rule.className = "rule-card";
        rule.dataset.title = title;
        rule.open = previouslyOpen.has(title);
        const summary = document.createElement("summary");
        summary.innerHTML = '<span class="rule-title"><strong></strong><span class="rule-points"></span><ha-icon class="rule-chevron" icon="mdi:chevron-down" aria-hidden="true"></ha-icon></span><span class="rule-condition"></span><span class="rule-scope"></span>';
        summary.querySelector("strong").textContent = title.split(" · ")[0];
        const renderSummary = () => {
          const draft = { ...values, priority_solar_delay_s: delayInput.valueAsNumber };
          for (const input of fields.querySelectorAll("input")) {
            draft[input.name] = input.type === "hidden" ? input.value === "true" : input.valueAsNumber;
          }
          const points = draft[prefix + "_points"];
          const scope = info.scope ?? Object.entries(entries).filter(([key]) =>
            !key.endsWith("_enabled") && draft[key] === true).map(([, label]) => label).join(", ");
          summary.querySelector(".rule-points").textContent = draft[prefix + "_enabled"]
            ? priorityLabel(points) + " b." : "Vypnuto";
          summary.querySelector(".rule-condition").textContent = info.describe(draft);
          summary.querySelector(".rule-scope").textContent = scope || "Žádné vybrané zařízení";
        };
        fields.addEventListener("input", renderSummary);
        if (prefix === "priority_solar") delayInput.addEventListener("input", renderSummary);
        renderSummary();
        rule.append(summary, fields);
        ruleList.append(rule);
        return [];
      }
      group.append(heading, fields);
      return [group];
    });
    this.tuningFields.replaceChildren(...sections, rules);
    this.tuningForm.hidden = false;
    this.showSettingsView();
  }

  async saveControls() {
    if (this.savingControls) return;
    const elements = this.tuningForm.elements;
    const settings = Object.fromEntries(Object.entries(this.controlSnapshot).map(([key, value]) => [
      key, !elements[key] || elements[key].disabled ? value :
        typeof value === "boolean" ? elements[key].value === "true" :
        typeof value === "number" ? Number(elements[key].value) : elements[key].value.trim(),
    ]));
    this.savingControls = true;
    const button = this.tuningForm.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      this.drawControls(await this.callSettings("smart_energy/controls/save", {
        expected: this.controlSnapshot, settings,
      }));
      this.report(this.tuningMessage, "Nastavení regulátoru bylo uloženo.");
    } catch (err) {
      this.report(this.tuningMessage, err.message || "Nastavení se nepodařilo uložit.", true);
      if (err.code === "conflict") this.controlSnapshot = null;
    } finally {
      this.savingControls = false;
      button.disabled = false;
    }
  }

  async sendDeviceCommand(command, value) {
    if (this.commandPending) return;
    const profile = command.startsWith("charge_profile_");
    const message = command.startsWith("ats_") ? this.atsMessage :
      command.startsWith("boiler_") ? this.boilerMessage : this.evMessage;
    const entities = this.entities;
    if (command === "ats_select") {
      const ats = this.deviceButtons.find((button) => button.dataset.command === "ats_select");
      if (ats.disabled) return;
      value = ats.getAttribute("aria-checked") === "true";
    } else if (command === "ev_current") {
      if (!this.ampInput.reportValidity()) return;
      value = this.ampInput.valueAsNumber;
    } else if (command === "ev_limit") {
      command = "ev_current";
      value = 6;
    }
    this.commandPending = true;
    this.queueUpdate();
    if (profile) this.chargeProfileMessage = "Přepínám režim…";
    else this.report(message, "Odesílám povel…");
    try {
      const data = value === undefined ? { command, mapping: entities } : { command, value, mapping: entities };
      await this.callSettings("smart_energy/device/command", data);
      if (profile) this.chargeProfileMessage = "";
      else this.report(message, command === "ev_current" ? "Cílový proud nastaven." : "Povel byl odeslán.");
    } catch (err) {
      const reason = err.message || "Povel se nepodařilo odeslat.";
      if (profile) this.chargeProfileMessage = reason;
      else this.report(message, reason, true);
    } finally {
      this.commandPending = false;
      this.queueUpdate();
    }
  }

  async setMode(button) {
    if (this.modeBusy || button.disabled) return;
    const message = button.dataset.mode === "interventions_active" ? this.globalModeMessage : this.modeMessage;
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
    const charger = states[entities.current];
    const thermostat = states[entities.boiler];
    if (charger?.attributes) {
      const { min, max } = charger.attributes;
      this.ampInput.min = Math.max(6, min ?? 6);
      this.ampInput.max = Math.min(max ?? Infinity, ev.manual_max_a ?? max ?? 16);
      this.ampInput.step = 1;
      const desired = ev.manual_target_a ?? charger.state;
      if (this.shadowRoot.activeElement !== this.ampInput && this.ampInput.dataset.observed !== String(desired)) {
        this.ampInput.dataset.observed = String(desired);
        this.ampInput.value = unavailable.includes(desired) ? "" : desired;
      }
    }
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
      || !thermostatAvailable || ev.modes?.control_boiler === true || boiler.control_enabled === true;
    for (const button of this.boilerPresets.children) {
      const selected = button.value === thermostat?.attributes?.preset_mode;
      button.setAttribute("aria-pressed", String(selected));
      button.disabled = boilerDisabled || selected;
    }
    const preparing = ev.departure_until != null;
    for (const button of this.deviceButtons) {
      const command = button.dataset.command;
      const evCommand = command.startsWith("ev_");
      const disabled = !active || !this.entitySettings || this.commandPending || (preparing && evCommand);
      if (command.startsWith("ats_")) {
        const confirmed = ev.ats_confirmed && ["FVE", "síť"].includes(ev.actual_source);
        button.disabled = disabled || preparing || !ev.ats_manual_available || ev.modes?.control_ev
          || ev.modes?.control_source || !confirmed;
        setSwitchState(button, confirmed && ev.actual_source === "síť");
      } else if (command.startsWith("ev_")) {
        button.disabled = disabled || ev.control_enabled === true;
      } else {
        const mode = command === "boiler_off" ? "off" : heatMode;
        const selected = boilerMode !== null && boilerMode === mode;
        button.setAttribute("aria-pressed", String(selected));
        button.disabled = boilerDisabled || !modes.includes(mode) || selected;
      }
    }
    this.ampInput.disabled = !active || preparing || ev.control_enabled === true;
    for (const button of this.modeButtons) {
      const current = button.dataset.mode === "interventions_active" ? ev.interventions_active : ev.modes?.[button.dataset.mode];
      button.disabled = this.modeBusy || current == null;
      setSwitchState(button, current);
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

  updateOutletPriority() {
    const priority = this.controls.priority.valueAsNumber;
    this.outletPriority.value = priorityLabel(priority) + (priority === 3 ? " · Vždy zapnuto" : "");
    this.form.querySelectorAll(".outlet-automation-field").forEach((field) => {
      field.hidden = priority === 3;
      field.querySelectorAll("button, input:not([type=hidden])").forEach((input) => {
        input.disabled = priority === 3;
      });
    });
    this.restartToggle.input.parentElement.hidden = priority === 3 || this.controls.outlet_mode.value === "protection";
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
      .map(([id]) => [id, this.outletLabel(id)])
      .sort((left, right) => left[1].localeCompare(right[1], "cs") || left[0].localeCompare(right[0]));
    if (previous && !list.some(([id]) => id === previous)) list.unshift([previous, this.outletLabel(previous)]);
    select.replaceChildren(...[["", "Pouze orientační příkon"], ...list].map(([id, name]) => entityOption(id, name)));
    select.value = previous ?? "";
  }

  fillPicker() {
    const select = this.controls.entity;
    const previous = select.value;
    const search = this.controls.search.value;
    const excluded = new Set([...this.settings.excluded, ...this.settings.outlets.map((item) => item.entity)]);
    const candidates = Object.entries(this.currentHass?.states ?? {})
      .filter(([id]) => id.startsWith("switch.") && !excluded.has(id))
      .map(([id, state]) => ({
        id,
        label: this.outletLabel(id),
        outlet: state.attributes.device_class === "outlet",
      }))
      .filter(({ id, label }) => entityMatches(id, label, search))
      .sort((left, right) => left.label.localeCompare(right.label, "cs") || left.id.localeCompare(right.id));

    const prompt = document.createElement("option");
    prompt.value = "";
    prompt.textContent = candidates.length ? "Vyber zásuvku nebo spínač" : "Žádná odpovídající zařízení";
    select.replaceChildren(prompt);
    for (const [isOutlet, label] of [[true, "Chytré zásuvky"], [false, "Další spínače"]]) {
      const group = document.createElement("optgroup");
      group.label = label;
      for (const item of candidates.filter((candidate) => candidate.outlet === isOutlet)) {
        group.append(entityOption(item.id, item.label));
      }
      if (group.childElementCount) select.append(group);
    }
    if (candidates.some((item) => item.id === previous)) select.value = previous;
  }

  async saveOutlet(remove) {
    if (this.settingsBusy) return;
    const entity = this.selectedOutlet?.entity ?? this.controls.entity.value;
    if (!entity || (remove && !this.selectedOutlet)) return;
    const settings = remove ? null : {
      ...Object.fromEntries(outletNumbers.map((key) => [
        key, this.controls[key].disabled
          ? this.selectedOutlet?.[key] ?? this.settings.defaults[key]
          : this.controls[key].valueAsNumber,
      ])),
      indicator_w: this.controls.indicator_w.valueAsNumber,
      indicator_hold_s: this.controls.indicator_hold_s.valueAsNumber,
      enabled: this.controls.outlet_mode.value !== "manual",
      protection_only: this.controls.outlet_mode.value === "protection",
      restart_after_overload: this.controls.outlet_mode.value !== "protection"
        && this.controls.restart_after_overload.value === "true",
    };
    if (settings && this.controls.power_sensor.value) settings.power_sensor = this.controls.power_sensor.value;
    this.settingsBusy = true;
    this.addOutlet.disabled = true;
    this.setMessage(remove ? "Odebírám zásuvku…" : "Ukládám nastavení…");
    try {
      this.settings = await this.callSettings("smart_energy/outlets/save", {
        entity,
        expected: this.selectedOutlet,
        settings,
      });
      this.closeOutlet();
      this.setMessage(remove ? "Zásuvka byla odebrána z regulátoru." : "Nastavení zásuvky bylo uloženo.");
    } catch (err) {
      this.setMessage(err.message || "Změnu se nepodařilo uložit.", true);
    } finally {
      this.settingsBusy = false;
      this.addOutlet.disabled = false;
    }
  }

  async setOutletMode(entity, mode, showInDetail = false) {
    if (this.settingsBusy || this.outletModeBusy) {
      if (showInDetail) throw new Error("Probíhá ukládání nastavení.");
      return;
    }
    this.outletModeBusy = true;
    try {
      const { outlets } = await this.callSettings("smart_energy/outlets");
      const current = outlets.find((item) => item.entity === entity);
      if (!current) throw new Error("Zásuvka už není v seznamu.");
      if (current.priority === 3) throw new Error("U priority +3 je řízení skryté.");
      const settings = { enabled: mode !== "Ručně", protection_only: mode === "Jen ochrana EPS",
        ...Object.fromEntries(outletNumbers.map((key) => [key, current[key]])) };
      settings.indicator_w = current.indicator_w ?? 0;
      settings.indicator_hold_s = current.indicator_hold_s ?? 30;
      settings.restart_after_overload = !settings.protection_only && Boolean(current.restart_after_overload);
      if (current.power_sensor) settings.power_sensor = current.power_sensor;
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
    this.cockpit.readings = { ev, boiler, states, powerEntities: { thermostat: entities.boiler }, chargeProfiles: {
      available: Boolean(this.entitySettings), pending: this.commandPending,
      solar: states[entities.solar_enabled]?.state, night: states[entities.night_enabled]?.state,
      message: this.chargeProfileMessage,
    } };
    this.appliances.hass = this.currentHass;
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
      actual_source: ev.actual_source ?? "—",
      grid_current: quantity(ev.grid_current_a, "A"),
      vehicle_connected: ev.vehicle_connected == null ? "Neznámý stav" : ev.vehicle_connected ? "Připojen" : "Odpojen",
      vehicle_soc: ev.vehicle_soc == null && Number.isFinite(ev.vehicle_soc_last)
        ? "Naposledy " + quantity(ev.vehicle_soc_last, "%") : quantity(ev.vehicle_soc, "%"),
      departure_status: departureStatus,
      vehicle_climate: ev.vehicle_climate == null ? "—" : ev.vehicle_climate ? "Aktivní" : "Vypnutá",
      inverter_alarm: [
        { normal: "V normě", unknown: "Neznámý stav", warning: "Výstraha", fault: "Porucha" }[ev.inverter_alarm_status],
        ev.inverter_alarm_code, ev.inverter_alarm_text,
      ].filter((value) => value != null && value !== "").join(" · ") || "—",
      ats_hint: ev.ats_manual_available ? "Ruční přepnutí je možné po ukončení relace a ustálení odběru wallboxu."
        : "Pro přepnutí přiřaď snímač polohy a ověř hardwarové blokování ATS v nastavení.",
      ev_today: energy(ev.statistics?.today_kwh, ev.statistics?.estimated) + " · " + duration(ev.statistics?.today_s),
      ev_last: energy(ev.statistics?.last?.kwh, true) + " · " + duration(ev.statistics?.last?.seconds),
      boiler_last: energy(boiler.statistics?.last?.kwh, true) + " · " + duration(boiler.statistics?.last?.seconds),
      ats_state: !entities.source ? "Pevný zdroj · " + (ev.actual_source ?? "—")
        : ev.ats_confirmed ? ev.actual_source : ev.ats_command_solar == null ? "Neznámá"
          : "Nepotvrzena · povel " + (ev.ats_command_solar ? "FVE" : "síť"),
      tariff: stateLabel(tariff, { on: "Aktivní", off: "Vypnutý" }),
      ev_power: lastReading(ev.ev_w, ev.ev_w_last, (value) => quantity(value, "W")),
      amps: [lastReading(ev.current_setpoint_a, ev.current_setpoint_a_last, (value) => quantity(value, "A")),
        quantity(ev.target_current_a, "A")].join(" / "),
      ev_priority: prioritySummary(ev.priority, outlets.ev_priority),
      ev_reason: ev.reason ?? "",
      ev_error: ev.last_error ?? "",
      ev_manual: ev.interventions_active !== true ? "" : ev.control_enabled ? "Nabíječku řídí automatika."
        : "Po ručním startu nabíječka postupuje od 6 A k ručně zvolenému proudu.",
      boiler_mode: stateLabel(boilerEntity?.state, boilerModes),
      boiler_action: boilerEntity?.state === "off" ? boilerActionLabels.off :
        stateLabel(boilerEntity?.attributes?.hvac_action, boilerActionLabels),
      boiler_preset: stateLabel(boilerEntity?.attributes?.preset_mode, boilerPresetLabels),
      boiler_priority: prioritySummary(boiler.priority, outlets.boiler_priority),
      boiler_reason: boiler.reason ?? "",
      boiler_error: boiler.last_error ?? "",
      boiler_manual: ev.interventions_active === true && (ev.modes?.control_boiler === true || boiler.control_enabled === true)
          ? "Automatika HEM hlídá priority a EPS. Pro ruční ovládání ji vypni." : "",
    };
    for (const [key, value] of Object.entries(values)) {
      const target = this.fields[key];
      const label = String(value);
      if (target.textContent !== label) target.textContent = label;
      if (target.classList.contains("error")) target.hidden = !value;
    }
    this.updateOutlets(outlets.outlets ?? [], states);
    if (this.settingsView === "priority" && !this.pages[1].hidden) this.updatePriorities(ev, boiler, outlets);
    this.updateInputs(entities, states);
    this.updateDeviceControls(states, entities, ev, boiler);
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
    const additional = watched.map((id) => [null, id, ...describe(id)]);
    const signature = JSON.stringify([Boolean(this.entitySettings), values, additional]);
    if (signature === this.inputSignature) return;
    this.inputSignature = signature;
    const focused = this.shadowRoot.activeElement?.dataset.entityEdit;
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
    this.entityRows.replaceChildren(...values.map(render));
    this.watchedRows.replaceChildren(...additional.map(render));
    this.watchedTable.hidden = !additional.length;
    if (focused) this.shadowRoot.querySelector(`[data-entity-edit="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  openEntity(role, id) {
    if (!this.entitySettings || this.entityBusy) return;
    this.entityEdit = { role, expected: id };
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
    const configured = this.entitySettings.domains[role];
    const domains = Array.isArray(configured) ? configured : configured ? [configured] : [];
    const measurement = this.entitySettings.measurements?.[role];
    const excluded = new Set(role ? [] : this.entitySettings.watched.filter((id) => id !== expected));
    const candidates = Object.keys(this.currentHass.states)
      .filter((id) => !excluded.has(id)
        && (!domains.length || domains.includes(id.split(".")[0]))
        && (!measurement || this.matchesMeasurement(id, measurement))
        && entityMatches(id, this.outletLabel(id), fields.search.value))
      .sort((a, b) => this.outletLabel(a).localeCompare(this.outletLabel(b), "cs") || a.localeCompare(b));
    if (previous && !candidates.includes(previous)) candidates.unshift(previous);
    const empty = measurement ? "Žádná odpovídající měření (" + measurement.label + ")" : "Žádné odpovídající entity";
    fields.entity.replaceChildren(entityOption("", candidates.length ? "Vyber entitu" : empty),
      ...candidates.map((id) => entityOption(id, this.outletLabel(id))));
    fields.entity.value = previous ?? "";
  }

  matchesMeasurement(id, measurement) {
    const attrs = this.currentHass.states[id]?.attributes;
    return measurement.units.includes(attrs?.unit_of_measurement)
      && (!attrs?.device_class || measurement.classes.includes(attrs.device_class));
  }

  closeEntityForm() {
    if (this.entityBusy) return;
    this.entityForm.hidden = true;
    const key = this.entityEdit?.role ?? this.entityEdit?.expected;
    const button = key && this.shadowRoot.querySelector(`[data-entity-edit="${CSS.escape(key)}"]`);
    (button || this.addEntity).focus();
    this.entityEdit = null;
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
      this.report(this.entityMessage, remove ? "Entita byla odebrána." : "Entita byla uložena.");
    } catch (err) {
      this.report(this.entityMessage, err.message || "Entitu se nepodařilo uložit.", true);
    } finally {
      this.entityBusy = false;
      buttons.forEach((button) => { button.disabled = false; });
      if (saved) this.closeEntityForm();
    }
  }

  updateAudit({ history, record }) {
    if (history) this.auditHistory = history;
    if (record) this.auditHistory = [record, ...(this.auditHistory ?? [])].slice(0, 300);
    const rows = this.auditHistory ?? [];
    this.logTable.hidden = !rows.length;
    this.report(this.logMessage, rows.length ? "" : "Zatím žádné záznamy.");
    this.logRows.replaceChildren(...rows.map((item) => {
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
      const details = Object.entries(item.details ?? {}).filter(([, value]) => value != null).map(([key, value]) =>
        (auditKeys[key] ?? key) + " – " + (key === "role" ? (inputRoles[value] ?? value)
          : typeof value === "boolean" ? (value ? "Ano" : "Ne") : value));
      const outcome = item.error ? "Chyba · " + item.error : item.origin === "settings" ? "Uloženo" : "Povel přijat";
      const cell = row.insertCell();
      cell.className = item.error ? "log-details error" : "log-details";
      cell.textContent = [outcome, ...details].join(" · ");
      return row;
    }));
  }

  updatePriorities(ev, boiler, outlets) {
    const entries = [
      ["Wallbox", ev.priority, ev.reason],
      ["Bojler", boiler.priority, boiler.reason],
      ...(outlets.outlets ?? []).map((item) => [this.outletLabel(item.entity), item.current_priority,
        item.always_on ? "Vždy zapnuto" : !item.enabled ? "Ručně" : item.protection_only ? "Jen ochrana EPS" : item.target_on ? "Cíl zapnout" : "Cíl vypnout"]),
    ].sort((a, b) => (b[1]?.score ?? -4) - (a[1]?.score ?? -4) || a[0].localeCompare(b[0], "cs"));
    const signature = JSON.stringify(entries);
    if (this.prioritySignature === signature) return;
    this.prioritySignature = signature;
    this.priorityRows.replaceChildren(...entries.map(([name, details, reason]) => {
      const row = document.createElement("tr");
      const changes = details?.changes?.map(({ label, points }) => label + " " + priorityLabel(points)) ?? [];
      if (details?.waiting_s) changes.push("Čeká " + duration(details.waiting_s));
      if (reason) changes.push(reason);
      for (const value of [name, priorityLabel(details?.base), priorityLabel(details?.score), changes.join("\n")]) {
        row.insertCell().textContent = value;
      }
      row.lastElementChild.className = "priority-explanation";
      return row;
    }));
  }

  updateOutlets(outlets, states) {
    const entries = outlets.map((outlet) => ({
      ...outlet,
      name: states[outlet.entity]?.attributes.friendly_name ?? outlet.entity,
      target: outlet.error || (outlet.always_on ? "Vždy zapnuto" : outlet.protection_only
        ? (outlet.decision ?? (outlet.restart_blocked && !outlet.on ? "Čeká na ruční zapnutí" : "Sleduje limit EPS"))
        : outlet.restart_blocked ? "Čeká na ruční obnovu" : !outlet.enabled ? "Ručně" : outlet.target_on ? "Zapnout" : "Vypnout"),
      mode: outlet.always_on ? "Vždy zapnuto" : outlet.protection_only ? "Jen ochrana EPS" : outlet.enabled ? "Auto z FVE" : "Ručně",
    }));
    const snapshot = entries.map((entry) => [
      entry.entity, entry.name, entry.priority, entry.current_priority?.score, entry.watts,
      entry.measured_w, entry.power_sensor, entry.on, entry.target, entry.mode, entry.last_measured_w,
      entry.decision, entry.meter_status, entry.meter_status === "stale" ? Math.floor(entry.power_age_s / 60) : null,
    ]);
    this.outletTables.forEach((table, page) => {
      const { key, direction } = this.sorts[page];
      // Keep the inline form and its keyboard focus mounted while live telemetry updates.
      if (this.inlineOutletRow.isConnected) return;
      const signature = JSON.stringify([key, direction, snapshot]);
      if (signature === this.outletSignatures[page]) return;
      this.outletSignatures[page] = signature;
      const keys = ["name", "priority", "watts", "measured_w", "on", "target", "mode"];
      table.querySelectorAll("th").forEach((heading, index) => {
        if (keys[index] === key) heading.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
        else heading.removeAttribute("aria-sort");
      });
      const ordered = [...entries].sort((a, b) => {
        const left = a[key];
        const right = b[key];
        const byName = a.name.localeCompare(b.name, "cs") || a.entity.localeCompare(b.entity);
        if (left == null || right == null) return Number(left == null) - Number(right == null) || byName;
        return direction * (typeof left === "string" ? left.localeCompare(right, "cs") : Number(left) - Number(right))
          || byName;
      });
      table.hidden = !ordered.length;
      const focused = this.shadowRoot.activeElement;
      const focusedRow = focused?.closest("tr");
      const focusedButton = focusedRow && [...focusedRow.querySelectorAll("button")].indexOf(focused);
      table.querySelector("tbody").replaceChildren(...ordered.map((outlet) => {
        const element = document.createElement("tr");
        const { entity: id, name, on, target, mode, always_on: alwaysOn } = outlet;
        element.dataset.outlet = id;
        const priority = prioritySummary(outlet.current_priority, outlet.priority);
        const measured = outlet.measured_w != null ? quantity(outlet.measured_w, "W") :
          outlet.last_measured_w != null ? quantity(outlet.last_measured_w, "W") : "—";
        const state = on == null ? "Nedostupná" : on ? "Zapnutá" : "Vypnutá";
        for (const value of [name, priority, quantity(outlet.watts, "W"), measured, state, target]) {
          element.insertCell().textContent = value;
        }
        const reading = {
          stale: "Poslední měření · před " + duration(Math.round(outlet.power_age_s / 60) * 60),
          waiting: "Čeká na měření po zapnutí",
          unavailable: "Senzor nedostupný",
          unassigned: "Bez senzoru příkonu",
        }[outlet.meter_status];
        if (reading) {
          const note = document.createElement("small");
          note.className = "reading-note";
          note.textContent = reading;
          element.cells[3].append(note);
        }
        if (outlet.decision && outlet.decision !== target) {
          const note = document.createElement("small");
          note.className = "reading-note";
          note.textContent = outlet.decision;
          element.cells[5].append(note);
        }
        const priorityCell = element.cells[1];
        priorityCell.title = (outlet.current_priority?.changes ?? [])
          .map(({ label, points }) => label + " " + priorityLabel(points)).join(" · ");
        const actions = document.createElement("div");
        actions.className = "mode-buttons";
        actions.setAttribute("role", "group");
        actions.setAttribute("aria-label", "Režim " + name);
        if (!alwaysOn) {
          for (const label of ["Ručně", "Auto z FVE", "Jen ochrana EPS"]) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "action";
            button.textContent = label;
            button.setAttribute("aria-pressed", String(label === mode));
            button.addEventListener("click", () => { if (label !== mode) this.setOutletMode(id, label); });
            actions.append(button);
          }
        }
        {
          const edit = document.createElement("button");
          edit.type = "button";
          edit.className = "action";
          edit.textContent = "Upravit";
          edit.dataset.outletEdit = id;
          edit.setAttribute("aria-label", "Upravit " + name);
          edit.addEventListener("click", () => this.openOutlet(id));
          actions.append(edit);
        }
        element.insertCell().append(actions);
        return element;
      }));
      if (focusedRow?.dataset.outlet && focusedButton >= 0 && !focused.isConnected) {
        const replacement = [...table.querySelectorAll("tbody tr")].find((row) => row.dataset.outlet === focusedRow.dataset.outlet);
        replacement?.querySelectorAll("button")[focusedButton]?.focus({ preventScroll: true });
      }
    });
  }

}

if (!customElements.get("smart-energy-panel")) {
  customElements.define("smart-energy-panel", SmartEnergyPanel);
}
