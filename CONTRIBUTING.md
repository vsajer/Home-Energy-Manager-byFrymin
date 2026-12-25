# Jak přispět

Chyby a nápady zapisuj do [Issues](https://github.com/vsajer/Home-Energy-Manager-byFrymin/issues). English is welcome.

## Úpravy kódu

- Integrace je v `custom_components/smart_energy/`. Panel a karty jsou obyčejné JavaScriptové soubory bez sestavení.
- Před odesláním spusť `ruff check custom_components tests` a `pytest -q tests`.
- Logika, která jde testovat bez Home Assistantu, patří do samostatného modulu s testem v `tests/`.

## Vydání

1. Zvyš verzi v `manifest.json`, `const.py` a v adresách `?v=`.
2. Doplň [CHANGELOG.md](CHANGELOG.md).
3. Vytvoř vydání `vX.Y.Z`. Soubor `smart_energy.zip` k němu přiloží workflow Release.
