import JSZip from 'jszip';
import localforage from 'localforage';
import { createEmpty, extend } from 'ol/extent';
import type { Extent } from 'ol/extent';
import { createXYZ } from 'ol/tilegrid';

type OfflineTilePackage = {
  id: string;
  name: string;
  count: number;
  minZoom: number;
  maxZoom: number;
  extent: Extent;
};

export const offlineTileArchiveLimit = 128 * 1024 * 1024;

const tiles = localforage.createInstance({
  name: 'tx-live-offline-maps',
  storeName: 'tiles',
  driver: localforage.INDEXEDDB,
});
const changed = new EventTarget();
const grid = createXYZ({ maxZoom: 30 });
const activePackageKey = 'active';
const tilePattern = /(?:^|\/)(\d+)\/(\d+)\/(\d+)\.(png|jpe?g|webp)$/i;

export const getOfflineTilePackage = () =>
  tiles.getItem<OfflineTilePackage>(activePackageKey);

export const subscribeToOfflineTilePackage = (handler: () => void) => {
  changed.addEventListener('change', handler);
  return () => changed.removeEventListener('change', handler);
};

export const readOfflineTile = (id: string, path: string) =>
  tiles.getItem<Blob>(`${id}:${path}`);

const notify = () => changed.dispatchEvent(new Event('change'));

async function removeTiles(keys: string[]) {
  for (const key of keys) {
    await tiles.removeItem(key);
  }
}

export async function importOfflineTiles(file: File) {
  if (file.size > offlineTileArchiveLimit) {
    throw new Error('archiveSize');
  }

  const archive = await JSZip.loadAsync(await file.arrayBuffer());
  const previous = await getOfflineTilePackage();
  const id = crypto.randomUUID();
  const keys = new Set<string>();
  const extent = createEmpty();
  let minZoom = Infinity;
  let maxZoom = 0;
  let bytes = 0;
  let details: OfflineTilePackage;

  try {
    for (const entry of Object.values(archive.files)) {
      const match = !entry.dir && tilePattern.exec(entry.name);
      if (!match) {
        continue;
      }
      const [, z, x, y, extension] = match;
      const zoom = Number(z);
      const column = Number(x);
      const row = Number(y);
      if (zoom > 30 || column >= 2 ** zoom || row >= 2 ** zoom) {
        throw new Error('coordinates');
      }
      const key = `${id}:${zoom}/${column}/${row}`;
      if (keys.has(key)) {
        throw new Error('coordinates');
      }

      const data = await entry.async('arraybuffer');
      bytes += data.byteLength;
      if (bytes > 2 * offlineTileArchiveLimit) {
        throw new Error('archiveSize');
      }
      const format = extension.toLowerCase().replace(/^jpg$/, 'jpeg');
      await tiles.setItem(key, new Blob([data], { type: `image/${format}` }));
      keys.add(key);
      extend(extent, grid.getTileCoordExtent([zoom, column, row]));
      minZoom = Math.min(minZoom, zoom);
      maxZoom = Math.max(maxZoom, zoom);
    }

    if (keys.size === 0) {
      throw new Error('noTiles');
    }

    details = {
      id,
      name: file.name,
      count: keys.size,
      minZoom,
      maxZoom,
      extent,
    };
    await tiles.setItem(activePackageKey, details);
  } catch (error) {
    await removeTiles([...keys]).catch(() => undefined);
    throw error;
  }

  notify();
  if (previous) {
    await tiles
      .keys()
      .then((keys) =>
        removeTiles(keys.filter((key) => key.startsWith(`${previous.id}:`)))
      )
      .catch(() => undefined);
  }
  return details;
}

export async function clearOfflineTiles() {
  await tiles.clear();
  notify();
}
