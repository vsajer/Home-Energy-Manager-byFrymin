"""Set up entity mapping and opt in to individual controls."""

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, OptionsFlowWithReload
from homeassistant.core import callback
from homeassistant.helpers.selector import EntitySelector, EntitySelectorConfig

from .const import (
    CONTROL_DEFAULTS, CONTROL_RANGES, DOMAIN, ENTITY_DOMAINS, NAME, OPTIONAL_ENTITIES,
    valid_control_limits,
)
from .entity_roles import ROLE_QUANTITIES, unit_factor


def entity_schema(values: dict):
    return vol.Schema({
        (vol.Optional if key in OPTIONAL_ENTITIES else vol.Required)(
            key, **({"default": values[key]} if values.get(key) else {})
        ): EntitySelector(
            EntitySelectorConfig(domain=domain if isinstance(domain, str) else list(domain))
        )
        for key, domain in ENTITY_DOMAINS.items()
    })


LIMITS = {
    "phases": vol.All(vol.Coerce(int), vol.In((1, 3))),
    **{key: vol.All(vol.Coerce(int), vol.Range(min=low, max=high))
       for key, (low, high) in CONTROL_RANGES.items()},
}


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


class SmartOptionsFlow(OptionsFlowWithReload):
    """Configure operating limits and which actuators are enabled."""

    async def async_step_init(self, user_input=None):
        # The plugs are added and changed in HEM's own panel, so only the limits are left here.
        self._saved = dict(self.config_entry.options)
        return await self.async_step_operating()

    async def async_step_operating(self, user_input=None):
        errors = {}
        if user_input is not None:
            if not valid_control_limits(user_input):
                errors["base"] = "invalid_limits"
            elif not user_input["control_source"] or user_input["control_ev"]:
                return self.async_create_entry(data={**self.config_entry.options, **user_input})
            else:
                errors["control_source"] = "source_requires_ev"

        values = {**CONTROL_DEFAULTS, **self._saved, **(user_input or {})}
        schema = vol.Schema({
            vol.Required(key, default=values[key]): LIMITS.get(key, type(CONTROL_DEFAULTS[key]))
            for key in CONTROL_DEFAULTS if key == "priority_solar_delay_s" or
            not (key.startswith("priority_") or key.endswith("_priority"))
        })
        return self.async_show_form(step_id="operating", data_schema=schema, errors=errors)
