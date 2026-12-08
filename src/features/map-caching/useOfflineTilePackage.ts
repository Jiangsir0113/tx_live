import { useEffect, useState } from 'react';

import {
  getOfflineTilePackage,
  subscribeToOfflineTilePackage,
} from './offline-tiles';

export function useOfflineTilePackage() {
  const [details, setDetails] =
    useState<Awaited<ReturnType<typeof getOfflineTilePackage>>>(null);
  useEffect(() => {
    let generation = 0;
    const refresh = async () => {
      const current = ++generation;
      const value = await getOfflineTilePackage().catch(() => null);
      if (current === generation) {
        setDetails(value);
      }
    };
    void refresh();
    const unsubscribe = subscribeToOfflineTilePackage(() => void refresh());
    return () => {
      generation++;
      unsubscribe();
    };
  }, []);
  return details;
}
