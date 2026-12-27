"""The switched output of HEM's thermostat, for a relay, a valve or a heater of the user's own choice."""

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME


async def async_setup_entry(hass, entry, async_add_entities):
    controller = entry.runtime_data
    added = []

    @callback
    def add():
        if not added and controller.heating is not None and controller.heating.settings["control"]["enabled"]:
            added.append(HeatingPulse(entry))
            async_add_entities(added)

    controller.listeners.append(add)
    entry.async_on_unload(lambda: controller.listeners.remove(add))
    add()


class HeatingPulse(BinarySensorEntity):
    """Off, not unavailable, whenever the thermostat does not regulate: whatever follows it then switches off."""

    _attr_should_poll = False
    _attr_icon = "mdi:square-wave"

    def __init__(self, entry):
        self.controller = entry.runtime_data
        self._attr_name = f"{SHORT_NAME} Heating PWM"
        self._attr_unique_id = f"{entry.entry_id}_heating_pwm"
        self.entity_id = f"binary_sensor.{DOMAIN}_heating_pwm"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def is_on(self):
        return self.controller.heating.thermostat.published.get("pwm", False)
