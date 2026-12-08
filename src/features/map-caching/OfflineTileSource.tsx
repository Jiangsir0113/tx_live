import TileState from 'ol/TileState';

import { source } from '@collmot/ol-react';

import type { LoadImageTileFunction } from '~/components/map/layers/base/presentation';

import { readOfflineTile } from './offline-tiles';
import { useOfflineTilePackage } from './useOfflineTilePackage';

const placeholder = 'offline-tile:';

const OfflineTileSource = () => {
  const details = useOfflineTilePackage();
  if (!details) {
    return null;
  }

  const load: LoadImageTileFunction = (tile, url) => {
    const img = tile.getImage();
    if (!(img instanceof HTMLImageElement)) {
      tile.setState(TileState.EMPTY);
      return;
    }

    void readOfflineTile(details.id, url.slice(placeholder.length))
      .then((blob) => {
        if (!blob) {
          tile.setState(TileState.EMPTY);
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        const cleanup = () => {
          img.removeEventListener('load', cleanup);
          img.removeEventListener('error', cleanup);
          URL.revokeObjectURL(objectUrl);
        };
        img.addEventListener('load', cleanup);
        img.addEventListener('error', cleanup);
        img.src = objectUrl;
      })
      .catch(() => tile.setState(TileState.ERROR));
  };

  return (
    <source.XYZ
      key={details.id}
      maxZoom={details.maxZoom}
      minZoom={details.minZoom}
      tileLoadFunction={load}
      url={`${placeholder}{z}/{x}/{y}`}
      wrapX={false}
    />
  );
};

export default OfflineTileSource;
