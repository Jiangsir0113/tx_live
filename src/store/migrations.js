import { createNextState } from '@reduxjs/toolkit';
import { createMigrate } from 'redux-persist';

import { BatteryThresholdType } from '~/features/safety/model';
import {
  DEFAULT_BATTERY_CELL_COUNT,
  LIPO_CRITICAL_VOLTAGE_THRESHOLD,
  LIPO_FULL_CHARGE_VOLTAGE,
  LIPO_LOW_VOLTAGE_THRESHOLD,
} from '~/model/constants';
import { LayerType } from '~/model/layers';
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
};

export default createMigrate(migrations);
