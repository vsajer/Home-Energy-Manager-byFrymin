# Instalace a aktualizace

## Co potřebuješ

- Home Assistant 2026.11.0 nebo novější.
- Měření výroby FVE (W nebo kW) a výkonu na výstupu EPS měniče.
- Volitelně wallbox, auto, bojler, zásuvky, domácí baterii a ATS s entitami v Home Assistantu.

## Instalace přes Marketplace (HACS)

[![Otevřít v HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=vsajer&repository=Home-Energy-Manager-byFrymin&category=integration)

1. V **Nastavení → Marketplace → Vlastní repozitáře** přidej `https://github.com/vsajer/Home-Energy-Manager-byFrymin` v kategorii **Integrace**.
2. Nainstaluj **Home Energy Manager by Frymin** a restartuj Home Assistant.
3. V **Nastavení → Zařízení a služby → Přidat integraci** zvol **Home Energy Manager by Frymin** a přiřaď výrobu FVE a výkon EPS.
4. V postranní nabídce se správcům objeví panel **HEM**.

## Ruční instalace

1. Z [posledního vydání](https://github.com/vsajer/Home-Energy-Manager-byFrymin/releases/latest) stáhni `smart_energy.zip`.
2. Rozbal ho do `config/custom_components/smart_energy/`.
3. Restartuj Home Assistant a pokračuj krokem 3 výše.

## Aktualizace

Aktualizuj v Marketplace a restartuj Home Assistant. Pokud máš zdroj karty přidaný ručně, změň v jeho adrese `?v=` na číslo nové verze.

## Odinstalace

1. V **Nastavení → Zařízení a služby** odstraň integraci.
2. V Marketplace odinstaluj HEM a restartuj Home Assistant.
3. Odeber ručně přidaný zdroj karty a karty z dashboardů. Automatizace, které jsi kvůli HEM vypnul, zase zapni.

## Přechod z 0.7.x

Od verze 0.8.0 používá integrace doménu `smart_energy`. Před přechodem z 0.7.x udělej zálohu Home Assistantu, poznamenej si přiřazení a limity a vypni původní regulátor. Po aktualizaci přidej HEM jako novou integraci, přiřaď zařízení a obnov nastavení. Staré přiřazení, historie a diagnostické entity se nepřevádějí. Aktualizuj odkazy v dashboardech a automatizacích, které používaly staré senzory.
