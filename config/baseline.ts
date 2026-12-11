/**
 * @file Baseline values for the configuration options of the application.
 */

import type { Config } from 'config';

import { defaultParametersForLayerType, LayerType } from '~/model/layers';
import type { Latitude, Longitude } from '~/utils/geography';

import splashIcon from '../assets/icons/splash.png';
import appPackage from '../package.json';

const baseline: Config = {
  branding: {
    splashIcon: {
      srcSet: {
        default: splashIcon,
        twoX: splashIcon,
      },
      width: 96,
      height: 96,
    },
    splashTitle: appPackage.productName,
  },

  ephemeral: false,

  examples: {
    shows: [],
  },

  features: {
    beacons: false,
    docks: false,
    loadShowFromCloud: false,
    mapFeatures: false,
    missionEditor: false,
    perspectives: false,
    safetySettings: false,
    sidebar: false,
  },

  headerComponents: [
    ['uav-status-summary'],
    ['battery-status-header-button', 'altitude-summary-header-button'],
    ['rtk-status-header-button'],
    ['server-connection-settings-button'],
    ['toolbox-button', 'app-settings-button', 'alert-button'],
  ],

  language: {
    default: 'zh-Hans',
    enabled: new Set(['zh-Hans', 'en']),
    fallback: 'en',
  },

  map: {
    drawingTools: [
      ['select', 'zoom'],
      [
        'add-marker',
        'draw-path',
        'draw-circle',
        'draw-rectangle',
        'draw-polygon',
        'cut-hole',
        'edit-feature',
      ],
    ],

    features: {
      onCreate() {
        /* do nothing */
      },
    },

    layers: [
      { id: 'base', type: LayerType.BASE, label: 'Base map' },
      { id: 'features', type: LayerType.FEATURES, label: 'Features' },
      {
        id: 'home',
        type: LayerType.MISSION_INFO,
        label: 'Mission info',
        parameters: {
          ...defaultParametersForLayerType(LayerType.MISSION_INFO),
          showMissionOrigin: true,
          showOrigin: false,
        },
      },
      { id: 'uavs', type: LayerType.UAVS, label: 'UAVs' },
    ],

    locations: [],

    origin: {
      position: [108.9402 as Longitude, 34.3416 as Latitude],
      angle: '0',
    },

    tileProviders: {
      bingMaps: false,
      googleMaps: false,
    },

    view: {
      position: [108.9402 as Longitude, 34.3416 as Latitude],
      angle: '0',
      zoom: 12,
    },
  },

  optimizeForSingleUAV: {
    default: false,
    force: false,
  },

  optimizeUIForTouch: {
    default: null,
    force: false,
  },

  perspectives: ['outdoor-show'],

  ribbon: {
    label: null,
    position: 'bottomRight',
  },

  server: {
    connectAutomatically: true,
    preventAutodetection: false,
    preventManualSetup: false,
    hostName: 'localhost',
    port: null,
    isSecure: null,
    warnClockSkew: true,
  },

  session: {
    maxLengthInSeconds: null,
  },

  toastPlacement: 'top-center',

  urls: {
    help: 'https://doc.collmot.com/public/skybrush-live-doc/latest',
    exit: null,
  },
};

export default baseline;
