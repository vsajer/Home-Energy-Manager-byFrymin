"""The SOLAR and low tariff rules of the car and the boiler as switches for dashboards and automations."""

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME

MODES = {"solar": ("Charging From Solar", "mdi:solar-power"), "night": ("Charging In Low Tariff", "mdi:weather-night")}
BOILER_MODES = {"solar": ("Heating From Solar", "mdi:solar-power"), "night": ("Heating In Low Tariff", "mdi:weather-night")}


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([*(ChargingRuleSwitch(entry, mode, *MODES[mode]) for mode in MODES),
                        *(HeatingRuleSwitch(entry, mode, *BOILER_MODES[mode]) for mode in BOILER_MODES)])


class ChargingRuleSwitch(SwitchEntity):
    _attr_should_poll = False

    def __init__(self, entry, mode, name, icon):
        self.controller = entry.runtime_data
        self.mode = mode
        self._attr_name = f"{SHORT_NAME} {name}"
        self._attr_icon = icon
        self._attr_unique_id = f"{entry.entry_id}_ev_{mode}"
        self.entity_id = f"switch.{DOMAIN}_ev_{mode}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def is_on(self):
        return self.controller.ev_mode(self.mode)

    async def async_turn_on(self, **kwargs):
        await self.controller.async_set_ev_modes(**{self.mode: True})
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs):
        await self.controller.async_set_ev_modes(**{self.mode: False})
        self.async_write_ha_state()


class HeatingRuleSwitch(ChargingRuleSwitch):
    def __init__(self, entry, mode, name, icon):
        super().__init__(entry, mode, name, icon)
        self._attr_unique_id = f"{entry.entry_id}_boiler_{mode}"
        self.entity_id = f"switch.{DOMAIN}_boiler_{mode}"

    @property
    def is_on(self):
        return bool(self.controller.boiler_mode(self.mode))

    async def async_turn_on(self, **kwargs):
        await self.controller.async_set_boiler_modes(**{self.mode: True})
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs):
        await self.controller.async_set_boiler_modes(**{self.mode: False})
        self.async_write_ha_state()
