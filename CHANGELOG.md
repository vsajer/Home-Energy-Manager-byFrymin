# Změny

## 7.7.0

- Hlídání čidel a zařízení: když něco, na čem HEM stojí, 15 minut neodpovídá (nebo teploměr či vlhkoměr 12 hodin nic nenahlásí), dostaneš jedno konkrétní upozornění. Ukáže se i na kartě topení a nad TH zónami. Vypnout jde v Upozorněních topení.
- Povaha AI (Vyhodnocení → Rada od AI): přátelská, vtipná, profesionální, stručná nebo komorník.
- S AI chodí upozornění pokaždé trochu jinak napsaná; čísla a jména zůstávají. Poruchy a jiná naléhavá upozornění se nepřepisují. Vypnout jde tamtéž. Texty upozornění přitom jdou do Googlu.
- Věty nad TH zónami radí za celý dům: soláry, domácí baterie, tarif, spotřebiče, topení i větrání. Baterii auta neuvádějí a AI ji ani nedostane.
- Věty vždy jmenují konkrétní místnost nebo zařízení, neurčité se zahodí.
- Nová volba karty „Jak se věty mění“: rotující text, přeblikávání, nebo všechny najednou.
- Hlasová výzva k větrání řekne i vlhkost v místnostech.

## 7.6.2

- Věty od AI o domě: když dům jede ze sítě, dostane AI skutečný odběr domu, ne nulu z měniče.

## 7.6.1

- Věty od AI o domě: odpověď v jednom odstavci se rozdělí na jednotlivé věty a neuseknou se.
- HEM se AI ptá nejdřív 5 minut po startu, až čidla něco hlásí.

## 7.6.0

- Věty od AI o domě: nad TH zónami na nástěnce běží krátké věty o tom, jak na tom dům je, co se zlepšilo nebo zhoršilo a co se vyplatí udělat. AI je obnovuje v 7, 10, 13, 16 a 19 h (chce zapnutou AI ve Vyhodnocení). Klepnutím se ukážou všechny, vypnout jdou v nastavení karty. Do Googlu se k tomu posílají i názvy místností s teplotou, vlhkostí a okny.
- Otevřené i zavřené okno se na kartě TH zón ukáže hned. Topení dál čeká podle nastavené doby.
- Doporučená délka větrání se počítá z vlhkosti, teploty uvnitř a venku a z větru: jen tak dlouhá, jak je potřeba (3 až 15 minut).
- I kratší větrání (od 1 minuty) se počítá a HEM pak 4 hodiny neradí větrat znovu.
- AI v denním vyhodnocení vidí i větrání: jak trvalo dlouho a co udělalo s vlhkostí.
- U TH zóny jde rozkliknout i voda ve vzduchu: graf doma a venku za 6 h, 24 h nebo 3 dny.

## 7.5.1

- Upozornění už nechodí jedno za druhým: co přijde během 5 minut, přijde jako jedna zpráva. Poruchy, varování a výzva po připojení auta chodí hned. Dobu změníš v EV → Oznámení (0 = hned).
- Denní vyhodnocení má vlastní záložku Nastavení → Vyhodnocení, i s klíčem pro AI. Týká se celého domu a běží i bez zapnutého topení.
- Nové nastavení topení „Pak znovu topit, až klesne pod cíl o“: po překmitu počká, dokud teplota neklesne pod cíl.
- Vyhodnocení bere v úvahu vítr: řekne, když foukalo víc než obvykle.
- Blesk na baterii svítí jen při nabíjení.
- Rozkliknutý rámeček převezme barvu okraje karty.

## 7.5.0

- AI pomáhá i se spotřebou: denní vyhodnocení vidí elektřinu domu, odběr ze sítě a jeho cenu a kolikrát se který spotřebič zapnul.
- Navrhnout umí prioritu auta a bojleru a u řízených spotřebičů prioritu, nejkratší chod a nejkratší pauzu. Vždy jen jednu změnu po malém kroku a až po tvém potvrzení.
- Spotřebiče jen v režimu ochrany měniče a ochrany samotné AI nemění.
- Když se po přijaté změně spotřeby zdraží elektřina ze sítě, HEM navrhne ji vrátit.
- Vyhodnocení upozorní na dražší den než obvykle a na spotřebič, který spíná mnohem častěji.

## 7.4.2

- Oprava: Gemini s klíčem od Googlu neodpovídalo včas. HEM teď volá Google stejným způsobem jako integrace v Home Assistantu a používá rychlý model gemini-3.1-flash-lite.
- Důvod odmítnutí od Googlu se ukáže i tam, kde dřív zůstal jen číselný kód.

## 7.4.1

- Klíč od Googlu jde vyzkoušet tlačítkem; po uložení se vyzkouší sám. Přijatý klíč ukáže pod polem „Klíč je platný“.
- Odmítnutý klíč nebo dotaz řekne důvod od Googlu (bez klíče v textu).
- Jasnější popisek: uložený klíč se z bezpečnostních důvodů neukazuje.

## 7.4.0

- Instalace a „Přenastavit“ samy navrhnou entity podle panelu Energie, zařízení, jednotek a názvů. U každého návrhu je důvod a nic se neuloží bez potvrzení.
- Nepovinný klíč od Googlu (Gemini): AI poradí jen s poli, u kterých si HEM není jistý.
- Denní vyhodnocení v kartě topení: co se proti obvyklému stavu domu zlepšilo nebo zhoršilo a návrh úpravy nejkratšího běhu kotle nebo překmitu. Tlačítkem Použít se rovnou nastaví, po týdnu se zkontroluje výsledek.
- Volitelná rada od AI k dennímu vyhodnocení (klíč v nastavení topení, jinak AI vybraná v Home Assistantu).

## 7.3.0

- Regulace topení: u plynu jde nastavit nejkratší běh a pauzu hořáku a překmit nad cíl. Kotel pak jede jeden dlouhý běh a potom odpočívá, místo mnoha krátkých startů.

## 7.2.1

- Oprava: po 7.2.0 se nenačetl seznam spotřebičů.
- Spotřebiči, který spíná TH zóna, zůstane i jeho počítadlo energie.

## 7.2.0

- Baterie na hlavní dlaždici ukazuje, kdy bude plná, nebo kdy asi dojde.
- U spotřebiče jde zadat i celkové počítadlo energie; dnešek si HEM spočítá sám.
- Pole energie nabízí jen čidla v Wh, kWh a MWh.

## 7.1.3

- Plnou nádobku hlásí Pravidla upozornění i u odvlhčovačů bez čidla, odhadem z příkonu.

## 7.1.2

- Hlášení o plné nádobce přijde jen poté, co odvlhčovač předtím sušil, a jen jednou.

## 7.1.1

- Oprava: hlášení (např. plná nádobka) se vyhodnocují i u odvlhčovačů, které spíná TH zóna.
- Učení watty jen zvyšuje, nikdy nesnižuje pod zadanou hodnotu.

## 7.1.0

- **Učení z příkonu:** hlášení, která čekají na nízký příkon, si watty a dobu čekání dolaďují podle spotřebiče, poprvé z historie posledních deseti dní.
- **Nová hlášení:** odvlhčovač s asi plnou nádobkou, nahřátá trouba.
- **Pravidla upozornění:** víc TH zón v pravidle, zařízení se vybírají jen v pravidlech, vždy aspoň jedno pravidlo.
- **Hlasové satelity** (např. tablet s Kiosk Satellite) umí mluvit.
- **Dlaždice TH zóny:** jednodušší značka stáří větrání.

## 7.0.0

- **Pravidla upozornění:** nové menu pod „Pohyb v domě“. U každého pravidla si nastavíš TH zónu, dny, čas, situaci (libovolné zařízení nebo čidlo), čeho se týká, kam poslat a kde říct nahlas. Bez zařízení HEM mlčí.
- **Hlas:** tablet, telefon nebo reproduktor řekne, kdy je dobré vyvětrat a kdy už je vyvětráno. Ohleduplně: jen když je někdo tady, jednou větou za všechny místnosti, nejvýš třikrát denně.
- **Graf bez měřiče:** příkon za 24 hodin se kreslí z virtuálního odhadu.
- **Dlaždice TH zóny:** symbol okna a stáří posledního větrání.

## 6.14.0

- **PRYČ řídí časová osa:** každý záznam topení, vlhkosti i chlazení má volbu „PRYČ povoleno / zakázáno“ a vlastní posun, kladný i záporný. Platí pro hlavice, kotel, klimu, odvlhčovač, ventilátor i přímotop s regulátorem. Přepínače PRYČ z nastavení zmizely.
- **Hodiny:** velký čas nad schématem energie.
- **Ostatní:** bez skutečného měření domu ukazuje nulu.
- **Ikony TH zón:** vlastní a pohyblivé, když zařízení běží; nový obrázek kotle.

## 6.13.0

- **Baterie:** u domácí baterie i u auta je vidět, kolik kWh v ní je z celé kapacity; u auta i odhad skutečné kapacity z nabíjení.

## 6.12.2

- **Nabití auta:** cílová hodnota nabíjení je na baterii vyznačená tenkou červenou linkou.

## 6.12.1

- **Přehled spotřebičů:** nahoře běžící, pak v klidu a vypnuté; v každé skupině je první ten, který dnes spotřeboval nejvíc kWh.
- **Karta Spotřebiče na nástěnce:** zadaný počet sloupců se teď vejde, řádky se kvůli němu mohou zúžit.

## 6.12.0

- **Nový vzhled baterií:** domácí baterie i baterie auta je prostorový hranol z deseti plátků. Svítící plátky ukazují nabití, stříbrné volné místo; u auta bílá linka značí nastavený limit.

## 6.11.1

- **Kotel v okně zóny:** když netopí, píše „netopí“ místo „0 °C“ a má graf teploty vody.
- **Hlavice:** dokud kotel netopí, je u povelu napsáno proč nic nedostávají.

## 6.11.0

- **Okno TH zón je jen pro čtení:** hodnoty, stav a grafy. Zóny se nastavují v Nastavení → TH zóny; ruční tlačítka z okna zmizela.
- **Zařízení zóny jako ikony:** regulátor, hlavice, ventilátor nebo odvlhčovač, klimatizace a kotel stojí vedle sebe. Po kliknutí se ukáže, co jim HEM posílá, co zařízení hlásí, a graf.
- **Teplota po 0,1 °C:** v časové ose, na termostatech HEM, u dovolené, otevřeného okna i chlazení. Hlavice a klimatizace dostávají hodnotu v krocích, které samy umí.

## 6.10.0

- **Počasí v úsporném zobrazení:** jde vybrat i na starém tabletu, ukáže se jako nehybný obrázek.
- **Pohyb na slabém zařízení:** nový přepínač v Nastavení systému zapne pohyblivé počasí a proudění energie i v úsporném zobrazení.

## 6.9.1

- **Karta TH zóny:** zadaný počet sloupců se teď vejde, dlaždice se kvůli němu mohou zúžit (dřív se při šesti zónách šestá zalomila a byla schovaná).
- **Po aktualizaci:** stránka, která zůstala otevřená na staré verzi, to sama řekne a nabídne obnovení.

## 6.9.0

- **Koupelnový ventilátor a odsavač v TH zóně:** u spotřebiče tohoto typu se vybírá TH zóna jako „Pravidlo 1“, stejně jako u odvlhčovače nebo rekuperace.
- **Název:** takové zařízení se v zóně jmenuje „Ventilátor“, ne „Rekuperace“.

## 6.8.1

- **Dlaždice TH zón:** ve vyšší kartě jsou hodnoty uprostřed a rada dole; na nástěnce dlaždice vyplní celou šířku.

## 6.8.0

- **Jeden vzhled:** všechna okna se zavírají stejným křížkem a záhlaví má barvu vzhledu; seznam spotřebičů stojí na panelu jako vnitřky ostatních karet.
- **Karta TH zón** vyplní výšku řádku a na nástěnce má stejný rámeček jako na přehledu, takže přes ni neprosvítají karty pod ní.
- **Bojler:** názvy údajů se nelámou uprostřed slova.
- **Protokol:** uložení nastavení je sbalené pod „podrobnosti“.
- **Mobil:** hodiny na časové ose se nepřekrývají; v okně zóny není název dvakrát.

## 6.7.0

- **Ticho:** u zařízení, které zónu ztiší (třeba televize), si vybereš stavy, při kterých ticho platí.
- **TH zóny:** zařízení v zóně a tabulka SOLAR / NT / VT se rozbalí až s časovou osou zóny.
- **Karta TH zón** na přehledu je postavená jako ostatní karty.

## 6.6.0

- **Časové osy jsou záznamy:** každý platí od svého času až do dalšího, i přes půlnoc. Základní teplota ani vlhkost už není. Dřívější úseky se převedou samy.
- **V ose je teplota, vlhkost, ON/OFF nebo OFF**, od pevného času nebo od východu či západu slunce s posunem.
- **Čas klidu** nahrazují záznamy OFF; dřívější nastavení se převede.
- **Spotřebiče mají časovou osu ON/OFF.** HEM přepne v čase záznamu, ruční přepnutí mezi tím nechá být.
- **Dlaždice TH zóny** ukazuje, co dělají hlavice; po kliknutí se otevře jen ta zóna.
- **Okna a pohyb v domě** jsou v nastavení sbalené pod nadpisem.
- **Karta TH zón** vypadá jako ostatní karty.

## 6.5.0

- **Čas klidu TH zóny:** od–do, nebo dokud běží třeba televize. Odvlhčovač, rekuperace i klimatizace v té době stojí; ruční zapnutí má přednost.
- **TH zóny na hlavním přehledu** jako samostatná karta.
- **Rekuperaci může řídit TH zóna** (spínač nebo ventilátor): běží, když je vlhkost nad cílem a venku je sušší vzduch.
- **Ovládací entita spotřebiče** je vidět a jde vyměnit, TH zóna přejde na novou s ní.
- **Spotřebiče v TH zóně** se přiřazují a odebírají už jen ve Spotřebičích (Pravidlo 1).
- **Upozornění TH zóny** může chodit na vlastní zařízení.
- Tlačítka ON / AUTO / OFF u odvlhčovače reagují hned.
- **Porucha měniče** má v přehledu přednost před varováním; u přetížení HEM napíše, co pomůže.

## 6.4.1

- **Změna typu spotřebiče přenastaví všechno:** Pravidlo 1, nastavení hlavice, ikonu i pravidla. Když nový typ nemá regulátor (třeba mikrovlnka), spotřebič se vyřadí ze své TH zóny a řekne ti to.
- „Nastavení hlavice“ se ukazuje jen u termostatické hlavice.

## 6.4.0

- **TH zóny už zařízení nevybírají.** V zóně jen zapneš, jestli se v ní topí, suší a chladí; spotřebič přidáš ve Spotřebičích, vybereš typ a v Pravidle 1 zónu.
- Zóna ukazuje své spotřebiče a každý jde tlačítkem „Odebrat ze zóny“ vyřadit.
- **Přímotop** (spínané topení) se přiřadí zóně v Pravidle 1, spínání Zapnuto/vypnuto nebo PWM. Čidlo plné nádobky se vybírá tamtéž.
- Zdvojená pole (cílová vlhkost, teploty, chování podle proudu) zůstala jen na časové ose.

## 6.3.2

- **Typ spotřebiče** je ve formuláři spotřebiče první.
- **Hlavice:** Pravidlo 1 má vlastní rám a „Nastavení hlavice“ je v samostatném rámu pod ním.

## 6.3.1

- **Porucha měniče a dům na síti:** když dům prokazatelně běží ze sítě, porucha měniče už nevypíná spotřebiče a nedrží je vypnuté. Na měniči, nebo když poloha přepínače není jistá, chrání HEM jako dřív. Bojler, wallbox a přepínání zdroje se nemění.

## 6.3.0

- **Nový typ spotřebiče „Termostatická hlavice“** s vlastním nastavením: okno v zóně, baterie, dětský zámek, korekce teploty a další přepínače, které hlavice nabízí. Pravidla, přetížení a měření se u hlavice neukazují.
- **Nový typ „Čerpadlo“.**
- U termostatu, který jen topí, se typ hlavice vybere sám.

## 6.2.0

- **Pravidlo 1 u spotřebiče:** už jen vybereš regulátor a TH zónu. Cíl, program, chování pro SOLAR, NT a VT a ochrany se nastavují v TH zóně.
- **Termohlavice jako spotřebič:** regulátor Topení a TH zóna přímo u ní. Hlavici v zóně nespínají zároveň pravidla spotřebiče.
- **TH zóny:** časová osa, zařízení a chování podle proudu jsou uvnitř sekce své zóny. Nahoře zůstává jen osa domu.

## 6.1.1

- **Pravidlo 1:** zaškrtávátka jsou zase hned u svých popisků.

## 6.1.0

- **Pravidlo 1 u spotřebiče řízeného TH zónou:** regulátor vlhkosti nebo klimatizace přímo u spotřebiče, s výběrem zóny, cílem, chováním pro SOLAR, NT a VT a ochranami. Je to totéž nastavení jako v zóně.
- **Časová osa zón:** každá zóna má vlastní kartu s vlastními hodinami a pruhem VT a NT.
- **Karta „HEM · TH zóny“:** v nastavení jde vybrat zóny, řazení, počet sloupců a co se má na dlaždici ukazovat.
- Záložka TH zóny je před záložkou Spotřebiče.

## 6.0.1

- **Oprava karty „HEM · TH zóny“:** na přehledu už neskončí hláškou „Chyba nastavení“.
- **Časová osa zón po blocích:** každá zóna má pohromadě název, teplotu a vlhkost, osy, odvlhčovač a klimatizaci a pravidla pro SOLAR, NT a VT, která jde rovnou upravit.

## 6.0.0

- **Časová osa zón:** pod teplotou má každá zóna s odvlhčovačem osu vlhkosti a zóna s klimatizací osu klimatizace; nahoře je pruh s VT a NT.
- **Klimatizace v TH zóně:** HEM ji ukáže a ovládá; po zaškrtnutí podle zóny chladí nebo suší, v drahém proudu až od 28 °C a s otevřeným oknem vůbec.
- **Upozornění do telefonu:** kdy vyvětrat (od 7 do 22 hodin, nejvýš třikrát denně, s odložením) a kdy má odvlhčovač plnou nádobku. Zapíná se v zóně.
- **Nastavení zóny** je rozdělené na sbalovací části Čidla, Topení, Vlhkost, Klimatizace a Větrání.
- **Karta na plochu „HEM · TH zóny“** s dlaždicemi zón.
- Na obrázku kotle je zase zvolený režim (DOMA), i když je otevřené okno; odvlhčovač má v ikoně ventilátor.

## 5.5.1

- **Odvlhčovač na dlaždici:** ventilátor se točí jen když zařízení opravdu bere příkon; jinak karta píše „Zapnutý, ale nesuší“.

## 5.5.0

- **Vlhkost v TH zónách:** voda ve vzduchu uvnitř a venku, rada kdy a jak dlouho větrat a posledních pět větrání.
- **Odvlhčovač v zóně:** cílová vlhkost, chování ze slunce a v drahém proudu, nesuší při otevřeném okně, teplu venku nebo plné nádobce, hlídá plíseň. Spínání je vypnuté, dokud ho v zóně nezaškrtneš; pak se pravidla spotřebiče nepoužijí.
- **Dlaždice a karta zóny:** teplota, vlhkost, rada k oknu, stav odvlhčovače, topení a program dne.
- **Nastavení integrace** jen zapíná a vypíná řízení HEM, ostatní je v panelu.
- **Pohyb v domě** vrátí režim PRYČ zpět na DOMA.
- **Grafy** po klepnutí na hodnotu.
- **Měnič** má na obrázku kulatý znak.

## 5.4.1

- **Pohyb v domě:** na kartě TH zóny lze vybrat čidlo celého domu (jinak se bere ze všech zón), dobu bez pohybu a zapnout přepnutí prázdného domu na PRYČ.
- **Pohyb ovlivní i kotel:** u zóny lze vypnout, pak se ztlumí jen její hlavice.
- **V noci se pohyb nepočítá:** když program drží základní teplotu, teplota neklesne ještě níž.
- **Časový program** má se skinem zase správné okraje.

## 5.4.0

- **Režimy topení:** DOMA, PRYČ, OKNO a OFF. Při více otevřených oknech se ukáže OKNA a jejich počet.
- **PRYČ je posun dolů od DOMA** (např. −0,3 °C), nikdy nahoru. Dřívější teplota PRYČ se převede na stejný rozdíl.
- **Pohyb v zóně:** čidlo pohybu a prodleva v minutách; zóna bez pohybu je v režimu PRYČ a svým dílem sníží i cíl kotle.
- **Otevřené okno:** netopí se naplno, drží se nastavená teplota pro okno (výchozí 16 °C).
- **Dovolená:** datum od–do a teplota.
- **Předstih:** teplota se mění dřív, aby byla v čas z programu hotová; rychlost domu si HEM měří sám.
- **Ovládání kotle:** výkon hořáku, hystereze, čerpadlo a povolení topení, pokud je EMS-ESP nabízí.
- **Přehled kotle** je menší, údaje jsou pod ikonami.
- **Graf** výkonu hořáku a teploty ÚT je v jednom.

## 5.3.1

- **Řádky spotřebičů se nepřekrývají:** zvolený počet sloupců je nejvyšší, karta jich udělá jen tolik, kolik se vejde.
- **Odsavač, koupelnový ventilátor:** nový typ spotřebiče s vlastním obrázkem.
- **Odvlhčovač:** nový obrázek s nádržkou a kapkami.

## 5.3.0

- **Spotřebiče jako seznam:** každý spotřebič má řádek se stavem, příkonem, kWh a cenou. Bez zvoleného řazení jdou nejdřív ty, co právě běží, pak v klidu a vypnuté.
- **Nové okno spotřebiče:** velké číslo (kolik zbývá, jinak příkon), dnešní údaje, poslední běh, grafy a ovládání.
- **Poslední běh:** u každého spotřebiče s měřením; pračka, sušička, myčka a programy ukážou i kolik zbývá.
- **Vlastní kreslené obrázky** pro všechny typy spotřebičů, pohybují se, jen když spotřebič odebírá.

## 5.2.2

- **Kotel nad cílem netopí:** když jsou všechny řídicí teploty o 0,3 °C nad cílem, stojí, dokud některá neklesne zpět na cíl, nejméně 30 minut. Když teplota spadne o 0,3 °C pod cíl, nečeká.
- **Méně startů hořáku:** zátopy u plynu trvají 30 minut místo 20, hořák startuje nejvýš dvakrát za hodinu.
- **Schéma topení:** u trubky na bojler zůstala jen teplota, bez „ÚT“.

## 5.2.1

- **Zprávy:** u spotřebiče přepnutého ručně na ON nebo OFF se už neohlašuje, že se zapne nebo vypne.
- **Vzhledy:** rámečky a tlačítka v oknech mají barvy zvoleného vzhledu a symboly ve schématu stojí bez rámečků.
- **Počasí za kartami:** jemnější a pomalejší.
- **Auto:** u klimatizace se ukáže vločka, když může být auto namrzlé a vyplatí se ho předehřát.

## 5.2.0

- **Zrychlení na starším tabletu:** po dotyku se panel nezahltí překreslováním, okna karet na dashboardu se připraví dopředu a zůstávají v paměti, Protokol ukáže 100 nejnovějších záznamů a starší na tlačítko.
- **Vzhledy karet:** Neon modrý, Neon fialový, Neon smaragdový a Sklo, k tomu počasí za obsahem karet. Vybírá se v Nastavení systému pro každé zařízení zvlášť.
- **Spotřebiče:** na dlaždici jde stav, příkon a spotřeba přes celou šířku a ikona je níž; v nastavení jsou spotřebiče čitelné i na mobilu.
- **Zprávy:** dvě, které se vejdou na jeden řádek, se ukazují vedle sebe.

## 5.1.2

- **Zprávy:** dvě krátké se ukazují najednou, na úzké kartě pod sebou, jinde vedle sebe.
- **Otevřená okna:** zprávy na kartě Topení je hned za varováními vypíšou.
- **Zavřít:** nadpis okna s tlačítkem Zavřít zůstává nahoře i po posunutí dolů.

## 5.1.1

- **Režim OKNO:** dokud topení drží otevřené okno, svítí místo vybraného režimu OKNO – v okně Topení, v pruhu na kartě, v kotli v obrázku i u termostatu zóny s hlavicemi. Po zavření okna se vrátí předchozí režim.

## 5.1.0

- **Starší tablety:** panely se překreslují nejvýš jednou za sekundu (po dotyku hned), ne při každé změně v Home Assistantu. Na Androidu 9 a starším se samy vypnou animace a stíny; přepneš to v Nastavení → Solární systém → Nastavení systému → Úsporné zobrazení na tomto zařízení.
- **Zprávy pod obrázky** se už neposouvají. Ukazuje se jedna po druhé s plynulým zhasnutím a rozsvícením.
- **Grafy** mají po straně hodnoty s jednotkami a dole čas, i u spotřebičů.
- **Události topení** ukazují i konec topení a ohřevu vody a jak dlouho trvaly.

## 5.0.0

- **Teplota a vlhkost doma:** HEM je počítá vždy sám z TH zón, samostatná pole v Regulaci topení zmizela. Kdo měl vyplněnou jen Teplotu doma, dostane z ní při aktualizaci zónu „Doma“.
- **Teplota a vlhkost venku:** berou se z vybraného počasí, nebo z vlastních čidel, která mají přednost. Při výpadku teploměru HEM po 6 hodinách přejde na počasí. Vlhkost venku je i na kartě topení.
- **Řídit topení** je velký přepínač hned nahoře v Regulaci topení a jeho stav je vidět i na zavřené liště.
- **Kotel** v části Teplá voda vypadá jako ostatní nastavení a má vlastní **Statistiku kotle** po měsících.
- **Časová osa termostatů:** základní teplotu mimo úseky změníš přímo na ose, v Regulaci topení zůstala jen teplota pro režim PRYČ.
- **Oprava:** na prázdné časové ose jde klepnutím přidat první úsek.

Když jsou otevřená okna ve všech zónách, ze kterých se počítá teplota doma, topení se zastaví.

## 4.4.9

- **Okno TH zóny a hlavice:** otevře se klepnutím na radiátor v kartě Topení. Ukazuje teplotu, vlhkost a okno každé zóny, u zón s hlavicemi i termostat (−, +, DOMA, OFF). Je v něm i časová osa, výběr čidel a hlavic.
- Termostaty zón (`climate.hem_…`) mají předvolbu `home`, která po ruční změně vrátí zónu k jejímu programu.
- Regulace hlavic už není v okně Topení.
- **Karta Topení:** dlaždice Kotel a Bojler ukazují jen dnešní hodnoty, bez nadpisů a stavů.
- **Oprava:** klepnutí na kotel v kartě na vlastní nástěnce otevře okno Topení, dřív přeskočilo do HEM.

## 4.4.8

- **Časová osa termostatů:** programy domu a všech zón s hlavicemi jsou na kartě TH zóny pod sebou na jedné ose 0–24 h, s aktuální teplotou a čárou, kolik je hodin. Klepnutím na úsek změníš dny, čas nebo teplotu.
- **Režimy topení jsou jen DOMA, PRYČ a OFF.** DOMA topí vždy podle časové osy, bez programu drží jednu teplotu. Teplota NOC se jmenuje Základní teplota a platí mimo časy na ose.
- **Pozor v automatizacích:** `climate.smart_energy_heating` má předvolby už jen `home` a `away`. Místo `program` použij `home`, předvolba `sleep` zanikla.
- **Regulace hlavic** v okně topení ukazuje, z čeho se skládá povel hlavicím v každé zóně.
- **Karta topení:** pruh s teplotou a režimem je pod obrázkem, běžící text dole. Dlaždice Kotel a Bojler jsou menší a mají ikonky.
- Výstup Termohlavice Zigbee se jmenuje **Chytrá hlavice**.

## 4.4.7

- **Nová baterie u měniče:** tmavý článek s kovovými konci a zářící náplní podle skutečného nabití. Blesk svítí, když baterie pracuje, a při nabíjení pulzuje.
- **Přehled** začíná rovnou kartou energie, nadpis nad ní zmizel.

## 4.4.6

- **Místnosti jsou nově TH zóny.** Zóna je teploměr s vlhkoměrem, k němu okno a hlavice na radiátorech.
- **TH řídí kotel** a okno mají oddělené volby. **Okno zavře hlavice v této zóně** a **Okno blokuje kotel** zaškrtneš u každého okna zvlášť. Dosavadní Okna celého domu se do zón převedou sama.
- **Okna celého domu** počítá HEM sám ze všech zón a ukáže, která jsou otevřená. V Home Assistantu je stav jako `binary_sensor.smart_energy_windows`.
- **Pozor:** když jsou otevřená okna ve všech zónách, které řídí kotel, topí se dál podle **Teploty doma**, pokud je vyplněná. Kotel zastaví jen okno se zaškrtnutým **Okno blokuje kotel**.

## 4.4.5

- **Termostat v každé místnosti:** k teploměru přiřadíš hlavice na radiátorech a HEM drží teplotu podle času. Výstup je termohlavice Zigbee (ruční režim a zadaná teplota), PWM, nebo zapnuto a vypnuto. Kotel umí topit i jen kvůli jedné místnosti.
- **Plyn v Cenách** má nově **Vyúčtování a zálohy** a **Spotřebu po měsících** jako elektřina. Aktuální stav bere vyúčtování samo z plynoměru.
- **Cena plynu jde propsat do Energie** Home Assistantu stejně jako elektřina. HEM pro ni má nový senzor ceny za m³.
- **Energie Home Assistantu** v Cenách ukazuje, že je propsáno a kolik Energie dnes spočítala. Hotové šedé tlačítko zmizelo a přibylo **Otevřít Energii**.

## 4.4.4

- **Karta Topení** ukazuje v rohu obrázku teplotu a vlhkost doma. Vlhkost je průměr místností, nebo čidlo **Vlhkost doma** v Regulaci topení.
- **Dlaždice Bojler** ukazuje zvlášť Kotel a Spirálu: jestli ohřívají, dnešní spotřebu, čas a cenu.
- **Místnosti** mají v nastavení vlastní kartu mezi Spotřebiči a Cenami.
- **Pruh s teplotou** na kartě Topení je jeden úzký řádek s ikonami: doma, vlhkost, zadaná teplota a režim.
- **Obrázek topení:** příkon spirály je přímo na bojleru a při ohřevu vody kotlem je u trubky teplota topné vody (ÚT).
- **Spirála a Kotel mají u bojleru vlastní řádek tlačítek**, OFF vypne jen ten zdroj, u kterého je. Teplá voda v kotli je už jen v nastavení v části **Kotel**.
- **ON u bojleru** znamená jen spirálu. KOTEL mezitím zhasne a po vypnutí ON zase pokračuje.
- **Termostat ručně** jde ovládat hned, ruční volba sama vypne automatiku bojleru.

## 4.4.3

- **Pravidla ohřevu** jdou upravovat stejně jako pravidla spotřebičů: pro spirálu ze SOLARU, v NT nebo kdykoli a nově i pro kotel. Nahrazují pevná pravidla, Pravidla pro teplou vodu i Levnější ohřev vody. Dosavadní nastavení se převede samo.
- **Termostat na kartě Topení:** teplota doma, zadaná teplota a režim. Klepnutím otevřeš ovládání.
- **Okna mají dvě prodlevy**, pro otevření a pro zavření. Platí pro topení i spotřebiče.
- **Místnosti v pravidlech spotřebičů:** odvlhčovač a další se mohou řídit vlhkostí, teplotou a oknem místnosti.
- Termostat, režimy DOMA, NOC, PRYČ a OFF i časový program jsou přímo v okně **Topení**. Když je Regulace topení vypnutá, okno to řekne a jde v něm rovnou zapnout.
- **Místnosti** mají vlastní část nastavení. U každé vyplníš teplotu, vlhkost, okno a zaškrtneš, jestli řídí kotel. Dosavadní teploměry a termostaty se převedou samy.
- **Upozornění topení** mají vlastní výběr, kam se posílají.
- **Virtuální termostat s PWM výstupem:** HEM nabízí spínaný výstup a výkon v procentech, které jdou v automatizaci použít na relé, ventil nebo přímotop. S volbou Jen PWM výstup funguje i bez kotle.
- **Tabulka podle počasí** v Regulaci topení: pro slunečno, déšť, sníh, vítr a další si nastavíš, o kolik stupňů topit víc (+) nebo míň (−). Nahrazuje pevný vliv větru a slunce z předpovědi.
- Plynoměr na schématu ukazuje jedno desetinné místo.
- Nabídka převzít nastavení ze SAT je pryč, HEM řídí topení sám.

## 4.4.2

- **Regulace topení** umí sama počítat průměr teploty doma z více teploměrů.
- **Koeficient počasí:** s vybranou předpovědí HEM topí dopředu. Přidá, když se ochladí nebo fouká, ubere, když se oteplí nebo svítí slunce. V okně kotle je vidět koeficient i důvod.
- Opraveno: se zapnutým ON a vypnutou automatikou bojleru text pravidel neříkal, že ohřívá spirála.

## 4.4.1

- Přepínač **Bojler** zmizel z Nastavení systému. Elektrický bojler nebo spirálu zapneš v **Topení a bojler → Sestava**.
- Zaškrtávátko **Zobrazit topení v HEM** zmizelo. Rozhoduje **Sestava**: jakmile v ní vybereš zdroj tepla nebo ohřev vody a potvrdíš ji, HEM kartu ukáže. **Bez kotle** a teplá voda **Neřeší** ji skryje.
- Volba **Bez kotle** už nemaže zapnutou Regulaci topení. Po návratu zdroje tepla zase řídí.
- **Teplá voda** je srozumitelnější: nahoře jsou volby ON, SOLAR, NT a OFF, pod nimi teploty a pravidla. Texty rozlišují přebytek ze solárů a elektřinu ze sítě. Bez elektrické spirály se volby pro soláry neukazují.
- Opraveno: samostatný el. bojler se zapnutými pravidly v NT neohříval, když byl levnější plyn, a hlásil „Vodu levněji ohřívá topení“.
- Tlačítko **Ohřát teď spirálou** zmizelo, stejně slouží **ON**. ON se zapnutými pravidly ohřívá na běžnou teplotu, ne na vyšší teplotu pro soláry. Text pod pravidly říká, co dělá právě zvolené tlačítko.
- Nové tlačítko **KOTEL** (u čerpadla **TČ**) vedle ON, SOLAR, NT a OFF pro bojler, který ohřívá kotel i spirála. Když svítí, ohřívá vodu kotel podle pravidel pro teplou vodu. Když nesvítí, ohřívá spirála a kotel jen hlídá, aby voda nevychladla. Stejné pravidlo je i v Pravidlech ohřevu. **OFF** vypne oba zdroje.
- Z EMS‑ESP se načítají další údaje teplé vody: počet a doba ohřevů, celkové teplo, dohřívání, trojcestný ventil, cirkulace, dezinfekce a teploty v kotli. V části **Teplá voda v kotli** je i průměr na jeden ohřev.
- **Údržba** ukazuje termín servisu, který je nastavený přímo v kotli, a HEM na něj upozorní.
- **Protokol** má filtr **Topení a bojler**.
- Plyn má modrou barvu.
- Karta **Topení** má lištu s tím, co přijde: počasí a teploty na dnešek a zítřek, změny programu, ohřev vody, dnešní spotřeba a servis.
- Okno **Bojler** ukazuje údaje s grafy, poslední ohřevy, spotřebu po měsících a cenu tepla, stejně jako okno kotle.
- U ručního termostatu je napsáno, co ho zamyká a jak ho odemknout.

## 4.4.0

- Baterie ve schématu stojí na výšku a údaje má vedle sebe, takže se nic nepřekrývá.
- Karta Topení je nižší. Pod obrázkem je textem **stav kotle**, například „Pauza, kotel šetří starty hořáku“. Dnešní plyn v m³, teplo v kWh a cena jsou v dlaždicích **Kotel** a **Bojler**.
- V okně bojleru je nová část **Teplá voda v kotli**: teplota vody, zapnutí ohřevu, jednorázový ohřev, režim a pokles, při kterém kotel začne ohřívat. Pod tím je teplo, plyn a cena ohřevu za dnešek a za měsíc.
- Opraveno přidávání **dalších místností** a **oken** v Regulaci topení. Vybírá se ze seznamu jmen; dřív pole přijalo jen přesné ID entity a jméno zahodilo.
- Entity v Topení se vybírají stejně jako u wallboxu: název, ID, hledání podle jména a aktuální hodnota. Vlastní výběr zruší volba **Najít automaticky**.
- **Sestava** topení se po klepnutí jen ukáže na obrázku. Uloží se až tlačítkem **Použít tuto sestavu**.
- Vyplněný ceník plynu zůstává v Cenách vidět, i když je v Sestavě jiný zdroj než plynový kotel. HEM u něj napíše, proč plyn nepočítá.
- Záložky Bojler a Topení jsou spojené do jedné, **Topení a bojler**. Teplá voda má vlastní sekci s pravidly, spirálou i statistikou. Položky se ukazují podle sestavy.
- Nový zdroj tepla **Bez kotle** pro dům, kde HEM hlídá jen teplou vodu.
- Nové pravidlo: když slunce vodu do nastavené hodiny neohřeje, dohřeje ji levnější zdroj. Pravidla pro teplou vodu fungují i pro samostatný el. bojler.

## 4.3.0

- Schéma v kartě Solární systém: baterie je nakreslená jako tužkový článek s dílky podle nabití. Plynoměr stojí nad kotlem a kotel pod ním ukazuje výkon hořáku a teplotu vody.
- Bojler je ve schématu před Autem, hned vedle kotle.
- Tlačítka spirály ON, SOLAR, NT a OFF zmizela z karty Topení. Zvolený režim je malým písmem v bojleru a klepnutím na bojler se otevřou.
- V rohu karty Topení je pohyblivé počasí z Home Assistantu (první entita `weather`) s venkovní teplotou. Klepnutím se otevře předpověď.
- **Nastavení → Ceny** je rozdělené na dva rámečky: **Elektřina** a **Plyn**. Každý má nahoře dnešní cenu a pod ní svůj ceník.
- **Nastavení → Topení → Sestava** ukazuje obrázek přesně podle výběru, galerie hotových sestav zmizela. Přibyly zdroje **Dřevo nebo pelety** a **Dálkové teplo** a teplá voda ze **samostatného elektrického bojleru**.
- **Jeden bojler, dva zdroje:** v okně bojleru přibyla společná pravidla pro kotel a spirálu. Přebytek ze slunce ohřívá spirála, kotel má vlastní časy, umí počkat na slunce a pod nejnižší teplotou ohřeje vodu levnější zdroj. Tlačítka **Ohřát teď kotlem** a **Ohřát teď spirálou** ohřejí vodu jednou a sama skončí. Ve výchozím stavu je řízení vypnuté.

## 4.2.0

**Karta Topení**
- Karta je menší. Dole má jen dvě dlaždice: **Kotel** a **Bojler**.
- Spotřeba je rozdělená na **Topení dnes** a **Bojler dnes**, v m³ nebo kWh a v závorce v Kč. Jednotku vybereš v nastavení.
- Cílová teplota je malým písmem přímo v kotli. Klepnutím na kotel otevřeš okno s − a +, tlačítky PROGRAM, DOMA, NOC, PRYČ a OFF, stupni a časovým programem.

**Časový program topení**
- Pro vybrané dny a hodiny nastavíš teplotu, mimo ně platí NOC. Ruční změna vydrží do další změny programu, PRYČ a OFF do odvolání.
- Termostat `climate.smart_energy_heating` má k tomu nový preset `program`.

**Plynoměr**
- Když v Home Assistantu není stav plynoměru, HEM ho umí počítat sám z jazýčkového kontaktu. Naváže na předchozí plynoměr a vytvoří čidlo pro panel Energie.
- Bez ceníku plynu použije HEM cenu z panelu Energie.
- V kartě Solární systém je před autem plynoměr s číselníkem. Tepelné čerpadlo a elektrokotel jsou tam zapojené k domu.

**Nastavení → Topení**
- U každé entity je vidět její aktuální hodnota.
- Výběr sestavy se dá sbalit a v liště je napsané, co je vybrané.
- Místo „Pokoj“ je všude srozumitelnější **Teplota doma** a místo dalších pokojů **Další místnosti**.
- Návod upozorňuje, že SAT může v kotli nechat nízkou nejvyšší teplotu topení.

**Bojler**
- U zamčených tlačítek ručního termostatu je hned napsané, proč jsou zamčená.

## 4.1.0

**Regulace topení**
- HEM umí topení nejen sledovat, ale i řídit: z počasí a teploty v pokoji počítá, jak teplou vodu má kotel posílat. Do kotle zapisuje jen tuto teplotu. Volba **Řídit topení** je ve výchozím stavu vypnutá.
- Zisky regulátoru si HEM nastavuje sám podle topné křivky. Po pěti klidných večerech navrhne lepší křivku, použiješ ji jedním tlačítkem.
- Když je potřeba tepla menší než nejnižší výkon kotle, HEM topí v delších zátopech s přestávkami místo častého zapalování.
- Na kartě Topení je cílová teplota s − a + a tlačítka DOMA, NOC, PRYČ a OFF. V detailu je blok Regulace.
- Nový termostat `climate.smart_energy_heating` pro dashboardy, hlas a automatizace.
- Další pokoje s vlastním termostatem, okna, ochrana před mrazem a strop teploty vody (pro podlahovku nejvýš 50 °C).
- Dokud je v Home Assistantu zapnutý SAT, HEM kotel neřídí. Nastavení ze SAT převezmeš tlačítkem.

Princip vychází z integrace [Smart Autotune Thermostat](https://github.com/Alexwijn/SAT), výpočet je vlastní.

**Licence**
- HEM přechází z licence MIT na GNU GPL verze 3. Platí od této verze, verze do 4.0.0 včetně zůstávají pod MIT.

## 4.0.0

Do HEM přibylo topení. Nahrazuje samostatnou integraci Přehled topení (ems-esp-boiler-monitor).

**Karta Topení**
- Plynový kotel, tepelné čerpadlo nebo elektrokotel, teplá voda průtokem nebo v bojleru, radiátory, podlahovka nebo obojí. Sestavu vybereš v **Nastavení → Topení** ze čtyř voleb nebo z hotových příkladů.
- Kotel připojený přes EMS‑ESP najde HEM sám, jiný se přiřadí ručně. HEM ho jen sleduje, nic v něm nepřepíná.
- S elektrickou spirálou v bojleru jsou na kartě tlačítka ON, SOLAR, NT a OFF a samostatná karta Bojler se skryje.
- V detailu jsou všechny údaje, graf, spotřeba po měsících, údržba a události.
- Kartu přidáš i na dashboard jako `custom:smart-energy-heating-card`.

**Plyn a cena tepla**
- **Nastavení → Ceny → Plyn**: ceník s datem platnosti a přepočet m³ na kWh. HEM z něj počítá cenu plynu dnes i po měsících a cenu 1 kWh tepla.
- Porovnání ceny tepla z kotle nebo čerpadla s elektrickou spirálou ve VT a NT.

**Levnější ohřev vody**
- Nová volba, ve výchozím stavu vypnutá: v nízkém tarifu HEM nezapne spirálu, když vodu levněji ohřeje kotel nebo čerpadlo. Když topení neposílá údaje nebo je voda studená, spirála hřeje jako dřív.

**Upozornění**
- Porucha kotle, výpadek údajů, tlak vody mimo meze a termín údržby.

**Přechod ze staré integrace**
- Při prvním zapnutí topení HEM převezme sestavu, meze tlaku, plynoměr a termíny údržby. Starou integraci pak můžeš odebrat. Automatizace na její události fungují dál.

Topení je po aktualizaci vypnuté. Dokud ho nezapneš, HEM funguje jako dřív.

## 3.2.0

**Nové**
- Cílové nabití auta je jedna hodnota s limitem ve voze: změna v autě se propíše do HEM a změna v HEM do auta, v krocích, které auto umí (platí pro limit jako entitu `number`). Po aktualizaci HEM převezme hodnotu z auta.
- Když při předehřevu nestačí slunce, HEM se zapnutým automatickým přepínáním ATS přepne dům na síť a po skončení ho vrátí na měnič. Nepřepne přes proudový limit sítě ani dům nastavený ručně.

**Změněno**
- Předehřev bere ze sítě v kterémkoli tarifu, ne jen v nízkém.
- Příjemci oznámení se přidávají tlačítkem „+“ a vypsaní jsou jen vybraní.

**Opraveno**
- Když je přepínač ATS nedostupný a výstup měniče má pod 10 V (vybitá baterie), HEM bere dům jako na síti a kvůli neznámému zdroji už nabíjení neblokuje.
- Automatický předehřev se spustí i s uspaným wallboxem.

## 3.1.1

**Opraveno**
- U auta a bojleru s vlastním měřičem se po výpadku měřiče mohly stejné kWh ocenit podruhé, takže cena vyšla vyšší, než byla.

## 3.1.0

**Cena u každé kWh**
- Cena je u zařízení dnes, za 7 dní, měsíc i rok a ve statistice nabíjení a ohřevu.
- Vedle kWh je jedna částka: zaplaceno ze sítě minus ušetřeno díky slunci a baterii. Záporná znamená, že se ušetřilo víc, než stála síť.
- Dnešní celkový součet spotřebičů (**Sledované** a **Celkem** v přehledu Dnes) je rozepsaný, například `0,1 · −24 Kč`.
- Do databáze Home Assistantu přibyly senzory `sensor.smart_energy_<zařízení>_cost` a `_savings`.
- Cena se počítá z přírůstku kWh, takže ji nepřeruší tichý senzor ani restart. Počítá se od instalace této verze.
- Proud, který měnič v tu chvíli jen přepouští ze sítě, se počítá jako odběr ve VT nebo NT.

**Nastavení → EV**
- Přepínač automatiky wallboxu je tady místo v okně auta.

**Okno auta**
- Je vidět cena nabíjení za měsíc a cena kWh právě teď.

**Opraveno**
- Odhad spotřeby domu vydrží restart, i když je dům ručně přepnutý na síť.

## 3.0.1

**Ceny a náklady na obrazovce**
- V kartě Síť je cena kWh v právě platném tarifu a kolik dnes šlo ze sítě v kWh a korunách.
- Auto, bojler a spotřebiče ukazují, kolik dnes stály. Počítá se jen elektřina ze sítě, ze slunce a baterie je za 0 Kč.
- Náklady zařízení se počítají od instalace této verze, bez stálých plateb.

**Nastavení → Ceny**
- Odkazy na výměry ERÚ s distribucí a poplatky na rok 2027.

**Opraveno**
- Řádek zpráv znovu ukazuje odhad domácí baterie, i když nabíjení ze sítě začne dřív, než by se vybila.

## 3.0.0

**Ceny elektřiny (Nastavení → Ceny)**
- Ceník se zadává jako na faktuře (bez DPH) a má datum platnosti, takže starší ceny zůstávají uložené.
- Nové senzory: cena VT, NT a aktuální, odběr ze sítě VT a NT a úspora díky FVE.
- Tlačítko **Propsat do Energie** nastaví v Energii Home Assistantu dvě přípojky ze sítě s cenami z HEM.
- Vyúčtování z odečtů elektroměru se zálohami a přehled úspory po měsících.
- Bez hlavního elektroměru je odběr ze sítě jen odhad.

**Přehled**
- Pod schématem běží řádek zpráv seřazený podle času, včetně toho, kdy dojde nebo se nabije baterie.
- Po kliknutí na spotřebič jsou nahoře dlaždice s křivkou dne: Dnes, Příkon, Sepnutí a 7 dní.
- Sledovanou spotřebu lze zobrazit za Dnes, Měsíc a Rok a jednotlivá zařízení vyřadit.

**Nastavení**
- Barevná ikona HEM v postranním menu.
- Režimy baterie se vybírají obyčejným seznamem.
- Zařízení z Energie s jedním spínačem lze přidat jako Jen sledovat.

## 2.9.5

**Nové**
- Když v nízkém tarifu bojler opravdu topí (volbou NT nebo tlačítkem ON), HEM se zapnutým automatickým přepínáním ATS přepne dům na síť, aby bojler nebral energii z domácí baterie. Na měnič se vrátí 10 minut po dotopení nebo s koncem tarifu.
- Nepřepne, když slunce na bojler stačí, když by dům s bojlerem překročil proudový limit sítě (rezerva se tady nepřičítá) nebo je dům přepnutý ručně.

## 2.9.4

**Nové**
- Nadpis každého oznámení má ikonku podle toho, čeho se týká: auto 🚗, varování ⚠️, tarif ⏱️, bojler ♨️, baterie 🔋 a spotřebiče podle vybrané ikony nebo názvu (pračka 🧺, sušička 👕, myčka 🍽️, ventilátor 🌀 a další, jinak 🔌).

## 2.9.3

**Upraveno**
- Všechna oznámení HEM mají stejný druhý řádek: čas a k němu údaje, které k dané věci patří. Platí i pro potvrzení z tlačítek v oznámení a pro hlášení o rozvrhu nízkého tarifu.

## 2.9.2

**Nové**
- Oznámení říkají víc: čas, u nabíjení auta délku, nabité kWh, stav a cíl baterie auta a zdroj; u spotřebičů čas, dnešní spotřebu a dobu běhu. Reproduktory čtou jen samotnou větu.

**Opraveno**
- Tlačítko ON u bojleru zapne ohřev hned. Dřív čekalo 5 minut na stabilní odběr; čeká jen po vypnutí kvůli přetížení.

## 2.9.1

**Nové**
- Okno Solár a ATS má tři přepínače: **Relé sítě** (ON / RULES / OFF), **Nabíjení** domácí baterie ze sítě (ON / RULES / OFF) a **Dům (ATS)** (SÍŤ / RULES / MĚNIČ). Nahrazují přepínače „Automatické přepínání ATS“ a „Napájení ze sítě“.
- Tlačítko ON u auta nabíjí ze sítě i ve vysokém tarifu, když slunce nestačí.

**Odstraněno**
- Ruční ovládání nabíječky: proud, Spustit a Zastavit v panelu, tlačítka − / + u proudu na kartě auta a volba Manuál v oznámení.

**Upraveno**
- „Příprava vozidla před jízdou“ je vedle plánu nabíjení.
- Plán „hned“ bez omezení řekne, co zadat, místo aby neudělal nic.
- Bojler s vypnutou automatikou to uvádí jako důvod.

## 2.9.0

**Nové**
- Nabíjení domácí baterie ze sítě umí samo sepnout relé sítě na měniči (volba „Při nabíjení ze sítě sepnout relé sítě na měniči“, ve výchozím stavu vypnutá). Bez sepnutého relé ostrovní měnič ze sítě nenabíjí. Rozepíná jen relé, které sám sepnul, i po restartu.
- Nabíjení baterie hlídá proudový limit sítě. Auto má přednost: když na oba nestačí, baterie ustoupí.

**Opraveno**
- Odhad proudu ze sítě nezapočítá prázdný výstup měniče hned po přepnutí ATS.
- Když relé sítě HEM neovládá a je rozepnuté, stav baterie to řekne místo „Nabíjím baterii ze sítě“.

## 2.8.0

**Nové**
- Přepínač zdroje domu může být ATS celého domu bez snímače polohy: volba „ATS nemá snímač polohy, platí stav přepínače“ (ve výchozím stavu vypnutá).
- Samostatná entita „Relé sítě na měniči (jen zobrazení)“ pro IN Grid relé, když je ATS jiný spínač.
- Bez hlavního elektroměru umí HEM odhadovat proud ze sítě z odběru domu: průměr za posledních 10 minut na měniči, známé spotřebiče, nastavitelná rezerva a vstup měniče. Jen pro jednu fázi, ve výchozím stavu vypnuto. Spotřebič bez měření zapnutý až při domě na síti odhad nevidí.
- Když HEM přepne dům na síť kvůli nabíjení, po jeho skončení ho vrátí zpět na měnič, i po restartu.

**Opraveno**
- SOLAR a SOLAR+NT počítají se spotřebou domu, která se po přepnutí ze sítě vrátí na měnič, takže zdroj nepřeblikává.

## 2.7.0

**Nové**
- Wallbox může mít vlastní přepínač zdroje (například Sonoff): nová entita „Přepínač zdroje wallboxu (FVE / síť)“. HEM podle něj pozná, odkud auto nabíjí, nezávisle na ATS domu.
- Volba „Automaticky přepínat zdroj wallboxu“ (ve výchozím stavu vypnutá). Přepíná se jen po ukončení relace a při odběru pod 50 W.
- Podmínka pravidel „podle slunce mezi“: východ a západ slunce s posunem v minutách.
- Podmínka pravidel „den v týdnu“.

**Upraveno**
- Karta auta ukazuje u zdroje wallboxu stav jeho vlastního přepínače, pokud je přiřazený.
- Spotřebiče a ATS domu se řídí dál podle zdroje domu.

## 2.6.6

**Opraveno**
- Spotřebič bez měřiče řízený hygrostatem nebo termostatem počítá zadaný příkon podle toho, jestli jeho zásuvka běží, ne podle nastavené hodnoty.

## 2.6.5

**Opraveno – regulátor (IN Grid relé bez snímače polohy)**
- Tlačítko ON a pravidla spotřebičů umí spotřebič zapnout. Dům se pozná jako napájený z měniče podle zatíženého výstupu EPS.
- ON a pravidla „z libovolného zdroje“ už nečekají na solární přebytek, stačí rezerva na měniči.
- Režim „Jen ochrana měniče“ při přetížení spotřebič opravdu vypne.
- Pouhé varování měniče (například „Síť není dostupná“) neblokuje ruční ovládání spotřebičů.
- Proud wallboxu HEM nepřestavuje, když nabíjení auta neřídí.

**Karty na nástěnce**
- Šipky u baterie: ▼ nabíjí, ▲ vybíjí.
- Kliknutí na „Sledované“ otevře seznam zařízení podle dnešní spotřeby.
- Bojler a wallbox v klidu ukazují 0 W a počítá se i „Ostatní“.

## 2.6.4

**Karty na nástěnce**
- **ATS a dům** ukážou „Měnič · odhad“ a spotřebu domu, když ATS nemá zpětnou vazbu a výstup EPS je pod napětím a zatížený. Dřív zůstávala pomlčka. Automatika dál čeká na potvrzenou polohu.
- **Spotřebiče v klidu** ukazují „Připraveno“ nebo „Zapnuto“ místo pomlčky.
- Denní součty **Dům** a **Ostatní** se skryjí, když je součet domu menší než jeho části (dům se neměřil celý den).

**Opraveno**
- Varování měniče už neopakuje kód („103 · 103 - Síť není dostupná“).

## 2.6.3

**Karty na nástěnce**
- Ve schématu je pod **Sítí** aktuální tarif **NT / VT** a čas přepnutí (potřebuje nastavený HDO rozvrh).
- **Zdroj wallboxu** ukáže místo „Neověřený“ například „Síť · NT · odhad“, když ATS nemá zpětnou vazbu a na výstupu EPS není napětí. Automatika dál čeká na potvrzenou polohu.

## 2.6.2

**Spotřebiče**
- Výběr ikony nabízí **všechny ikony Home Assistantu**. Nahoře zůstávají ikony pro spotřebiče s českými názvy, další se načítají při posouvání.
- Stavy podle příkonu se vyplní samy po výběru **Typu spotřebiče**. Samostatný seznam „Hotový vzor“ zmizel.

**Opraveno**
- Restart nebo vypnutí Home Assistantu už neubere počitadlům energie a běhu poslední minutu.

## 2.6.1

**Nové**
- **Náhled pravidel:** když chvíli podržíš myš nad zavřenou kartou spotřebiče, nad názvem auta nebo bojleru, nebo nad blokem nabíjení baterie ze sítě, ukážou se všechna pravidla. Právě platné je zeleně.
- **Protokol** má filtr **Vše / Nastavení / Aktivity** a uchovává 1000 záznamů místo 300.

**Změny**
- Volby ano/ne jsou všude přepínače, i výběr telefonů pro oznámení.
- **Motohodiny** a **napočítané cykly** se upravují přímo zadáním hodnoty. Tlačítka Vynulovat zmizela, vynulování je zápis 0.

**Opraveno**
- Věta pravidla s koncem podle času, teploty nebo nabití teď dává smysl („dokud nebude 18:00“).
- Protokol ukazuje nastavení motohodin česky.

## 2.6.0

**Záloha a obnova**
- V **Nastavení → Solární systém** stáhneš celé nastavení HEM do souboru JSON a zase ho obnovíš. Po obnově zůstane **Aktivní řízení HEM** vypnuté.

**Spotřebiče**
- **Virtuální spotřeba:** spotřebiči bez elektroměru zadáš odhadovaný příkon. HEM z něj počítá energii a vytvoří senzor pro panel Energie.
- **Motohodiny** si zapneš u spotřebiče, kde je chceš, a volitelně **počítání cyklů** (praní, mytí). Obojí má vlastní senzor v Home Assistantu.
- **Varování** u spotřebiče podle entity, například plná nádobka odvlhčovače.
- **Hotové vzory** stavů podle příkonu, asi 150 ikon a víc barev.

**Ostatní**
- Tlačítka **ON / SOLAR / NT / OFF** auta a bojleru jsou nad pravidly v samostatném rámečku.
- Popisky počitadel energie ukazují dnešní hodnotu i stav počitadla.

**Opraveno**
- Formulář plánu nabíjení mohl vyvolat chybu při otevření detailu pravidel.
- Vybraná ikona se někdy zobrazila prázdná.

**Po aktualizaci** restartuj Home Assistant a obnov stránku.

## 2.5.0

**Plán nabíjení auta**
- V detailu auta je **jednorázový plán**: začni hned, v určitý čas nebo za pár hodin, a zastav po čase nebo po dodaných kWh.
- Po zastavení zůstane nabíjení stát, dokud auto neodpojíš nebo nestiskneš režim.

**Pravidla jako věty**
- Pravidla nabíjení auta (SOLAR, NT, ON) i ohřevu bojleru (SOLAR, NT, EPS) se skládají do věty. Hodnoty se mění přímo v řádcích **Když / Pak**.
- Nastavení z bloku **Ochrana EPS** najdeš v pravidlech bojleru.

**Opraveno**
- Na stránce bojleru nesvítila tlačítka SOLAR a NT a nešla vypnout.
- Stránka upozorní, když je vypnuté **Aktivní řízení HEM** a volba se jen uloží.

**Po aktualizaci** restartuj Home Assistant a obnov stránku.

## 2.4.0

**Schéma toků**
- Nová položka **Sledované**: součet výkonu a dnešní spotřeby spotřebičů z HEM. **Ostatní** ji už neobsahuje.
- Tok od měniče nebo ze sítě přes ATS běží i tehdy, když HEM nezná spotřebu celého domu.
- Popisky pod spodní řadou už nepřetékají.

**Karty na dashboard**
- Klepnutí otevře **stejný detail jako v panelu HEM**, bez přechodu jinam.
- Karta Spotřebiče jde **bez záhlaví** a vybrané spotřebiče se dají **nezobrazovat vůbec**.

**Auto**
- Než vůz potvrdí zapnutí klimatizace, karta píše **Čeká na auto** místo „Vypnutá“.

**Po aktualizaci** restartuj Home Assistant a obnov stránku.

## 2.3.0

**Karty na dashboard**
- **Solár, Auto, Bojler a Spotřebiče** jsou v **Přidat kartu → Podle karty**. Zdroj už se nepřidává ručně.
- **Grafické nastavení:** nadpis, tlačítka, údaje a dlaždice. U spotřebičů výběr, schování v klidu, řazení, počet sloupců a šířka dlaždice.
- Ovládací tlačítka na kartách fungují (pro správce).

**Nízký tarif**
- Vlastní sekce **Tarif HDO** s rozvrhem: aktuální tarif, další okno NT a platnost dat.
- Karta auta ukazuje, jestli se nabití **stihne v nočním NT**.
- Když rozvrh brzy vyprší nebo přestane platit, HEM pošle oznámení. S neplatným rozvrhem se na nízký tarif nespoléhá.

**Ostatní**
- **Dnešní spotřeba** bojleru, auta a FVE se počítá i ze součtového počitadla.
- Karta auta ukazuje **Nabito** a **Dobu nabíjení** za dnešek.
- **Režim baterie** se vybírá z možností přiřazené entity.

**Po aktualizaci**
- **Restartuj Home Assistant** a obnov stránku.
- Zdroj karty, který jsi dřív přidával ručně, **smaž**, jinak se může načítat stará verze karet.
- Pokud chceš rozvrh tarifu, přiřaď v sekci **Tarif HDO** entity **HDO rozvrh** a **HDO data platná**.
- Spotřeba ze součtového počitadla se první den počítá až od startu HEM.

## 2.2.0

**Auto**
- **Dojezd a čas nabití:** karta ukazuje km, kolik km za hodinu přibývá (≈), zbývající čas a kdy bude hotovo.
- **Nabíjet do:** cíl měníš tlačítky po 5 %. Platí nižší z něj a limitu v autě. Nová entita `number.smart_energy_ev_target`.
- **Klimatizace:** s entitou `climate` jde na kartě zapnout a nastavit teplotu.
- **Kapacita baterie:** volitelně podle měření nabíjení, se zadanou účinností nabíjení.
- **Údaje z auta:** vidíš, kdy auto naposledy poslalo nové hodnoty.
- Přeskládaná karta a větší obrázek auta.

**Bojler**
- Stejná pevná pravidla jako auto: **ON / SOLAR / NT / OFF**. Nové přepínače `switch.smart_energy_boiler_solar` a `switch.smart_energy_boiler_night`.

**Spotřebiče**
- **Dlaždice:** stav, odběr, dnešní kWh a čas provozu. „Připraveno“ a „Vypnuto“ jsou šedé.
- **Výběr:** seznam ikon s hledáním, název a místnost z Home Assistantu.
- **Barva ikony** a texty stavu podle příkonu v jedné sekci „Ikona a stavy podle příkonu“.

**Před aktualizací a po ní**
- **Bojler:** dřívější větná pravidla bojleru se už nepoužívají (včetně oznámení a presetů v nich). Dokud nezvolíš SOLAR nebo NT, HEM bojler podle tarifu ani přebytku neřídí.
- **Restartuj Home Assistant** (přibyly nové entity).
- U auta přiřaď **Dojezd auta** a **Předehřev**, pokud je chceš na kartě.
- U ručně přidaného zdroje karty změň `?v=` na `2.2.0`.

## 2.1.1

- **Instalační ZIP:** každé vydání má přiložený `smart_energy.zip`, Marketplace instaluje z něj a počítá stažení.
- **Návody se snímky:** instalace, první nastavení, pravidla, karty a řešení problémů ve složce `docs`.
- **Karta auta:** nastavený proud už na úzké kartě nepřetéká.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `2.1.1`.

## 2.1.0

- **Regulátor v pravidlech:** v „Akce“ je nová volba Regulátor (termostat, hygrostat a další). Každé pravidlo může nastavit vlastní hodnotu, přepnout režim (např. ECO) nebo regulátor vypnout. „Jinak“ platí, když žádné pravidlo neplatí.
- **Ruční změna zůstane:** HEM pošle hodnotu jen při změně pravidla. Otevřené okno a přetížení mají přednost.
- **Pozastavené pravidlo** je zašedlé.
- **Jen ochrana měniče:** volba „Při přetížení“ je přímo v pravidle, už se neukazuje dvakrát.

Dosavadní nastavení termostatu funguje dál. Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `2.1.0`.

## 1.9.1

- **Senzor příkonu:** seznam ukazuje celé názvy místo jednoho písmene, senzor jde vybrat a u nového spotřebiče se sám navrhne.
- **Výběr entity:** seznam se po výběru zavře.
- **Formulář spotřebiče:** méně používaná pole jsou sbalená v „Další nastavení“ a „Rozsvícení ikony“.
- **Oznámení:** každý telefon se nabízí jen jednou.
- **Protokol:** u bojleru píše „Ohřívej“, u auta a baterie „Nabíjej“.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.9.1`.

## 1.9.0

- **Oznámení i nahlas:** vedle telefonů jde vybrat reproduktory (přes převod textu na řeč) a ostatní služby a entity `notify`. Noční klid HEM nehlídá.
- **Protokol:** změny nastavení ukazují jen to, co se změnilo (stará → nová hodnota, pravidla větami), a u povelů automatiky je uvedený důvod.
- **Karta auta:** větší wallbox s 3D ukazatelem stavu a viditelným nabíjecím kabelem.
- **Karta spotřebičů:** při větším počtu se roluje uvnitř, odebírající spotřebiče jsou nahoře.
- **Nastavení:** nabíjení baterie ze sítě, pravidla EV a pravidla ohřevu se sbalují jako ostatní bloky.
- **Opravy:** okno auta už neukazuje staré ignorované pravidlo; tečky pro přetahování karet neprosvítají přes horní lištu.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.9.0`.

## 1.8.0

- **Termostat u spotřebiče:** odvlhčovač, zvlhčovač nebo klimatizaci přidáš jako pravidlo („+ Přidat pravidlo → Termostat“). Z přebytku se nastaví jedna cílová hodnota, jinak druhá; otevřené okno nic nepřidává. Při přetížení HEM zařízení vypne a později zase zapne.
- **Přehled:** schéma s kontaktem relé GRID a s odběry Auto, Bojler a Ostatní, nové karty auta a bojleru s ovládáním, spotřebiče jako čtvrtá karta. Karty jde přetahovat, pořadí se ukládá v prohlížeči.
- **Detail:** klepnutím na kartu se otevře okno se stejným vzhledem, větami pravidel a rychlou volbou režimu.
- **Spotřebiče:** u ikony je vidět aktuální → cílová hodnota, při odběru ikona bliká. Režim AUTO se nově jmenuje RULES, změny se ukládají samy.

Po aktualizaci restartuj Home Assistant a u ručně přidaného zdroje karty změň `?v=` na `1.8.0`. Termostat si před zapnutím HEM zkontroluj: automatizace, která mění stejnou cílovou hodnotu, se s HEM bude přebíjet.

## 1.7.0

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

## 1.6.0

- **Pravidla větou** pro spotřebiče, auto i bojler: kdy zapnout, vypnout nebo poslat oznámení. Oznámení má volbu, na který telefon přijde.
- **ON / AUTO / OFF** u spotřebičů, auta a bojleru. Při ON a OFF pravidla spotřebiče neběží, ochrany platí dál.
- **Typy spotřebičů:** výběr typu vyplní pravidla, stavy podle příkonu a chování při přetížení.
- **Při přetížení** vypnout první, vypnout až po nich, nebo nevypínat.
- **Nalezená nová zařízení:** vypínače se senzorem příkonu HEM nabídne a přidá jako Jen sledovat.
- **Motohodiny** si HEM počítá sám.
- Auto a bojler bez pravidel se chovají jako dosud.
- Panel **Automatika spotřebičů** a přepínač **Po vypnutí kvůli přetížení znovu zapnout** byly zrušeny. Uložené hodnoty platí dál.

## 1.5.0

- **Nastavení systému:** vyber, co máš (domácí baterie, ATS, EV, bojler). Vypnuté zařízení zmizí a HEM ho neřídí.
- Záložka **Solární systém** je rozdělená na FVE, baterii, EPS, síť a tarif, ATS a stav měniče. Auto a wallbox jsou společně v záložce **EV**, oznámení patří pod ni.
- Entity jsou v panelu, ke kterému patří, a za výběrem je vidět aktuální hodnota. Chybějící důležitá entita má vykřičník.
- **Stav měniče:** provozní stavy a číselné kódy se hodnotí jako v normě, výstraha nebo porucha. Nově lze přiřadit entity výstrah. **Text alarmu už o stavu nerozhoduje**, jen se zobrazuje; poruchu hlídej kódem, provozním stavem nebo binárním alarmem.
- **Statistiky** nabíjení auta (solár, NT, VT, mimo wallbox) a bojleru (solár, NT, VT) po měsících. Sbírají se od instalace této verze.
- **Skutečná kapacita baterie auta** se počítá z nabíjení aspoň o 20 %, s odhadovanou účinností 90 %. Nabíjení mimo domov je odhad z procent baterie.
- Nové senzory v kWh (`sensor.smart_energy_ev_energy_*`, `sensor.smart_energy_boiler_energy_*`) můžeš přidat v panelu **Energie** mezi jednotlivá zařízení.

## 1.4.3

- Všechny záložky Nastavení mají stejný vzhled: rozbalovací panely, na začátku zavřené. Patří mezi ně i **Entity zařízení**, zásuvky, sledované entity a **Řízení HEM**.
- Entita se vybírá přímo v řádku: napiš část názvu nebo ID a klepni na výsledek. Tlačítko Změnit zmizelo.
- Hledání entit najde i část slova, například `ev_`.
- Nadpis zařízení nad panely zmizel, ukazuje ho vybraná záložka.

## 1.4.2

- **Nastavení je přestavěné podle zařízení.** Záložky Solár a měnič, Wallbox, Auto, Bojler, Spotřebiče, Oznámení a Protokol jsou vždy nahoře. Entity zařízení jsou přímo na stránce zařízení, chybějící povinná entita je označená oranžovou tečkou a tlačítkem Doplnit.
- **Změny se ukládají samy.** Tlačítko Uložit zmizelo. Nahoře se zobrazí „Uloženo“ a hodnoty mimo rozsah se neuloží.
- Výběr entity se uloží hned po vybrání. Vyhledávání už vybranou entitu neskryje.
- Rozbalené seznamy jsou nahrazeny běžnými rozbalovacími nabídkami.
- Přepínač **Řízení HEM** je na záložce Solár a měnič. V záhlaví je jediná ikona, která přepíná mezi Přehledem a Nastavením.
- Karty Solár a Auto a wallbox mají na Přehledu stejnou výšku.
- Staré adresy `/nastaveni/limity` a `/nastaveni/entity` dál fungují.

## 1.4.1

- Schéma **Solár, měnič a ATS** je přehlednější. Zůstal jediný rámeček u měniče, ostatní uzly mají jen ikonu a hodnotu.
- ATS je přepínač s kontakty **EPS** a **SÍŤ**. Vodiče na něj přesně navazují a animace ukazuje směr toku ze zdroje přes přepínač do domu.
- Na aktivních vodičích jsou štítky s výkonem. Ikony a budíky mění barvu podle stavu: šedá bez toku, barva při toku. Hlášení měniče označené jako porucha je oranžové, červená zůstává jen pro velmi nízké nabití baterie.
- FVE ukazuje dnešní výrobu a odhad výroby. Pro odhad přiřaď v **Entitách** volitelný senzor **Dnešní odhadovaná výroba FVE** (kWh nebo Wh, například z Forecast.Solar nebo Solcastu).
- Síť a dům ukazují dnešní energii (`≈` značí odhad z okamžitého výkonu). Baterie ukazuje směr toku šipkami `▲` a `▼` a dnešní součty šipkami `↑` a `↓`.
- Řádek EPS u domu zmizel. Při překročení limitu EPS se varování dál zobrazí.

## 1.4.0

- Regulátor slučuje série změn stavu do jednoho vyhodnocení za sekundu. Pravidelný cyklus po 5 sekundách zůstává. Zátěž Home Assistantu klesá a rozhodování se nemění.
- Oznámení spotřebičů se odesílají na pozadí. Pomalá notifikační služba už nezdržuje regulaci wallboxu ani ochranu EPS.
- Údaje o spotřebičích, statistiky a indikátory se neukládají do historie recorderu. Databáze roste pomaleji. Aktuální hodnoty zůstávají v atributech senzorů.
- Statistiky odebraných zásuvek se čistí při změně nastavení, ne při každém cyklu. Napětí 230 V je jedna sdílená konstanta.
- Nastavení preseta u odebraného spotřebiče už nespadne na chybějící stav.
- Projekt obsahuje testy čisté logiky (`tests/`) a kontrolu v GitHub Actions (testy, `ruff`, `hassfest`, HACS).

## 1.3.3

- Formuláře mají popisek vlevo a zadávací pole vpravo, včetně nastavení spotřebičů, wallboxu, ATS, bojleru, pravidel, entit a notifikací.
- Nastavení používá záložky a přímo viditelné volby místo rozbalovacích sekcí a nabídek.
- Číselné priority už HEM nepoužívá. Spotřebiče dříve vyňaté hodnotou +3 se převedou do režimu Jen sledovat.
- Vydání obsahuje univerzální karty, editor pravidel, časovače, blokace a oznámení.

## 1.3.2

- Nastavení spotřebičů používá kompaktní karty s úpravami přímo pod spotřebičem.
- Editor přidává pravidla, časovače, blokace, oznámení a servisní údaje. Bojler používá vlastní presety termostatu.
- Priority se nastavují přímo u zařízení. Nastavení wallboxu je pod jednou rozbalovací sekcí.
- Opravuje otevření a uložení formuláře spotřebiče při přesunu uvnitř panelu.

## 1.2.3

- Solár má přednost před nízkým tarifem. Oba režimy lze povolit souběžně. Nabíjení ze sítě je možné při nízkém tarifu. Manuální režim spouští uživatel.
- Solár, NT, předehřev a manuál mají vlastní maximální proud a interval mezi kroky. Nabíjení začíná na 6 A a proud roste po 1 A. Po zastavení, odpojení, poruše nebo změně zdroje HEM obnoví 6 A, jakmile je wallbox dostupný.
- Nastavení wallboxu umožňuje upravit rezervu pro start ze soláru a zapnout ochranu podle teploty měniče. Pro teplotní ochranu přiřaď senzor a nastav teplotní meze.
- V části **Nastavení → Notifikace** lze vybrat telefon s aplikací Home Assistant Companion. Oznámení po připojení kabelu může nabídnout volbu režimu.
- Karta auta a wallboxu při krátkém výpadku měření zobrazuje označené poslední známé hodnoty.

## 1.2.2

- Formuláře mají dva sloupce a na úzkých obrazovkách jeden. Dvoupolohové přepínače jsou menší a vedle popisků.
- Karta auta má barevnou baterii s deseti dílky a tlačítka **Manuál**, **Solár** a **NT**. Při výpadku údaje o nabití ukáže poslední známou hodnotu. Pro řízení a výpočet času do cíle používá čerstvé měření.
- Karta bojleru přebírá režim, stav ohřevu a nabídku presetů z termostatu. Teplotu řídí termostat. HEM může pozastavit ohřev při nedostatku výkonu nebo zásahu ochrany EPS.
- Ikona zobrazuje dům s bleskem. Širší logo přidává název **Home Energy Manager** a má variantu pro světlé i tmavé pozadí.

## 1.2.0

Dvoupolohové volby v HEM používají přepínače se zelenou polohou ON a černou OFF. V **Nastavení → Priority a reakce** lze zvolit **Pevné pořadí**. V tomto režimu rozhoduje základní priorita a dostupný výkon. Při vypnuté volbě se k základu dál přičítají body. Nastavení ochrany EPS, ATS a minimální časy zařízení platí v obou režimech. Při aktualizaci se ponechá dosavadní bodové řízení. Pro samostatné karty aktualizuj verzi zdroje podle postupu níže.
