"""HEM's own target charge of the car, for the card, dashboards and automations."""

from homeassistant.components.number import NumberEntity
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([TargetChargeNumber(entry)])


class TargetChargeNumber(NumberEntity):
    _attr_should_poll = False
    _attr_native_min_value = 1
    _attr_native_max_value = 100
    _attr_native_step = 1
    _attr_native_unit_of_measurement = "%"
    _attr_icon = "mdi:battery-charging-high"

    def __init__(self, entry):
        self.controller = entry.runtime_data
        self._attr_name = f"{SHORT_NAME} Vehicle Target Charge"
        self._attr_unique_id = f"{entry.entry_id}_ev_target"
        self.entity_id = f"number.{DOMAIN}_ev_target"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def native_value(self):
        return self.controller.config["vehicle_target_soc"]

    async def async_set_native_value(self, value):
        await self.controller.async_set_target_soc(value)
        self.async_write_ha_state()
