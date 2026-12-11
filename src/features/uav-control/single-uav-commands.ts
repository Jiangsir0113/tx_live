import { createSelector, nanoid } from '@reduxjs/toolkit';

import type { Response_UAVINF } from '@skybrush/flockwave-spec';

import type { LocalServerStatus } from '~/desktop/bridge';
import { errorToString } from '~/error-handling';
import { areFlightCommandsBroadcast } from '~/features/mission/selectors';
import {
  getCurrentServerConnection,
  getRoundedClockSkewInMilliseconds,
} from '~/features/servers/selectors';
import type { ServerConnection } from '~/features/servers/types';
import { isBroadcast } from '~/features/session/selectors';
import { getUAVAgingThresholds } from '~/features/settings/selectors';
import { isShowAuthorizedToStartLocally } from '~/features/show/selectors';
import { showError, showNotification } from '~/features/snackbar/actions';
import { MessageSemantics } from '~/features/snackbar/types';
import {
  getSelectedUAVIdInUAVDetailsDialog,
  isUAVDetailsDialogOpen,
} from '~/features/uavs/details';
import { getSelectedUAVIds, getUAVById } from '~/features/uavs/selectors';
import i18n from '~/i18n';
import messageHub from '~/message-hub';
import { UAVAge } from '~/model/uav';
import type { AppThunk, RootState } from '~/store/reducers';

import {
  closeSingleUAVCommand,
  openSingleUAVCommand,
  rememberSingleUAVTakeoffAltitude,
} from './slice';
import type {
  SingleUAVCommandKind,
  SingleUAVCommandSource,
  SingleUAVFlightMode,
} from './types';

export { closeSingleUAVCommand } from './slice';

export const MIN_TAKEOFF_ALTITUDE = 0.5;
export const MAX_TAKEOFF_ALTITUDE = 120;

type Availability =
  | { eligible: true; uavId: string }
  | { eligible: false; reason: 'selection' | 'offline' | 'connection' };

const getTargetId = (state: RootState, source: SingleUAVCommandSource) => {
  if (
    isBroadcast(state) ||
    (isShowAuthorizedToStartLocally(state) && areFlightCommandsBroadcast(state))
  ) {
    return undefined;
  }
  if (source === 'details') {
    return isUAVDetailsDialogOpen(state)
      ? getSelectedUAVIdInUAVDetailsDialog(state)
      : undefined;
  }
  const ids = getSelectedUAVIds(state);
  return ids.length === 1 ? ids[0] : undefined;
};

export const createSingleUAVCommandAvailabilitySelector = () =>
  createSelector(
    getTargetId,
    (state: RootState, source: SingleUAVCommandSource) => {
      const id = getTargetId(state, source);
      return id !== undefined && getUAVById(state, id)?.age === UAVAge.ACTIVE;
    },
    (state: RootState) => Boolean(getCurrentServerConnection(state)),
    (uavId, online, connected): Availability => {
      if (uavId === undefined) {
        return { eligible: false, reason: 'selection' };
      }
      if (!connected) {
        return { eligible: false, reason: 'connection' };
      }
      if (!online) {
        return { eligible: false, reason: 'offline' };
      }
      return { eligible: true, uavId };
    }
  );

export const getSingleUAVCommandAvailability =
  createSingleUAVCommandAvailabilitySelector();

export const getPendingSingleUAVCommand = (state: RootState) =>
  state.uavControl.singleUAVCommand;

export const getLastSingleUAVTakeoffAltitude = (state: RootState) =>
  state.uavControl.lastSingleUAVTakeoffAltitude;

export const getCurrentSingleUAVCommand = createSelector(
  getPendingSingleUAVCommand,
  getCurrentServerConnection,
  (state: RootState) => {
    const { singleUAVCommand } = state.uavControl;
    return singleUAVCommand
      ? getSingleUAVCommandAvailability(state, singleUAVCommand.source)
      : undefined;
  },
  (command, connection, target) =>
    command &&
    command.connection.id === connection?.id &&
    target?.eligible &&
    command.uavId === target.uavId
      ? command
      : undefined
);

const requestSingleUAVCommand =
  (
    command: SingleUAVCommandKind,
    source: SingleUAVCommandSource,
    expectedUavId?: string
  ): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    const target = getSingleUAVCommandAvailability(state, source);
    if (!target.eligible) {
      const keys = {
        selection: 'singleUAVControl.selectionRequired',
        offline: 'singleUAVControl.targetOffline',
        connection: 'singleUAVControl.connectionRequired',
      } as const;
      showError(i18n.t(keys[target.reason]));
      return;
    }
    if (expectedUavId !== undefined && target.uavId !== expectedUavId) {
      showError(i18n.t('singleUAVControl.selectionRequired'));
      return;
    }
    const connection = getCurrentServerConnection(state);
    if (connection && !getCurrentSingleUAVCommand(state)) {
      dispatch(
        openSingleUAVCommand({
          ...command,
          id: nanoid(),
          uavId: target.uavId,
          source,
          connection,
        })
      );
    }
  };

export const requestSingleUAVTakeoff = (
  source: SingleUAVCommandSource = 'selection',
  expectedUavId?: string
) => requestSingleUAVCommand({ type: 'takeoff' }, source, expectedUavId);

export const requestSingleUAVFlightMode = (
  mode: SingleUAVFlightMode,
  source: SingleUAVCommandSource = 'selection',
  expectedUavId?: string
) => requestSingleUAVCommand({ type: 'mode', mode }, source, expectedUavId);

const matchesManagedInstance = (
  connection: ServerConnection,
  status?: LocalServerStatus
) => {
  const { managedInstance } = connection;
  return (
    !managedInstance ||
    (status?.state === 'running' &&
      status.pid === managedInstance.pid &&
      status.profile === managedInstance.profile)
  );
};

export const watchManagedSingleUAVCommand =
  (id: string): AppThunk<(() => void) | undefined> =>
  (dispatch, getState) => {
    const command = getCurrentSingleUAVCommand(getState());
    const bridge = window.bridge?.localServer;
    if (command?.id !== id || !command.connection.managedInstance || !bridge) {
      return undefined;
    }

    let watching = true;
    const checkStatus = (status?: LocalServerStatus) => {
      if (
        watching &&
        getPendingSingleUAVCommand(getState())?.id === id &&
        !matchesManagedInstance(command.connection, status)
      ) {
        dispatch(closeSingleUAVCommand(id));
      }
    };
    const unsubscribe = bridge.onStatusChanged(checkStatus);
    void bridge.getStatus().then(checkStatus, () => checkStatus());
    return () => {
      watching = false;
      unsubscribe();
    };
  };

export const confirmSingleUAVCommand =
  (id: string, altitude?: number): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    const command = getCurrentSingleUAVCommand(getState());
    if (command?.id !== id) {
      dispatch(closeSingleUAVCommand(id));
      return;
    }
    if (
      command.type === 'takeoff' &&
      (typeof altitude !== 'number' ||
        !Number.isFinite(altitude) ||
        altitude < MIN_TAKEOFF_ALTITUDE ||
        altitude > MAX_TAKEOFF_ALTITUDE)
    ) {
      showError(
        i18n.t('singleUAVControl.invalidAltitude', {
          min: MIN_TAKEOFF_ALTITUDE,
          max: MAX_TAKEOFF_ALTITUDE,
        })
      );
      return;
    }

    const { connection, uavId } = command;
    const isStillPending = () =>
      getPendingSingleUAVCommand(getState())?.id === id;
    let lastReportAt;
    let managedStatus;
    try {
      // A fresh reply prevents a recently switched server's UAV IDs from being
      // mistaken for telemetry retained from the previous connection.
      const { body } = await messageHub.sendMessage<Response_UAVINF>({
        type: 'UAV-INF',
        ids: [uavId],
      });
      lastReportAt = body?.status?.[uavId]?.timestamp;
      if (connection.managedInstance && isStillPending()) {
        managedStatus = await window.bridge?.localServer?.getStatus();
      }
    } catch (error) {
      if (isStillPending()) {
        dispatch(closeSingleUAVCommand(id));
        showError(
          i18n.t('singleUAVControl.commandFailed', {
            reason: errorToString(error),
          })
        );
      }
      return;
    }

    if (!isStillPending()) {
      return;
    }
    const state = getState();
    if (
      getCurrentServerConnection(state)?.id !== connection.id ||
      !matchesManagedInstance(connection, managedStatus)
    ) {
      dispatch(closeSingleUAVCommand(id));
      showError(i18n.t('singleUAVControl.connectionChanged'));
      return;
    }
    const target = getSingleUAVCommandAvailability(state, command.source);
    const now = Date.now() + (getRoundedClockSkewInMilliseconds(state) ?? 0);
    const { warnThreshold } = getUAVAgingThresholds(state);
    if (
      !target.eligible ||
      target.uavId !== uavId ||
      typeof lastReportAt !== 'number' ||
      !Number.isFinite(lastReportAt) ||
      now - lastReportAt > warnThreshold
    ) {
      dispatch(closeSingleUAVCommand(id));
      showError(i18n.t('singleUAVControl.targetOffline'));
      return;
    }

    const commandName = command.type === 'takeoff' ? 'takeoff' : 'mode';
    const args = command.type === 'takeoff' ? [altitude] : [command.mode];
    try {
      // No async work may intervene between validating the target and sending.
      const result = messageHub.sendCommandRequest(
        { uavId, command: commandName, args },
        {}
      );
      dispatch(closeSingleUAVCommand(id));
      if (command.type === 'takeoff' && altitude !== undefined) {
        dispatch(rememberSingleUAVTakeoffAltitude(altitude));
      }
      await result;
      if (getCurrentServerConnection(getState())?.id === connection.id) {
        showNotification({
          message: i18n.t('singleUAVControl.commandSent'),
          semantics: MessageSemantics.SUCCESS,
        });
      }
    } catch (error) {
      if (getCurrentServerConnection(getState())?.id !== connection.id) {
        return;
      }
      const reason = errorToString(error);
      if (/simulation does not support this flight mode/i.test(reason)) {
        showError(i18n.t('singleUAVControl.virtualModeUnsupported'));
      } else if (
        /unknown command|unsupported command|command .+ is not supported|operation not (supported|implemented)/i.test(
          reason
        )
      ) {
        showError(
          i18n.t('singleUAVControl.commandUnsupported', {
            command: commandName,
          })
        );
      } else {
        showError(i18n.t('singleUAVControl.commandFailed', { reason }));
      }
    }
  };
