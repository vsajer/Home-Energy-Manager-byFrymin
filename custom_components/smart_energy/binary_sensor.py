"""The switched output of HEM's thermostat, for a relay, a valve or a heater of the user's own choice."""

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME


async def async_setup_entry(hass, entry, async_add_entities):
    controller = entry.runtime_data
    added, windows = [], []

    @callback
    def add():
        if not added and controller.heating is not None and controller.heating.settings["control"]["enabled"]:
            added.append(HeatingPulse(entry))
            async_add_entities(added)
        if not windows and controller.heating is not None and controller.heating.thermostat.windows() is not None:
            windows.append(OpenWindows(entry))
            async_add_entities(windows)

    controller.listeners.append(add)
    entry.async_on_unload(lambda: controller.listeners.remove(add))
    add()


class HeatingState(BinarySensorEntity):
    _attr_should_poll = False

    def __init__(self, entry, key, name):
        self.controller = entry.runtime_data
        self._attr_name = f"{SHORT_NAME} {name}"
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self.entity_id = f"binary_sensor.{DOMAIN}_{key}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()


class HeatingPulse(HeatingState):
    """Off, not unavailable, whenever the thermostat does not regulate: whatever follows it then switches off."""

    _attr_icon = "mdi:square-wave"

    def __init__(self, entry):
        super().__init__(entry, "heating_pwm", "Heating PWM")

    @property
    def is_on(self):
        return self.controller.heating.thermostat.published.get("pwm", False)


class OpenWindows(HeatingState):
    """On while any window of the zones is open, with the delays the user has set."""

    _attr_device_class = BinarySensorDeviceClass.WINDOW

    def __init__(self, entry):
        super().__init__(entry, "windows", "Open Windows")

    @property
    def available(self):
        return self.controller.heating.thermostat.windows() is not None

    @property
    def is_on(self):
        return bool((self.controller.heating.thermostat.windows() or {}).get("open"))

    @property
    def extra_state_attributes(self):
        return self.controller.heating.thermostat.windows() or {}
