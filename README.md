# Home Energy Manager by Frymin

## Aktualizace na 2.1.0

- **Regulátor v pravidlech:** v „Akce“ je nová volba Regulátor (termostat, hygrostat a další). Každé pravidlo může nastavit vlastní hodnotu, přepnout režim (např. ECO) nebo regulátor vypnout. „Jinak“ platí, když žádné pravidlo neplatí.
- **Ruční změna zůstane:** HEM pošle hodnotu jen při změně pravidla. Otevřené okno a přetížení mají přednost.
- **Pozastavené pravidlo** je zašedlé.
- **Jen ochrana měniče:** volba „Při přetížení“ je přímo v pravidle, už se neukazuje dvakrát.

Dosavadní nastavení termostatu funguje dál. Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `2.1.0`.
## Změny ve verzi 1.9.1

- **Senzor příkonu:** seznam ukazuje celé názvy místo jednoho písmene, senzor jde vybrat a u nového spotřebiče se sám navrhne.
- **Výběr entity:** seznam se po výběru zavře.
- **Formulář spotřebiče:** méně používaná pole jsou sbalená v „Další nastavení“ a „Rozsvícení ikony“.
- **Oznámení:** každý telefon se nabízí jen jednou.
- **Protokol:** u bojleru píše „Ohřívej“, u auta a baterie „Nabíjej“.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.9.1`.
## Změny ve verzi 1.9.0

- **Oznámení i nahlas:** vedle telefonů jde vybrat reproduktory (přes převod textu na řeč) a ostatní služby a entity `notify`. Noční klid HEM nehlídá.
- **Protokol:** změny nastavení ukazují jen to, co se změnilo (stará → nová hodnota, pravidla větami), a u povelů automatiky je uvedený důvod.
- **Karta auta:** větší wallbox s 3D ukazatelem stavu a viditelným nabíjecím kabelem.
- **Karta spotřebičů:** při větším počtu se roluje uvnitř, odebírající spotřebiče jsou nahoře.
- **Nastavení:** nabíjení baterie ze sítě, pravidla EV a pravidla ohřevu se sbalují jako ostatní bloky.
- **Opravy:** okno auta už neukazuje staré ignorované pravidlo; tečky pro přetahování karet neprosvítají přes horní lištu.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.9.0`.
## Změny ve verzi 1.8.0

- **Termostat u spotřebiče:** odvlhčovač, zvlhčovač nebo klimatizaci přidáš jako pravidlo („+ Přidat pravidlo → Termostat“). Z přebytku se nastaví jedna cílová hodnota, jinak druhá; otevřené okno nic nepřidává. Při přetížení HEM zařízení vypne a později zase zapne.
- **Přehled:** schéma s kontaktem relé GRID a s odběry Auto, Bojler a Ostatní, nové karty auta a bojleru s ovládáním, spotřebiče jako čtvrtá karta. Karty jde přetahovat, pořadí se ukládá v prohlížeči.
- **Detail:** klepnutím na kartu se otevře okno se stejným vzhledem, větami pravidel a rychlou volbou režimu.
- **Spotřebiče:** u ikony je vidět aktuální → cílová hodnota, při odběru ikona bliká. Režim AUTO se nově jmenuje RULES, změny se ukládají samy.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.8.0`. Termostat si před zapnutím HEM zkontroluj: automatizace, která mění stejnou cílovou hodnotu, se s HEM bude přebíjet.
## Změny ve verzi 1.7.0

- **Pravidla nabíjení auta:** tři pevná pravidla SOLAR, NT a ON, tlačítka ON / SOLAR / NT / OFF (SOLAR a NT mohou běžet zároveň). Pomocníky `input_boolean` nahradily přepínače `switch.smart_energy_ev_solar` a `switch.smart_energy_ev_night`; stav se z pomocníků převezme. Pravidla větou u auta se už nepoužívají.
- **SOLAR a domácí baterie:** start od zadaného nabití nebo když bude nabitá do zadaného času, stop pod mezí. Proud se může řídit podle vybíjení baterie po 1 A.
- **Nabíjení solární baterie ze sítě** podle vlastních pravidel. Ovládá přepínač, výběr režimu nebo proud nabíjení na měniči. Zapíná se v sekci Domácí baterie.
- **Baterie bude nabitá za:** vlastní výpočet a senzor `sensor.smart_energy_battery_eta`. Vyplň kapacitu baterie.
- **Stav měniče:** tři signály (provozní stav, varování, alarm), vlastní texty ke kódům a porovnání jako `>0`. Přiřazení varování a alarmu si po aktualizaci zkontroluj.
- **Bojler:** pravidlo může nastavit režim, preset a teplotu termostatu. Bojler může být i obyčejné relé.
- **Cíl nabití auta** lze číst z entity auta.
- **Oznámení** jde poslat na více telefonů.
- **Budík sítě** v přehledu s vlastním rozsahem.
- Vypnutá zařízení se skryjí, hledání nových zařízení nenabízí nesmyslné vypínače a hlášení „Uloženo“ už neposouvá stránku.
- Teplota měniče se přiřazuje v ochraně podle teploty na záložce EV.

**Po aktualizaci:** restartuj Home Assistant a vypni vlastní automatizace, které ovládají stejný wallbox, bojler nebo nabíjení baterie.
## Změny ve verzi 1.6.0

- **Pravidla větou** pro spotřebiče, auto i bojler: kdy zapnout, vypnout nebo poslat oznámení. Oznámení má volbu, na který telefon přijde.
- **ON / AUTO / OFF** u spotřebičů, auta a bojleru. Při ON a OFF pravidla spotřebiče neběží, ochrany platí dál.
- **Typy spotřebičů:** výběr typu vyplní pravidla, stavy podle příkonu a chování při přetížení.
- **Při přetížení** vypnout první, vypnout až po nich, nebo nevypínat.
- **Nalezená nová zařízení:** vypínače se senzorem příkonu HEM nabídne a přidá jako Jen sledovat.
- **Motohodiny** si HEM počítá sám.
- Auto a bojler bez pravidel se chovají jako dosud.
- Panel **Automatika spotřebičů** a přepínač **Po vypnutí kvůli přetížení znovu zapnout** byly zrušeny. Uložené hodnoty platí dál.
## Změny ve verzi 1.5.0

- **Nastavení systému:** vyber, co máš (domácí baterie, ATS, EV, bojler). Vypnuté zařízení zmizí a HEM ho neřídí.
- Záložka **Solární systém** je rozdělená na FVE, baterii, EPS, síť a tarif, ATS a stav měniče. Auto a wallbox jsou společně v záložce **EV**, oznámení patří pod ni.
- Entity jsou v panelu, ke kterému patří, a za výběrem je vidět aktuální hodnota. Chybějící důležitá entita má vykřičník.
- **Stav měniče:** provozní stavy a číselné kódy se hodnotí jako v normě, výstraha nebo porucha. Nově lze přiřadit entity výstrah. **Text alarmu už o stavu nerozhoduje**, jen se zobrazuje; poruchu hlídej kódem, provozním stavem nebo binárním alarmem.
- **Statistiky** nabíjení auta (solár, NT, VT, mimo wallbox) a bojleru (solár, NT, VT) po měsících. Sbírají se od instalace této verze.
- **Skutečná kapacita baterie auta** se počítá z nabíjení aspoň o 20 %, s odhadovanou účinností 90 %. Nabíjení mimo domov je odhad z procent baterie.
- Nové senzory v kWh (`sensor.smart_energy_ev_energy_*`, `sensor.smart_energy_boiler_energy_*`) můžeš přidat v panelu **Energie** mezi jednotlivá zařízení.
## Změny ve verzi 1.4.3

- Všechny záložky Nastavení mají stejný vzhled: rozbalovací panely, na začátku zavřené. Patří mezi ně i **Entity zařízení**, zásuvky, sledované entity a **Řízení HEM**.
- Entita se vybírá přímo v řádku: napiš část názvu nebo ID a klepni na výsledek. Tlačítko Změnit zmizelo.
- Hledání entit najde i část slova, například `ev_`.
- Nadpis zařízení nad panely zmizel, ukazuje ho vybraná záložka.
## Změny ve verzi 1.4.2

- **Nastavení je přestavěné podle zařízení.** Záložky Solár a měnič, Wallbox, Auto, Bojler, Spotřebiče, Oznámení a Protokol jsou vždy nahoře. Entity zařízení jsou přímo na stránce zařízení, chybějící povinná entita je označená oranžovou tečkou a tlačítkem Doplnit.
- **Změny se ukládají samy.** Tlačítko Uložit zmizelo. Nahoře se zobrazí „Uloženo“ a hodnoty mimo rozsah se neuloží.
- Výběr entity se uloží hned po vybrání. Vyhledávání už vybranou entitu neskryje.
- Rozbalené seznamy jsou nahrazeny běžnými rozbalovacími nabídkami.
- Přepínač **Řízení HEM** je na záložce Solár a měnič. V záhlaví je jediná ikona, která přepíná mezi Přehledem a Nastavením.
- Karty Solár a Auto a wallbox mají na Přehledu stejnou výšku.
- Staré adresy `/nastaveni/limity` a `/nastaveni/entity` dál fungují.
## Změny ve verzi 1.4.1

- Schéma **Solár, měnič a ATS** je přehlednější. Zůstal jediný rámeček u měniče, ostatní uzly mají jen ikonu a hodnotu.
- ATS je přepínač s kontakty **EPS** a **SÍŤ**. Vodiče na něj přesně navazují a animace ukazuje směr toku ze zdroje přes přepínač do domu.
- Na aktivních vodičích jsou štítky s výkonem. Ikony a budíky mění barvu podle stavu: šedá bez toku, barva při toku. Hlášení měniče označené jako porucha je oranžové, červená zůstává jen pro velmi nízké nabití baterie.
- FVE ukazuje dnešní výrobu a odhad výroby. Pro odhad přiřaď v **Entitách** volitelný senzor **Dnešní odhadovaná výroba FVE** (kWh nebo Wh, například z Forecast.Solar nebo Solcastu).
- Síť a dům ukazují dnešní energii (`≈` značí odhad z okamžitého výkonu). Baterie ukazuje směr toku šipkami `▲` a `▼` a dnešní součty šipkami `↑` a `↓`.
- Řádek EPS u domu zmizel. Při překročení limitu EPS se varování dál zobrazí.
## Změny ve verzi 1.4.0

- Regulátor slučuje série změn stavu do jednoho vyhodnocení za sekundu. Pravidelný cyklus po 5 sekundách zůstává. Zátěž Home Assistantu klesá a rozhodování se nemění.
- Oznámení spotřebičů se odesílají na pozadí. Pomalá notifikační služba už nezdržuje regulaci wallboxu ani ochranu EPS.
- Údaje o spotřebičích, statistiky a indikátory se neukládají do historie recorderu. Databáze roste pomaleji. Aktuální hodnoty zůstávají v atributech senzorů.
- Statistiky odebraných zásuvek se čistí při změně nastavení, ne při každém cyklu. Napětí 230 V je jedna sdílená konstanta.
- Nastavení preseta u odebraného spotřebiče už nespadne na chybějící stav.
- Projekt obsahuje testy čisté logiky (`tests/`) a kontrolu v GitHub Actions (testy, `ruff`, `hassfest`, HACS).
HEM je integrace pro Home Assistant pro řízení nabíjení elektromobilu, bojleru a zásuvek podle naměřeného přebytku z fotovoltaiky a odběru EPS. Pracuje s přiřazenými entitami Home Assistantu. Podpora zařízení závisí na dostupných měřeních a ovládání jeho integrace.

## Změny ve verzi 1.3.3

- Formuláře mají popisek vlevo a zadávací pole vpravo, včetně nastavení spotřebičů, wallboxu, ATS, bojleru, pravidel, entit a notifikací.
- Nastavení používá záložky a přímo viditelné volby místo rozbalovacích sekcí a nabídek.
- Číselné priority už HEM nepoužívá. Spotřebiče dříve vyňaté hodnotou +3 se převedou do režimu Jen sledovat.
- Vydání obsahuje univerzální karty, editor pravidel, časovače, blokace a oznámení.

## Změny ve verzi 1.3.2

- Nastavení spotřebičů používá kompaktní karty s úpravami přímo pod spotřebičem.
- Editor přidává pravidla, časovače, blokace, oznámení a servisní údaje. Bojler používá vlastní presety termostatu.
- Priority se nastavují přímo u zařízení. Nastavení wallboxu je pod jednou rozbalovací sekcí.
- Opravuje otevření a uložení formuláře spotřebiče při přesunu uvnitř panelu.

## Změny ve verzi 1.2.3

- Solár má přednost před nízkým tarifem. Oba režimy lze povolit souběžně. Nabíjení ze sítě je možné při nízkém tarifu. Manuální režim spouští uživatel.
- Solár, NT, předehřev a manuál mají vlastní maximální proud a interval mezi kroky. Nabíjení začíná na 6 A a proud roste po 1 A. Po zastavení, odpojení, poruše nebo změně zdroje HEM obnoví 6 A, jakmile je wallbox dostupný.
- Nastavení wallboxu umožňuje upravit rezervu pro start ze soláru a zapnout ochranu podle teploty měniče. Pro teplotní ochranu přiřaď senzor a nastav teplotní meze.
- V části **Nastavení → Notifikace** lze vybrat telefon s aplikací Home Assistant Companion. Oznámení po připojení kabelu může nabídnout volbu režimu.
- Karta auta a wallboxu při krátkém výpadku měření zobrazuje označené poslední známé hodnoty.

## Změny ve verzi 1.2.2

- Formuláře mají dva sloupce a na úzkých obrazovkách jeden. Dvoupolohové přepínače jsou menší a vedle popisků.
- Karta auta má barevnou baterii s deseti dílky a tlačítka **Manuál**, **Solár** a **NT**. Při výpadku údaje o nabití ukáže poslední známou hodnotu. Pro řízení a výpočet času do cíle používá čerstvé měření.
- Karta bojleru přebírá režim, stav ohřevu a nabídku presetů z termostatu. Teplotu řídí termostat. HEM může pozastavit ohřev při nedostatku výkonu nebo zásahu ochrany EPS.
- Ikona zobrazuje dům s bleskem. Širší logo přidává název **Home Energy Manager** a má variantu pro světlé i tmavé pozadí.

## Změny ve verzi 1.2.0

Dvoupolohové volby v HEM používají přepínače se zelenou polohou ON a černou OFF. V **Nastavení → Priority a reakce** lze zvolit **Pevné pořadí**. V tomto režimu rozhoduje základní priorita a dostupný výkon. Při vypnuté volbě se k základu dál přičítají body. Nastavení ochrany EPS, ATS a minimální časy zařízení platí v obou režimech. Při aktualizaci se ponechá dosavadní bodové řízení. Pro samostatné karty aktualizuj verzi zdroje podle postupu níže.

## Přechod z 0.7.x

Počínaje verzí 0.8.0 používá integrace doménu `smart_energy`. Před přechodem z 0.7.x udělej zálohu Home Assistantu, poznamenej si přiřazení a limity a vypni původní regulátor. Po aktualizaci přidej **Home Energy Manager by Frymin** jako novou integraci, přiřaď zařízení a obnov nastavení. Staré přiřazení, historie a diagnostické entity se automaticky nepřevádějí. Aktualizuj odkazy v dashboardech a automatizacích, které používaly staré pomocné senzory.

## Instalace

1. V **Nastavení → Marketplace → Vlastní repozitáře** přidej tento repozitář v kategorii Integrace a nainstaluj ho.
2. V **Nastavení → Zařízení a služby → Přidat integraci** zvol **Home Energy Manager by Frymin**. Přiřaď měření výroby FVE a výkonu EPS. Ostatní vstupy přidej podle zařízení, která chceš zobrazit nebo řídit.
3. Správci Home Assistantu uvidí v postranní nabídce panel **HEM**. Panel používá entity vybrané při nastavení. Diagnostické senzory `sensor.smart_energy_*` vytváří integrace.
4. **Přehled** ukazuje hodnoty a ovládání. Na stránce **Nastavení** otevři **Spotřebiče → Zásuvky a spínače → Přidat zásuvku**. Vyber zařízení, zadej orientační příkon a případně přiřaď samostatný senzor ve W nebo kW. Regulátor používá orientační příkon při startu a při výpadku měření. U běžícího spotřebiče použije čerstvou hodnotu ze senzoru, pokud je k dispozici.

## Karta pro dashboard

V **Nastavení → Panely → Zdroje** přidej `/smart_energy_assets/energy-cockpit.js?v=2.1.0` jako **JavaScript modul**. Pokud už zdroj karty máš, uprav jeho URL. Pak přidej kartu **Home Energy Manager by Frymin**, případně použij ruční editor karty:

```yaml
type: custom:smart-energy-card
entity: sensor.smart_energy_ev
```

Pokud se diagnostický senzor jmenuje jinak, použij jeho skutečné ID. Karta zobrazuje stav. Ovládání je v postranním panelu **HEM**.

Kartu **HEM · Spotřebiče** přidáš ze stejného zdroje jako druhou samostatnou kartu. Po klepnutí na piktogram se otevře detail a graf příkonu za posledních 24 hodin z historie Home Assistantu. V postranním panelu jsou v detailu také přepínače režimu zásuvky. Fáze označené ≈ jsou odhady z čerstvého příkonu. Při chybějícím či zastaralém měření se fáze nezobrazuje.

```yaml
type: custom:smart-energy-appliances-card
```

Samostatné karty pro dashboard používají stejný zdroj:

```yaml
type: custom:smart-energy-solar-card
```

```yaml
type: custom:smart-energy-vehicle-card
```

```yaml
type: custom:smart-energy-boiler-card
```

## Provoz

- Schéma kreslí přímou větev **Síť → ATS → Dům** vedle trasy **Výstup EPS měniče → ATS → Dům**. Pokud chybí potvrzená poloha ATS, čerstvé **Výstupní napětí EPS měniče** pod 10 V označí síťovou větev jako odhad. Animace toku vyžaduje kladnou hodnotu ze senzoru **Příkon celého domu na síťovém bypassu**. Při řízení se používá nezávislý snímač polohy ATS. Pro provozní informaci přiřaď senzor **Provozní stav měniče**.
- Schéma zobrazuje dnešní výrobu FVE a samostatné hodnoty nabití a vybití domácí baterie. Pro baterii přiřaď senzory **Dnes nabito do domácí baterie** a **Dnes vybito z domácí baterie**.
- Budík EPS používá limit měniče a budík baterie měřené procento. Pro stupnici budíku FVE nastav rozsah ve W v nastavení Soláru a ATS. Karta vozidla vykreslí kabel podle senzoru připojení. Tok energie použije měřený příkon nebo stav nabíjení, pokud je příkon nedostupný.
- V **Nastavení → Spotřebiče** lze rozbalit kartu zásuvky, spínače, termostatu, odvlhčovače, ventilátoru nebo světla. Karta používá přiřazený příkon, stav programu, denní energii a motohodiny z Home Assistantu podle dostupných entit.
- Režimy jsou **Jen sledovat**, **Ručně**, **Podle přebytků FVE**, **Podle pravidel** a **Jen ochrana EPS**. V pravidlech nastavíš spouštěče, podmínky, akci a chování při běžícím časovači. Pro bazénový časovač přiřaď existující entitu `timer`, která přes automatizaci ovládá spínač čerpadla.
- Blokace může pozdržet start, ukončit běh nebo povolit návrat po uvolnění podmínky. Při ochraně EPS smí HEM zátěž odstavit podle nastavení a dostupných měření.
- Při přidělování výkonu rozhoduje dostupná rezerva a při souběhu má přednost běžící zátěž.
- Přepínač **Aktivní řízení HEM** je nahoře v Nastavení. Spotřebiče dříve vyňaté z řízení prioritou +3 se převedou do režimu **Jen sledovat**.
- Klimatizaci auta lze přiřadit jako entitu `climate` nebo `binary_sensor`. HEM zobrazuje stav. Měřicí role v panelu filtrují odpovídající veličinu podle jednotky a dostupné třídy zařízení.
- U staršího měření zásuvky Přehled zobrazuje poslední hodnotu a její stáří. Pro automatické rozhodování dál platí kontrola čerstvosti.

- V **Přehledu** otevřeš podrobnosti kliknutím na kartu soláru, wallboxu nebo bojleru. Karta bojleru přebírá režim, stav ohřevu a presety z termostatu. Teplotu řídí termostat. Automatika HEM může pozastavit ohřev kvůli prioritám nebo ochraně EPS a následně obnovit režim, který sama přerušila.
- V **Nastavení → Spotřebiče** jsou samostatné skupiny pro wallbox, bojler a zásuvky. **Solár a ATS** obsahuje společné limity, ochranu EPS, přepínání a interpretaci alarmu. **Entity** slouží k přiřazení snímačů.
- Pro ochranu EPS nastav limit, rezervu a dobu stabilního návratu. Volitelně přiřaď číselný a textový senzor alarmu. Každý seznam kódů nebo přesných textů odděluj středníkem. Namapovaná porucha vyvolá ochranu, neznámý stav blokuje přidání zátěže na EPS. Ochranu domácí baterie zajišťuje měnič. K zobrazení směru toku baterie použij W nebo kW s kladnou hodnotou pro nabíjení. Kladný výkon sítě znamená odběr.
- ATS vyžaduje nezávislý snímač skutečné polohy, ověřený význam obou poloh a ověřené hardwarové blokování zdrojů. Přepnutí čeká na klid wallboxu a potvrzení polohy. Pro ruční volbu zdroje nastav ATS i wallbox na **Ručně** a ukonči relaci. U systému bez ATS nastav pevný zdroj.
- Zapnuté řízení umožňuje povely podle jednotlivých režimů **Auto / Ručně**. Před zapnutím vypni původní automatizace ovládající stejné entity. **Protokol** uchovává 300 posledních povelů a změn nastavení provedených přes panel.
- Pro nové zásuvky HEM navrhne jednoznačně nalezený senzor příkonu. Prahy ikon jsou ve W, dosvit v sekundách. Při prahu 0 W se bez aktuálního měření může použít stav zásuvky. Výchozí práh nových zásuvek je 10 W.
- Denní hodnoty čerpají z přiřazených denních měřidel výroby FVE, wallboxu a bojleru. Spotřeba počítaná integrací z příkonu je označená **≈**. Odhady zahrnují období s dostupnými měřeními od aktivace nové verze. Pro chybějící údaje panel zobrazuje pomlčku.

## Nabíjení a příprava auta

Wallbox podporuje solární nabíjení, nízký tarif, ruční start, stop a setpoint proudu. Při zapnutém Soláru i NT má přednost potvrzený stabilní solární přebytek. Při jeho nedostatku může HEM použít síť po 10 minutách potvrzeného nízkého tarifu. Pro síťový provoz přiřaď čerstvé měření zatížené fáze v A. Pro tři fáze přiřaď všechny tři. Proudový limit se vztahuje na každou přiřazenou fázi.

V **Nastavení → Spotřebiče → Wallbox · proud a náběh** nastav pro Solár, NT, Předehřev a Manuál vlastní maximum a prodlevu mezi kroky. Všechny relace začínají při 6 A a zvyšují proud po 1 A. Snížení podle dostupné rezervy probíhá hned. Po ukončení relace, odpojení, poruše nebo změně zdroje HEM obnoví 6 A, jakmile je dostupný setpoint a relace je potvrzeně vypnutá.

V **Nastavení → Spotřebiče → Wallbox · teplota měniče** můžeš zapnout omezení proudu z EPS. V **Entitách** přiřaď vnitřní teplotu měniče a v nastavení uveď hranice podle dokumentace měniče. Hranice obnovy musí být pod hranicí omezení a ta pod hranicí STOP.

Při připojeném vozidle lze povolit odběr na 10 až 60 minut, ihned nebo během následujících 24 hodin. HEM použije potvrzený zdroj, jehož rezerva pokryje odběr. Nabíjení i příprava ze sítě vyžadují nízký tarif. V **Nastavení → Spotřebiče → Wallbox** lze zapnout automatické otevření okna při startu klimatizace, pokud wallbox čeká nebo je pozastavený a relace ještě neběží. Klimatizaci spouští vozidlo. **Manuál** vypíná automatické spouštění relace, přepínání ATS a automatickou přípravu vozidla. Ručně vyžádaný start, stop, nastavení cílového proudu a časově omezená příprava zůstávají dostupné podle stavu zdroje, tarifu a měření.

V **Nastavení → Notifikace** vyber telefon a události wallboxu. Tlačítka v oznámení o připojení platí deset minut pro stejné připojení kabelu. Volba režimu vyžaduje správce Home Assistantu a zapnuté řízení HEM.

Pro wallbox přiřaď dostupnost kabelu, relaci, setpoint A, výkon a stav. Pokud zařízení vrací vlastní stavy, vytvoř šablonový senzor se stavy plug-in zařízení `plugged_in`, `idle`, `sleep`, `waiting`, `paused`, `charging`, `charged` nebo `fault`.
