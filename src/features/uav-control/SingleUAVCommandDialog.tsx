import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { DraggableDialog } from '@skybrush/mui-components';

import type { ServerConnection } from '~/features/servers/types';
import { getUAVById } from '~/features/uavs/selectors';
import { getFlightModeLabel } from '~/model/enums';
import type { AppDispatch, RootState } from '~/store/reducers';

import { getSingleUAVFlightModeLabels } from './labels';
import {
  closeSingleUAVCommand,
  confirmSingleUAVCommand,
  getCurrentSingleUAVCommand,
  getLastSingleUAVTakeoffAltitude,
  getPendingSingleUAVCommand,
  MAX_TAKEOFF_ALTITUDE,
  MIN_TAKEOFF_ALTITUDE,
  watchManagedSingleUAVCommand,
} from './single-uav-commands';

const presets = [2.5, 5, 10];

const defaultPorts: Record<string, string> = {
  'http:': '80',
  'https:': '443',
};

const getConnectionAddress = (connectionUrl: string) => {
  try {
    const url = new URL(connectionUrl);
    const port = url.port || defaultPorts[url.protocol];
    return port ? `${url.hostname}:${port}` : url.hostname;
  } catch {
    return undefined;
  }
};

const describeConnection = (connection: ServerConnection, t: TFunction) => {
  const address =
    getConnectionAddress(connection.url) ||
    t('singleUAVControl.unknownAddress');
  const { managedInstance } = connection;
  if (!managedInstance) {
    return t('singleUAVControl.connection', {
      address,
      profile: t('serverConnectionStatus.external'),
    });
  }

  const profiles = {
    real: t('serverManagement.realProfile'),
    virtual: t('serverManagement.virtualProfile'),
    custom: t('serverManagement.customProfile'),
  };
  return t('singleUAVControl.managedConnection', {
    address,
    pid: managedInstance.pid,
    profile: profiles[managedInstance.profile ?? 'custom'],
  });
};

type FormProps = {
  command: NonNullable<ReturnType<typeof getCurrentSingleUAVCommand>>;
  currentMode?: string;
  lastAltitude: number;
  onClose: () => void;
  onConfirm: (altitude?: number) => Promise<void>;
};

const SingleUAVCommandForm = ({
  command,
  currentMode,
  lastAltitude,
  onClose,
  onConfirm,
}: FormProps) => {
  const { t } = useTranslation();
  const [altitudeText, setAltitudeText] = useState(String(lastAltitude));
  const [submitting, setSubmitting] = useState(false);
  const altitude = Number(altitudeText);
  const altitudeValid =
    Number.isFinite(altitude) &&
    altitude >= MIN_TAKEOFF_ALTITUDE &&
    altitude <= MAX_TAKEOFF_ALTITUDE;
  const isTakeoff = command.type === 'takeoff';
  const canConfirm = !submitting && (!isTakeoff || altitudeValid);

  return (
    <DraggableDialog
      fullWidth
      open
      maxWidth='xs'
      title={
        isTakeoff
          ? t('singleUAVControl.takeoff')
          : t('singleUAVControl.changeMode')
      }
      onClose={onClose}
    >
      <Box
        component='form'
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canConfirm) {
            setSubmitting(true);
            void onConfirm(isTakeoff ? altitude : undefined).finally(() => {
              setSubmitting(false);
            });
          }
        }}
      >
        <DialogContent>
          <Stack spacing={1.5}>
            <Typography variant='body1'>
              {t('UAVOpButtonGrp.scopeSelection', { ids: command.uavId })}
            </Typography>
            <Typography color='textSecondary' variant='body2'>
              {describeConnection(command.connection, t)}
            </Typography>
            {command.type === 'takeoff' ? (
              <>
                <Stack direction='row' spacing={1}>
                  {presets.map((preset) => (
                    <Button
                      aria-pressed={altitude === preset}
                      disabled={submitting}
                      key={preset}
                      size='small'
                      variant={altitude === preset ? 'contained' : 'outlined'}
                      onClick={() => setAltitudeText(String(preset))}
                    >
                      {t('singleUAVControl.altitudePreset', {
                        altitude: preset,
                      })}
                    </Button>
                  ))}
                </Stack>
                <TextField
                  disabled={submitting}
                  fullWidth
                  error={!altitudeValid}
                  helperText={t('singleUAVControl.invalidAltitude', {
                    min: MIN_TAKEOFF_ALTITUDE,
                    max: MAX_TAKEOFF_ALTITUDE,
                  })}
                  label={t('singleUAVControl.relativeAltitude')}
                  slotProps={{
                    htmlInput: {
                      min: MIN_TAKEOFF_ALTITUDE,
                      max: MAX_TAKEOFF_ALTITUDE,
                      step: 'any',
                    },
                  }}
                  type='number'
                  value={altitudeText}
                  onChange={(event) => setAltitudeText(event.target.value)}
                />
              </>
            ) : (
              <>
                <Typography color='textSecondary' variant='body2'>
                  {currentMode
                    ? t('singleUAVControl.currentMode', {
                        mode: getFlightModeLabel(currentMode, t),
                      })
                    : t('singleUAVControl.noModeTelemetry')}
                </Typography>
                <Typography variant='body1'>
                  {t('singleUAVControl.requestedMode', {
                    mode: getSingleUAVFlightModeLabels(t)[command.mode],
                  })}
                </Typography>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t('general.action.cancel')}</Button>
          <Button
            disabled={!canConfirm}
            loading={submitting}
            type='submit'
            variant='contained'
          >
            {t('general.action.confirm')}
          </Button>
        </DialogActions>
      </Box>
    </DraggableDialog>
  );
};

const SingleUAVCommandDialog = () => {
  const dispatch = useDispatch<AppDispatch>();
  const pendingId = useSelector(
    (state: RootState) => getPendingSingleUAVCommand(state)?.id
  );
  const command = useSelector(getCurrentSingleUAVCommand);
  const lastAltitude = useSelector(getLastSingleUAVTakeoffAltitude);
  const currentMode = useSelector((state: RootState) =>
    command?.type === 'mode'
      ? getUAVById(state, command.uavId)?.mode
      : undefined
  );
  const commandId = command?.id;

  useEffect(() => {
    if (commandId !== undefined) {
      return dispatch(watchManagedSingleUAVCommand(commandId));
    }

    if (pendingId !== undefined) {
      dispatch(closeSingleUAVCommand(pendingId));
    }
  }, [commandId, dispatch, pendingId]);

  return command ? (
    <SingleUAVCommandForm
      key={command.id}
      command={command}
      currentMode={currentMode}
      lastAltitude={lastAltitude}
      onClose={() => dispatch(closeSingleUAVCommand(command.id))}
      onConfirm={(altitude) =>
        dispatch(confirmSingleUAVCommand(command.id, altitude))
      }
    />
  ) : null;
};

export default SingleUAVCommandDialog;
