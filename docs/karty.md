# Karty pro dashboard

Karty se načtou samy. V úpravách dashboardu zvol **Přidat kartu → Podle karty** a vyhledej **HEM**. V zobrazení typu **Sekce** jim na záložce **Rozvržení** změníš velikost.

Karta má grafické nastavení: nadpis a podle typu tlačítka, údaje a dlaždice, u spotřebičů i záhlaví, výběr a skrytí spotřebičů, schování v klidu, řazení, počet sloupců a šířku dlaždice.

Klepnutí na kartu otevře stejný detail jako v panelu HEM.

Ovládací tlačítka vidí jen správce. Zdroj karty, který jsi dřív přidával ručně v **Nastavení → Panely → Zdroje**, můžeš smazat.

| Karta | Konfigurace |
|---|---|
| Přehled energie | `type: custom:smart-energy-card` a `entity: sensor.smart_energy_ev` |
| Spotřebiče | `type: custom:smart-energy-appliances-card` |
| Solár | `type: custom:smart-energy-solar-card` |
| Auto a wallbox | `type: custom:smart-energy-vehicle-card` |
| Bojler | `type: custom:smart-energy-boiler-card` |
| Topení | `type: custom:smart-energy-heating-card` |

Pokud se diagnostický senzor jmenuje jinak, použij jeho skutečné ID. Ovládání je v postranním panelu **HEM**. Ukázka celého dashboardu je v souboru [dashboard.example.yaml](https://github.com/vsajer/Home-Energy-Manager-byFrymin/blob/main/dashboard.example.yaml).
