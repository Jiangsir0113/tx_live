import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { selectMapSource } from '~/features/map/layers';
import { LayerType } from '~/model/layers';
import { Source } from '~/model/sources';
import { getLayers } from '~/selectors/layers';
import { mapViewToExtentSignal } from '~/signals';
import type { AppDispatch } from '~/store/reducers';

import { clearOfflineTiles, importOfflineTiles } from './offline-tiles';
import { useOfflineTilePackage } from './useOfflineTilePackage';

const OfflineTilesPanel = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const layers = useSelector(getLayers);
  const details = useOfflineTilePackage();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const baseLayer = layers.order.find(
    (id) => layers.byId[id]?.type === LayerType.BASE
  );

  const run = async (action: () => Promise<unknown>) => {
    setError('');
    setWorking(true);
    try {
      await action();
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      setError(
        t(`offlineTiles.errors.${reason}`, {
          defaultValue: t('offlineTiles.errors.generic'),
        })
      );
    } finally {
      setWorking(false);
    }
  };

  return (
    <Stack spacing={1.5} sx={{ px: 2, pt: 2 }}>
      <Typography variant='subtitle1'>{t('offlineTiles.title')}</Typography>
      <Typography variant='body2' color='text.secondary'>
        {t('offlineTiles.instructions')}
      </Typography>
      {details && (
        <Typography variant='body2'>
          {t('offlineTiles.summary', {
            name: details.name,
            count: details.count,
            interpolation: { escapeValue: false },
          })}
        </Typography>
      )}
      {error && <Alert severity='error'>{error}</Alert>}
      <Stack direction='row' flexWrap='wrap' useFlexGap spacing={1}>
        <Button component='label' disabled={working}>
          {t(working ? 'offlineTiles.working' : 'offlineTiles.import')}
          <input
            aria-label={t('offlineTiles.import')}
            accept='.zip,application/zip'
            hidden
            type='file'
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) {
                void run(() => importOfflineTiles(file));
              }
            }}
          />
        </Button>
        <Button
          disabled={working || !details || !baseLayer}
          onClick={() => {
            if (details && baseLayer) {
              dispatch(
                selectMapSource({ layerId: baseLayer, source: Source.OFFLINE })
              );
              mapViewToExtentSignal.dispatch(details.extent, { padding: 30 });
            }
          }}
        >
          {t('offlineTiles.show')}
        </Button>
        <Button
          disabled={working || !details}
          onClick={() => void run(clearOfflineTiles)}
        >
          {t('offlineTiles.clear')}
        </Button>
      </Stack>
    </Stack>
  );
};

export default OfflineTilesPanel;
