# Řešení problémů

| Problém | Co zkontrolovat |
|---|---|
| Po aktualizaci vypadá karta postaru | Změň `?v=` ve zdroji karty a obnov stránku (Ctrl+F5). |
| HEM nic nespíná | Je zapnuté **Řízení HEM**? Je spotřebič v režimu **RULES**? Sedí některé pravidlo? |
| Spotřebič se přepíná sem a tam | Vypni vlastní automatizaci, která ovládá stejnou entitu. |
| „Čeká na potvrzený zdroj a výkonovou rezervu“ | Zkontroluj měření FVE a EPS, limit měniče, rezervu a polohu ATS. |
| Místo hodnoty je pomlčka | Senzor není přiřazený, je nedostupný nebo má starou hodnotu. |
| Topení ukazuje pomlčky | V **Nastavení → Topení a bojler → Odkud se berou údaje** zkontroluj základ MQTT (stejný jako v EMS‑ESP) nebo přiřaď entity ručně. |
| Regulace topení neřídí | Důvod je v detailu topení v bloku **Regulace**: vypnuté Řízení HEM, zapnutý SAT, vypnuté vytápění v kotli nebo chybějící entita `number` pro teplotu vody. |
| Regulace chce teplejší vodu, než kotel pošle | Zvyš nejvyšší teplotu topení přímo v kotli (v EMS‑ESP `heatingtemp`). HEM ji nemění. |
| Spirála v NT nehřeje | Je zapnuté **Ohřívat vodu levnějším zdrojem**? Karta Topení to napíše. |
| Senzor nejde vybrat | Musí mít správnou jednotku (pro příkon W nebo kW) a třídu zařízení. |

Když nic nepomůže, otevři [Issue](https://github.com/vsajer/Home-Energy-Manager-byFrymin/issues) s verzí HEM a Home Assistantu a záznamem z Protokolu. Hesla a tokeny nepřikládej.
