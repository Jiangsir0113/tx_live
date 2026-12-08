import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DraggableDialog } from '@skybrush/mui-components';

import type {
  UsbFirmwareBridge,
  UsbFirmwareDevice,
  UsbFirmwareReply,
} from '~/desktop/bridge';
import { formatData } from '~/utils/formatting';

type Port = Extract<UsbFirmwareReply, { status: 'ports' }>['ports'][number];
type Image = Extract<UsbFirmwareReply, { status: 'image' }>;
type Operation = Parameters<UsbFirmwareBridge['request']>[0];
type Step = {
  status: string;
  percent?: number;
  error?: string;
  device?: UsbFirmwareDevice;
};

type Props = {
  bridge: UsbFirmwareBridge;
  onClose: () => void;
  open: boolean;
};

const updateStep = (
  steps: Record<string, Step>,
  reply: UsbFirmwareReply
): Record<string, Step> => {
  if (!('port' in reply) || !reply.port) {
    return steps;
  }
  const port = reply.port;
  return {
    ...steps,
    [port]: { ...steps[port], ...reply },
  };
};

const UsbFirmwareDialog = ({ bridge, onClose, open }: Props) => {
  const { t } = useTranslation();
  const [firmware, setFirmware] = useState<Image>();
  const [ports, setPorts] = useState<Port[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [steps, setSteps] = useState<Record<string, Step>>({});
  const [operation, setOperation] = useState<Operation>();
  const [error, setError] = useState<string>();
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState<number>();

  const perform = useCallback(
    async (action: Operation, targets?: string[]) => {
      setOperation(action);
      setError(undefined);
      if (action === 'check') {
        setSteps({});
        setChecked(false);
        setFinished(undefined);
      }
      try {
        const replies = await bridge.request(action, targets);
        const failure = replies.find(
          (reply) => reply.status === 'failed' && !reply.port
        );
        if (failure?.status === 'failed') {
          setError(failure.error);
          if (action === 'choose' || action === 'bundled') {
            setFirmware(undefined);
          }
        } else if (replies.length === 0) {
          setError('runtime');
        }

        if (action === 'ports') {
          const detected = replies.find((reply) => reply.status === 'ports');
          if (detected) {
            setPorts(detected.ports);
            const available = new Set(detected.ports.map(({ port }) => port));
            setSelected((previous) =>
              previous.filter((port) => available.has(port))
            );
          }
          setChecked(false);
        } else if (action === 'choose' || action === 'bundled') {
          const image = replies.find((reply) => reply.status === 'image');
          if (image) {
            setFirmware(image);
            setSteps({});
            setChecked(false);
            setFinished(undefined);
          }
        } else if (!replies.some((reply) => reply.status === 'cancelled')) {
          const result = replies.find((reply) => reply.status === 'finished');
          setSteps((previous) => replies.reduce(updateStep, previous));
          setChecked(action === 'check' && result?.failures === 0);
          if (action === 'update' && result) {
            setFinished(result.failures);
          }
          if (!result && !failure) {
            setError('runtime');
          }
        }
      } catch {
        setError('runtime');
        setChecked(false);
      } finally {
        setOperation(undefined);
      }
    },
    [bridge]
  );

  useEffect(() => {
    if (open) {
      void perform('ports');
    }
  }, [open, perform]);

  useEffect(
    () =>
      bridge.onProgress((reply) =>
        setSteps((steps) => updateStep(steps, reply))
      ),
    [bridge]
  );

  const selectPort = (port: string, include: boolean) => {
    setSelected((ports) =>
      include ? [...ports, port] : ports.filter((name) => name !== port)
    );
    setChecked(false);
    setSteps({});
    setFinished(undefined);
  };

  const busy = operation !== undefined;
  return (
    <DraggableDialog
      fullWidth
      maxWidth='sm'
      open={open}
      title={t('firmwareUsb.title')}
      onClose={busy ? undefined : onClose}
    >
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity='info'>{t('firmwareUsb.instructions')}</Alert>
          <Stack direction='row' spacing={1}>
            <Button disabled={busy} onClick={() => void perform('bundled')}>
              {t('firmwareUsb.bundled')}
            </Button>
            <Button disabled={busy} onClick={() => void perform('choose')}>
              {t('firmwareUsb.choose')}
            </Button>
          </Stack>
          {firmware && (
            <Stack>
              <Typography>{firmware.filename}</Typography>
              <Typography variant='body2'>
                {t('firmwareUsb.fileSummary', {
                  name: firmware.image.name,
                  version: firmware.image.version,
                  board: firmware.image.boardId,
                  size: formatData(firmware.image.size),
                })}
              </Typography>
              <Typography variant='caption' sx={{ overflowWrap: 'anywhere' }}>
                {t('firmwareUsb.fileHash', { sha256: firmware.image.sha256 })}
              </Typography>
            </Stack>
          )}
          <Stack
            direction='row'
            alignItems='center'
            justifyContent='space-between'
          >
            <Typography>{t('firmwareUsb.ports')}</Typography>
            <Button disabled={busy} onClick={() => void perform('ports')}>
              {t('firmwareUsb.refresh')}
            </Button>
          </Stack>
          {ports.length === 0 && operation !== 'ports' && (
            <Typography variant='body2'>{t('firmwareUsb.noPorts')}</Typography>
          )}
          {ports.map(({ port, description }) => {
            const step = steps[port];
            const isSelected = selected.includes(port);
            return (
              <Stack key={port}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={isSelected}
                      disabled={busy}
                      onChange={(_event, checked) => selectPort(port, checked)}
                    />
                  }
                  label={t('firmwareUsb.portLabel', { port, description })}
                />
                {step && (
                  <Typography
                    variant='body2'
                    color={step.error ? 'error' : undefined}
                  >
                    {step.error
                      ? t(`firmwareUsb.error.${step.error}`)
                      : t(`firmwareUsb.status.${step.status}`)}
                  </Typography>
                )}
                {step?.device && (
                  <Typography variant='caption'>
                    {t('firmwareUsb.device', {
                      board: step.device.boardId,
                      revision: step.device.boardRevision,
                      bootloader: step.device.bootloaderRevision,
                      size: formatData(step.device.flashSize),
                    })}
                  </Typography>
                )}
                {step?.percent !== undefined && (
                  <LinearProgress value={step.percent} variant='determinate' />
                )}
              </Stack>
            );
          })}
          {busy && <LinearProgress />}
          {error && (
            <Alert severity='error'>{t(`firmwareUsb.error.${error}`)}</Alert>
          )}
          {finished !== undefined && (
            <Alert severity={finished ? 'warning' : 'success'}>
              {t('firmwareUsb.finished', { failed: finished })}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t('general.action.close')}
        </Button>
        <Button
          disabled={busy || !firmware || selected.length === 0}
          onClick={() => void perform('check', selected)}
        >
          {t('firmwareUsb.check')}
        </Button>
        <Button
          disabled={busy || !checked}
          variant='contained'
          onClick={() => void perform('update', selected)}
        >
          {t('firmwareUsb.start')}
        </Button>
      </DialogActions>
    </DraggableDialog>
  );
};

export default UsbFirmwareDialog;
