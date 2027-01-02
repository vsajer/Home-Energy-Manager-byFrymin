# Home Energy Manager by Frymin

[![Release](https://img.shields.io/github/v/release/vsajer/Home-Energy-Manager-byFrymin)](https://github.com/vsajer/Home-Energy-Manager-byFrymin/releases/latest)
[![Stažení](https://img.shields.io/github/downloads/vsajer/Home-Energy-Manager-byFrymin/total?label=sta%C5%BEen%C3%AD)](https://github.com/vsajer/Home-Energy-Manager-byFrymin/releases)
[![CI](https://github.com/vsajer/Home-Energy-Manager-byFrymin/actions/workflows/ci.yml/badge.svg)](https://github.com/vsajer/Home-Energy-Manager-byFrymin/actions/workflows/ci.yml)
[![HACS](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

Integrace pro Home Assistant, která řídí nabíjení auta, bojler a spotřebiče podle přebytku z fotovoltaiky, tarifu a zatížení měniče a ukazuje, jak běží topení.

*English: Home Energy Manager (HEM) is a Home Assistant integration that manages EV charging, water heating and appliances according to solar surplus, tariff and inverter load. The user interface and documentation are in Czech.*

![Přehled](docs/images/prehled.jpg)

## Co umí

- Nabíjení auta ze soláru nebo v nízkém tarifu, předehřev a statistiky.
- Ohřev bojleru podle pravidel.
- Přehled topení: plynový kotel, tepelné čerpadlo nebo elektrokotel, teplá voda, spotřeba plynu a cena tepla.
- Regulace topení podle počasí a teploty doma pro kotel s nastavitelnou teplotou vody (například přes EMS‑ESP). Princip vychází z integrace [Smart Autotune Thermostat](https://github.com/Alexwijn/SAT).
- Spotřebiče řízené pravidly skládanými z vět, včetně termostatů a hygrostatů.
- Nabíjení domácí baterie ze sítě, ochrana měniče (EPS) a přepínání ATS.
- Denní vyhodnocení topení a spotřeby s návrhem úpravy kotle, priorit a časů spotřebičů, volitelně s radou od AI a s krátkými větami o domě na kartě TH zón. Nic nezmění bez potvrzení.
- Hlídání čidel a zařízení, která přestala odpovídat, a s AI upozornění pokaždé jinými slovy ve zvolené povaze.
- Při instalaci sám navrhne entity podle panelu Energie, zařízení, jednotek a názvů.
- Oznámení na telefon i reproduktor (co přijde blízko po sobě, se sloučí do jedné zprávy) a protokol povelů a změn.

## Instalace

[![Otevřít v HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=vsajer&repository=Home-Energy-Manager-byFrymin&category=integration)

Vyžaduje Home Assistant 2026.11.0 nebo novější. Postup je v [návodu k instalaci](docs/instalace.md).

## Návody

- [Instalace, aktualizace a odinstalace](docs/instalace.md)
- [První nastavení](docs/nastaveni.md)
- [Pravidla spotřebičů](docs/pravidla.md)
- [Karty pro dashboard](docs/karty.md)
- [Provoz a chování](docs/provoz.md)
- [Řešení problémů](docs/reseni-problemu.md)
- [Změny ve verzích](CHANGELOG.md)

## Upozornění

HEM spíná elektrická zařízení a po zapnutí regulace nastavuje teplotu vody v kotli. Před zapnutím řízení si ověř přiřazené entity a limity. Nenahrazuje jističe, ochrany měniče ani hardwarové blokování zdrojů. Software je poskytován bez záruky.

## Přispění a podpora

[Nahlásit chybu nebo nápad](https://github.com/vsajer/Home-Energy-Manager-byFrymin/issues) · [Jak přispět](CONTRIBUTING.md) · [Bezpečnost](SECURITY.md) · [Licence GPL‑3.0](LICENSE)

Copyright (c) 2026 vsajer. HEM je svobodný software pod licencí GNU GPL verze 3. Verze do 4.0.0 včetně vyšly pod licencí MIT.
