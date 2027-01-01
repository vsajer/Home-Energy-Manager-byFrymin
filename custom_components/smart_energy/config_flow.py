"""Set up entity mapping and opt in to individual controls."""

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

import asyncio
import logging

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.selector import (
    EntitySelector, EntitySelectorConfig, TextSelector, TextSelectorConfig, TextSelectorType,
)
from homeassistant.helpers.translation import async_get_translations

from . import gemini
from .const import (
    DOMAIN, ENTITY_DOMAINS, NAME, OPTIONAL_ENTITIES,
)
from .entity_roles import ROLE_QUANTITIES, unit_factor
from .panel_api import set_mode
from .suggest import ANSWER, answers, question, suggest

_LOGGER = logging.getLogger(__name__)
LINKS = {"key_url": "https://aistudio.google.com/apikey", "terms_url": "https://aistudio.google.com/docs/terms"}
WHY = {
    "cs": {"energy": "z panelu Energie", "name": "podle názvu", "device": "podle názvu a zařízení", "ai": "poradila AI",
           "none": "HEM nic nenavrhl, vyber entity ručně.",
           "kept": "Nic nového HEM nenašel, vyplněná pole zůstala.", "head": "**Předvyplněno, zkontroluj:**", "unsure": "**Nejisté, vyber ručně:**",
           "failed": "AI se nepodařilo zeptat, nejasná pole zůstala prázdná.",
           "sign": " (zkontroluj znaménko: nabíjení má být kladné)",
           "switch": " (tuhle entitu bude HEM po zapnutí řízení přepínat)"},
    "en": {"energy": "from the Energy panel", "name": "by its name", "device": "by its name and device",
           "ai": "suggested by AI", "none": "HEM suggested nothing, choose the entities yourself.",
           "kept": "HEM found nothing new, the filled fields stay.",
           "head": "**Filled in, please check:**", "unsure": "**Not sure, choose yourself:**", "failed": "The AI could not be asked, unclear fields stay empty.",
           "sign": " (check the sign: charging must be positive)",
           "switch": " (HEM will switch this one once its control is on)"},
}
SUGGESTED_DOMAINS = ("sensor", "binary_sensor", "switch", "number", "select", "climate")


def entity_schema(values: dict):
    # A suggestion, not a default: what the person clears stays empty.
    return vol.Schema({
        (vol.Optional if key in OPTIONAL_ENTITIES else vol.Required)(
            key, **({"description": {"suggested_value": values[key]}} if values.get(key) else {})
        ): EntitySelector(
            EntitySelectorConfig(domain=domain if isinstance(domain, str) else list(domain))
        )
        for key, domain in ENTITY_DOMAINS.items()
    })


class SmartConfigFlow(ConfigFlow, domain=DOMAIN):
    """Install one controller for the household."""

    VERSION = 1
    MINOR_VERSION = 7

    def __init__(self):
        self._key = ""  # a key typed in now; it goes to the private storage once set up
        self._values = {}
        self._listed = ""

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is None or not self._key_fits(user_input):
            return self._ai_form("user", user_input)
        self._key = user_input.get("ai_key", "").strip()
        await self._prepare({}, self._key)
        return self._entity_form("entities", None)

    async def async_step_entities(self, user_input=None):
        return self._entity_form("entities", user_input)

    async def async_step_reconfigure(self, user_input=None):
        entry = self._get_reconfigure_entry()
        heating = getattr(getattr(entry, "runtime_data", None), "heating", None)
        stored = getattr(heating, "ai_key", "")
        if user_input is None or not self._key_fits(user_input):
            return self._ai_form("reconfigure", user_input, stored)
        self._key = user_input.get("ai_key", "").strip()
        await self._prepare(entry.data, self._key or (stored if user_input.get("ask_ai") else ""))
        return self._entity_form("reconfigure_entities", None, entry)

    async def async_step_reconfigure_entities(self, user_input=None):
        return self._entity_form("reconfigure_entities", user_input, self._get_reconfigure_entry())

    @staticmethod
    def _key_fits(user_input):
        key = user_input.get("ai_key", "").strip()
        return not key or (key.isascii() and key.isprintable() and " " not in key and len(key) <= 200)

    def _ai_form(self, step, user_input, stored=""):
        fields = {vol.Optional("ai_key"): TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))}
        if stored:
            fields[vol.Optional("ask_ai", default=True)] = bool
        return self.async_show_form(step_id=step, data_schema=vol.Schema(fields), description_placeholders=LINKS,
                                    errors={} if user_input is None else {"ai_key": "invalid_key"})

    async def _prepare(self, present, key):
        """Fill the empty fields with what HEM is sure of, and ask the model about the rest."""
        language = "cs" if self.hass.config.language == "cs" else "en"
        words = WHY[language]
        translated = await async_get_translations(self.hass, language, "config", [DOMAIN])
        labels = {role: translated.get(f"component.{DOMAIN}.config.step.entities.data.{role}", role)
                  for role in ENTITY_DOMAINS}
        picked, unclear = suggest(self._items(), await self._energy(), present)
        advised, failed = {}, False
        if key and unclear:
            try:
                # Only the names and units of the candidates leave the house.
                from homeassistant.helpers.aiohttp_client import async_get_clientsession
                async with asyncio.timeout(45):
                    data = await gemini.ask(async_get_clientsession(self.hass), key, question(unclear, labels), ANSWER)
                taken = [*(entity for entity, _ in picked.values()), *(value for value in present.values() if value)]
                advised = answers(data, unclear, taken)
            except Exception as err:  # the setup goes on without the model
                _LOGGER.warning("The setup could not ask the model: %s %s", type(err).__name__, getattr(err, "status", ""))
                failed = True
        reasons = {role: (entity, words[why]) for role, (entity, why) in picked.items()}
        reasons.update({role: (entity, f"{words['ai']}: {why}" if why else words["ai"])
                        for role, (entity, why) in advised.items()})
        self._values = {**{role: entity for role, (entity, _) in reasons.items()},
                        **{role: value for role, value in present.items() if value}}
        lines = []
        for role in ENTITY_DOMAINS:
            if role in reasons:
                entity, why = reasons[role]
                note = words["sign"] if role == "battery_power" and picked.get(role, ("", ""))[1] != "energy" else ""
                if entity.startswith(("switch.", "number.", "select.", "climate.")):
                    note += words["switch"]
                lines.append(f"- **{labels[role]}:** `{entity}` · {why}{note}")
        self._listed = "\n".join([words["head"], "", *lines]) if lines else words["kept" if any(present.values()) else "none"]
        if unsure := [labels[role] for role in unclear if role not in advised]:
            self._listed += f"\n\n{words['unsure']} {', '.join(unsure)}"
        if failed:
            self._listed += f"\n\n{words['failed']}"

    def _items(self):
        registry, devices = er.async_get(self.hass), dr.async_get(self.hass)
        items = []
        for state in self.hass.states.async_all(SUGGESTED_DOMAINS):
            entry = registry.async_get(state.entity_id)
            device = devices.async_get(entry.device_id) if entry and entry.device_id else None
            items.append({
                "entity_id": state.entity_id, "name": state.name,
                "unit": state.attributes.get("unit_of_measurement"),
                "device_class": state.attributes.get("device_class"),
                "platform": entry.platform if entry else None,
                "device_id": entry.device_id if entry else None,
                "device": " ".join(filter(None, (device.name_by_user or device.name, device.manufacturer,
                                                 device.model))) if device else "",
            })
        return items

    async def _energy(self):
        try:
            from homeassistant.components.energy.data import async_get_manager
            return (await async_get_manager(self.hass)).data
        except Exception:  # without the Energy panel the names have to do
            _LOGGER.debug("The energy dashboard is not available", exc_info=True)
            return None

    def _entity_form(self, step, user_input, entry=None):
        defaults = entry.data if entry is not None else {}
        errors = {}
        if user_input is not None:
            for role in ("source", "wallbox_source"):
                if user_input.get(role) and user_input.get("session") == user_input[role]:
                    errors[role] = "entities_conflict"
            if user_input.get("wallbox_source") and user_input.get("source") == user_input["wallbox_source"]:
                errors["wallbox_source"] = "entities_conflict"
            relay = user_input.get("grid_relay")
            if relay and relay in {user_input.get(role) for role in ("source", "wallbox_source", "session")}:
                errors["grid_relay"] = "entities_conflict"
            for role, kind in ROLE_QUANTITIES.items():
                entity = user_input.get(role)
                if entity and entity != defaults.get(role):
                    state = self.hass.states.get(entity)
                    if state is not None and unit_factor(state, kind) is None:
                        errors[role] = "invalid_measurement"
            if not errors:
                key = {"ai_key": self._key} if self._key else {}
                if entry is not None:
                    return self.async_update_reload_and_abort(
                        entry, data_updates={**{role: user_input.get(role) for role in ENTITY_DOMAINS}, **key}
                    )
                return self.async_create_entry(title=NAME, data={**user_input, **key})
        return self.async_show_form(step_id=step, data_schema=entity_schema(user_input or self._values),
                                    errors=errors, description_placeholders={"suggestions": self._listed})

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return SmartOptionsFlow()


class SmartOptionsFlow(OptionsFlow):
    """Only the master switch; everything else is set in HEM's own panel."""

    async def async_step_init(self, user_input=None):
        errors = {}
        entry = self.config_entry
        if user_input is not None:
            # The same path as the switch in the panel, so a running controller lets go of what it holds.
            problem = await set_mode(self.hass, entry, "interventions_active", user_input["interventions_active"])
            if problem is None:
                return self.async_create_entry(data=dict(entry.options))
            errors["base"] = problem[0]
        schema = vol.Schema({vol.Required("interventions_active",
                                          default=entry.options.get("interventions_active", False)): bool})
        return self.async_show_form(step_id="init", data_schema=schema, errors=errors)
