# Provoz a chování

- Schéma kreslí přímou větev **Síť → ATS → Dům** vedle trasy **Výstup EPS měniče → ATS → Dům**. Pokud chybí potvrzená poloha ATS, čerstvé **Výstupní napětí EPS měniče** pod 10 V označí síťovou větev jako odhad. Animace toku vyžaduje kladnou hodnotu ze senzoru **Příkon celého domu na síťovém bypassu**. Při řízení se používá nezávislý snímač polohy ATS. Když je přepínač ATS nedostupný a výstup měniče má pod 10 V (vybitá baterie, přepínač bez napájení), HEM bere dům jako na síti: nabíjení a předehřev ze sítě běží podle pravidel, přepínači se povely neposílají. Pro provozní informaci přiřaď senzor **Provozní stav měniče**.
- Schéma zobrazuje dnešní výrobu FVE a samostatné hodnoty nabití a vybití domácí baterie. Pro baterii přiřaď senzory **Dnes nabito do domácí baterie** a **Dnes vybito z domácí baterie**.
- Budík EPS používá limit měniče a budík baterie měřené procento. Pro stupnici budíku FVE nastav rozsah ve W v nastavení Soláru a ATS. Karta vozidla vykreslí kabel podle senzoru připojení. Tok energie použije měřený příkon nebo stav nabíjení, pokud je příkon nedostupný.
- V **Nastavení → Spotřebiče** lze rozbalit kartu zásuvky, spínače, termostatu, odvlhčovače, ventilátoru nebo světla. Karta používá přiřazený příkon, stav programu, denní energii a motohodiny z Home Assistantu podle dostupných entit.
- Režimy jsou **Jen sledovat**, **Ručně**, **Podle přebytků FVE**, **Podle pravidel** a **Jen ochrana EPS**. V pravidlech nastavíš spouštěče, podmínky, akci a chování při běžícím časovači. Pro bazénový časovač přiřaď existující entitu `timer`, která přes automatizaci ovládá spínač čerpadla.
- Blokace může pozdržet start, ukončit běh nebo povolit návrat po uvolnění podmínky. Při ochraně EPS smí HEM zátěž odstavit podle nastavení a dostupných měření.
- Při přidělování výkonu rozhoduje dostupná rezerva a při souběhu má přednost běžící zátěž.
- Přepínač **Aktivní řízení HEM** je nahoře v Nastavení. Spotřebiče dříve vyňaté z řízení prioritou +3 se převedou do režimu **Jen sledovat**.
- Klimatizaci auta lze přiřadit jako entitu `climate` nebo `binary_sensor`. HEM zobrazuje stav. Měřicí role v panelu filtrují odpovídající veličinu podle jednotky a dostupné třídy zařízení.
- U staršího měření zásuvky Přehled zobrazuje poslední hodnotu a její stáří. Pro automatické rozhodování dál platí kontrola čerstvosti.
- Pod schématem toků běží **řádek zpráv**. Nejdřív jsou varování, potom události s časem od nejbližší a nakonec současný stav. Zprávy se střídají s plynulým prolnutím, dvě, které se vejdou na jeden řádek, se ukážou vedle sebe; po najetí myší nebo dotyku zůstane ta zobrazená. Na kartě Topení je hned za varováními seznam otevřených oken.
  - Události: kdy domácí baterie dojde nebo bude plná (z průměru posledních 10 minut a zadané kapacity), začátek nabíjení baterie ze sítě podle pravidel, začátek a konec nízkého tarifu, nabíjení auta, ohřev bojleru, spotřebiče spouštěné podle hodin a východ slunce s předpovědí na zítra.
  - Časy se znakem ≈ jsou odhady. Pravidla závislé na čidlech (okno, teplota, přebytek) se předem odhadnout nedají, a proto v řádku nejsou.
- Karta **Spotřebiče** je seznam: každý spotřebič má řádek s kresbou, názvem, stavem, příkonem, kWh a cenou. Nahoře je, kolik jich běží a dnešní součet. Bez zvoleného řazení jdou nejdřív ty, co **právě běží**, pak **v klidu** a **vypnuté**. Klepnutí otevře kartičku: velké číslo (kolik zbývá, jinak příkon), dnešní údaje, poslední běh, příkon za 24 hodin, 7 dní a ovládání.
- Každý typ spotřebiče má vlastní kresbu HEM. Hýbe se, jen když spotřebič odebírá přes 5 W; v **úsporném zobrazení** stojí. Vlastní ikona zadaná u spotřebiče má přednost.
- **Poslední běh** má v okně každý spotřebič s měřením příkonu: kdy běžel, jak dlouho, kWh a Kč. Běh kratší než minutu se nepočítá a přestávka do 2 minut ho nepřeruší.
- **Pračka, sušička, myčka** (a spotřebiče se zapnutým **Počítat cykly**): místo toho se ukazuje cyklus, jak dlouho běží a kolik asi zbývá (odhad z posledních až 7 cyklů), i na dlaždici. Pauzy v programu cyklus nepřeruší (pračka do 10 minut, sušička 5, myčka 15) a běh kratší než 10 minut se nepočítá.
- **Nastavení → Ceny**: elektřina a plyn mají každý svůj rámeček. Ceník se zadává jako na faktuře (bez DPH, Kč/MWh a Kč/měsíc) a má datum platnosti; změnu cen přidej jako **Nový ceník**.
  - HEM z něj vytvoří senzory ceny VT, NT a aktuální ceny, počítadla odběru ze sítě VT a NT a senzor úspory. Tlačítko **Propsat do Energie** je v Energii Home Assistantu nastaví jako dvě přípojky ze sítě.
  - Z ceníku plynu vznikne senzor `sensor.smart_energy_gas_price` (Kč za m³). **Propsat do Energie** v rámečku Plyn ho dá plynoměru v Energii místo pevné ceny. Kde je propsáno, tlačítko zmizí a je vidět, co Energie dnes spočítala.
  - Plyn má také **Vyúčtování a zálohy** a **Spotřebu po měsících**. Bez zadaného odečtu se vyúčtování počítá do dneška podle plynoměru. Měsíce se berou z historie plynoměru v Home Assistantu, nejvýš rok zpátky.
  - Bez hlavního elektroměru je odběr ze sítě odhad (spotřeba domu na síti, auto na síti a nabíjení domácí baterie). Přesné vyúčtování dávají odečty elektroměru v části **Vyúčtování a zálohy**.
  - Úspora po měsících se bere z měřičů solárů a baterie v Energii a z ceníku pro daný měsíc.
- Kliknutím na **Sledované** v Přehledu otevřeš spotřebu zařízení: **Dnes** z měření HEM, **Měsíc** a **Rok** z hodnot uložených v Energii Home Assistantu, včetně soláru, baterie a sítě. Křížkem vyřadíš druhé měření téhož spotřebiče a tlačítkem pod seznamem ho vrátíš.
- Zařízení z Energie, které HEM ještě nezná a má jeden ovládací spínač, se nabídne v **Nastavení → Spotřebiče** mezi nalezenými a přidá se jako **Jen sledovat**.

- Karta **Topení** má dole vlastní lištu: počasí a teploty na dnešek a zítřek, program topení, ohřev vody a dnešní spotřebu. Předpověď bere z entity počasí v Home Assistantu.
- V **Přehledu** otevřeš podrobnosti kliknutím na kartu soláru, wallboxu, bojleru nebo topení. Karta bojleru přebírá režim, stav ohřevu a presety z termostatu. Teplotu řídí termostat. Automatika HEM může pozastavit ohřev kvůli prioritám nebo ochraně EPS a následně obnovit režim, který sama přerušila.
- Když v nízkém tarifu bojler opravdu topí (volbou NT nebo tlačítkem ON) a auto se nenabíjí ze slunce, HEM se zapnutým automatickým přepínáním ATS přepne dům na síť. Vrátí ho 10 minut po dotopení nebo s koncem tarifu. Nepřepne, když slunce na bojler stačí, když by dům s bojlerem překročil proudový limit sítě (rezerva se tady nepřičítá) nebo je dům přepnutý ručně.
- V **Nastavení → Spotřebiče** jsou samostatné skupiny pro wallbox, bojler a zásuvky. **Solár a ATS** obsahuje společné limity, ochranu EPS, přepínání a interpretaci alarmu. **Entity** slouží k přiřazení snímačů.
- Pro ochranu EPS nastav limit, rezervu a dobu stabilního návratu. Volitelně přiřaď číselný a textový senzor alarmu. Každý seznam kódů nebo přesných textů odděluj středníkem. Namapovaná porucha vyvolá ochranu, neznámý stav blokuje přidání zátěže na EPS. Ochranu domácí baterie zajišťuje měnič. K zobrazení směru toku baterie použij W nebo kW s kladnou hodnotou pro nabíjení. Kladný výkon sítě znamená odběr.
- ATS vyžaduje nezávislý snímač skutečné polohy, ověřený význam obou poloh a ověřené hardwarové blokování zdrojů. Přepnutí čeká na klid wallboxu a potvrzení polohy. V okně **Solár a ATS** jsou tři přepínače: **Relé sítě** (ON / RULES / OFF), **Nabíjení** domácí baterie ze sítě (ON / RULES / OFF) a **Dům (ATS)** (SÍŤ / RULES / MĚNIČ). RULES nechává rozhodnutí na pravidlech, ostatní polohy platí, dokud je nezměníš. ON u relé jen sepne relé; když relé samo vypadne, HEM ho znovu nesepne. ON u nabíjení nabíjí hned v rámci proudového limitu sítě s předností auta a skončí při 100 %. U systému bez ATS nastav pevný zdroj.
- Zapnuté řízení umožňuje povely podle jednotlivých režimů **Auto / Ručně**. Před zapnutím vypni původní automatizace ovládající stejné entity. **Protokol** uchovává 1000 posledních povelů a změn nastavení provedených přes panel. Zobrazíš vše, jen **Nastavení**, nebo jen **Aktivity**.
- Pro nové zásuvky HEM navrhne jednoznačně nalezený senzor příkonu. Prahy ikon jsou ve W, dosvit v sekundách. Při prahu 0 W se bez aktuálního měření může použít stav zásuvky. Výchozí práh nových zásuvek je 10 W.
- Denní hodnoty čerpají z přiřazených denních měřidel výroby FVE, wallboxu a bojleru. Spotřeba počítaná integrací z příkonu je označená **≈**. Odhady zahrnují období s dostupnými měřeními od aktivace nové verze. Pro chybějící údaje panel zobrazuje pomlčku.

## Slabší zařízení

Panely se překreslují nejvýš jednou za sekundu, krátce po dotyku častěji, nikdy však bez mezery. Okna karet na dashboardu se připraví dopředu, když je stránka v klidu, a zůstávají v paměti. Protokol ukáže 100 nejnovějších záznamů, starší na tlačítko. Na Androidu 9 a starším se samy vypnou animace; na každém zařízení se to dá přepnout v Nastavení → Solární systém → Nastavení systému → Úsporné zobrazení.

Tamtéž se pro každé zařízení zvlášť vybírá vzhled karet (Původní, Neon modrý, Neon fialový, Neon smaragdový, Sklo) a počasí za jejich obsahem (podle počasí venku, vločky, déšť, slunce). V úsporném zobrazení se počasí neukazuje.

U klimatizace auta se ukáže vločka, když na autě může být námraza: venku je nejvýš 0 °C, nebo nejvýš 3 °C a vlhko (alespoň 80 %) či sněží a neprší. Berou se čidla domu, jinak počasí z Home Assistanta.

## Topení

- Karta ukazuje jen údaje, které kotel nebo čerpadlo posílá. Ohřev vody má přednost před topením: když běží obojí, karta ukáže ohřev.
- Klepnutím otevřeš detail: všechny údaje, graf vybrané hodnoty za 6 hodin až 3 dny, cenu tepla, spotřebu po měsících, údržbu a události. Graf bere data z historie Home Assistantu.
- Spotřeba se počítá od zapnutí topení z přírůstku plynoměru (u čerpadla a elektrokotle elektroměru). Krátký pokles nebo výpadek měřiče nic nepřičte. Nový měřič, který začíná od nuly, HEM přijme po hodině.
- Cena tepla je cena plynu za kWh dělená účinností, u čerpadla cena elektřiny dělená topným faktorem (COP). Stálé platby v ní nejsou.
- **Vodu teď levněji ohřívá:** kotel (čerpadlo) vyhraje, jen když posílá údaje, má zapnutý ohřev, drží vodu teplou a HEM zná obě ceny. Jinak platí spirála.
- **Regulace:** základ je topná křivka: čím větší zima, tím teplejší voda. K ní HEM přičte opravu podle teploty doma: jak daleko je od cíle, co se naučil za poslední hodiny a tlumení, aby se doma nepřetopilo. Vše vidíš v detailu v bloku Regulace.
- **Nad cílem se netopí:** když jsou všechny řídicí teploty o 0,3 °C nad cílem, kotel stojí, dokud některá neklesne zpět na cíl, a to nejméně 30 minut, aby hořák zbytečně nestartoval. Když teplota spadne o 0,3 °C pod cíl (program ho zvedl), nečeká.
- **Malá potřeba tepla:** když kotel přehřívá vodu i na nejnižší výkon, HEM přejde na delší zátopy s přestávkami, u plynu nejvýš dva za hodinu (elektrokotel a dálkové teplo tři, čerpadlo jeden).
- **TH zóny s vlastním termostatem:** každá má svůj cíl a rozhoduje ta, která potřebuje nejteplejší vodu. DOMA řídí hlavní teplotu doma podle její osy, PRYČ sníží i teplotu zón.
- **PRYČ** není vlastní teplota, ale posun dolů od teploty DOMA podle programu (např. −0,3 °C), nikdy nahoru.
- **Pohyb v zóně:** zóně můžeš přidat čidlo pohybu a prodlevu v minutách. Po té době bez pohybu je zóna v režimu PRYČ a zóny v průměru domu sníží i cíl kotle svým dílem. V noci, kdy program drží základní teplotu, se pohyb nepočítá, aby spícím teplota neklesla ještě níž. U zóny lze volbu **Pohyb ovlivní i kotel** vypnout: pak se ztlumí jen její hlavice.
- **Pohyb v domě:** na kartě **TH zóny** můžeš vybrat čidlo pro celý dům (jinak se bere ze všech zón) a dobu, po které je dům prázdný. Se zapnutým přepnutím na PRYČ se pak ztlumí celý dům.
- **Návrat z PRYČ:** když se po zmáčknutí PRYČ za nastavenou dobu (výchozí 15 minut) něco nově pohne, topení se samo vrátí na DOMA. Pohyb při odchodu se tak nepočítá. Dá se vypnout.
- **OKNO:** při otevřeném okně se netopí naplno, drží se jen nastavená teplota pro okno (např. 16 °C). Tlačítko ukazuje **OKNO** nebo **OKNA** a počet otevřených.
- **Dovolená:** v části **Stupně a časový program** vyplň od, do a teplotu. Po dobu dovolené platí ta teplota.
- **Předstih:** HEM začne měnit teplotu dřív, aby byla v čas z programu hotová, nahoru i dolů. Jak rychle se dům ohřívá a chladne, si měří sám. Dá se vypnout.
- **Ovládání kotle:** v okně **Topení** jde měnit nastavení kotle, které nabízí EMS-ESP (povolení topení, výkon hořáku, hystereze, čerpadlo). Mění se přímo v kotli. Údaje v přehledu jsou pod ikonami, název se ukáže po najetí myší.
- **Ovládání:** klepni na kotel v obrázku karty Topení. Nahoře v okně **Topení** je termostat s režimy DOMA, PRYČ, OKNO a OFF (OKNO svítí samo, když je okno otevřené), stupně a časový program. Pod ním v **Regulaci** vidíš, z čeho se skládá povel kotli. Program je denní osa, klepnutím na úsek ho změníš. Osy domu a všech zón s hlavicemi jsou pohromadě na kartě **TH zóny**. Když je regulace vypnutá, zapneš ji tam tlačítkem **Zapnout řízení topení**.
- **TH zóny:** klepni na radiátor v obrázku karty Topení. V okně **TH zóny a hlavice** vidíš teplotu, vlhkost a okno každé zóny. Zóna s hlavicemi tu má i termostat: − a + mění teplotu ručně, **DOMA** se vrátí k programu zóny a **OFF** přestane topit. Níže nastavíš časovou osu, čidla a hlavice, stejně jako na kartě **TH zóny** v Nastavení.
- **Časový program:** tlačítko **DOMA** topí vždy podle něj. V zadaných hodinách platí jejich teplota, jinak základní. Bez programu drží DOMA jednu teplotu. Když se dva časy překrývají, platí ten, který začal později. Čas s koncem dřív než začátkem běží přes půlnoc. Ruční změna vydrží do další změny programu, PRYČ a OFF do odvolání.
- **Plyn na topení a na vodu:** plynoměr měří jen celek. HEM ho dělí podle toho, jak dlouho a jakým výkonem hořák od posledního pohybu plynoměru topil a ohříval vodu. Je to odhad.
- **OFF** znamená netopit. HEM dál hlídá mráz: pod 6 °C doma zatopí. Teplou vodu regulace nemění.
- **Výpadky:** bez teploty doma topí HEM podle počasí, bez venkovní teploty počítá po 6 hodinách s 0 °C. Když 10 minut chybí obojí, přestane topit a upozorní. Čidlo, které se 6 hodin neozvalo, se bere jako chybějící.
- **PWM výstup:** `binary_sensor.smart_energy_heating_pwm` se v každém cyklu zapne na tak velkou část času, kolik tepla je potřeba, `sensor.smart_energy_heating_demand` je totéž v procentech (100 % odpovídá nejvyšší teplotě vody). Automatizace může podle výstupu spínat relé, ventil nebo přímotop. Když regulace neběží, výstup je vypnutý. Při pádu Home Assistantu ale relé zůstane, jak bylo, proto u topidla měj i vlastní pojistku (termostat nebo časovač v relé).
- **Vypnutí:** při vypnutí regulace nebo Řízení HEM, zastavení Home Assistantu a chybě HEM zruší svůj povel (pošle 0). Bez termostatu na zdi pak kotel netopí. Při náhlém pádu Home Assistantu HEM povel zrušit nestihne, jeho konec pak záleží na kotli.
- **Termostat na zdi**, který kotel také řídí, povel HEM přepíše. HEM na to po pár minutách upozorní.
- Porucha se oznámí při novém kódu. Kód bez označení na displeji (například `--(2964)`) je jen informace a zapíše se do událostí. Výpadek údajů se oznámí po 10 minutách.
- Senzory: `sensor.smart_energy_heating` (stav), `sensor.smart_energy_heat_price` (Kč za kWh tepla) a `sensor.smart_energy_heating_cost` (Kč za palivo od zapnutí).
- V Událostech topení je začátek i konec topení a ohřevu vody, u konce i jak dlouho běžely.
- Události posílá HEM na sběrnici jako `smart_energy_heating_message` s poli `kind` a `text`. Dokud není načtená stará integrace, posílá je i pod jejím názvem `ems_esp_boiler_monitor_message`, takže tvoje automatizace fungují dál.

## Vlhkost v TH zónách

Zóna s teploměrem a vlhkoměrem počítá, kolik gramů vody je v m³ vzduchu uvnitř a venku (venkovní čidlo nebo počasí), a radí s oknem: **Vyvětrej** (3 až 10 minut podle teploty venku), **ještě N min**, **Zavři okno**, **Teď nevětrej** nebo kdy se zeptá znovu. Posledních pět větrání si zapamatuje.

Odvlhčovač vybereš v nastavení zóny. Po zaškrtnutí **HEM ho spíná podle této zóny** rozhoduje jen zóna:

- cílová vlhkost, případně jiná v jednom denním okně,
- ze slunce suší níž, v drahém proudu až od nastavené meze,
- nesuší při otevřeném okně, teplu venku nebo plné nádobce (čidlo je nepovinné),
- nad mezí proti plísni suší i v drahém proudu,
- mezi přepnutími nechá 10 minut; otevřené okno a plná nádobka vypnou hned.

Pravidla u spotřebiče se po tu dobu nepoužívají, zůstávají uložená a po odškrtnutí zase platí. Ochrana při přetížení a ruční ON/OFF platí dál. Jiný regulátor téhož odvlhčovače v Home Assistantu je potřeba vypnout.

Dlaždice zón ukazují teplotu, vlhkost, radu a stav odvlhčovače; po klepnutí se otevře karta zóny.

Pod teplotou má zóna s odvlhčovačem na časové ose řádek vlhkosti (jiný cíl na část dne) a zóna s klimatizací řádek klimatizace.

**Klimatizace:** v zóně vyber entitu `climate` a zaškrtni, zda ji HEM spíná. Chladí na nastavenou teplotu, ze slunce na nižší, v drahém proudu až od 28 °C; suší jen v zóně bez spínaného odvlhčovače; s otevřeným oknem se vypne. Co zapneš ručně, HEM nevypíná. Topení klimatizací HEM neřídí.

**Upozornění:** zaškrtneš-li je v zóně, telefon dostane zprávu o vhodném větrání (vlhkost od 65 %, mezi 7 a 22 hodinou, nejvýš třikrát denně) a o plné nádobce odvlhčovače.

Dlaždice zón jdou přidat i na plochu kartou „HEM · TH zóny“.

## Nabíjení a příprava auta

Wallbox podporuje solární nabíjení, nízký tarif a tlačítko ON pro nabíjení hned. Při zapnutém Soláru i NT má přednost potvrzený stabilní solární přebytek. Při jeho nedostatku může HEM použít síť po 10 minutách potvrzeného nízkého tarifu. Pro síťový provoz přiřaď čerstvé měření zatížené fáze v A. Pro tři fáze přiřaď všechny tři. Proudový limit se vztahuje na každou přiřazenou fázi.

V **Nastavení → Spotřebiče → Wallbox · proud a náběh** nastav pro Solár, NT, Předehřev a ON vlastní maximum a prodlevu mezi kroky. Všechny relace začínají při 6 A a zvyšují proud po 1 A. Snížení podle dostupné rezervy probíhá hned. Po ukončení relace, odpojení, poruše nebo změně zdroje HEM obnoví 6 A, jakmile je dostupný setpoint a relace je potvrzeně vypnutá.

V **Nastavení → Spotřebiče → Wallbox · teplota měniče** můžeš zapnout omezení proudu z EPS. V **Entitách** přiřaď vnitřní teplotu měniče a v nastavení uveď hranice podle dokumentace měniče. Hranice obnovy musí být pod hranicí omezení a ta pod hranicí STOP.

Při připojeném vozidle lze povolit odběr na 10 až 60 minut, ihned nebo během následujících 24 hodin. HEM použije potvrzený zdroj, jehož rezerva pokryje odběr. Když je dům na měniči a slunce na přípravu minutu nestačí, HEM se zapnutým automatickým přepínáním ATS přepne celý dům na síť a po skončení okna ho vrátí na měnič. Nepřepne, když by dům s 6 A pro auto a rezervou překročil proudový limit sítě, když ještě nezná spotřebu domu nebo když je přepínač **Dům** nastavený ručně. Automatické nabíjení ze sítě vyžaduje nízký tarif, příprava vozidla bere ze sítě v kterémkoli tarifu; tlačítko **ON** nabíjí hned a bez dostatku slunce bere ze sítě i ve vysokém tarifu. V **Nastavení → Spotřebiče → Wallbox** lze zapnout automatické otevření okna při startu klimatizace, pokud je wallbox v klidu (i uspaný) a relace ještě neběží. Klimatizaci spouští vozidlo. Cenu elektřiny ze sítě ukládá HEM pro každé zařízení do senzoru v Kč (`sensor.smart_energy_<zařízení>_cost`), takže ji Home Assistant drží v databázi stejně jako kWh; energie ze slunce a z baterie stojí 0 Kč a za dobu před vznikem senzoru cena není. Bere-li si měnič proud ze sítě, když napájí dům (podle **Proudu na vstupu měniče** nebo výkonu sítě), počítá se tato část jako odběr ze sítě v tarifu VT nebo NT, v ceně i ve statistice nabíjení a ohřevu. U kWh je jedna částka: zaplaceno ze sítě minus úspora, tedy energie ze slunce a z baterie oceněná tarifem, který v tu chvíli platil. Záporná (například **−8 Kč**) znamená, že solár ušetřil víc, než stála síť. Jen dnešní celkový součet spotřebičů (pod **Sledované** a řádek **Celkem** v přehledu Dnes) je rozepsaný: **0,1 · −0,3 Kč** je zaplaceno ze sítě a ušetřeno. Obě složky se ukládají zvlášť, úspora do `sensor.smart_energy_<zařízení>_savings`. Přepínač **Automatika wallboxu** je v **Nastavení → EV**. Vypnutá zastaví automatické spouštění relace, přepínání ATS a automatickou přípravu vozidla.

V **Nastavení → Notifikace** vyber telefon a události wallboxu. Oznámení obsahují čas a u konce nabíjení i délku a nabité kWh. Tlačítka v oznámení o připojení platí deset minut pro stejné připojení kabelu. Volba režimu vyžaduje správce Home Assistantu a zapnuté řízení HEM.

Pro wallbox přiřaď dostupnost kabelu, relaci, setpoint A, výkon a stav. Pokud zařízení vrací vlastní stavy, vytvoř šablonový senzor se stavy plug-in zařízení `plugged_in`, `idle`, `sleep`, `waiting`, `paused`, `charging`, `charged` nebo `fault`.

- **Grafy:** podtržené údaje v oknech Solár, Auto a TH zóny po kliknutí ukážou graf historie; u topení stačí kliknout na dlaždici.
