"""Expose the decisions as dashboard and automation inputs."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import UnitOfEnergy
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME
from .history import CATEGORIES

DEVICE_NAMES = {"ev": "EV Charging", "boiler": "Water Heater"}
CATEGORY_NAMES = {"solar": "Solar", "nt": "Low Tariff", "vt": "High Tariff", "away": "Away"}


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([
        DecisionSensor(entry, "ev", "Wallbox", "mdi:ev-station"),
        DecisionSensor(entry, "boiler", "Water Heater", "mdi:water-boiler"),
        DecisionSensor(entry, "outlets", "Outlets", "mdi:power-socket-eu"),
        *(EnergySensor(entry, device, category)
          for device, categories in CATEGORIES.items() for category in categories),
        CapacitySensor(entry),
        BatteryEtaSensor(entry),
    ])


class DecisionSensor(SensorEntity):
    _attr_should_poll = False
    # Large or fast-changing attributes are shown live but kept out of the recorder database.
    _unrecorded_attributes = frozenset({"outlets", "statistics", "pv_statistics", "indicator", "history"})

    def __init__(self, entry, key, name, icon):
        self.controller = entry.runtime_data
        self.key = key
        self._attr_name = f"{SHORT_NAME} {name}"
        self._attr_icon = icon
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self.entity_id = f"sensor.{DOMAIN}_{key}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def native_value(self):
        return self.controller.diagnostics[self.key].get("state")

    @property
    def extra_state_attributes(self):
        return {key: value for key, value in self.controller.diagnostics[self.key].items()
                if key != "state"}


class HistorySensor(SensorEntity):
    _attr_should_poll = False

    def __init__(self, entry, key, name):
        self.controller = entry.runtime_data
        self._attr_name = f"{SHORT_NAME} {name}"
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self.entity_id = f"sensor.{DOMAIN}_{key}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()


class EnergySensor(HistorySensor):
    """A running total in kWh that the Home Assistant Energy dashboard can use."""

    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR

    def __init__(self, entry, device, category):
        super().__init__(entry, f"{device}_energy_{category}", f"{DEVICE_NAMES[device]} {CATEGORY_NAMES[category]}")
        self.device, self.category = device, category

    @property
    def native_value(self):
        return self.controller.history.total_kwh(self.device, self.category)


class CapacitySensor(HistorySensor):
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR
    _attr_icon = "mdi:car-battery"

    def __init__(self, entry):
        super().__init__(entry, "ev_battery_capacity", "EV Battery Capacity")

    @property
    def native_value(self):
        return self.controller.history.capacity()


class BatteryEtaSensor(HistorySensor):
    """Minutes until the home battery is full."""

    _attr_native_unit_of_measurement = "min"
    _attr_icon = "mdi:battery-clock"

    def __init__(self, entry):
        super().__init__(entry, "battery_eta", "Battery Full In")

    @property
    def native_value(self):
        return self.controller.battery_eta_min
