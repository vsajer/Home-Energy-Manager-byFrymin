"""Expose the decisions as dashboard and automation inputs."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import PERCENTAGE, UnitOfEnergy, UnitOfTime
from homeassistant.core import callback

from .const import DOMAIN, SHORT_NAME
from .heating_monitor import SHOWN
from .history import CATEGORIES, counts_hours

DEVICE_NAMES = {"ev": "EV Charging", "boiler": "Water Heater"}
CATEGORY_NAMES = {"solar": "Solar", "nt": "Low Tariff", "vt": "High Tariff", "away": "Away"}
# What is priced besides the appliances.
COST_NAMES = {"ev": "EV Charging", "boiler": "Water Heater", "house": "House", "other": "Other Consumption"}


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([
        DecisionSensor(entry, "ev", "Wallbox", "mdi:ev-station"),
        DecisionSensor(entry, "boiler", "Water Heater", "mdi:water-boiler"),
        DecisionSensor(entry, "outlets", "Outlets", "mdi:power-socket-eu"),
        *(EnergySensor(entry, device, category)
          for device, categories in CATEGORIES.items() for category in categories),
        CapacitySensor(entry),
        BatteryEtaSensor(entry),
        PriceSensor(entry, "price", "Electricity Price", None),
        PriceSensor(entry, "price_vt", "Electricity Price High Tariff", False),
        PriceSensor(entry, "price_nt", "Electricity Price Low Tariff", True),
        GridEnergySensor(entry, "grid_vt", "Grid Energy High Tariff"),
        GridEnergySensor(entry, "grid_nt", "Grid Energy Low Tariff"),
        SavingsSensor(entry),
    ])

    controller = entry.runtime_data
    added = set()

    @callback
    def add_appliances():
        # Appliances are added while HEM runs, so their entities appear without a restart.
        new = []
        for item in controller.outlet_settings:
            wanted = []
            if controller.history is not None and counts_hours(item.get("automation") or {}):
                wanted.append(HoursSensor)
            if controller.history is not None and (item.get("automation") or {}).get("cycles"):
                wanted.append(CyclesSensor)
            if controller.statistics is not None and estimated(controller, item):
                wanted.append(EstimatedEnergySensor)
            for kind in wanted:
                if (kind, item["entity"]) not in added:
                    added.add((kind, item["entity"]))
                    new.append(kind(entry, item["entity"]))
        if controller.costs is not None:
            known = {*COST_NAMES, *(item["entity"] for item in controller.outlet_settings)}
            for key in controller.costs.priced():
                for kind in (CostSensor, SavedSensor):
                    if (kind, key) not in added and key in known:
                        added.add((kind, key))
                        new.append(kind(entry, key))
        if new:
            async_add_entities(new)

    @callback
    def add_heating():
        # Only for a house that has turned the heating on.
        if controller.heating is not None and controller.heating.settings["enabled"] and "heating" not in added:
            added.add("heating")
            async_add_entities([HeatingSensor(entry), HeatPriceSensor(entry), HeatingCostSensor(entry)])

        if controller.heating is not None and "gas_pulse" in controller.heating.settings["entities"] and "gas" not in added:
            added.add("gas")
            async_add_entities([GasMeterSensor(entry)])

        if controller.heating is not None and controller.heating.gas_m3_price() is not None and "gas_price" not in added:
            added.add("gas_price")
            async_add_entities([GasPriceSensor(entry)])

        if controller.heating is not None and controller.heating.settings["control"]["enabled"] and "demand" not in added:
            added.add("demand")
            async_add_entities([HeatingDemandSensor(entry)])

    controller.listeners.append(add_heating)
    entry.async_on_unload(lambda: controller.listeners.remove(add_heating))
    add_heating()
    controller.listeners.append(add_appliances)
    entry.async_on_unload(lambda: controller.listeners.remove(add_appliances))
    add_appliances()


def estimated(controller, item):
    """True for an appliance whose consumption HEM works out from the entered power."""
    return bool((item.get("automation") or {}).get("estimate_w") and not item.get("power_sensor")
                and item["entity"] != controller.entities["boiler"])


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


class HeatingSensor(DecisionSensor):
    """What the boiler or the heat pump is doing. The figures have entities of their own, so they are not stored twice."""

    _unrecorded_attributes = frozenset({*SHOWN, "today", "entities", "warnings", "control", "rooms", "windows", "sentences"})

    def __init__(self, entry):
        super().__init__(entry, "heating", "Heating", "mdi:radiator")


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


class HeatingDemandSensor(HistorySensor):
    """How much heat the thermostat wants, for whatever can be set in per cent."""

    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_icon = "mdi:gauge"

    def __init__(self, entry):
        super().__init__(entry, "heating_demand", "Heating Demand")

    @property
    def native_value(self):
        return self.controller.heating.thermostat.published.get("demand", 0)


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


class ApplianceSensor(HistorySensor):
    """One value of one appliance, named after it."""

    _attr_state_class = SensorStateClass.TOTAL_INCREASING

    def __init__(self, entry, appliance):
        super().__init__(entry, f"{self.suffix}_{appliance.replace('.', '_')}", "")
        self.appliance = appliance
        self.entity_id = f"sensor.{DOMAIN}_{appliance.partition('.')[2]}_{self.suffix}"

    @property
    def name(self):
        item = self._item()
        state = self.hass.states.get(self.appliance)
        label = ((item or {}).get("automation") or {}).get("name") or (state.name if state else self.appliance)
        return f"{SHORT_NAME} {label} {self.title}"

    def _item(self):
        return next((item for item in self.controller.outlet_settings if item["entity"] == self.appliance), None)

    @property
    def available(self):
        return self._item() is not None


class HoursSensor(ApplianceSensor):
    """Operating hours, as counted for the service reminder."""

    suffix, title = "hours", "Operating Hours"
    _attr_device_class = SensorDeviceClass.DURATION
    _attr_native_unit_of_measurement = UnitOfTime.HOURS
    _attr_icon = "mdi:timer-outline"

    @property
    def available(self):
        item = self._item()
        return item is not None and counts_hours(item.get("automation") or {})

    @property
    def native_value(self):
        automation = (self._item() or {}).get("automation") or {}
        return self.controller.history.hours(self.appliance, automation.get("hours_offset", 0))


class CyclesSensor(ApplianceSensor):
    """Finished and running cycles, such as washes of a washing machine."""

    suffix, title = "cycles", "Cycles"
    _attr_icon = "mdi:counter"

    @property
    def available(self):
        return bool(((self._item() or {}).get("automation") or {}).get("cycles"))

    @property
    def native_value(self):
        automation = (self._item() or {}).get("automation") or {}
        total = self.controller.history.data.get("cycles", {}).get(self.appliance, {}).get("count", 0)
        return max(0, total - automation.get("cycles_offset", 0))


class EstimatedEnergySensor(ApplianceSensor):
    """kWh of an appliance without a meter, counted from its entered power."""

    suffix, title = "energy", "Energy"
    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR

    @property
    def available(self):
        item = self._item()
        return item is not None and estimated(self.controller, item)

    @property
    def native_value(self):
        return self.controller.statistics.total_kwh(self.appliance)


class CostSensor(ApplianceSensor):
    """What a device has cost in electricity from the grid, kept in the Home Assistant database."""

    suffix, title, counter = "cost", "Cost", "device_total"
    _attr_device_class = SensorDeviceClass.MONETARY
    _attr_state_class = SensorStateClass.TOTAL
    _attr_icon = "mdi:cash"
    _attr_suggested_display_precision = 2

    def __init__(self, entry, key):
        super().__init__(entry, key)
        if key in COST_NAMES:
            self.entity_id = f"sensor.{DOMAIN}_{key}_{self.suffix}"

    @property
    def name(self):
        if self.appliance in COST_NAMES:
            return f"{SHORT_NAME} {COST_NAMES[self.appliance]} {self.title}"
        return super().name

    @property
    def available(self):
        return self.appliance in COST_NAMES or super().available

    @property
    def native_unit_of_measurement(self):
        return self.hass.config.currency

    @property
    def native_value(self):
        return self.controller.costs.device_total(self.appliance, self.counter)


class SavedSensor(CostSensor):
    """What the sun and the battery have saved a device, at the grid's price of each moment."""

    suffix, title, counter = "savings", "Solar Savings", "device_saved"
    _attr_icon = "mdi:piggy-bank-outline"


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


class PriceSensor(HistorySensor):
    """What a kWh costs, for the Home Assistant Energy dashboard."""

    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:cash"
    _attr_suggested_display_precision = 2

    def __init__(self, entry, key, name, low):
        super().__init__(entry, key, name)
        self.low = low

    @property
    def native_unit_of_measurement(self):
        return f"{self.hass.config.currency}/kWh"

    @property
    def native_value(self):
        return self.controller.price(self.low)


class GasPriceSensor(HistorySensor):
    """What a m³ of gas costs, for the Home Assistant Energy dashboard."""

    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:cash"
    _attr_suggested_display_precision = 2

    def __init__(self, entry):
        super().__init__(entry, "gas_price", "Gas Price")

    @property
    def native_unit_of_measurement(self):
        return f"{self.hass.config.currency}/m³"

    @property
    def available(self):
        return self.native_value is not None

    @property
    def native_value(self):
        return self.controller.heating.gas_m3_price()


class HeatPriceSensor(HistorySensor):
    """What a kWh of heat from the boiler or the heat pump costs."""

    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:cash"
    _attr_suggested_display_precision = 2

    def __init__(self, entry):
        super().__init__(entry, "heat_price", "Heat Price")

    @property
    def native_unit_of_measurement(self):
        return f"{self.hass.config.currency}/kWh"

    @property
    def native_value(self):
        return self.controller.heating.heat_price()


class HeatingCostSensor(HistorySensor):
    """What the gas or the electricity for heating has cost since HEM counts it."""

    _attr_device_class = SensorDeviceClass.MONETARY
    _attr_state_class = SensorStateClass.TOTAL
    _attr_icon = "mdi:cash"
    _attr_suggested_display_precision = 0

    def __init__(self, entry):
        super().__init__(entry, "heating_cost", "Heating Cost")

    @property
    def native_unit_of_measurement(self):
        return self.hass.config.currency

    @property
    def native_value(self):
        return round(self.controller.heating.counters.data["total"].get("kc", 0), 2)


class GasMeterSensor(HistorySensor):
    """The gas meter HEM counts from the pulses of a contact on it, also for the energy dashboard."""

    _attr_device_class = SensorDeviceClass.GAS
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = "m³"
    _attr_suggested_display_precision = 2

    def __init__(self, entry):
        super().__init__(entry, "gas_meter", "Gas Meter")

    @property
    def available(self):
        return self.native_value is not None

    @property
    def native_value(self):
        return self.controller.heating.counters.data["pulse"].get("m3")


class GridEnergySensor(HistorySensor):
    """Energy taken from the grid in one tariff, worked out by HEM."""

    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR

    def __init__(self, entry, key, name):
        super().__init__(entry, f"{key}_energy", name)
        self.entity_id = f"sensor.{DOMAIN}_grid_energy_{key[-2:]}"
        self.counter = key

    @property
    def native_value(self):
        return self.controller.costs.total(self.counter)


class SavingsSensor(HistorySensor):
    """Money saved because the solar system supplied the house instead of the grid."""

    _attr_device_class = SensorDeviceClass.MONETARY
    _attr_state_class = SensorStateClass.TOTAL
    _attr_icon = "mdi:piggy-bank-outline"
    _attr_suggested_display_precision = 0

    def __init__(self, entry):
        super().__init__(entry, "pv_savings", "Solar Savings")

    @property
    def native_unit_of_measurement(self):
        return self.hass.config.currency

    @property
    def native_value(self):
        return self.controller.costs.total("saved_kc")

