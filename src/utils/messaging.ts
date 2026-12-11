/**
 * @file Utility file for sharing messaging related code between components.
 */

import countBy from 'lodash-es/countBy';
import isError from 'lodash-es/isError';
import isNil from 'lodash-es/isNil';
import mapValues from 'lodash-es/mapValues';
import values from 'lodash-es/values';

import type { TransportOptions } from '@skybrush/flockwave-spec';

import handleError from '~/error-handling';
import { showConfirmationDialog } from '~/features/prompt/actions';
import { getCurrentServerConnection } from '~/features/servers/selectors';
import { UAV_SIGNAL_DURATION } from '~/features/settings/constants';
import { shouldConfirmUAVOperation } from '~/features/settings/selectors';
import { showError, showNotification } from '~/features/snackbar/actions';
import { MessageSemantics } from '~/features/snackbar/types';
import type { MultiObjectAsyncOperationOptions } from '~/flockwave/messages';
import i18n, { type PreparedI18nKey, tt } from '~/i18n';
import messageHub from '~/message-hub';
import { NULL_ISLAND, type GPSPosition } from '~/model/geography';
import store from '~/store';
import type {
  AppDispatch,
  AppSelector,
  AppThunk,
  RootState,
} from '~/store/reducers';

import createLogger from './logging';

const logger = createLogger('messaging');

/**
 * UAV ID to outcome mapping.
 */
export type Outcomes = Record<string, 'success' | 'failure' | 'skipped'>;

export const notifyFromResults = (
  commandName: string,
  outcomes: Outcomes,
  {
    reportSuccess = true,
    reportFailure = true,
  }: { reportSuccess?: boolean; reportFailure?: boolean } = {}
) => {
  const counts = countBy(values(outcomes));
  const numberOfSuccesses = counts.success || 0;
  const numberOfFailures = counts.failure || 0;
  const numberOfSkipped = counts.skipped || 0;

  let message;
  let semantics;

  if (numberOfFailures && reportFailure) {
    semantics = MessageSemantics.ERROR;
    if (numberOfSuccesses) {
      message = i18n.t('localizedCore.commandResult.partialFailure', {
        commandName,
        count: numberOfSuccesses,
        failed: numberOfFailures,
      });
    } else if (numberOfFailures > 1) {
      message = i18n.t('localizedCore.commandResult.multipleFailures', {
        commandName,
        count: numberOfFailures,
      });
    } else {
      message = i18n.t('localizedCore.commandResult.failure', { commandName });
    }
  } else if (reportSuccess) {
    semantics = MessageSemantics.SUCCESS;
    if (numberOfSuccesses > 1) {
      message = i18n.t('localizedCore.commandResult.multipleSuccesses', {
        commandName,
        count: numberOfSuccesses,
      });
    } else if (numberOfSuccesses) {
      message = i18n.t('localizedCore.commandResult.success', { commandName });
    }
  }

  if (message) {
    if (numberOfSkipped > 0) {
      message = i18n.t('localizedCore.commandResult.withSkipped', {
        message,
        count: numberOfSkipped,
      });
    }
    showNotification({
      message,
      semantics,
    });
  }
};

const createConfirmationMessage = (
  operation: string,
  uavs: string[],
  broadcast: boolean,
  force: boolean
) => {
  const command = operation || i18n.t('localizedCore.command.unknown');

  if (broadcast) {
    return i18n.t('localizedCore.commandConfirmation.broadcast', { command });
  }

  if (!Array.isArray(uavs) || uavs.length === 0) {
    return i18n.t('localizedCore.commandConfirmation.noTarget', { command });
  } else if (uavs.length === 1) {
    return i18n.t('localizedCore.commandConfirmation.singleTarget', {
      command,
      uavId: uavs[0],
    });
  }

  if (force) {
    const MAX_DISPLAYED_IDS = 10;
    if (uavs.length > MAX_DISPLAYED_IDS) {
      return i18n.t('localizedCore.commandConfirmation.targetIdsTruncated', {
        command,
        ids: uavs.slice(0, MAX_DISPLAYED_IDS).join(', '),
        count: uavs.length,
      });
    }

    return i18n.t('localizedCore.commandConfirmation.targetIds', {
      command,
      ids: uavs.join(', '),
    });
  }

  return i18n.t('localizedCore.commandConfirmation.multipleTargets', {
    command,
    count: uavs.length,
  });
};

export const confirmUAVOperationIfNeeded = async (
  dispatch: AppDispatch,
  getState: () => RootState,
  name: string,
  uavIds: string[],
  isBroadcast: boolean,
  force = false
): Promise<boolean> => {
  if (!force && !shouldConfirmUAVOperation(getState(), uavIds, isBroadcast)) {
    return true;
  }

  const confirmation = await dispatch(
    showConfirmationDialog(
      createConfirmationMessage(name, uavIds, isBroadcast, force),
      {
        title: i18n.t('show.collectiveRTH.confirmation.title'),
      }
    )
  );

  return confirmation !== undefined;
};

type Confirmation = 'always' | 'never' | 'preference';

type RunMassOperationOptions = {
  name: string;
  uavIds: string[];
  isBroadcast: boolean;
  reportSuccess?: boolean;
  reportFailure?: boolean;
  confirmation?: Confirmation;
  run: (dispatch: AppDispatch, getState: () => RootState) => Promise<Outcomes>;
};

export const runMassOperation = async (
  dispatch: AppDispatch,
  getState: () => RootState,
  {
    name,
    uavIds,
    isBroadcast,
    reportSuccess = true,
    reportFailure = true,
    confirmation = 'preference',
    run,
  }: RunMassOperationOptions
): Promise<void> => {
  if (confirmation !== 'never') {
    const force = confirmation === 'always';
    const connection = force
      ? getCurrentServerConnection(getState())
      : undefined;
    const confirmed = await confirmUAVOperationIfNeeded(
      dispatch,
      getState,
      name,
      uavIds,
      isBroadcast,
      force
    );
    if (!confirmed) {
      return;
    }
    if (
      force &&
      (!connection || getCurrentServerConnection(getState()) !== connection)
    ) {
      showError(
        i18n.t('localizedCore.commandConfirmation.connectionUnavailable')
      );
      return;
    }
  }

  try {
    const outcomes = await run(dispatch, getState);
    notifyFromResults(name, outcomes, { reportSuccess, reportFailure });
  } catch (error) {
    console.error(error);
    logger.error(`${name}: ${String(error)}`);
  }
};

type MassOperationOptions<T = unknown, U = unknown> = {
  type: string;
  name: PreparedI18nKey;
  mapper?: (args: T) => U;
  reportFailure?: boolean;
  reportSuccess?: boolean;
  confirmation?: Confirmation;
};

function performMassOperation<T, U>(
  {
    type,
    name,
    mapper = undefined,
    reportFailure = true,
    reportSuccess = true,
    confirmation,
  }: MassOperationOptions<T, U>,
  responseHandlerOptions?: MultiObjectAsyncOperationOptions
) {
  return async (
    uavs: string[],
    args: T & { transport?: TransportOptions | undefined }
  ) => {
    const finalArgs = mapper ? mapper(args) : args;
    const isBroadcast = Boolean(
      (finalArgs as { transport?: TransportOptions })?.transport?.broadcast
    );
    if (uavs.length === 0 && !isBroadcast) {
      return;
    }

    await runMassOperation(
      store.dispatch as AppDispatch,
      () => store.getState(),
      {
        name: name(i18n.t),
        uavIds: uavs,
        isBroadcast,
        reportSuccess,
        reportFailure,
        confirmation,
        run: async () => {
          const responses = await messageHub.startMultiObjectAsyncOperation(
            {
              type,
              ids: uavs,
              ...finalArgs,
            },
            responseHandlerOptions
          );

          const outcomes: Outcomes = {};
          for (const [id, response] of Object.entries(responses)) {
            outcomes[id] = isError(response) ? 'failure' : 'success';
          }
          return outcomes;
        },
      }
    );
  };
}

export const flashLightOnUAVs = performMassOperation({
  type: 'UAV-SIGNAL',
  name: tt('localizedCore.command.lightSignal'),
  mapper: (options: { duration?: number }) => ({
    signals: ['light'],
    duration: 5000,
    ...options,
  }),
  reportSuccess: false,

  // Light signals are harmless so skip any confirmation dialogs
  confirmation: 'never',
});

export const flashLightOnUAVsAndHideFailures = performMassOperation({
  type: 'UAV-SIGNAL',
  name: tt('localizedCore.command.lightSignal'),
  mapper: (options: { duration?: number }) => ({
    signals: ['light'],
    duration: UAV_SIGNAL_DURATION * 1000,
    ...options,
  }),
  reportSuccess: false,
  reportFailure: false,

  // Light signals are harmless so skip any confirmation dialogs
  confirmation: 'never',
});

export const takeoffUAVs = performMassOperation({
  type: 'UAV-TAKEOFF',
  name: tt('general.commands.takeoff'),
});

export const landUAVs = performMassOperation({
  type: 'UAV-LAND',
  name: tt('general.commands.land'),
  confirmation: 'never',
});

export const positionHoldUAVs = performMassOperation({
  type: 'UAV-HOVER',
  name: tt('general.commands.positionHold'),
  confirmation: 'never',
});

export const returnToHomeUAVs = performMassOperation({
  type: 'UAV-RTH',
  name: tt('general.commands.returnToHome'),
  confirmation: 'never',
});

export const shutdownUAVs = performMassOperation({
  type: 'UAV-HALT',
  name: tt('general.commands.powerOff'),
  confirmation: 'always',
});

export const resetUAVs = performMassOperation({
  type: 'UAV-RST',
  name: tt('localizedCore.command.reset'),
  confirmation: 'always',
});

export const sleepUAVs = performMassOperation({
  type: 'UAV-SLEEP',
  name: tt('general.commands.sleep'),
});

export const wakeUpUAVs = performMassOperation({
  type: 'UAV-WAKEUP',
  name: tt('localizedCore.command.wakeUp'),
});

export const setColorOnUAVs = performMassOperation({
  type: 'OBJ-CMD',
  name: tt('localizedCore.command.setColor'),
  mapper: (options: { color: string }) => ({
    command: 'color',
    args: [options.color],
  }),
  reportSuccess: false,

  // Light signals are harmless so skip any confirmation dialogs
  confirmation: 'never',
});

export const turnOffColorOverrideOnUAVs = performMassOperation({
  type: 'OBJ-CMD',
  name: tt('localizedCore.command.setColor'),
  mapper: () => ({
    command: 'color',
    args: ['off'],
  }),
  reportSuccess: false,

  // Light signals are harmless so skip any confirmation dialogs
  confirmation: 'never',
});

type MoveUAVsLowLevelOptions = {
  target: GPSPosition;
};

const moveUAVsLowLevel = performMassOperation({
  type: 'UAV-FLY',
  name: tt('localizedCore.command.flyToTarget'),
  mapper: ({ target }: MoveUAVsLowLevelOptions) => ({
    target: [
      Math.round(target.lat * 1e7),
      Math.round(target.lon * 1e7),
      isNil(target.amsl) ? null : Math.round(target.amsl * 1e3),
      isNil(target.ahl) ? null : Math.round(target.ahl * 1e3),
      isNil(target.agl) ? null : Math.round(target.agl * 1e3),
    ],
  }),

  // Moving UAVs is such a common feature that we skip any confirmation dialogs
  confirmation: 'never',
});

export const moveUAVs = (
  uavIds: string[],
  { target, ...rest }: { target: GPSPosition }
) => {
  if (isNil(target)) {
    throw new Error(i18n.t('localizedCore.command.missingTarget'));
  }

  const { lat, lon, amsl, ahl, agl } = target;

  if (!isNil(amsl) && !isNil(ahl) && !isNil(agl)) {
    throw new Error(i18n.t('localizedCore.command.multipleAltitudeReferences'));
  }

  const args: MoveUAVsLowLevelOptions = { target: NULL_ISLAND, ...rest };

  if (!isNil(amsl)) {
    args.target = { lat, lon, amsl };
  } else if (!isNil(ahl)) {
    args.target = { lat, lon, ahl };
  } else if (!isNil(agl)) {
    args.target = { lat, lon, agl };
  } else {
    args.target = { lat, lon };
  }

  return moveUAVsLowLevel(uavIds, args);
};

export const turnMotorsOffForUAVs = performMassOperation({
  type: 'UAV-MOTOR',
  name: tt('localizedCore.command.motorOff'),
  confirmation: 'always',
  mapper: (options: { force?: boolean } = {}) => ({
    ...options,
    start: false,
  }),
});

export const turnMotorsOnForUAVs = performMassOperation({
  type: 'UAV-MOTOR',
  name: tt('localizedCore.command.motorOn'),
  mapper: (options: { force?: boolean } = {}) => ({
    ...options,
    start: true,
  }),
});

type OperationHandler<T extends object = object> = (
  uavs: string[],
  args: T & { transport?: TransportOptions }
) => Promise<void>;

// moveUAVs() and setColor() are not in this map because they require extra args
const OPERATION_MAP: Record<string, OperationHandler<object>> = {
  flashLight: flashLightOnUAVs,
  holdPosition: positionHoldUAVs,
  land: landUAVs,
  reset: resetUAVs,
  returnToHome: returnToHomeUAVs,
  shutdown: shutdownUAVs,
  sleep: sleepUAVs,
  takeOff: takeoffUAVs,
  turnMotorsOff: turnMotorsOffForUAVs,
  turnMotorsOn: turnMotorsOnForUAVs,
  wakeUp: wakeUpUAVs,
};

/**
 * Creates a Redux thunk that can be used to dispatch a command to UAVs.
 */
export function createUAVOperationThunk<T extends object>(
  func: OperationHandler<T>,
  {
    getTargetedUAVIds,
    getTransportOptions,
  }: {
    getTargetedUAVIds: AppSelector<string[]>;
    getTransportOptions?: AppSelector<TransportOptions>;
  }
) {
  if (typeof getTargetedUAVIds !== 'function') {
    throw new TypeError('getTargetedUAVIds() must be a function');
  }

  return (args?: Parameters<typeof func>[1]): AppThunk =>
    (_dispatch, getState) => {
      const state = getState();
      const uavIds = getTargetedUAVIds(state);
      const options: Parameters<typeof func>[1] & {
        transport?: TransportOptions;
      } = { ...(args ?? {}) } as any as Parameters<typeof func>[1];

      if (getTransportOptions) {
        options.transport = getTransportOptions(state);

        if (options.transport?.channel === 0) {
          // Work around a bug in older versions of Skybrush Server (2.1.0 and
          // before) where virtual UAVs did not accept a channel index
          delete options.transport.channel;
        }
      }

      func(uavIds, options).catch(handleError);
    };
}

/**
 * Creates Redux thunks that can be used to dispatch commands to UAVs.
 *
 * @param getTargetedUAVIds  a selector that is invoked with the current
 *        Redux state and that must return the list of UAV IDs that the command
 *        will be targeted to
 * @param getTransportOptions  an optional selector that is invoked with
 *        the current Redux state and that must return a transport options object
 *        with keys `channel` and `broadcast` to describe how the commands should
 *        be sent to the UAVs (on which channel and whether to be sent in
 *        broadcast mode)
 * @returns  an object mapping UAV operation names from the `OPERATION_MAP`
 *           keys to the corresponding Redux thunks that can be dispatched
 */
export function createUAVOperationThunks({
  getTargetedUAVIds,
  getTransportOptions,
}: {
  getTargetedUAVIds: AppSelector<string[]>;
  getTransportOptions?: AppSelector<TransportOptions>;
}) {
  return mapValues(
    OPERATION_MAP,
    (func) => (): AppThunk => (_dispatch, getState) => {
      const state = getState();
      const uavIds = getTargetedUAVIds(state);
      const options: { transport?: TransportOptions } = {};

      if (getTransportOptions) {
        options.transport = getTransportOptions(state);

        if (options.transport?.channel === 0) {
          // Work around a bug in older versions of Skybrush Server (2.1.0 and
          // before) where virtual UAVs did not accept a channel index
          delete options.transport.channel;
        }
      }

      func(uavIds, options).catch(handleError);
    }
  );
}
