import Clear from '@mui/icons-material/Clear';
import PositionHold from '@mui/icons-material/Flag';
import FlightLand from '@mui/icons-material/FlightLand';
import Home from '@mui/icons-material/Home';
import PlayArrow from '@mui/icons-material/PlayArrow';
import PowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { bindActionCreators } from '@reduxjs/toolkit';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { createSecondaryAreaStyle, makeStyles } from '@skybrush/app-theme-mui';

import ColoredButton from '~/components/ColoredButton';
import Colors from '~/components/colors';
import {
  areFlightCommandsBroadcast,
  getPreferredCommunicationChannelIndex,
  getUAVIdsParticipatingInMission,
} from '~/features/mission/selectors';
import { setCommandsAreBroadcast } from '~/features/mission/slice';
import { areExperimentalFeaturesEnabled } from '~/features/settings/selectors';
import { getSelectedUAVIds } from '~/features/uavs/selectors';
import type { AppDispatch, RootState } from '~/store/reducers';
import { createUAVOperationThunks } from '~/utils/messaging';

import ShowControlScheduleStatusLight from './ShowControlScheduleStatusLight';
import StartMethodExplanation from './StartMethodExplanation';

const useStyles = makeStyles((theme) => ({
  root: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  },

  scrollable: {
    overflow: 'auto',
  },

  button: {
    flex: 1,
    margin: theme.spacing(0.5),
    lineHeight: '1 !important',
  },

  divider: {
    borderTopWidth: '1px',
  },

  primaryBox: {
    display: 'flex',
    flexDirection: 'row',
    flex: 1,
    padding: theme.spacing(1),
  },

  secondaryBox: {
    ...createSecondaryAreaStyle(theme),
    padding: theme.spacing(2, 2),
    margin: theme.spacing(0),
    border: undefined,
    boxShadow: '0 0 6px -2px inset rgba(0, 0, 0, 0.54)',
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
  },
}));

type Props = {
  broadcast: boolean;
  experimentalFeaturesEnabled: boolean;
  onChangeBroadcastMode: (
    event: ChangeEvent<HTMLInputElement>,
    checked: boolean
  ) => void;
  selectedUAVIds: string[];
  uavActions: ReturnType<typeof createUAVOperationThunks>;
};

const LargeControlButtonGroup = ({
  broadcast,
  experimentalFeaturesEnabled,
  onChangeBroadcastMode,
  selectedUAVIds,
  uavActions,
}: Props) => {
  const { t } = useTranslation();
  const classes = useStyles();
  const noTarget = !broadcast && selectedUAVIds.length === 0;
  const scope = broadcast
    ? t('UAVOpButtonGrp.scopeBroadcast')
    : noTarget
      ? t('UAVOpButtonGrp.scopeNone')
      : t('UAVOpButtonGrp.scopeSelection', { ids: selectedUAVIds.join(', ') });
  const scopedLabel = (command: string) =>
    t('UAVOpButtonGrp.commandWithScope', { command, scope });

  return (
    <>
      <StartMethodExplanation />
      <Divider className={classes.divider} />
      <Stack direction='column' sx={{ flex: 1 }}>
        {experimentalFeaturesEnabled && (
          <>
            <Box className={classes.secondaryBox}>
              <ShowControlScheduleStatusLight />
            </Box>
            <Divider className={classes.divider} />
          </>
        )}

        <Stack direction='row' sx={{ alignItems: 'center' }}>
          <Box flex='1' textAlign='right'>
            <Typography
              variant='body2'
              color={!broadcast ? 'textPrimary' : 'textSecondary'}
            >
              {t('largeControlButtonGroup.selectionOnly')}
            </Typography>
          </Box>
          <Switch
            checked={broadcast}
            onChange={onChangeBroadcastMode}
            slotProps={{
              input: { 'aria-label': t('largeControlButtonGroup.broadcast') },
            }}
          />
          <Box flex='1'>
            <Typography
              variant='body2'
              color={broadcast ? 'textPrimary' : 'textSecondary'}
            >
              {t('largeControlButtonGroup.broadcast')}
            </Typography>
          </Box>
        </Stack>

        <Typography
          noWrap
          align='center'
          variant='body2'
          title={scope}
          sx={{ px: 1 }}
        >
          {scope}
        </Typography>

        <Box display='flex' flexDirection='row' flex={1} px={1}>
          <ColoredButton
            className={classes.button}
            color={Colors.success}
            disabled={noTarget}
            icon={<PlayArrow fontSize='inherit' />}
            onClick={uavActions.turnMotorsOn}
          >
            {broadcast
              ? t('largeControlButtonGroup.armAll')
              : t('largeControlButtonGroup.arm')}
          </ColoredButton>
          <ColoredButton
            className={classes.button}
            color={Colors.info}
            disabled={noTarget}
            icon={<Clear fontSize='inherit' />}
            onClick={uavActions.turnMotorsOff}
          >
            {broadcast
              ? t('largeControlButtonGroup.disarmAll')
              : t('largeControlButtonGroup.disarm')}
          </ColoredButton>
        </Box>
        <Box display='flex' flexDirection='row' flex={1} px={1}>
          <ColoredButton
            aria-label={scopedLabel(t('largeControlButtonGroup.hold'))}
            className={classes.button}
            color={Colors.positionHold}
            disabled={noTarget}
            icon={<PositionHold fontSize='inherit' />}
            onClick={uavActions.holdPosition}
          >
            {broadcast
              ? t('largeControlButtonGroup.holdAll')
              : t('largeControlButtonGroup.hold')}
          </ColoredButton>
          <ColoredButton
            aria-label={scopedLabel(t('largeControlButtonGroup.RTH'))}
            className={classes.button}
            color={Colors.warning}
            disabled={noTarget}
            icon={<Home fontSize='inherit' />}
            onClick={uavActions.returnToHome}
          >
            {broadcast
              ? t('largeControlButtonGroup.RTHAll')
              : t('largeControlButtonGroup.RTH')}
          </ColoredButton>
        </Box>
        <Box display='flex' flexDirection='row' flex={1} px={1} mb={1}>
          <ColoredButton
            aria-label={scopedLabel(t('largeControlButtonGroup.land'))}
            className={classes.button}
            color={Colors.seriousWarning}
            disabled={noTarget}
            icon={<FlightLand fontSize='inherit' />}
            onClick={uavActions.land}
          >
            {broadcast
              ? t('largeControlButtonGroup.landAll')
              : t('largeControlButtonGroup.land')}
          </ColoredButton>
          <ColoredButton
            className={classes.button}
            color={Colors.error}
            disabled={noTarget}
            icon={<PowerSettingsNew fontSize='inherit' />}
            onClick={uavActions.shutdown}
          >
            {broadcast
              ? t('largeControlButtonGroup.shutdownAll')
              : t('largeControlButtonGroup.shutdown')}
          </ColoredButton>
        </Box>
      </Stack>
    </>
  );
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    broadcast: areFlightCommandsBroadcast(state),
    experimentalFeaturesEnabled: areExperimentalFeaturesEnabled(state),
    selectedUAVIds: getSelectedUAVIds(state),
  }),
  // mapDispatchToProps
  (dispatch: AppDispatch) => ({
    onChangeBroadcastMode: (
      _event: ChangeEvent<HTMLInputElement>,
      checked: boolean
    ) => {
      dispatch(setCommandsAreBroadcast(checked));
    },

    uavActions: bindActionCreators(
      createUAVOperationThunks({
        /* In this panel, the targeted UAV IDs depend on whether the panel is
         * in broadcast mode. In broadcast mode, we send a message targeted at
         * all UAVs that are in the mission, allowing the server to broadcast
         * if that's easier. In selection mode, we target the current UAV
         * selection. */
        getTargetedUAVIds(state: RootState) {
          const broadcast = areFlightCommandsBroadcast(state);
          return broadcast
            ? getUAVIdsParticipatingInMission(state)
            : getSelectedUAVIds(state);
        },

        /* Transport options depend on whether we are preferring the secondary
         * comms channel and whether the panel is in broadcast mode */
        getTransportOptions(state: RootState) {
          return {
            channel: getPreferredCommunicationChannelIndex(state),
            broadcast: areFlightCommandsBroadcast(state),
          };
        },
      }),
      dispatch
    ),
  })
)(LargeControlButtonGroup);
