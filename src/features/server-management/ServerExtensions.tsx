import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { saveAs } from 'file-saver';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Bridge } from '~/desktop/bridge';

import ExtensionEditor from './ExtensionEditor';
import {
  canSaveConfiguration,
  checkActionResult,
  configurationForEnabledExtension,
  isRecord,
  readExtension,
  readExtensions,
} from './webui';
import type { Configuration, Extension, ExtensionDetails } from './webui';

type Management = NonNullable<Bridge['serverManagement']>;
type Request = Parameters<Management['request']>[0];

type Props = {
  management: Management;
  readOnly: boolean;
};

const preferredExtensions = [
  'virtual_uavs',
  'rtk',
  'mavlink',
  'http_server',
  'tcp',
  'udp',
];

const sortExtensions = (left: Extension, right: Extension) => {
  const rank = (name: string) => {
    const index = preferredExtensions.indexOf(name);
    return index < 0 ? preferredExtensions.length : index;
  };

  return (
    rank(left.name) - rank(right.name) || left.name.localeCompare(right.name)
  );
};

const ServerExtensions = ({ management, readOnly }: Props) => {
  const { t } = useTranslation();
  const [list, setList] = useState<Extension[]>();
  const [detail, setDetail] = useState<ExtensionDetails>();
  const [canSave, setCanSave] = useState(false);
  const [restartRequired, setRestartRequired] = useState(false);
  const [selectedName, setSelectedName] = useState('virtual_uavs');
  const [filter, setFilter] = useState('');
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const name =
    list?.find((extension) => extension.name === selectedName)?.name ??
    list?.[0]?.name;

  const label = (name: string) =>
    t(`serverManagement.extensions.${name}`, { defaultValue: name });

  useEffect(() => {
    let current = true;
    void Promise.all([
      management.request({ operation: 'list' }).then(readExtensions),
      management.request({ operation: 'state' }),
    ])
      .then(([extensions, state]) => {
        if (current) {
          setList(extensions.sort(sortExtensions));
          setCanSave(canSaveConfiguration(state));
          setRestartRequired(
            isRecord(state) && state.restartRequested === true
          );
        }
      })
      .catch((error: unknown) => {
        if (current) {
          setList(undefined);
          setCanSave(false);
          setRestartRequired(false);
          setError(String(error));
        }
      });

    return () => {
      current = false;
    };
  }, [management, revision]);

  useEffect(() => {
    let current = true;
    if (name) {
      void management
        .request({ operation: 'details', name })
        .then((response) => {
          if (current) {
            setDetail(readExtension(response, name));
          }
        })
        .catch((error: unknown) => {
          if (current) {
            setError(String(error));
          }
        });
    }

    return () => {
      current = false;
    };
  }, [management, name, revision]);

  const refresh = () => {
    setError('');
    setDetail(undefined);
    setRevision((value) => value + 1);
  };

  const run = async (request: Request, notice: string) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const response = await management.request(request);
      if (request.operation === 'export') {
        const json =
          typeof response === 'string'
            ? response
            : JSON.stringify(response, null, 2);
        saveAs(
          new Blob([json], { type: 'application/json' }),
          'server-config.json'
        );
      } else {
        checkActionResult(response);
      }
      setNotice(notice);
    } catch (error) {
      setError(String(error));
    } finally {
      setBusy(false);
      if (request.operation !== 'export' && request.operation !== 'save') {
        setDetail(undefined);
        setRevision((value) => value + 1);
      }
    }
  };

  const toggle = (extension: ExtensionDetails) =>
    run(
      extension.loaded
        ? { operation: 'unload', name: extension.name }
        : {
            operation: 'load',
            name: extension.name,
            config: configurationForEnabledExtension(extension.config),
          },
      t(
        extension.loaded
          ? 'serverManagement.disabled'
          : 'serverManagement.applied'
      )
    );
  const apply = (extension: ExtensionDetails, config: Configuration) =>
    run(
      {
        operation: extension.loaded ? 'reload' : 'load',
        name: extension.name,
        config: configurationForEnabledExtension(config),
      },
      t('serverManagement.applied')
    );

  const filterText = filter.trim().toLowerCase();
  const filteredList = list?.filter(
    (extension) =>
      extension.name.toLowerCase().includes(filterText) ||
      label(extension.name).toLowerCase().includes(filterText)
  );

  return (
    <Stack spacing={2}>
      <Stack direction='row' flexWrap='wrap' useFlexGap spacing={1}>
        <Button onClick={refresh} disabled={busy}>
          {t('serverManagement.refresh')}
        </Button>
        <Button
          disabled={readOnly || busy || !canSave}
          onClick={() =>
            void run({ operation: 'save' }, t('serverManagement.saved'))
          }
        >
          {t('serverManagement.save')}
        </Button>
        <Button
          disabled={busy || !list}
          onClick={() =>
            void run({ operation: 'export' }, t('serverManagement.exported'))
          }
        >
          {t('serverManagement.export')}
        </Button>
      </Stack>
      {list && !canSave && (
        <Alert severity='info'>{t('serverManagement.cannotSave')}</Alert>
      )}
      {restartRequired && (
        <Alert severity='warning'>
          {t('serverManagement.restartRequired')}
        </Alert>
      )}
      {error && (
        <Alert severity='error'>
          {t('serverManagement.requestFailed', {
            reason: error,
            interpolation: { escapeValue: false },
          })}
        </Alert>
      )}
      {notice && <Alert severity='success'>{notice}</Alert>}
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', sm: 'minmax(220px, 1fr) 2fr' },
        }}
      >
        <Paper
          variant='outlined'
          sx={{ p: 2, minWidth: 0, alignSelf: 'start' }}
        >
          <TextField
            label={t('serverManagement.filter')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            size='small'
            fullWidth
          />
          {filteredList ? (
            <List dense sx={{ maxHeight: '58vh', overflow: 'auto' }}>
              {filteredList.map((extension) => (
                <ListItemButton
                  key={extension.name}
                  selected={name === extension.name}
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setSelectedName(extension.name);
                  }}
                >
                  <ListItemText
                    primary={label(extension.name)}
                    secondary={t(
                      extension.loaded
                        ? 'serverManagement.enabled'
                        : 'serverManagement.disabled'
                    )}
                  />
                </ListItemButton>
              ))}
              {filteredList.length === 0 && (
                <ListItemText primary={t('serverManagement.empty')} />
              )}
            </List>
          ) : (
            !error && <CircularProgress size={20} sx={{ mt: 2 }} />
          )}
        </Paper>
        {detail && detail.name === name && (
          <Paper variant='outlined' sx={{ p: 2, minWidth: 0 }}>
            <ExtensionEditor
              key={`${detail.name}-${revision}`}
              extension={detail}
              disabled={busy || readOnly}
              toggle={() => toggle(detail)}
              apply={(config) => apply(detail, config)}
            />
          </Paper>
        )}
      </Box>
    </Stack>
  );
};

export default ServerExtensions;
