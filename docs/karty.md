# Karty pro dashboard

V **Nastavení → Panely → Zdroje** přidej `/smart_energy_assets/energy-cockpit.js?v=2.1.1` jako **JavaScript modul**.

| Karta | Konfigurace |
|---|---|
| Přehled energie | `type: custom:smart-energy-card` a `entity: sensor.smart_energy_ev` |
| Spotřebiče | `type: custom:smart-energy-appliances-card` |
| Solár | `type: custom:smart-energy-solar-card` |
| Auto a wallbox | `type: custom:smart-energy-vehicle-card` |
| Bojler | `type: custom:smart-energy-boiler-card` |

Pokud se diagnostický senzor jmenuje jinak, použij jeho skutečné ID. Ovládání je v postranním panelu **HEM**. Ukázka celého dashboardu je v souboru [dashboard.example.yaml](https://github.com/vsajer/Home-Energy-Manager-byFrymin/blob/main/dashboard.example.yaml).
