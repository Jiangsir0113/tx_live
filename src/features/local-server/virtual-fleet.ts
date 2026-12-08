import type {
  Response_UAVINF,
  Response_UAVLIST,
} from '@skybrush/flockwave-spec';

import {
  getServerProtocolWithDefaultWS,
  getServerUrl,
  isConnected,
} from '~/features/servers/selectors';
import { Protocol } from '~/features/servers/types';
import flock from '~/flock';
import messageHub from '~/message-hub';
import type { AppThunk, RootState } from '~/store/reducers';

import { shouldManageLocalServer } from './selectors';

let previousVirtualIds = new Set<string>();
let revision = 0;

const isManagedTcpConnection = (state: RootState) =>
  shouldManageLocalServer(state) &&
  getServerProtocolWithDefaultWS(state) === Protocol.TCP;

export const refreshManagedVirtualFleet =
  (): AppThunk<Promise<void>> => async (_dispatch, getState) => {
    const request = ++revision;
    const state = getState();
    if (!isConnected(state)) {
      return;
    }
    if (!isManagedTcpConnection(state)) {
      previousVirtualIds.clear();
      return;
    }

    const localServer = window.bridge?.localServer;
    if (!localServer?.getStatus) {
      return;
    }

    const url = getServerUrl(state);
    const isCurrentConnection = () => {
      const current = getState();
      return (
        request === revision &&
        isConnected(current) &&
        isManagedTcpConnection(current) &&
        url === getServerUrl(current)
      );
    };

    try {
      const initial = await localServer.getStatus();
      if (
        !isCurrentConnection() ||
        initial.state !== 'running' ||
        !initial.pid
      ) {
        return;
      }
      if (initial.profile !== 'virtual') {
        previousVirtualIds.clear();
        return;
      }

      const before = new Map(
        Array.from(previousVirtualIds, (id) => [
          id,
          flock.getUAVById(id)?.lastUpdated,
        ])
      );
      const { body: list } =
        await messageHub.sendMessage<Response_UAVLIST>('UAV-LIST');
      // The simulator's worker starts after connection. An empty snapshot can
      // also be seen during a reload, so it is unsafe to remove anything yet.
      if (
        list?.type !== 'UAV-LIST' ||
        !Array.isArray(list.ids) ||
        list.ids.length === 0 ||
        !list.ids.every((id) => typeof id === 'string')
      ) {
        return;
      }

      const ids = new Set(list.ids);
      const { body: response } = await messageHub.sendMessage<Response_UAVINF>({
        type: 'UAV-INF',
        ids: [...ids],
      });
      const latest = await localServer.getStatus();
      if (
        !isCurrentConnection() ||
        latest.state !== 'running' ||
        latest.profile !== 'virtual' ||
        latest.pid !== initial.pid ||
        response?.type !== 'UAV-INF' ||
        !response.status
      ) {
        return;
      }

      const reports = Object.entries(response.status).filter(
        ([id, data]) => ids.has(id) && Number.isFinite(data?.timestamp)
      );
      if (reports.length === 0) {
        return;
      }

      const absent = [...before].flatMap(([id, lastUpdated]) => {
        if (ids.has(id)) {
          return [];
        }
        if (flock.getUAVById(id)?.lastUpdated === lastUpdated) {
          return [id];
        }
        // A broadcast arrived in the meantime. Leave it for a later snapshot.
        ids.add(id);
        return [];
      });
      const status = Object.fromEntries(
        reports.filter(
          ([id, data]) =>
            data.timestamp >= (flock.getUAVById(id)?.lastUpdated ?? 0)
        )
      );
      flock.removeUAVsByIds(absent);
      flock.handleUAVInformationMessage({ ...response, status });
      previousVirtualIds = ids;
    } catch {
      // Keep sightings if the server disconnected or failed to answer.
    }
  };
