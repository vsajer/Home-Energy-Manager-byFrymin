# Home Energy Manager by Frymin

HEM je integrace pro Home Assistant pro řízení nabíjení elektromobilu, bojleru a zásuvek podle naměřeného přebytku z fotovoltaiky a odběru EPS. Pracuje s přiřazenými entitami Home Assistantu. Podpora zařízení závisí na dostupných měřeních a ovládání jeho integrace.

## Aktualizace z 0.8.x na 1.0.0

HEM používá dosavadní doménu `smart_energy`, diagnostické entity a typ dashboardové karty. Při aktualizaci se zachová přiřazení entit i nastavení. Pro aktuální označení karty použij verzi zdroje uvedenou níže.

## Přechod z 0.7.x

Počínaje verzí 0.8.0 používá integrace doménu `smart_energy`. Před přechodem z 0.7.x udělej zálohu Home Assistantu, poznamenej si přiřazení a limity a vypni původní regulátor. Po aktualizaci přidej **Home Energy Manager by Frymin** jako novou integraci, přiřaď zařízení a obnov nastavení. Staré přiřazení, historie a diagnostické entity se automaticky nepřevádějí. Aktualizuj odkazy v dashboardech a automatizacích, které používaly staré pomocné senzory.

## Instalace

1. V **Nastavení → Marketplace → Vlastní repozitáře** přidej tento repozitář v kategorii Integrace a nainstaluj ho.
2. V **Nastavení → Zařízení a služby → Přidat integraci** zvol **Home Energy Manager by Frymin**. Přiřaď měření výroby FVE a výkonu EPS. Ostatní vstupy přidej podle zařízení, která chceš zobrazit nebo řídit.
3. Správci Home Assistantu uvidí v postranní nabídce panel **HEM**. Panel používá entity vybrané při nastavení. Diagnostické senzory `sensor.smart_energy_*` vytváří integrace.
4. **Přehled** ukazuje hodnoty a ovládání. Na stránce **Nastavení** otevři **Solární zásuvky → Přidat zásuvku**. Vyber zařízení, zadej orientační příkon a případně přiřaď samostatný senzor ve W nebo kW. Regulátor používá orientační příkon při startu a při výpadku měření. U běžícího spotřebiče použije čerstvou hodnotu ze senzoru, pokud je k dispozici.

## Karta pro dashboard

V **Nastavení → Panely → Zdroje** přidej `/smart_energy_assets/energy-cockpit.js?v=1.0.1` jako **JavaScript modul**. Pokud už zdroj karty máš, uprav jeho URL. Pak přidej kartu **Home Energy Manager by Frymin**, případně použij ruční editor karty:

```yaml
type: custom:smart-energy-card
entity: sensor.smart_energy_ev
```

Pokud se diagnostický senzor jmenuje jinak, použij jeho skutečné ID. Karta zobrazuje stav. Ovládání je v postranním panelu **HEM**.

## Provoz

- **Nastavení** má podstránky **Priority a reakce**, **Řízení a limity**, **Spotřebiče**, **Ikony kokpitu** a **Entity**. Tabulka priorit uvádí reakce na nízkou baterii, nedostatek přebytku, přetížení nebo nedostupná měření.
- Ochrana domácí baterie má vlastní práh pro blokování a vyšší práh pro obnovu. Při zapnuté ochraně lze navíc odstavovat běžící záporné priority na EPS. Ochrana je při aktualizaci vypnutá a volby se uplatní v aktivním režimu na automaticky řízená zařízení.
- Pro ikony wallboxu, bojleru a každé zásuvky lze nastavit práh v kW a dobu dosvitu v sekundách. Kladný práh používá měření příkonu. Při nulovém prahu lze bez měření použít dostupný stav spotřebiče. Dosvit je vizuální a neprodlužuje provoz zařízení.

- **Pasivní** režim načítá měření a počítá cíle. Neposílá ruční ani automatické povely. **Aktivní** režim povolí povely podle režimů zařízení. Nastavení **Auto / Ručně** jsou samostatná pro ATS, auto, wallbox, bojler a jednotlivé zásuvky. Před aktivací vypni původní automatizace ovládající stejné entity.
- Priorita je posuvník **−5 až +5**. Nabíječka EV, bojler a každý spotřebič se řadí podle svého čísla. Vyšší číslo má přednost při přidělení výkonu. Záporná priorita dovoluje vypnutí kvůli pořadí. Nula a kladná priorita před takovým vypnutím chrání již běžící zátěž. Ochrana při přetížení EPS a další provozní podmínky platí dál. Nabíjení ze sítě v nízkém tarifu běží mimo FV pořadí.
- V **Nastavení** jsou prahy SOC pro start a pokračování nabíjení, EPS strop a rezerva, strop a obnova bojleru, síťový limit a maximální stáří měření. Pro případ bez ATS vyber pevný zdroj. U systému bez domácí baterie vypni její použití v nastavení.
- **Nabíječka** nabízí volbu režimu FVE a NT, ruční start a stop, nastavení proudu a rychlé omezení na 6 A. Ruční start pracuje s potvrzeným nastaveným proudem a aktuálním zdrojem. U FVE vyžaduje čerstvé měření a dostatečnou rezervu. Automatické omezení proudu a proud pro NT jsou v nastavení panelu.
- **Bojler** nabízí zapnutí, vypnutí a podporované presety `activity`, `eco` a `sleep`. Automatika vybírá preset podle denního pásma a ETA baterie a zohledňuje limit EPS. Ruční povely k nabíječce i bojleru jsou dostupné při vypnuté automatice daného zařízení v regulátoru. Původní automatizace v Home Assistantu mohou jejich stavy dál měnit.
- Výběr nejdřív nabízí smart zásuvky a potom další spínače. Přidávej zařízení napájená z EPS. Po nouzovém odstavení lze pro každou zásuvku zvolit automatický návrat. Pro ruční odblokování přepni **Ručně** a pak znovu **Auto**.
- V **Nastavení → Základní entity** můžeš upravit přiřazení a přidávat, měnit či odebírat entity určené jen ke sledování. Ve výběrech funguje vyhledávání podle začátku názvu, jednotlivých slov nebo ID bez ohledu na diakritiku. Zásuvky se zobrazují od nejvyšší priority a při shodě abecedně podle názvu.
- **Protokol** v panelu zobrazuje automatické a ruční povely odeslané integrací, výsledek volání služby Home Assistantu a změny nastavení uložené z panelu. Posledních 300 záznamů se uchovává místně v Home Assistantu.
- Pokud používáš přepínání FVE a sítě, ověř význam poloh přepínače a hardwarové blokování obou zdrojů. Automatické přepnutí čeká na ukončení nabíjecí relace, nízký odběr a ustálení nové polohy.
- Skutečné reakce zařízení a mapování entit ověř v náhledu před zapnutím řízení.

## Příprava vozidla před jízdou

Pokud je vozidlo připojené, vyber délku 10 až 60 minut a případně začátek v následujících 24 hodinách. Integrace umožní wallboxu odběr při 6 A, pokud to dovolí potvrzený zdroj a naměřená rezerva. Při volbě ze sítě nastav proudový limit a čerstvé měření zatížené fáze v A. U vícefázové instalace použij nejvyšší proud zatížené fáze. Povolení ze sítě se potvrzuje pro každé okno. Timer ani příprava nepřepínají ATS. Vozidlo spouští klimatizaci ze svého plánu nebo z vlastní aplikace a může v povoleném okně také nabíjet trakční baterii.

Pro wallbox přiřaď dostupnost kabelu, relaci, setpoint A, výkon a stav. Pokud zařízení vrací vlastní hodnoty, vytvoř šablonový senzor se stavy `plugged_in`, `idle`, `sleep`, `waiting`, `paused`, `charging`, `charged` nebo `fault`. U domácí baterie se pro grafiku používá výkon ve W nebo kW a kladná hodnota znamená nabíjení. Ochrany a jištění měniče, ATS a okruhů zajišťuje instalace. Regulátor řídí zátěže na základě měření.
