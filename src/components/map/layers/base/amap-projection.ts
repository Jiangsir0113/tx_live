import gcoord from 'gcoord';
import type { Coordinate } from 'ol/coordinate';
import { addCoordinateTransforms, addProjection } from 'ol/proj';
import {
  EXTENT,
  WORLD_EXTENT,
  fromEPSG4326,
  toEPSG4326,
} from 'ol/proj/epsg3857';
import Projection from 'ol/proj/Projection';

export const amapTileProjection = new Projection({
  code: 'AMAP:GCJ02-MERCATOR',
  units: 'm',
  extent: EXTENT,
  worldExtent: WORLD_EXTENT,
  global: true,
});

const wgs84ToAmap = ([longitude, latitude]: Coordinate) =>
  fromEPSG4326(
    gcoord.transform([longitude, latitude], gcoord.WGS84, gcoord.GCJ02)
  );

const amapToWgs84 = (coordinate: Coordinate) => {
  const [longitude, latitude] = toEPSG4326(coordinate);
  return gcoord.transform([longitude, latitude], gcoord.GCJ02, gcoord.WGS84);
};

// Only the raster source uses this projection. The view, flight overlays
// and coordinates sent to the server continue to use WGS84.
addProjection(amapTileProjection);
addCoordinateTransforms(
  'EPSG:4326',
  amapTileProjection,
  wgs84ToAmap,
  amapToWgs84
);
addCoordinateTransforms(
  'EPSG:3857',
  amapTileProjection,
  (coordinate) => wgs84ToAmap(toEPSG4326(coordinate)),
  (coordinate) => fromEPSG4326(amapToWgs84(coordinate))
);
