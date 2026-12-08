import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { saveAs } from 'file-saver';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import flock from '~/flock';

import { observationsToCsv, observeFlightTelemetry } from './observation';
import type { FlightObservation } from './observation';

type Report = {
  startedAtUtc: string;
  stoppedAtUtc?: string;
  events: FlightObservation[];
};

type Props = { connected: boolean; open: boolean; onClose: () => void };

const FlightObservationDialog = ({ connected, open, onClose }: Props) => {
  const { t } = useTranslation();
  const [report, setReport] = useState<Report>();
  const unsubscribeRef = useRef<() => void>(undefined);
  const recording = report !== undefined && report.stoppedAtUtc === undefined;

  useEffect(() => () => unsubscribeRef.current?.(), []);

  const start = () => {
    if (unsubscribeRef.current) {
      return;
    }
    setReport({ startedAtUtc: new Date().toISOString(), events: [] });
    unsubscribeRef.current = observeFlightTelemetry(flock, (events) => {
      setReport(
        (previous) =>
          previous && { ...previous, events: [...previous.events, ...events] }
      );
    });
  };

  const stop = () => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = undefined;
    const stoppedAtUtc = new Date().toISOString();
    setReport((previous) => previous && { ...previous, stoppedAtUtc });
  };

  const download = (format: 'csv' | 'json') => {
    if (!report) {
      return;
    }
    const csv = format === 'csv';
    const contents = csv
      ? observationsToCsv(report.events)
      : JSON.stringify(report, null, 2);
    const type = csv ? 'text/csv;charset=utf-8' : 'application/json';
    saveAs(new Blob([contents], { type }), `flight-observations.${format}`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth='sm'>
      <DialogTitle>{t('flightObservation.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography>{t('flightObservation.scope')}</Typography>
          <Typography color='text.secondary'>
            {t('flightObservation.storage')}
          </Typography>
          {report && (
            <Typography role='status'>
              {t(
                recording
                  ? 'flightObservation.recording'
                  : 'flightObservation.stopped',
                {
                  count: report.events.length,
                }
              )}
            </Typography>
          )}
          {!connected && (
            <Typography>{t('flightObservation.disconnected')}</Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap' }}>
        {recording ? (
          <Button onClick={stop}>{t('flightObservation.stop')}</Button>
        ) : (
          <Button disabled={!connected} onClick={start}>
            {t('flightObservation.start')}
          </Button>
        )}
        <Button disabled={!report || recording} onClick={() => download('csv')}>
          {t('flightObservation.csv')}
        </Button>
        <Button
          disabled={!report || recording}
          onClick={() => download('json')}
        >
          {t('flightObservation.json')}
        </Button>
        <Button onClick={onClose}>{t('general.action.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default FlightObservationDialog;
