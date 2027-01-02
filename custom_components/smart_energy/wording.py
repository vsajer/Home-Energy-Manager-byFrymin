"""How the model is asked to speak, and what of its answer may be used. No Home Assistant here."""

import re

# The characters a person may give the model.
STYLES = {
    "friendly": "Piš přátelsky a vřele, jako dobrý soused. Tykej.",
    "factual": "Piš stručně a věcně, jen fakta a co udělat. Tykej.",
    "professional": "Piš profesionálně a zdvořile, jako správce budovy. Vykej.",
    "funny": "Piš vtipně a hravě, s lehkým humorem, ale údaje nech přesné. Tykej.",
    "butler": "Piš jako starosvětský komorník, uhlazeně a s jemnou ironií. Vykej.",
}
CONCRETE = ("Vždy jmenuj konkrétní místnost nebo zařízení, uveď údaj a co přesně udělat a proč. Nikdy nepiš neurčitě "
            "(někde, něco, v některých místnostech). Neoslovuj tvary, které prozrazují pohlaví (ne „vyvětral jsi“).")
# A sentence that does not say where or what helps nobody.
VAGUE = re.compile(r"\b(někde|něco|některý|některá|některé|některých|některým|některými|některém|některou|kdesi|cosi)\b",
                   re.IGNORECASE)
# What the battery of the car holds is not to be said on a dashboard.
CAR = r"(?:auto|auta|autu|autě|autem|vůz|vozu|voze|vozidl\w*|elektromobil\w*|EV)"
CAR_BATTERY = re.compile(rf"\b{CAR}\b[^,.;!?]*?(?:bateri|nabit[íoýá]|dojezd|\d\s*%|procent)"
                         rf"|(?:bateri|nabit[íoýá]|dojezd)\w*\s+(?:\w+\s+)?{CAR}\b", re.IGNORECASE)
LONGEST = 250


def reword_question(text, about, style, before=()):
    """One notice to be said in other words; before: what has been said lately."""
    return ("Přepiš česky jedno oznámení chytrého domu jinými slovy, jednou nebo dvěma krátkými větami. "
            f"{STYLES[style]} {CONCRETE} Zachovej všechny údaje: čísla piš číslicemi a neměň je, jména místností "
            "a zařízení ponech, nic nepřidávej a nic nevynechej.\n"
            + (f"Týká se: {about}\n" if about else "")
            + (f"Tohle už zaznělo, začni a řekni to jinak: {' | '.join(before)}\n" if before else "")
            + f"Oznámení: {text}")


def _numbers(text):
    return sorted(found.replace(",", ".") for found in re.findall(r"\d+(?:[.,]\d+)?", text))


def reworded(text, answer, names=()):
    """The model's wording when it keeps the facts, else None."""
    new = " ".join(str(answer or "").split()).strip("„“\" ")
    if not new or len(new) > LONGEST or VAGUE.search(new) and not VAGUE.search(text):
        return None
    if _numbers(new) != _numbers(text):
        return None
    said, was = new.casefold(), text.casefold()
    for name in names:
        # Czech changes the end of a name: Ložnice, v ložnici.
        if name.casefold() in was and name.casefold()[:max(3, len(name) - 2)] not in said:
            return None
    return new
