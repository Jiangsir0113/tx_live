import { expect, it, jest } from '@jest/globals';

import type { LocalServerStatus } from '~/desktop/bridge';
import { shouldManageLocalServer } from '~/features/local-server/selectors';
import { refreshManagedVirtualFleet } from '~/features/local-server/virtual-fleet';
import flock from '~/flock';
import messageHub from '~/message-hub';
import type UAV from '~/model/uav';
import type { AppDispatch, RootState } from '~/store/reducers';

jest.mock('~/features/local-server/selectors', () => ({
  shouldManageLocalServer: jest.fn(),
}));
jest.mock('~/features/servers/selectors', () => ({
  getServerProtocolWithDefaultWS: () => 'tcp',
  getServerUrl: () => 'tcp://127.0.0.1:5001',
  isConnected: () => true,
}));
jest.mock('~/flock', () => ({
  __esModule: true,
  default: {
    getUAVById: jest.fn(),
    handleUAVInformationMessage: jest.fn(),
    removeUAVsByIds: jest.fn(),
  },
}));
jest.mock('~/message-hub', () => ({
  __esModule: true,
  default: { sendMessage: jest.fn() },
}));

it('reconciles only previously seen managed virtual UAVs after a valid snapshot', async () => {
  jest.mocked(shouldManageLocalServer).mockReturnValue(true);
  const getStatus = jest
    .fn<() => Promise<LocalServerStatus>>()
    .mockResolvedValue({
      state: 'running',
      profile: 'virtual',
      pid: 42,
      executablePath: 'skybrushd',
      bundled: true,
      configPath: 'skybrush-virtual.jsonc',
      host: '127.0.0.1',
      basePort: 5000,
      httpPort: 5000,
      tcpPort: 5001,
      httpUrl: null,
      webuiUrl: null,
      webuiReady: false,
      error: null,
      recentLogs: [],
    });
  Object.defineProperty(globalThis, 'window', {
    value: { bridge: { localServer: { getStatus } } },
    configurable: true,
  });
  jest
    .spyOn(flock, 'getUAVById')
    .mockImplementation(
      (id) => ({ id, lastUpdated: id === '000' ? 300 : 100 }) as UAV
    );
  const dispatch = jest.fn<AppDispatch>();
  const getState = jest.fn<() => RootState>();
  const run = () => refreshManagedVirtualFleet()(dispatch, getState, undefined);
  const send = jest.spyOn(messageHub, 'sendMessage');
  const update = jest.spyOn(flock, 'handleUAVInformationMessage');
  const remove = jest.spyOn(flock, 'removeUAVsByIds');
  const snapshot = (ids: string[]) => {
    send.mockResolvedValueOnce({
      '$fw.version': 1,
      id: 'list-response',
      body: { type: 'UAV-LIST', ids },
    });
    if (ids.length) {
      send.mockResolvedValueOnce({
        '$fw.version': 1,
        id: 'status-response',
        body: {
          type: 'UAV-INF',
          status: Object.fromEntries(
            ids.map((id) => [id, { id, timestamp: 200 }])
          ),
        },
      });
    }
  };

  snapshot(['000', '001']);
  await run();
  expect(update).toHaveBeenLastCalledWith({
    type: 'UAV-INF',
    status: { '001': { id: '001', timestamp: 200 } },
  });

  snapshot([]);
  await run();
  expect(remove).not.toHaveBeenCalledWith(['001']);

  snapshot(['000']);
  await run();
  expect(remove).toHaveBeenLastCalledWith(['001']);

  jest.mocked(shouldManageLocalServer).mockReturnValue(false);
  send.mockClear();
  await run();
  expect(send).not.toHaveBeenCalled();

  Reflect.deleteProperty(globalThis, 'window');
});
