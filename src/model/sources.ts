/**
 * @file Constants and routines related to the source types that the user
 * can use on the map.
 */

import config from 'config';
import i18n from '~/i18n';
import APIKeys from '~/APIKeys';

/**
 * Multi-level enum containing constants for the
 * source types that the user can use on the map.
 *
 * NOTE: Not sure whether this is the right representation for this structure,
 *       but it seems to work for now until we come up with something better.
 */
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace Source {
  export const ARCGIS_SATELLITE = 'arcgis.satellite';
  export const AMAP_ROAD = 'amap.road';
  export const AMAP_SATELLITE = 'amap.satellite';

  export enum BING {
    AERIAL_WITH_LABELS = 'bingMaps.aerialWithLabels',
    ROAD = 'bingMaps.road',
  }

  export enum GOOGLE {
    DEFAULT = 'googleMaps.default',
    SATELLITE = 'googleMaps.satellite',
    ROADS = 'googleMaps.roads',
  }

  export enum MAPBOX {
    SATELLITE = 'mapbox.satellite',
    STATIC = 'mapbox.static',
    VECTOR = 'mapbox.vector',
  }

  export enum MAPTILER {
    BASIC = 'maptiler.basic',
    HYBRID = 'maptiler.hybrid',
    SATELLITE = 'maptiler.satellite',
    STREETS = 'maptiler.streets',
  }

  export const NEXTZEN = 'nextzen';
  export const OFFLINE = 'offline';
  export const OSM = 'osm';

  export enum STAMEN {
    TERRAIN = 'stamen.terrain',
    TONER = 'stamen.toner',
    WATERCOLOR = 'stamen.watercolor',
  }

  export type Source =
    | BING
    | GOOGLE
    | MAPBOX
    | MAPTILER
    | typeof AMAP_ROAD
    | typeof AMAP_SATELLITE
    | typeof ARCGIS_SATELLITE
    | typeof NEXTZEN
    | typeof OFFLINE
    | typeof OSM
    | STAMEN;
}

/**
 * Constant containing all the sources in the order preferred on the UI.
 */
export const Sources: Source.Source[] = [
  Source.ARCGIS_SATELLITE,
  Source.AMAP_ROAD,
  Source.AMAP_SATELLITE,
  Source.OSM,
  Source.STAMEN.TERRAIN,
  Source.OFFLINE,
];

// We add Mapbox, Maptiler, Bing Maps and Google Maps map sources only if we
// have at least a default API key for them. This might change in the future.
if (APIKeys.MAPBOX) {
  Sources.push(Source.MAPBOX.STATIC, Source.MAPBOX.SATELLITE);
  // MAPBOX.VECTOR does not look great with OpenLayers -- we would need the
  // Mapbox GL JS library :(
}

if (APIKeys.MAPTILER) {
  Sources.push(
    Source.MAPTILER.BASIC,
    Source.MAPTILER.SATELLITE,
    Source.MAPTILER.HYBRID
  );
}

// Nextzen tiles do not look nice because we
// don't have a styling function for them.

// Google and Bing Maps cannot be used in commercial apps without
// licensing, so these branches are currently disabled by default,
// unless explicitly enabled from the configuration.

if (config.map.tileProviders.bingMaps && APIKeys.BING) {
  Sources.push(Source.BING.AERIAL_WITH_LABELS, Source.BING.ROAD);
}

if (config.map.tileProviders.googleMaps && APIKeys.GOOGLE) {
  Sources.push(
    Source.GOOGLE.DEFAULT,
    Source.GOOGLE.SATELLITE,
    Source.GOOGLE.ROADS
  );
}

const attributions = {
  mapbox: [
    '© <a href="https://www.mapbox.com/map-feedback/">Mapbox</a>',
    '© <a href="https://www.openstreetmap.org/copyright">' +
      'OpenStreetMap contributors</a>',
  ],
  maptiler: [
    '© <a href="https://www.maptiler.com/copyright/">Maptiler</a>',
    '© <a href="https://www.openstreetmap.org/copyright">' +
      'OpenStreetMap contributors</a>',
  ],
  nextzen:
    "Map data &copy; OpenStreetMap contributors, Who's On First, " +
    'Natural Earth, and openstreetmapdata.com',
  stamen: [
    'Map tiles by <a href="https://stamen.com/" target="_blank">Stamen ' +
      'Design</a>, under <a href="https://creativecommons.org/licenses/by/3.0/" ' +
      'target="_blank">CC BY 3.0</a>.',
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  ],
};

/**
 * Object mapping source constants to their visual properties (labels,
 * icons etc) on the user interface.
 */
const visualRepresentationsForSources: Record<
  Source.Source,
  { label: string; attributions?: string | string[] }
> = {
  [Source.ARCGIS_SATELLITE]: {
    label: 'map.sourceArcgisSatellite',
    attributions: '© <a href="https://www.esri.com/">Esri</a> — World Imagery',
  },
  [Source.AMAP_ROAD]: {
    label: 'map.sourceAmapRoad',
    attributions:
      '© <a href="https://a.amap.com/pc/static/page/info.html">AutoNavi</a> · GS(2025)1807',
  },
  [Source.AMAP_SATELLITE]: {
    label: 'map.sourceAmapSatellite',
    attributions:
      '© <a href="https://a.amap.com/pc/static/page/info.html">AutoNavi</a> · GS(2025)1807',
  },
  [Source.BING.AERIAL_WITH_LABELS]: {
    label: 'localizedWorkflow.sourceBingMapsAerialWithLabels',
  },
  [Source.BING.ROAD]: { label: 'localizedWorkflow.sourceBingMapsRoad' },
  [Source.GOOGLE.DEFAULT]: { label: 'Google Maps' },
  [Source.GOOGLE.SATELLITE]: {
    label: 'localizedWorkflow.sourceGoogleMapsSatellite',
  },
  [Source.GOOGLE.ROADS]: { label: 'localizedWorkflow.sourceGoogleMapsRoads' },
  [Source.MAPBOX.STATIC]: {
    label: 'Mapbox',
    attributions: attributions.mapbox,
  },
  [Source.MAPBOX.SATELLITE]: {
    label: 'localizedWorkflow.sourceMapboxSatellite',
    attributions: attributions.mapbox,
  },
  [Source.MAPBOX.VECTOR]: {
    label: 'localizedWorkflow.sourceMapboxVector',
    attributions: attributions.mapbox,
  },
  [Source.MAPTILER.BASIC]: {
    label: 'Maptiler',
    attributions: attributions.maptiler,
  },
  [Source.MAPTILER.HYBRID]: {
    label: 'localizedWorkflow.sourceMaptilerHybrid',
    attributions: attributions.maptiler,
  },
  [Source.MAPTILER.SATELLITE]: {
    label: 'localizedWorkflow.sourceMaptilerSatellite',
    attributions: attributions.maptiler,
  },
  [Source.MAPTILER.STREETS]: {
    label: 'localizedWorkflow.sourceMaptilerStreets',
    attributions: attributions.maptiler,
  },
  [Source.NEXTZEN]: { label: 'Nextzen', attributions: attributions.nextzen },
  [Source.OFFLINE]: { label: 'offlineTiles.title' },
  [Source.OSM]: { label: 'OpenStreetMap' },
  [Source.STAMEN.TERRAIN]: {
    label: 'localizedWorkflow.sourceStamenTerrain',
    attributions: attributions.stamen,
  },
  [Source.STAMEN.TONER]: {
    label: 'localizedWorkflow.sourceStamenToner',
    attributions: attributions.stamen,
  },
  [Source.STAMEN.WATERCOLOR]: {
    label: 'localizedWorkflow.sourceStamenWatercolor',
    attributions: attributions.stamen,
  },
};

/**
 * Returns a human-readable label describing the given map source on the
 * user interface.
 *
 * @param source - The map source; must be one of the constants
 *                 from the {@link Source} enum
 * @return a human-readable description of the map source
 */
export function labelForSource(source: Source.Source): string {
  const visualRep = visualRepresentationsForSources[source];
  return visualRep
    ? i18n.t(visualRep.label, { defaultValue: visualRep.label })
    : i18n.t('localizedWorkflow.unknownMapSource');
}

/**
 * Returns an array of strings that should be used as attributions with the
 * map source.
 *
 * @param source - The map source; must be one of the constants
 *                 from the {@link Source} enum
 * @returns An array of attributions for the source
 */
export function attributionsForSource(source: Source.Source): string[] {
  const visualRep = visualRepresentationsForSources[source];
  const result = visualRep?.attributions;

  if (Array.isArray(result)) {
    return result;
  }

  if (result) {
    return [result];
  }

  return [];
}
