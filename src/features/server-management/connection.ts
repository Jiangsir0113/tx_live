import { createSelector } from '@reduxjs/toolkit';

import type { Response_EXTINF } from '@skybrush/flockwave-spec';

import { refreshManagedVirtualFleet } from '~/features/local-server/virtual-fleet';
import { getServerUrl, isConnected } from '~/features/servers/selectors';
import { addServerFeatures } from '~/features/servers/slice';
import { getDisplayLanguage } from '~/features/settings/selectors';
import { isShowAuthorizedToStartLocally } from '~/features/show/selectors';
import messageHub from '~/message-hub';
import { registerEventHandlers } from '~/model/events';
import type { AppThunk, RootState } from '~/store/reducers';

const liveFeatures = [
  'virtual_uavs',
  'map_cache',
  'studio',
  'show',
  'show_pro',
];
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export const getManagementTarget = createSelector(
  isConnected,
  getServerUrl,
  (state: RootState) => state.dialogs.serverSettings,
  (state: RootState) => state.servers.current.ports.http,
  (connected, connectionId, { hostName, isSecure }, port) => {
    if (
      !connected ||
      !hostName ||
      !loopbackHosts.has(hostName.toLowerCase()) ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      return null;
    }

    const host = hostName === '::1' ? '[::1]' : hostName;
    const scheme = isSecure ? 'https' : 'http';
    return {
      url: `${scheme}://${host}:${port}/webui/extensions`,
      connectionId,
    };
  }
);

export const getManagementOptions = createSelector(
  isShowAuthorizedToStartLocally,
  getDisplayLanguage,
  (state: RootState) => state.dialogs.serverSettings.hostName,
  (readonly, language, hostName) => ({
    readonly,
    language,
    useLocalServer: !hostName || loopbackHosts.has(hostName.toLowerCase()),
  })
);

export const refreshLiveExtensionFeatures =
  (ids = liveFeatures): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    const state = getState();
    const serverUrl = getServerUrl(state);
    const names = ids.filter((id) => liveFeatures.includes(id));
    if (!isConnected(state) || names.length === 0) {
      return;
    }

    try {
      const { body } = await messageHub.sendMessage<Response_EXTINF>({
        type: 'EXT-INF',
        ids: names,
      });
      const currentState = getState();
      if (
        !isConnected(currentState) ||
        getServerUrl(currentState) !== serverUrl
      ) {
        return;
      }

      const reported = body.status ?? {};
      dispatch(
        addServerFeatures(
          names.flatMap((name) =>
            typeof reported[name]?.loaded === 'boolean'
              ? [{ name, data: reported[name].loaded }]
              : []
          )
        )
      );
    } catch {
      // A disconnected or older Server can no longer answer this query.
    }
  };

const extensionEvent = (body: unknown): AppThunk<Promise<void>> => {
  const ids =
    body && typeof body === 'object' && 'ids' in body && Array.isArray(body.ids)
      ? body.ids.filter((id): id is string => typeof id === 'string')
      : liveFeatures;

  return async (dispatch) => {
    await Promise.all([
      dispatch(refreshLiveExtensionFeatures(ids)),
      ids.includes('virtual_uavs')
        ? dispatch(refreshManagedVirtualFleet())
        : undefined,
    ]);
  };
};

const unregister = registerEventHandlers({
  'ext_manager:status': extensionEvent,
  'ext_manager:config': extensionEvent,
});
if (module.hot) {
  module.hot.dispose(unregister);
}
