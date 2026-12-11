import { createNextState } from '@reduxjs/toolkit';
import config from 'config';
import { createMigrate } from 'redux-persist';

import { EnvironmentType } from '@skybrush/show-format';

import { Tool } from '~/components/map/tools';
import { BatteryThresholdType } from '~/features/safety/model';
import { AppSettingsDialogTab } from '~/features/settings/types';
import {
  DEFAULT_BATTERY_CELL_COUNT,
  LIPO_CRITICAL_VOLTAGE_THRESHOLD,
  LIPO_FULL_CHARGE_VOLTAGE,
  LIPO_LOW_VOLTAGE_THRESHOLD,
} from '~/model/constants';
import { UAVFilter } from '~/model/filtering';
import { createNewLayer, LayerType } from '~/model/layers';
import { AltitudeSummaryType } from '~/model/settings';
import { Source } from '~/model/sources';
import { deleteItemById, deleteItemsByIds } from '~/utils/collections';

// OpenLayers can round historical centers when converting them to lon/lat.
const isAtPosition = (position, lon, lat) =>
  Array.isArray(position) &&
  Math.abs(position[0] - lon) < 1e-9 &&
  Math.abs(position[1] - lat) < 1e-9;

const migrations = {
  2: createNextState((state) => {
    state.settings.uavs = {
      ...state.settings.uavs,
      defaultBatteryCellCount: DEFAULT_BATTERY_CELL_COUNT,
      fullChargeVoltage: LIPO_FULL_CHARGE_VOLTAGE,
      lowVoltageThreshold: LIPO_LOW_VOLTAGE_THRESHOLD,
      criticalVoltageThreshold: LIPO_CRITICAL_VOLTAGE_THRESHOLD,
    };
  }),
  3: createNextState((state) => {
    if (typeof state.safety.settings.lowBatteryVoltage === 'number') {
      state.safety.settings.lowBatteryThreshold = {
        type: BatteryThresholdType.VOLTAGE,
        value: state.safety.settings.lowBatteryVoltage,
      };
    }
  }),
  4: createNextState((state) => {
    const baseLayer = state.map?.layers?.byId?.base;
    if (
      baseLayer?.type === LayerType.BASE &&
      baseLayer.parameters?.source === Source.OSM
    ) {
      baseLayer.parameters.source = Source.AMAP_SATELLITE;
    }
  }),
  5: createNextState((state) => {
    delete state.workbench;
    delete state.lcdClock;

    if (state.savedLocations) {
      deleteItemsByIds(state.savedLocations, ['budapest', 'elte']);
    }

    const { origin, view, layers } = state.map ?? {};
    if (isAtPosition(origin?.position, 19.0622, 47.4733)) {
      origin.position = [108.9402, 34.3416];
    }

    if (
      view &&
      ((isAtPosition(view.position, 19, 47.5) &&
        Math.abs(view.zoom - 11) < 1e-9) ||
        (isAtPosition(view.position, 105, 35) && view.zoom <= 5))
    ) {
      view.position = [108.9402, 34.3416];
      view.zoom = 12;
    }

    if (layers) {
      if (layers.byId.graticule?.type === LayerType.GRATICULE) {
        deleteItemById(layers, 'graticule');
      }
      if (layers.byId.beacons?.type === LayerType.BEACONS) {
        deleteItemById(layers, 'beacons');
      }

      const home = layers.byId.home;
      if (home?.type === LayerType.MISSION_INFO) {
        home.parameters = {
          ...home.parameters,
          showOrigin: false,
          showMissionOrigin: true,
        };
      }
    }

    const display = state.settings?.display;
    if (display) {
      if (!['zh-Hans', 'en'].includes(display.language)) {
        display.language = 'zh-Hans';
      }
      if (
        !display.altitudeSummaryType ||
        display.altitudeSummaryType === AltitudeSummaryType.AMSL
      ) {
        display.altitudeSummaryType = AltitudeSummaryType.AHL;
      }
    }
  }),
  6: createNextState((state) => {
    delete state.preflight;

    const tools = state.map?.tools;
    if (tools) {
      tools.selectedTool = Tool.SELECT;
    }

    const layers = state.map?.layers;
    if (layers) {
      const defaults = config.map.layers;
      const defaultIds = new Set(defaults.map(({ id }) => id));
      for (const layer of Object.values(layers.byId)) {
        layer.visible = defaultIds.has(layer.id);
      }
      for (const { id, type, label, parameters } of defaults) {
        layers.byId[id] ??= createNewLayer(id, type, label, parameters);
      }
      layers.order = [
        ...defaultIds,
        ...layers.order.filter((id) => !defaultIds.has(id)),
      ];

      const base = layers.byId.base;
      if (
        base?.type === LayerType.BASE &&
        base.parameters?.source !== Source.OFFLINE
      ) {
        base.parameters = { ...base.parameters, source: Source.AMAP_SATELLITE };
      }
    }

    const environment = state.show?.environment;
    if (environment?.type === EnvironmentType.INDOOR) {
      environment.type = EnvironmentType.OUTDOOR;
    }
  }),
  7: createNextState((state) => {
    const appSettings = state.dialogs?.appSettings;
    if (
      appSettings?.selectedTab === AppSettingsDialogTab.PREFLIGHT ||
      appSettings?.selectedTab === AppSettingsDialogTab.API_KEYS
    ) {
      appSettings.selectedTab = AppSettingsDialogTab.DISPLAY;
    }

    const threeDSettings = state.settings?.threeD;
    if (threeDSettings?.scenery === 'indoor') {
      threeDSettings.scenery = 'outdoor';
    }
  }),
  8: createNextState((state) => {
    const base = state.map?.layers?.byId?.base;
    if (
      base?.type === LayerType.BASE &&
      base.parameters?.source !== Source.OFFLINE &&
      base.parameters?.source !== Source.AMAP_ROAD
    ) {
      base.parameters = { ...base.parameters, source: Source.ARCGIS_SATELLITE };
    }
  }),
  9: createNextState((state) => {
    const threeD = state.settings?.threeD;
    if (threeD) {
      threeD.showStatistics = false;
    }

    const display = state.settings?.display;
    if (display) {
      display.experimentalFeaturesEnabled = false;
      display.hideInactiveSegmentsOnDarkLCD = false;
      display.optimizeForSingleUAV = false;
      if (Array.isArray(display.uavListFilters)) {
        display.uavListFilters = display.uavListFilters.filter(
          (filter) => filter !== UAVFilter.SLEEPING
        );
      }
    }
  }),
};

export default createMigrate(migrations);
