# První nastavení

Celkové **řízení HEM** nech při nastavování vypnuté. HEM pak jen zobrazuje a nic nespíná.

*Snímky v návodech jsou z ukázkových dat.*

## 1. Solární systém

![Záložka Solární systém](images/solarni-system.jpg)

- V **Nastavení systému** vyber, co máš: domácí baterii, ATS, auto, bojler.
- V každém bloku přiřaď entity. Oranžový vykřičník označuje chybějící důležitou entitu.
- V bloku **EPS** nastav limit měniče a rezervu.
- Změny se ukládají samy.

## 2. Auto a wallbox

![Pravidla nabíjení auta](images/nabijeni-auta.jpg)

Nabíjení má tři pevná pravidla **SOLAR**, **NT** a **ON**. SOLAR a NT mohou běžet zároveň, **OFF** nabíjení vypne. Přiřaď wallbox, vozidlo a případně předehřev.

## 3. Bojler

Na záložce **Bojler** přiřaď termostat nebo relé spirály a nastav pravidla ohřevu.

## 4. Spotřebiče

![Seznam spotřebičů](images/spotrebice.jpg)

Klepni na **Přidat spotřebič**, vyber ovládací entitu a typ a zkontroluj pravidla. U každého spotřebiče přepínáš **ON / RULES / OFF**. Pravidla popisuje [návod k pravidlům](pravidla.md).

## 5. Zapnutí řízení

1. Vypni vlastní automatizace, které ovládají stejné entity. Jinak se budou s HEM přebíjet.
2. Zapni **Řízení HEM**.
3. První dny sleduj záložku **Protokol**: ukazuje, co HEM udělal a proč.

## Přehled

![Přehled](images/prehled.jpg)
