# Pravidla spotřebičů

Pravidla se čtou shora a **platí první, které sedí**. Každé pravidlo říká:

| Řádek | Význam |
|---|---|
| Akce | Zapni, Vypni, Oznam, Regulátor, Jen sledovat, Ručně, Jen ochrana měniče |
| z | zdroj: SOLAR, NT, SOLAR nebo NT, vysoký tarif, cokoli |
| Když | podmínky: přebytek FVE, baterie, čas, tarif, entita a další |
| Trvá | jak dlouho musí podmínky platit |
| Dokud | kdy pravidlo skončí |

Pravidlo jde **pozastavit**. Pozastavené je zašedlé a nepočítá se.

## Místnosti

Podmínka **místnost** použije teplotu, vlhkost nebo okno z místností, které vyplníš v **Topení a bojler → Místnosti**. Odvlhčovač tak může běžet při vlhkosti nad 60 % a jen se zavřeným oknem. **Celý dům** hlídá všechna okna najednou. Okno platí za otevřené i zavřené až po nastavené prodlevě.

## Regulátor (termostat, hygrostat)

Má-li spotřebič vlastní termostat nebo hygrostat (entita `climate` nebo `humidifier`), HEM zásuvku nespíná. Regulátoru jen nastavuje hodnotu a režim.

![Vypnutí regulátoru v noci](images/pravidlo-regulator.jpg)

![Jiná hodnota z přebytku](images/pravidlo-hodnota.jpg)

- **Udělá:** nastaví hodnotu a případně režim, nebo regulátor vypne.
- **Jinak** (v prvním pravidle): platí, když žádné pravidlo neplatí.
- **Okno:** při otevřeném okně HEM hodnotu nezvyšuje. Prodlevy pro otevření a zavření nastavíš v **Topení a bojler → Místnosti**.
- Hodnota se posílá **jen při změně pravidla**, takže ruční přenastavení zůstane.
- Regulátor, který HEM vypnul pravidlem, zase zapne, až pravidlo přestane platit. Vypneš-li mezitím celé řízení HEM, zůstane vypnutý.

### Příklad: odvlhčovač

| # | Udělá | Zdroj | Když |
|---|---|---|---|
| 1 | vypne regulátor | – | čas 20:00–8:00 |
| 2 | nastaví 50 % | SOLAR | přebytek ≥ 500 W a baterie ≥ 60 % |
| 3 | nastaví 60 %, režim active | NT | bez podmínky |
| – | Jinak 80 %, režim eco | | |

## Ochrana měniče

Volba **Při přetížení** určuje, jestli HEM spotřebič vypne první, jako další, nebo vůbec.
