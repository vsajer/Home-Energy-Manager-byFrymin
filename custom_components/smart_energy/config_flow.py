"""Set up entity mapping and opt in to individual controls."""

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers.selector import EntitySelector, EntitySelectorConfig

from .const import (
    DOMAIN, ENTITY_DOMAINS, NAME, OPTIONAL_ENTITIES,
)
from .entity_roles import ROLE_QUANTITIES, unit_factor
from .panel_api import set_mode


def entity_schema(values: dict):
    return vol.Schema({
        (vol.Optional if key in OPTIONAL_ENTITIES else vol.Required)(
            key, **({"default": values[key]} if values.get(key) else {})
        ): EntitySelector(
            EntitySelectorConfig(domain=domain if isinstance(domain, str) else list(domain))
        )
        for key, domain in ENTITY_DOMAINS.items()
    })


class SmartConfigFlow(ConfigFlow, domain=DOMAIN):
    """Install one controller for the household."""

    VERSION = 1
    MINOR_VERSION = 7

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        return self._entity_form("user", {}, user_input)

    async def async_step_reconfigure(self, user_input=None):
        entry = self._get_reconfigure_entry()
        return self._entity_form("reconfigure", entry.data, user_input, entry)

    def _entity_form(self, step, defaults, user_input, entry=None):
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
                if entry is not None:
                    return self.async_update_reload_and_abort(
                        entry, data_updates={key: user_input.get(key) for key in ENTITY_DOMAINS}
                    )
                return self.async_create_entry(title=NAME, data=user_input)
        return self.async_show_form(step_id=step, data_schema=entity_schema(user_input or defaults),
                                    errors=errors)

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
