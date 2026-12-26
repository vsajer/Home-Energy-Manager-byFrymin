# Provoz a chování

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
- Když v nízkém tarifu bojler opravdu topí (volbou NT nebo tlačítkem ON) a auto se nenabíjí ze slunce, HEM se zapnutým automatickým přepínáním ATS přepne dům na síť. Vrátí ho 10 minut po dotopení nebo s koncem tarifu. Nepřepne, když slunce na bojler stačí, když by dům s bojlerem překročil proudový limit sítě (rezerva se tady nepřičítá) nebo je dům přepnutý ručně.
- V **Nastavení → Spotřebiče** jsou samostatné skupiny pro wallbox, bojler a zásuvky. **Solár a ATS** obsahuje společné limity, ochranu EPS, přepínání a interpretaci alarmu. **Entity** slouží k přiřazení snímačů.
- Pro ochranu EPS nastav limit, rezervu a dobu stabilního návratu. Volitelně přiřaď číselný a textový senzor alarmu. Každý seznam kódů nebo přesných textů odděluj středníkem. Namapovaná porucha vyvolá ochranu, neznámý stav blokuje přidání zátěže na EPS. Ochranu domácí baterie zajišťuje měnič. K zobrazení směru toku baterie použij W nebo kW s kladnou hodnotou pro nabíjení. Kladný výkon sítě znamená odběr.
- ATS vyžaduje nezávislý snímač skutečné polohy, ověřený význam obou poloh a ověřené hardwarové blokování zdrojů. Přepnutí čeká na klid wallboxu a potvrzení polohy. V okně **Solár a ATS** jsou tři přepínače: **Relé sítě** (ON / RULES / OFF), **Nabíjení** domácí baterie ze sítě (ON / RULES / OFF) a **Dům (ATS)** (SÍŤ / RULES / MĚNIČ). RULES nechává rozhodnutí na pravidlech, ostatní polohy platí, dokud je nezměníš. ON u relé jen sepne relé; když relé samo vypadne, HEM ho znovu nesepne. ON u nabíjení nabíjí hned v rámci proudového limitu sítě s předností auta a skončí při 100 %. U systému bez ATS nastav pevný zdroj.
- Zapnuté řízení umožňuje povely podle jednotlivých režimů **Auto / Ručně**. Před zapnutím vypni původní automatizace ovládající stejné entity. **Protokol** uchovává 1000 posledních povelů a změn nastavení provedených přes panel. Zobrazíš vše, jen **Nastavení**, nebo jen **Aktivity**.
- Pro nové zásuvky HEM navrhne jednoznačně nalezený senzor příkonu. Prahy ikon jsou ve W, dosvit v sekundách. Při prahu 0 W se bez aktuálního měření může použít stav zásuvky. Výchozí práh nových zásuvek je 10 W.
- Denní hodnoty čerpají z přiřazených denních měřidel výroby FVE, wallboxu a bojleru. Spotřeba počítaná integrací z příkonu je označená **≈**. Odhady zahrnují období s dostupnými měřeními od aktivace nové verze. Pro chybějící údaje panel zobrazuje pomlčku.

## Nabíjení a příprava auta

Wallbox podporuje solární nabíjení, nízký tarif a tlačítko ON pro nabíjení hned. Při zapnutém Soláru i NT má přednost potvrzený stabilní solární přebytek. Při jeho nedostatku může HEM použít síť po 10 minutách potvrzeného nízkého tarifu. Pro síťový provoz přiřaď čerstvé měření zatížené fáze v A. Pro tři fáze přiřaď všechny tři. Proudový limit se vztahuje na každou přiřazenou fázi.

V **Nastavení → Spotřebiče → Wallbox · proud a náběh** nastav pro Solár, NT, Předehřev a ON vlastní maximum a prodlevu mezi kroky. Všechny relace začínají při 6 A a zvyšují proud po 1 A. Snížení podle dostupné rezervy probíhá hned. Po ukončení relace, odpojení, poruše nebo změně zdroje HEM obnoví 6 A, jakmile je dostupný setpoint a relace je potvrzeně vypnutá.

V **Nastavení → Spotřebiče → Wallbox · teplota měniče** můžeš zapnout omezení proudu z EPS. V **Entitách** přiřaď vnitřní teplotu měniče a v nastavení uveď hranice podle dokumentace měniče. Hranice obnovy musí být pod hranicí omezení a ta pod hranicí STOP.

Při připojeném vozidle lze povolit odběr na 10 až 60 minut, ihned nebo během následujících 24 hodin. HEM použije potvrzený zdroj, jehož rezerva pokryje odběr. Automatické nabíjení i příprava ze sítě vyžadují nízký tarif; tlačítko **ON** nabíjí hned a bez dostatku slunce bere ze sítě i ve vysokém tarifu. V **Nastavení → Spotřebiče → Wallbox** lze zapnout automatické otevření okna při startu klimatizace, pokud wallbox čeká nebo je pozastavený a relace ještě neběží. Klimatizaci spouští vozidlo. Vypnutá **Automatika wallboxu** zastaví automatické spouštění relace, přepínání ATS a automatickou přípravu vozidla.

V **Nastavení → Notifikace** vyber telefon a události wallboxu. Oznámení obsahují čas a u konce nabíjení i délku a nabité kWh. Tlačítka v oznámení o připojení platí deset minut pro stejné připojení kabelu. Volba režimu vyžaduje správce Home Assistantu a zapnuté řízení HEM.

Pro wallbox přiřaď dostupnost kabelu, relaci, setpoint A, výkon a stav. Pokud zařízení vrací vlastní stavy, vytvoř šablonový senzor se stavy plug-in zařízení `plugged_in`, `idle`, `sleep`, `waiting`, `paused`, `charging`, `charged` nebo `fault`.
