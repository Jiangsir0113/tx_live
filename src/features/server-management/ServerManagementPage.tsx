import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import CssBaseline from '@mui/material/CssBaseline';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Bridge } from '~/desktop/bridge';

import ServerExtensions from './ServerExtensions';

type Management = NonNullable<Bridge['serverManagement']>;
type Context = Awaited<ReturnType<Management['getContext']>>;
type Profile = 'real' | 'virtual';

const ServerManagementContent = ({
  management,
}: {
  management: Management;
}) => {
  const { t, i18n } = useTranslation();
  const [context, setContext] = useState<Context>();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState('');
  const [contextError, setContextError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    const readContext = async () => {
      try {
        const data = await management.getContext();
        if (current) {
          setContext(data);
          setContextError('');
        }
      } catch (error) {
        if (current) {
          setContext(undefined);
          setContextError(String(error));
        }
      }
    };
    const poll = async () => {
      await readContext();
      if (current) {
        timer = setTimeout(() => void poll(), 2000);
      }
    };
    const unsubscribe = management.onContextChanged(() => void readContext());
    void poll();
    return () => {
      current = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [management]);

  useEffect(() => {
    if (context?.language && context.language !== i18n.language) {
      void i18n.changeLanguage(context.language);
    }
  }, [context?.language, i18n]);

  useEffect(() => {
    document.title = t('serverManagement.title');
  }, [t]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setContext(await management.getContext());
    } catch (error) {
      setError(String(error));
    } finally {
      setBusy(false);
    }
  };

  const localServer = context?.localServer;
  const target = context?.target;
  const running = localServer?.state === 'running';
  const customProfile = running && localServer.profile === null;
  const currentProfile = customProfile
    ? undefined
    : (profile ?? localServer?.profile ?? 'real');
  const localTarget =
    target &&
    localServer?.httpUrl &&
    new URL(target.url).port === new URL(localServer.httpUrl).port &&
    new URL(target.url).protocol === new URL(localServer.httpUrl).protocol;
  const blocked =
    busy ||
    !context?.useLocalServer ||
    context.readonly ||
    Boolean(target && !localTarget);
  const transitioning =
    localServer?.state === 'starting' || localServer?.state === 'stopping';
  const switchingProfile =
    running &&
    currentProfile !== undefined &&
    currentProfile !== localServer.profile;

  return (
    <Box
      component='main'
      sx={{ maxWidth: 1280, mx: 'auto', p: { xs: 2, sm: 3 } }}
    >
      <CssBaseline />
      <Stack spacing={2}>
        <Typography variant='h5' component='h1'>
          {t('serverManagement.title')}
        </Typography>
        {target && (
          <Typography color='text.secondary' sx={{ overflowWrap: 'anywhere' }}>
            {target.url}
          </Typography>
        )}
        {context?.readonly && (
          <Alert severity='warning'>{t('serverManagement.readOnly')}</Alert>
        )}
        {(error || contextError) && (
          <Alert severity='error'>
            {t('serverManagement.requestFailed', {
              reason: error || contextError,
              interpolation: { escapeValue: false },
            })}
          </Alert>
        )}
        {!context && !contextError && <CircularProgress size={24} />}
        {localServer && (
          <Paper variant='outlined' sx={{ p: 2 }}>
            <Stack spacing={2}>
              <Typography variant='subtitle1'>
                {t('serverManagement.localState', {
                  state: t(`serverManagement.states.${localServer.state}`),
                })}
              </Typography>
              {localServer.configPath && (
                <Typography
                  variant='body2'
                  color='text.secondary'
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {t('serverManagement.configPath', {
                    path: localServer.configPath,
                    interpolation: { escapeValue: false },
                  })}
                </Typography>
              )}
              {localServer.error && (
                <Alert severity='error'>
                  {t('serverManagement.requestFailed', {
                    reason: localServer.error,
                    interpolation: { escapeValue: false },
                  })}
                </Alert>
              )}
              <Stack
                direction='row'
                spacing={1}
                alignItems='center'
                useFlexGap
                flexWrap='wrap'
              >
                <TextField
                  select
                  size='small'
                  label={t('serverManagement.profile')}
                  value={currentProfile ?? 'custom'}
                  onChange={(event) =>
                    setProfile(
                      event.target.value === 'virtual' ? 'virtual' : 'real'
                    )
                  }
                  disabled={blocked || transitioning || customProfile}
                  sx={{ minWidth: 146 }}
                >
                  <MenuItem value='real'>
                    {t('serverManagement.realProfile')}
                  </MenuItem>
                  <MenuItem value='virtual'>
                    {t('serverManagement.virtualProfile')}
                  </MenuItem>
                  {customProfile && (
                    <MenuItem value='custom'>
                      {t('serverManagement.customProfile')}
                    </MenuItem>
                  )}
                </TextField>
                <Button
                  variant='outlined'
                  disabled={blocked || transitioning}
                  onClick={() =>
                    void run(() =>
                      management.startLocalServer({
                        profile: currentProfile,
                        forceRestart: running,
                      })
                    )
                  }
                >
                  {t(
                    running
                      ? switchingProfile
                        ? 'serverManagement.switchProfile'
                        : 'serverManagement.restart'
                      : 'serverManagement.start'
                  )}
                </Button>
                <Button
                  disabled={blocked || localServer.state !== 'running'}
                  onClick={() => void run(() => management.stopLocalServer())}
                >
                  {t('serverManagement.stop')}
                </Button>
              </Stack>
              {Boolean(localServer.recentLogs?.length) && (
                <Box component='details'>
                  <Typography component='summary'>
                    {t('serverManagement.logs')}
                  </Typography>
                  <Box
                    component='pre'
                    sx={{
                      fontSize: '0.8rem',
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                      maxHeight: 180,
                      overflowY: 'auto',
                    }}
                  >
                    {localServer.recentLogs
                      .map((entry) => entry.message)
                      .join('\n')}
                  </Box>
                </Box>
              )}
            </Stack>
          </Paper>
        )}
        {target ? (
          <>
            <Divider />
            <Button
              sx={{ alignSelf: 'start' }}
              onClick={() => void run(() => management.openOriginal())}
              disabled={busy || context.readonly}
            >
              {t('serverManagement.openOriginal')}
            </Button>
            <ServerExtensions
              key={`${target.url}/${target.connectionId ?? ''}`}
              management={management}
              readOnly={busy || context.readonly}
            />
          </>
        ) : (
          context && (
            <Alert severity='info'>{t('serverManagement.noTarget')}</Alert>
          )
        )}
      </Stack>
    </Box>
  );
};

const ServerManagementPage = () => {
  const management = window.bridge?.serverManagement;
  const { t } = useTranslation();
  return management ? (
    <ServerManagementContent management={management} />
  ) : (
    <Alert severity='error'>{t('serverManagement.desktopOnly')}</Alert>
  );
};

export default ServerManagementPage;
