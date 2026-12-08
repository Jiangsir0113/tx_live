import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import Typography from '@mui/material/Typography';
import clsx from 'clsx';
import isNil from 'lodash-es/isNil';
import PropTypes from 'prop-types';
import { Trans, useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { makeStyles } from '@skybrush/app-theme-mui';
import {
  DraggableDialog,
  SmallProgressIndicator,
} from '@skybrush/mui-components';

import AutoUpdatingTimestamp from '~/components/AutoUpdatingTimestamp';
import Colors from '~/components/colors';
import {
  adjustServerTimeToMatchLocalTime,
  calculateAndStoreClockSkewWithMinDelay,
} from '~/features/servers/actions';
import {
  getClockSkewInMilliseconds,
  isAdjustingServerTime,
  isCalculatingClockSkew,
  isClockSkewSignificant,
  isTimeSyncWarningDialogVisible,
} from '~/features/servers/selectors';
import { closeTimeSyncWarningDialog } from '~/features/servers/slice';
import messageHub from '~/message-hub';

const useStyles = makeStyles((theme) => ({
  content: {
    '& strong': {
      color: theme.palette.text.primary,
    },
  },

  card: {
    flex: 1,
    fontSize: '16px',
    margin: theme.spacing(0, 2),
  },

  cardLeft: {
    textAlign: 'right',
  },

  localTime: {
    color: Colors.info,
    fontWeight: 'bold',
  },

  serverTime: {
    color: Colors.warning,
    fontWeight: 'bold',
  },
}));

const ServerAndClientClockComparison = ({ clockSkew }) => {
  const classes = useStyles();
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'row', mx: -2, mb: 2 }}>
      <Box className={clsx(classes.card, classes.cardLeft)}>
        <Typography gutterBottom color='textPrimary'>
          {t('localizedShell.localClock')}
        </Typography>
        <AutoUpdatingTimestamp className={classes.localTime} component='div' />
      </Box>
      <Box variant='outlined' className={classes.card}>
        <Typography gutterBottom color='textPrimary'>
          {t('localizedShell.serverClock')}
        </Typography>
        {!isNil(clockSkew) ? (
          <AutoUpdatingTimestamp
            className={classes.serverTime}
            clockSkew={clockSkew}
            component='div'
          />
        ) : (
          <div className={classes.serverTime}>
            {t('localizedShell.unknown')}
          </div>
        )}
      </Box>
    </Box>
  );
};

ServerAndClientClockComparison.propTypes = {
  clockSkew: PropTypes.number,
};

const TimeSyncDialogBodyWhenClocksAreInSync = ({ clockSkew }) => {
  const classes = useStyles();
  const { t } = useTranslation();
  return (
    <DialogContent className={classes.content}>
      <DialogContentText>{t('localizedShell.clocksInSync')}</DialogContentText>
      <ServerAndClientClockComparison clockSkew={clockSkew} />
    </DialogContent>
  );
};

TimeSyncDialogBodyWhenClocksAreInSync.propTypes = {
  clockSkew: PropTypes.number,
};

const TimeSyncDialogBodyWhenClocksAreNotInSync = ({ clockSkew }) => {
  const classes = useStyles();
  const { t } = useTranslation();
  return (
    <DialogContent className={classes.content}>
      <Box sx={{ my: 2 }}>
        <Typography variant='h6'>
          {t('localizedShell.whyClockWarning')}
        </Typography>
      </Box>
      <DialogContentText>
        {t('localizedShell.clocksOutOfSync')}
      </DialogContentText>
      <ServerAndClientClockComparison clockSkew={clockSkew} />
      <DialogContentText>
        <Trans i18nKey='localizedShell.clockWarningDetails' />
      </DialogContentText>
      <Box sx={{ my: 2 }}>
        <Typography variant='h6'>
          {t('localizedShell.fixClockWarning')}
        </Typography>
      </Box>
      <DialogContentText>
        {t('localizedShell.checkTimestamps')}
      </DialogContentText>
      <DialogContentText>
        <Trans
          i18nKey='localizedShell.localClockCorrect'
          components={{ highlight: <span className={classes.localTime} /> }}
        />
      </DialogContentText>
      <DialogContentText>
        <Trans
          i18nKey='localizedShell.serverClockCorrect'
          components={{ highlight: <span className={classes.serverTime} /> }}
        />
      </DialogContentText>
    </DialogContent>
  );
};

TimeSyncDialogBodyWhenClocksAreNotInSync.propTypes = {
  clockSkew: PropTypes.number,
};

const TimeSyncDialog = ({
  clockSkew,
  isAdjustingServerTime,
  isCalculatingClockSkew,
  isClockSkewSignificant,
  onAdjustServerTime,
  onCalculateAndStoreClockSkew,
  onClose,
  open,
}) => {
  const { t } = useTranslation();
  return (
    <DraggableDialog
      open={open}
      title={
        isClockSkewSignificant
          ? t('localizedShell.clockSkewDetected')
          : t('localizedShell.clockSyncTitle')
      }
    >
      {isCalculatingClockSkew && isNil(clockSkew) ? (
        <DialogContent>
          <Box align='center' sx={{ my: 4 }}>
            <Box>
              <CircularProgress />
            </Box>
            {t('localizedShell.estimatingClockSkew')}
          </Box>
        </DialogContent>
      ) : isClockSkewSignificant ? (
        <TimeSyncDialogBodyWhenClocksAreNotInSync clockSkew={clockSkew} />
      ) : (
        <TimeSyncDialogBodyWhenClocksAreInSync clockSkew={clockSkew} />
      )}
      <DialogActions className='bottom-bar'>
        <SmallProgressIndicator
          label={
            isAdjustingServerTime
              ? t('localizedShell.adjustingServerTime')
              : t('localizedShell.calculatingClockSkew')
          }
          visible={isAdjustingServerTime || isCalculatingClockSkew}
          flex={1}
        />
        <Button
          disabled={
            isNil(clockSkew) ||
            isCalculatingClockSkew ||
            !isClockSkewSignificant
          }
          onClick={onAdjustServerTime}
        >
          {t('localizedShell.adjustServerTime')}
        </Button>
        <Button
          disabled={isCalculatingClockSkew}
          onClick={onCalculateAndStoreClockSkew}
        >
          {t('localizedShell.checkClockSkew')}
        </Button>
        <Button onClick={onClose}>{t('general.action.close')}</Button>
      </DialogActions>
    </DraggableDialog>
  );
};

TimeSyncDialog.propTypes = {
  clockSkew: PropTypes.number,
  isAdjustingServerTime: PropTypes.bool,
  isCalculatingClockSkew: PropTypes.bool,
  isClockSkewSignificant: PropTypes.bool,
  onAdjustServerTime: PropTypes.func,
  onCalculateAndStoreClockSkew: PropTypes.func,
  onClose: PropTypes.func,
  open: PropTypes.bool,
};

export default connect(
  // mapStateToProps
  (state) => ({
    clockSkew: getClockSkewInMilliseconds(state),
    isAdjustingServerTime: isAdjustingServerTime(state),
    isCalculatingClockSkew: isCalculatingClockSkew(state),
    isClockSkewSignificant: isClockSkewSignificant(state),
    open: isTimeSyncWarningDialogVisible(state),
  }),

  // mapDispatchToProps
  {
    onAdjustServerTime: () => adjustServerTimeToMatchLocalTime(messageHub),
    onCalculateAndStoreClockSkew: () =>
      calculateAndStoreClockSkewWithMinDelay(messageHub, {
        method: 'accurate',
      }),
    onClose: closeTimeSyncWarningDialog,
  }
)(TimeSyncDialog);
