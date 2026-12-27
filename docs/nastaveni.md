# První nastavení

Celkové **řízení HEM** nech při nastavování vypnuté. HEM pak jen zobrazuje a nic nespíná.

*Snímky v návodech jsou z ukázkových dat.*

## 1. Solární systém

![Záložka Solární systém](images/solarni-system.jpg)

- V **Nastavení systému** vyber, co máš: domácí baterii, ATS, auto, bojler.
- V každém bloku přiřaď entity. Oranžový vykřičník označuje chybějící důležitou entitu.
- V bloku **EPS** nastav limit měniče a rezervu.
- Změny se ukládají samy.

### Nízký tarif

V sekci **Tarif HDO** přiřaď signál nízkého tarifu. S rozvrhem (senzor s atributem `schedule`, například z integrace ČEZ HDO) HEM ukáže další okno NT, na kartě auta odhadne, jestli se nabití stihne přes noc, a upozorní, když data vyprší.

## 2. Auto a wallbox

![Pravidla nabíjení auta](images/nabijeni-auta.jpg)

Nabíjení má tři pevná pravidla **SOLAR**, **NT** a **ON**. SOLAR a NT mohou běžet zároveň, **OFF** nabíjení vypne. Přiřaď wallbox, vozidlo a případně předehřev.

- **Dojezd auta:** s ním karta ukáže kilometry a rychlost nabíjení v km/h (odhad z výkonu).
- **Nabíjet do:** cíl jde měnit přímo na kartě. Je-li **Max. nabití nastavené v autě** entita `number`, jde o jednu hodnotu: změna v autě se propíše do HEM a změna v HEM do auta, v krocích, které auto umí (třeba 50–100 % po 10). Limit jen ke čtení (`sensor`) HEM nepřepisuje a platí nižší z obou.
- **Klimatizace:** přiřadíš-li jako předehřev entitu `climate`, na kartě ji zapneš a nastavíš teplotu.
- **Kapacita baterie:** zadej ji ručně, nebo zapni „Kapacitu brát z měření nabíjení“. Účinnost nabíjení udává, kolik energie ze zásuvky skončí v baterii.

**Jednorázový plán** v detailu auta odloží start (v určitý čas nebo za pár hodin) a zastaví po čase nebo po dodaných kWh. Po zastavení zůstane nabíjení stát, dokud auto neodpojíš nebo nestiskneš režim.

## 3. Bojler

Elektrický bojler nebo spirálu vyber v **Nastavení → Topení a bojler → Sestava**. Potom v **Teplá voda → Spirála** přiřaď termostat nebo relé spirály.

Ohřev řídí **Pravidla ohřevu** v části Teplá voda. Skládají se stejně jako [pravidla spotřebičů](pravidla.md), jen zdroj je jiný: **SOLAR** ohřívá spirálou z přebytku, **NT** spirálou v nízkém tarifu, **spirála kdykoli** i ze sítě a **KOTEL** (u čerpadla **TČ**) kotlem, který ohřívá stejný bojler. Tlačítka SOLAR, NT a KOTEL svoje pravidla zapínají a pozastavují, když žádné není, vytvoří ho. Když vodu ohřívají oba zdroje, má Spirála a Kotel každý svůj řádek tlačítek. **ON** ohřívá hned a jen spirálou, kotel mezitím čeká. **OFF** vypne jen zdroj, u kterého je. V detailu bojleru je i **Termostat ručně**: ruční volba vypne automatiku bojleru, zpátky ji vrátí přepínač nebo tlačítko SOLAR či NT. Bez pravidla HEM ohřev neřídí.

## 4. Topení

![Karta Topení](images/topeni.jpg)

Na záložce **Topení a bojler** vyber **Sestavu** a potvrď ji. Tím se topení ukáže v HEM; s volbou **Bez kotle** a teplou vodou **Neřeší** se skryje. Kotel nebo čerpadlo HEM jen sleduje. Řídit topení začne, až zapneš [Regulaci topení](#regulace-topení).

![Nastavení topení](images/topeni-nastaveni.jpg)

- **Sestava:** vyber zdroj tepla, teplou vodu, topení a elektrickou spirálu. Obrázek se hned překreslí, uloží se to až tlačítkem **Použít tuto sestavu**. **Samostatný el. bojler** je bojler, který kotel neohřívá. **Bez kotle** je dům, kde HEM hlídá jen teplou vodu. Další položky na záložce se ukazují podle sestavy. U dřeva, pelet a dálkového tepla HEM nepočítá cenu.
- **EMS‑ESP:** kotel připojený přes EMS‑ESP a MQTT najde HEM sám. Načte i počítadla teplé vody a termín servisu nastavený v kotli. Jiný kotel, čerpadlo nebo čidlo přiřaď v části **Odkud se berou údaje**. Co nemáš, to se neukáže.
- **Přehled topení (ems-esp-boiler-monitor):** při prvním zapnutí HEM převezme sestavu, meze tlaku, plynoměr a termíny údržby. Pak můžeš starou integraci odebrat.
- **Elektrická spirála:** s volbou **Ano** ukazuje bojler na kartě Topení režim spirály z kroku 3. Klepnutím na bojler otevřeš tlačítka ON, SOLAR, NT a OFF. Zároveň samostatná karta Bojler z přehledu zmizí.
- **Ohřev vody kotlem:** je v **Topení a bojler → Teplá voda → Kotel**. U kotle s EMS‑ESP tu zapneš nebo vypneš ohřev, spustíš jednorázový ohřev a vybereš režim. Hodnoty se zapisují přímo do kotle. Dokud kotel neřídí žádné pravidlo, nastavíš tu i teplotu vody. Spotřebu a cenu po měsících ukazuje **Statistika kotle**.
- **Kotel a spirála společně:** v Sestavě vyber **Bojler** a El. spirála **Ano**. Spirála i kotel pak berou každý první pravidlo, které pro něj platí. Kotel počká, když vodu ohřívá spirála podle pravidla nad ním. **Neohřívej** zastaví všechna pravidla pod sebou. Od prvního pravidla s kotlem mu HEM nastavuje teplotu vody (entita `dhw_seltemp` z EMS‑ESP). Když žádné pravidlo neplatí, drží kotel aspoň nejnižší teplotu z části **Kotel**. Po smazání posledního takového pravidla dostane kotel zpátky původní teplotu. Vypni vlastní automatizace, které řídí stejný bojler. Ochranný ohřev proti legionele zůstává na kotli.
- **Plyn:** ceník a přepočet m³ na kWh zadej v **Nastavení → Ceny → Plyn**.
- **Když přebytek ze solárů nestačí:** přidej pravidlo KOTEL nebo spirála kdykoli s podmínkami „čas je mezi 17:00 a 23:59“ a „teplota vody < 50 °C“ a s koncem „voda nemá“.
- **Levnější ohřev vody:** podmínka **vodu teď levněji ohřívá** porovná cenu tepla z kotle (čerpadla) a ze spirály. Dej ji třeba k pravidlu NT s hodnotou spirála.
- **Upozornění a údržba:** porucha, výpadek údajů, tlak mimo meze a termín údržby chodí tam, co vybereš v **Upozornění → Kam posílat**. Bez výběru chodí na výstupy oznámení auta.

### Regulace topení

![Regulace v detailu topení](images/topeni-regulace.jpg)

HEM z venkovní teploty a teploty doma počítá, jak teplou vodu má kotel posílat. Potřebuješ kotel s entitou `number` pro požadovanou teplotu vody (v EMS‑ESP `selflowtemp`), aspoň jednu TH zónu s teploměrem a teplotu venku nebo počasí.

1. Jiný regulátor kotle (třeba SAT) v **Nastavení → Zařízení a služby** zakaž nebo odeber, dokud běží, HEM neřídí. SAT mohl v kotli nechat nízkou nejvyšší teplotu topení (`heatingtemp`), zkontroluj ji.
2. Vyber **Počasí a předpověď**. HEM z něj bere i **Teplotu venku** a **Vlhkost venku**. Máš-li venku vlastní čidla, vyber je tam, mají přednost; při výpadku teploměru HEM po 6 hodinách přejde na počasí. Vlhkost venku se jen ukazuje na kartě. Teplotu a vlhkost doma počítá HEM sám z TH zón (bod 5), aspoň jednu proto přidej před zapnutím.
3. Nastav **Teplotu vody při −12 °C venku**. Pro radiátory začni na 50 °C, pro podlahovku na 35 °C. Přesnou hodnotu ti HEM časem navrhne v detailu topení.
4. Nastav **Nejvyšší teplotu vody**. U podlahovky se řiď tím, co dovolí podlaha.
   **Teplota v režimu PRYČ** platí, když nikdo není doma. Teplotu DOMA nastavíš po zapnutí na kartě **TH zóny** v **Časové ose termostatů**, řádek Dům: klepni na úsek a změň čas nebo teplotu, u prázdného úseku základní teplotu.
5. Na kartě **TH zóny** přidej postupně zóny a u každé vyplň teplotu, vlhkost a okno. Ze zón se zaškrtnutým **TH řídí kotel** počítá HEM průměrnou teplotu doma, vlhkost ze všech zón. Zónu s otevřeným oknem z teploty vynechá, a když jsou otevřená okna ve všech, topení zastaví. Zóna, která má místo teploměru termostat, má svůj cíl a kotel topí i jen kvůli ní. Okno se zaškrtnutým **Okno blokuje kotel** zastaví celé topení. Stav všech oken počítá HEM sám do `binary_sensor.smart_energy_windows`. Když má vybrané počasí hodinovou předpověď, HEM topí dopředu podle oteplení a ochlazení. V tabulce **Koeficient podle počasí** nastav, o kolik stupňů topit víc (+) nebo míň (−), když prší, svítí slunce nebo fouká.
6. Ve **Výstupu termostatu** nech **Vodu v kotli**, nebo zvol **Jen PWM výstup**, když má termostat řídit něco jiného než kotel. Kotel pak HEM nechá být a `climate.smart_energy_heating` funguje jako samostatný virtuální termostat. Příklad automatizace pro relé:

   ```yaml
   triggers:
     - trigger: state
       entity_id: binary_sensor.smart_energy_heating_pwm
       to: ["on", "off"]
   actions:
     - action: "switch.turn_{{ trigger.to_state.state }}"
       target:
         entity_id: switch.moje_rele
   ```
7. Zapni **Řídit topení** (hned nahoře v části Regulace topení) a **Řízení HEM**. První den kontroluj teplotu vody i doma.

Podlahovku chraň i mechanicky (termostatický ventil, havarijní termostat). HEM ji nenahrazuje.

### Termostat TH zóny a hlavice na radiátorech

Na kartě **TH zóny** může mít každá zóna vlastní termostat. Potřebuje samostatný teploměr v pokoji a jednu až čtyři hlavice.

1. Vyber **Teplotu** zóny a případně **Okno**. **Okno zavře hlavice v této zóně** je zapnuté samo.
2. V části **Termostat a hlavice** zvol **Výstup**:
   - **Chytrá hlavice** (`climate`): HEM ji přepne na ruční režim a posílá jí zadanou teplotu. Hlavice měří u horkého radiátoru víc, než je v pokoji, a HEM to vyrovnává. Povel posílá při změně aspoň o 0,5 °C a nejvýš jednou za 5 minut; změnu cíle a otevření okna hned.
   - **PWM** (`switch`, `input_boolean`): relé je v každém cyklu zapnuté tak dlouho, kolik tepla je potřeba.
   - **Binární**: relé zapne o 0,2 °C pod cílem a vypne o 0,1 °C nad ním.
3. Vyber hlavice a nastav **Základní teplotu**. Jinou teplotu na část dne nastavíš nahoře v **Časové ose termostatů**: klepni na úsek a změň čas, dny nebo teplotu.
4. Zaškrtni **TH řídí kotel**, když má kotel topit i jen kvůli této zóně. Do průměru teploty doma se pak nepočítá.

Hlavice pracují, jen když kotel topí, a ještě 15 minut potom. Při otevřeném okně se zavřou, mráz pod 6 °C je zase otevře. Když vypadne teploměr, řídí se chytrá hlavice vlastním čidlem a relé běží na 30 %. PRYČ sníží i teplotu TH zón. Relé musí ovládat pohon, který se otevírá pod napětím.

Každá zóna s hlavicemi má v Home Assistantu termostat `climate.hem_…`. Ruční změna na něm platí do další změny času. Jiné automatizace, které hlavice nastavují, vypni; HEM na ně upozorní. Aspoň jeden radiátor nech bez hlavice, aby měla voda z kotle kudy téct.

### Plynoměr

**Nastavení → Topení a bojler → Plynoměr**. Máš-li v Home Assistantu čidlo se stavem plynoměru, vyber ho. Jinak stačí jazýčkový kontakt na plynoměru jako `binary_sensor`:

1. Vyber ho v poli **Jazýček na plynoměru** a pole **Plynoměr** nech prázdné.
2. Zadej **m³ na jedno sepnutí**. Bývá to 0,01 nebo 0,1 a je to napsané na plynoměru (například 1 imp = 0,01 m³).
3. Opiš **Stav na plynoměru teď**. Oprava stavu se nepočítá jako spotřeba.

HEM vytvoří čidlo `sensor.smart_energy_gas_meter`, které můžeš vybrat i v panelu Energie. Sepnutí, která proběhnou, když Home Assistant neběží, se nezapočítají (nejvýš jedno).

### Záloha a obnova

Na záložce **Solární systém** v bloku **Záloha a obnova** stáhneš nastavení HEM do souboru JSON: přiřazené entity, pravidla, spotřebiče a počítadla. Obnova současné nastavení přepíše a nechá **Řízení HEM** vypnuté. Počítadla se nikdy nesníží. Soubor obsahuje názvy tvých entit, nesdílej ho veřejně.

## 5. Spotřebiče

![Seznam spotřebičů](images/spotrebice.jpg)

Klepni na **Přidat spotřebič**, vyber ovládací entitu a typ a zkontroluj pravidla. U každého spotřebiče přepínáš **ON / RULES / OFF**. Pravidla popisuje [návod k pravidlům](pravidla.md).

- **Název a místnost** jde vybrat z Home Assistantu, **ikonu** ze seznamu s hledáním.
- V sekci **Ikona a stavy podle příkonu** nastavíš rozsvícení, barvu ikony a texty stavu (například od 100 W „Čerpá“).
- **Odhadovaný příkon bez měřiče:** když spotřebič elektroměr nemá, HEM po dobu sepnutí počítá zadané watty a vytvoří senzor energie pro panel Energie.
- **Motohodiny a cykly** si zapneš u spotřebiče; stav se drží i po restartu a má vlastní senzor.
- **Varování:** vyber entitu, stav a text, který se ukáže u ikony (například „Plná nádobka“).

## 6. Zapnutí řízení

1. Vypni vlastní automatizace, které ovládají stejné entity. Jinak se budou s HEM přebíjet.
2. Zapni **Řízení HEM**.
3. První dny sleduj záložku **Protokol**: ukazuje, co HEM udělal a proč.

## Přehled

![Přehled](images/prehled.jpg)
