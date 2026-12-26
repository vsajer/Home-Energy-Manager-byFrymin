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
    OUTLET_DEFAULTS, OUTLET_RANGES, valid_control_limits,
)
from .entity_roles import ROLE_QUANTITIES, unit_factor
from .outlets import valid_outlet_meter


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
        self._saved = dict(self.config_entry.options)
        self._outlets = list(self._saved.get("outlets", []))
        menu = ["operating", "add_outlet"]
        if self._outlets:
            menu.extend(("edit_outlet", "remove_outlet"))
        return self.async_show_menu(step_id="init", menu_options=menu)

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

    async def async_step_add_outlet(self, user_input=None):
        self._selected = None
        return await self.async_step_outlet(user_input)

    async def async_step_edit_outlet(self, user_input=None):
        if user_input is not None:
            self._selected = user_input["entity"]
            return await self.async_step_outlet()
        return self._pick_outlet("edit_outlet")

    async def async_step_remove_outlet(self, user_input=None):
        if user_input is not None:
            current = self.config_entry.options.get("outlets", [])
            return self._save_outlets([x for x in current if x["entity"] != user_input["entity"]])
        return self._pick_outlet("remove_outlet")

    def _pick_outlet(self, step):
        options = {x["entity"]: x["entity"] for x in self._outlets}
        return self.async_show_form(step_id=step, data_schema=vol.Schema({
            vol.Required("entity"): vol.In(options),
        }))

    def _save_outlets(self, outlets):
        options = {**self.config_entry.options, "outlets": outlets}
        if "appliance_deadlines" in options:
            retained = {item["entity"] for item in outlets}
            options["appliance_deadlines"] = {key: value for key, value in options["appliance_deadlines"].items() if key in retained}
        return self.async_create_entry(data=options)

    async def async_step_outlet(self, user_input=None):
        errors = {}
        other = [x for x in self.config_entry.options.get("outlets", []) if x["entity"] != self._selected]
        current = next((x for x in self._outlets if x["entity"] == self._selected), {})
        if user_input is not None:
            reserved = {self.config_entry.data.get(role) for role in ("session", "source", "wallbox_source")}
            meter = user_input.get("power_sensor")
            if user_input["entity"] in reserved | {x["entity"] for x in other}:
                errors["entity"] = "outlet_reserved"
            elif meter and not valid_outlet_meter(self.hass.states, self.config_entry.data, other,
                                                  meter, current.get("power_sensor")):
                errors["power_sensor"] = "invalid_outlet_meter"
            else:
                if user_input.get("protection_only"):
                    user_input["restart_after_overload"] = False
                settings = {**OUTLET_DEFAULTS, **current, **user_input}
                if user_input.get("power_sensor") is None:
                    settings.pop("power_sensor", None)
                if automation := current.get("automation"):
                    previous = automation["mode"]
                    mode = ("protection" if settings.get("protection_only") else
                            "rules" if settings["enabled"] and previous == "rules" else
                            "solar" if settings["enabled"] else
                            "monitor" if previous == "monitor" else "manual")
                    settings["automation"] = {**automation, "mode": mode}
                return self._save_outlets([*other, settings])

        values = {**current, **(user_input or {})}
        schema = vol.Schema({
            vol.Required("entity"): EntitySelector(EntitySelectorConfig(domain="switch")),
            vol.Required("enabled", default=False): bool,
            vol.Optional("protection_only", default=False): bool,
            vol.Required("restart_after_overload", default=False): bool,
            vol.Optional("power_sensor"): EntitySelector(EntitySelectorConfig(domain="sensor")),
            **{vol.Required(key, default=OUTLET_DEFAULTS[key]): vol.All(
                vol.Coerce(int), vol.Range(min=minimum, max=maximum)
            ) for key, (minimum, maximum) in OUTLET_RANGES.items()},
        })
        return self.async_show_form(
            step_id="outlet", data_schema=self.add_suggested_values_to_schema(schema, values),
            errors=errors,
        )
