"""HEM's heating thermostat as a climate entity, for dashboards, voice and automations."""

from homeassistant.components.climate import ClimateEntity, ClimateEntityFeature, HVACAction, HVACMode
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature
from homeassistant.core import callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import entity_registry as er

from .const import SHORT_NAME
from .thermostat import CLIMATE

# Newer Home Assistant calls the values of the device itself native; the older names end in 2027.11.
NATIVE = "native_" if hasattr(ClimateEntity, "native_target_temperature") else ""


async def async_setup_entry(hass, entry, async_add_entities):
    controller = entry.runtime_data
    added = []

    @callback
    def add():
        # Only for a house that has let HEM regulate the heating.
        if not added and controller.heating is not None and controller.heating.settings["control"]["enabled"]:
            added.append(HeatingThermostatEntity(entry))
            async_add_entities(added)

    rooms = {}

    @callback
    def add_rooms():
        # A room with heads has a thermostat of its own; it goes away with the room.
        zones = {zone["id"]: zone for zone in controller.heating.thermostat.heads.zones()} if controller.heating is not None else {}
        new = [RoomThermostatEntity(entry, zone) for key, zone in zones.items() if key not in rooms]
        rooms.update({entity.key: entity for entity in new})
        registry = er.async_get(hass)
        for key in [key for key in rooms if key not in zones]:
            gone = rooms.pop(key)
            if gone.entity_id and registry.async_get(gone.entity_id):
                registry.async_remove(gone.entity_id)
        if new:
            async_add_entities(new)

    controller.listeners.append(add_rooms)
    entry.async_on_unload(lambda: controller.listeners.remove(add_rooms))
    add_rooms()
    controller.listeners.append(add)
    entry.async_on_unload(lambda: controller.listeners.remove(add))
    add()


class HeatingThermostatEntity(ClimateEntity):
    _attr_should_poll = False
    _attr_hvac_modes = [HVACMode.HEAT, HVACMode.OFF]
    _attr_min_temp, _attr_max_temp = 5, 28
    _attr_target_temperature_step = .5
    _attr_supported_features = (ClimateEntityFeature.TARGET_TEMPERATURE | ClimateEntityFeature.PRESET_MODE
                                | ClimateEntityFeature.TURN_ON | ClimateEntityFeature.TURN_OFF)
    _attr_icon = "mdi:home-thermometer"

    def __init__(self, entry):
        self.controller = entry.runtime_data
        self.thermostat = self.controller.heating.thermostat
        self._attr_name = f"{SHORT_NAME} Heating"
        self._attr_unique_id = f"{entry.entry_id}_heating_thermostat"
        self.entity_id = CLIMATE

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def _now(self):
        return self.thermostat.published

    @property
    def available(self):
        return self._now["enabled"]

    def _room(self):
        return self._now.get("room")

    def _target(self):
        return self.thermostat.aim()["target"]

    vars().update({f"_attr_{NATIVE}temperature_unit": UnitOfTemperature.CELSIUS,
                   f"{NATIVE}current_temperature": property(_room), f"{NATIVE}target_temperature": property(_target)})

    @property
    def hvac_mode(self):
        return HVACMode.HEAT if self.thermostat.stored["on"] else HVACMode.OFF

    @property
    def hvac_action(self):
        if self._now.get("state") in ("heating", "frost"):
            return HVACAction.HEATING
        return HVACAction.IDLE if self.thermostat.stored["on"] else HVACAction.OFF

    @property
    def preset_modes(self):
        return [*self._now.get("presets", ()), *(["program"] if self._now.get("program", {}).get("enabled") else [])]

    @property
    def preset_mode(self):
        """A preset is a remembered temperature, so the one that fits the target is on."""
        if self._now.get("program", {}).get("enabled") and self.thermostat.aim()["following"]:
            return "program"
        return next((key for key, value in self._now.get("presets", {}).items() if value == self._target()), None)

    async def _set(self, **changes):
        try:
            await self.thermostat.async_set(**changes)
        except ValueError as err:
            raise ServiceValidationError(str(err)) from err
        self.async_write_ha_state()

    async def async_set_temperature(self, **kwargs):
        mode = kwargs.get("hvac_mode")
        await self._set(target=kwargs.get(ATTR_TEMPERATURE), on=None if mode is None else mode == HVACMode.HEAT)

    async def async_set_hvac_mode(self, hvac_mode):
        await self._set(on=hvac_mode == HVACMode.HEAT)

    async def async_set_preset_mode(self, preset_mode):
        if preset_mode == "program":
            await self._set(on=True, program=True)
        else:
            # Whoever leaves does not want the program to heat the empty house.
            await self._set(target=self.thermostat.control[preset_mode], on=True, hold=preset_mode == "away")

    async def async_turn_on(self):
        await self._set(on=True)

    async def async_turn_off(self):
        await self._set(on=False)


class RoomThermostatEntity(ClimateEntity):
    """One room with its own thermometer and heads on the radiators."""

    _attr_should_poll = False
    _attr_hvac_modes = [HVACMode.HEAT, HVACMode.OFF]
    _attr_min_temp, _attr_max_temp = 5, 28
    _attr_target_temperature_step = .5
    _attr_supported_features = (ClimateEntityFeature.TARGET_TEMPERATURE | ClimateEntityFeature.TURN_ON | ClimateEntityFeature.TURN_OFF)
    _attr_icon = "mdi:radiator"

    def __init__(self, entry, zone):
        self.controller = entry.runtime_data
        self.thermostat = self.controller.heating.thermostat
        self.key = zone["id"]
        self._attr_name = f"{SHORT_NAME} {zone['name'] or 'Room ' + self.key}"
        self._attr_unique_id = f"{entry.entry_id}_room_{self.key}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.controller.listeners.append(self._updated)
        self.async_on_remove(lambda: self.controller.listeners.remove(self._updated))

    @callback
    def _updated(self):
        self.async_write_ha_state()

    @property
    def _now(self):
        return self.thermostat.heads.published.get(self.key)

    @property
    def available(self):
        return self._now is not None

    def _room(self):
        return self._now["temperature"] if self._now else None

    def _target(self):
        return self._now["target"] if self._now else None

    vars().update({f"_attr_{NATIVE}temperature_unit": UnitOfTemperature.CELSIUS,
                   f"{NATIVE}current_temperature": property(_room), f"{NATIVE}target_temperature": property(_target)})

    @property
    def hvac_mode(self):
        return HVACMode.OFF if self._now and not self._now["on"] else HVACMode.HEAT

    @property
    def hvac_action(self):
        now = self._now
        if not now or not now["on"]:
            return HVACAction.OFF
        warm = now["active"] if "active" in now else now["temperature"] is not None and now["temperature"] < now["target"]
        return HVACAction.HEATING if now["runs"] and warm else HVACAction.IDLE

    async def _set(self, **changes):
        await self.thermostat.async_set_room(self.key, **changes)
        self.async_write_ha_state()

    async def async_set_temperature(self, **kwargs):
        mode = kwargs.get("hvac_mode")
        await self._set(target=kwargs.get(ATTR_TEMPERATURE), on=None if mode is None else mode == HVACMode.HEAT)

    async def async_set_hvac_mode(self, hvac_mode):
        await self._set(on=hvac_mode == HVACMode.HEAT)

    async def async_turn_on(self):
        await self._set(on=True)

    async def async_turn_off(self):
        await self._set(on=False)
