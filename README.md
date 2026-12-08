# Home Energy Manager by Frymin

HEM je integrace pro Home Assistant pro řízení nabíjení elektromobilu, bojleru a zásuvek podle naměřeného přebytku z fotovoltaiky a odběru EPS. Pracuje s přiřazenými entitami Home Assistantu. Podpora zařízení závisí na dostupných měřeních a ovládání jeho integrace.

## Aktualizace na 1.1.2

HEM používá dosavadní doménu `smart_energy`, diagnostické entity a typ dashboardové karty. Při aktualizaci se zachová přiřazení entit i nastavení. Priority přejdou na rozsah −3 až +3. Dříve uložené +3 až +5 u zásuvek se převedou na +2. Režim Vždy zapnuto nastavíš výslovně posuvníkem na +3. Pro aktualizaci karty uprav také verzi zdroje podle postupu níže.

## Přechod z 0.7.x

Počínaje verzí 0.8.0 používá integrace doménu `smart_energy`. Před přechodem z 0.7.x udělej zálohu Home Assistantu, poznamenej si přiřazení a limity a vypni původní regulátor. Po aktualizaci přidej **Home Energy Manager by Frymin** jako novou integraci, přiřaď zařízení a obnov nastavení. Staré přiřazení, historie a diagnostické entity se automaticky nepřevádějí. Aktualizuj odkazy v dashboardech a automatizacích, které používaly staré pomocné senzory.

## Instalace

1. V **Nastavení → Marketplace → Vlastní repozitáře** přidej tento repozitář v kategorii Integrace a nainstaluj ho.
2. V **Nastavení → Zařízení a služby → Přidat integraci** zvol **Home Energy Manager by Frymin**. Přiřaď měření výroby FVE a výkonu EPS. Ostatní vstupy přidej podle zařízení, která chceš zobrazit nebo řídit.
3. Správci Home Assistantu uvidí v postranní nabídce panel **HEM**. Panel používá entity vybrané při nastavení. Diagnostické senzory `sensor.smart_energy_*` vytváří integrace.
4. **Přehled** ukazuje hodnoty a ovládání. Na stránce **Nastavení** otevři **Spotřebiče → Zásuvky a spínače → Přidat zásuvku**. Vyber zařízení, zadej orientační příkon a případně přiřaď samostatný senzor ve W nebo kW. Regulátor používá orientační příkon při startu a při výpadku měření. U běžícího spotřebiče použije čerstvou hodnotu ze senzoru, pokud je k dispozici.

## Karta pro dashboard

V **Nastavení → Panely → Zdroje** přidej `/smart_energy_assets/energy-cockpit.js?v=1.1.2` jako **JavaScript modul**. Pokud už zdroj karty máš, uprav jeho URL. Pak přidej kartu **Home Energy Manager by Frymin**, případně použij ruční editor karty:

```yaml
type: custom:smart-energy-card
entity: sensor.smart_energy_ev
```

Pokud se diagnostický senzor jmenuje jinak, použij jeho skutečné ID. Karta zobrazuje stav. Ovládání je v postranním panelu **HEM**.

Kartu **HEM · Spotřebiče** přidáš ze stejného zdroje jako druhou samostatnou kartu. Po klepnutí na piktogram se otevře detail a graf příkonu za posledních 24 hodin z historie Home Assistantu.

```yaml
type: custom:smart-energy-appliances-card
```

## Provoz

- Schéma zobrazuje větev **Síť → ATS → Wallbox** vedle toku přes měnič. Aktivní tok a příkon v této větvi ukáže až při potvrzeném napájení wallboxu ze sítě.
- Přepínač **Pasivní / Aktivní** je nahoře v Nastavení. Přehled dál ukazuje aktuální režim. U zásuvky s prioritou +3 jsou volby automatiky v editoru skryté.
- Klimatizaci auta lze přiřadit jako entitu `climate` nebo `binary_sensor`. HEM zobrazuje stav. Měřicí role v panelu filtrují odpovídající veličinu podle jednotky a dostupné třídy zařízení.
- U staršího měření zásuvky Přehled zobrazuje poslední hodnotu a její stáří. Pro automatické rozhodování dál platí kontrola čerstvosti.

- V **Přehledu** najdeš kokpit, společnou kartu auta a wallboxu, solár s ATS, bojler a zásuvky. V **Nastavení → Spotřebiče** jsou samostatné skupiny pro wallbox, bojler a zásuvky. **Solár a ATS** obsahuje společné limity, ochranu EPS, přepínání a interpretaci alarmu. **Entity** slouží k přiřazení snímačů.
- **Priority a reakce** ukazují základní a aktuální prioritu, použité úpravy a důvod rozhodnutí. Stabilní přebytek, blízký limit EPS, nízký tarif, potřeba dohřevu a příprava před odjezdem mají nastavitelné body a vlastní spínače. Záporná základní priorita umožňuje odlehčení při běžném nedostatku přebytku. Ochrana EPS má přednost před pořadím. Zásuvka v režimu **Vždy zapnuto** je mimo řízení HEM, její skutečný stav a příkon se dál zobrazují.
- Pro ochranu EPS nastav limit, rezervu a dobu stabilního návratu. Volitelně přiřaď číselný a textový senzor alarmu. Každý seznam kódů nebo přesných textů odděluj středníkem. Namapovaná porucha vyvolá ochranu, neznámý stav blokuje přidání zátěže na EPS. Ochranu domácí baterie zajišťuje měnič. K zobrazení směru toku baterie použij W nebo kW s kladnou hodnotou pro nabíjení. Kladný výkon sítě znamená odběr.
- ATS vyžaduje nezávislý snímač skutečné polohy, ověřený význam obou poloh a ověřené hardwarové blokování zdrojů. Přepnutí čeká na klid wallboxu a potvrzení polohy. Pro ruční volbu zdroje nastav ATS i wallbox na **Ručně** a ukonči relaci. U systému bez ATS nastav pevný zdroj.
- **Pasivní** režim počítá záměry s aktuálními měřeními. **Aktivní** režim umožňuje povely podle jednotlivých režimů **Auto / Ručně**. Před aktivací vypni původní automatizace ovládající stejné entity. **Protokol** uchovává 300 posledních povelů a změn nastavení provedených přes panel.
- Pro nové zásuvky HEM navrhne jednoznačně nalezený senzor příkonu. Prahy ikon jsou ve W, dosvit v sekundách. Při prahu 0 W se bez aktuálního měření může použít stav zásuvky. Výchozí práh nových zásuvek je 10 W.
- Denní hodnoty čerpají z přiřazených denních měřidel výroby FVE, wallboxu a bojleru. Spotřeba počítaná integrací z příkonu je označená **≈**. Odhady zahrnují období s dostupnými měřeními od aktivace nové verze. Pro chybějící údaje panel zobrazuje pomlčku.

## Nabíjení a příprava auta

Wallbox podporuje solární nabíjení, nízký tarif, ruční start, stop a setpoint proudu. Pro síťový provoz přiřaď čerstvé měření zatížené fáze v A. Pro tři fáze přiřaď všechny tři. Proudový limit se vztahuje na každou přiřazenou fázi.

Při připojeném vozidle lze povolit odběr při 6 A na 10 až 60 minut, ihned nebo během následujících 24 hodin. HEM použije potvrzený zdroj, jehož rezerva pokryje odběr. Odběr ze sítě se potvrzuje pro každé okno. Klimatizaci spouští vozidlo ze svého plánu nebo z vlastní aplikace. Volitelná entita klimatizace poskytuje její stav v Přehledu.

Pro wallbox přiřaď dostupnost kabelu, relaci, setpoint A, výkon a stav. Pokud zařízení vrací vlastní stavy, vytvoř šablonový senzor se stavy plug-in zařízení \`plugged_in\`, \`idle\`, \`sleep\`, \`waiting\`, \`paused\`, \`charging\`, \`charged\` nebo \`fault\`.
