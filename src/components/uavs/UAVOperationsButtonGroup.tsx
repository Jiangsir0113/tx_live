import Assignment from '@mui/icons-material/Assignment';
import Clear from '@mui/icons-material/Clear';
import Delete from '@mui/icons-material/Delete';
import Explore from '@mui/icons-material/Explore';
import PositionHold from '@mui/icons-material/Flag';
import FlightLand from '@mui/icons-material/FlightLand';
import FlightTakeoff from '@mui/icons-material/FlightTakeoff';
import Home from '@mui/icons-material/Home';
import PlayArrow from '@mui/icons-material/PlayArrow';
import PowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import Refresh from '@mui/icons-material/Refresh';
import WbSunny from '@mui/icons-material/WbSunny';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { bindActionCreators } from '@reduxjs/toolkit';
import type React from 'react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';
import { useInterval } from 'react-use';

import type { TransportOptions } from '@skybrush/flockwave-spec';

import Colors from '~/components/colors';
import ToolbarDivider from '~/components/ToolbarDivider';
import { TooltipWithContainerFromContext as Tooltip } from '~/containerContext';
import { getPreferredCommunicationChannelIndex } from '~/features/mission/selectors';
import { getCurrentServerConnection } from '~/features/servers/selectors';
import { UAV_SIGNAL_DURATION } from '~/features/settings/constants';
import {
  createAggregatedTaskStateSelector,
  createTaskOperationThunks,
  TASK_SPECS,
} from '~/features/tasks';
import type { AggregatedTaskState } from '~/features/tasks';
import { getSingleUAVControlUnavailableLabel } from '~/features/uav-control/labels';
import {
  createSingleUAVCommandAvailabilitySelector,
  type getSingleUAVCommandAvailability,
  requestSingleUAVTakeoff,
} from '~/features/uav-control/single-uav-commands';
import SingleUAVFlightModeMenu from '~/features/uav-control/SingleUAVFlightModeMenu';
import type { SingleUAVCommandSource } from '~/features/uav-control/types';
import {
  requestRemovalOfUAVsByIds,
  requestRemovalOfUAVsMarkedAsGone,
} from '~/features/uavs/actions';
import { openUAVDetailsDialog } from '~/features/uavs/details';
import { getUAVById, getUAVIdList } from '~/features/uavs/selectors';
import type { AppDispatch, RootState } from '~/store/reducers';
import { createUAVOperationThunks } from '~/utils/messaging';

type OwnProps = {
  broadcast: boolean;
  commandSource?: SingleUAVCommandSource;
  hideDetails?: boolean;
  hideSeparators?: boolean;
  selectedUAVIds: string[];
  showLabels?: boolean;
  size?: 'small' | 'medium';
};

type ActionButtonProps = {
  ariaLabel?: string;
  color?: 'error' | 'info' | 'inherit' | 'primary' | 'success';
  disabled?: boolean;
  icon: React.ReactNode;
  loading?: boolean;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  shortLabel: string;
  showLabel: boolean;
  size?: 'small' | 'medium';
  tooltip: string;
  wrapInSpan?: boolean;
};

const labeledButtonSx = {
  display: 'flex',
  flexDirection: 'column',
  fontSize: '0.72rem',
  gap: 0.25,
  lineHeight: 1.2,
  minWidth: 0,
  px: 0.5,
  py: 0.5,
  textTransform: 'none',
  width: '100%',
} as const;

const ActionButton = ({
  ariaLabel,
  color,
  disabled,
  icon,
  loading,
  onClick,
  shortLabel,
  showLabel,
  size,
  tooltip,
  wrapInSpan = false,
}: ActionButtonProps) => {
  const button = showLabel ? (
    <Button
      aria-label={ariaLabel ?? tooltip}
      color={color ?? 'inherit'}
      disabled={disabled}
      loading={loading}
      size='small'
      sx={labeledButtonSx}
      onClick={onClick}
    >
      {icon}
      <Box component='span' sx={{ whiteSpace: 'nowrap' }}>
        {shortLabel}
      </Box>
    </Button>
  ) : (
    <IconButton
      aria-label={ariaLabel ?? tooltip}
      color={color === 'inherit' ? undefined : color}
      disabled={disabled}
      loading={loading}
      size={size}
      onClick={onClick}
    >
      {icon}
    </IconButton>
  );

  if (wrapInSpan || disabled) {
    return (
      <Tooltip content={tooltip}>
        <span
          style={showLabel ? { display: 'flex', width: '100%' } : undefined}
          tabIndex={disabled ? 0 : undefined}
        >
          {button}
        </span>
      </Tooltip>
    );
  }

  return <Tooltip content={tooltip}>{button}</Tooltip>;
};

type Props = OwnProps & {
  compassCalibrationStatus: AggregatedTaskState;
  connectionId?: string;
  currentMode?: string;
  dispatch: AppDispatch;
  getTargetedUAVIds: (state: RootState) => string[];
  openUAVDetailsDialog: (id: string) => void;
  requestRemovalOfUAVsByIds: (ids: string[]) => void;
  requestRemovalOfUAVsMarkedAsGone: () => void;
  singleCommandAvailability: ReturnType<typeof getSingleUAVCommandAvailability>;
};

/**
 * Main toolbar for controlling the UAVs.
 */
const UAVOperationsButtonGroup = ({
  broadcast,
  commandSource = 'selection',
  compassCalibrationStatus,
  connectionId,
  currentMode,
  dispatch,
  getTargetedUAVIds,
  hideDetails,
  hideSeparators,
  openUAVDetailsDialog,
  requestRemovalOfUAVsByIds,
  requestRemovalOfUAVsMarkedAsGone,
  selectedUAVIds,
  showLabels = false,
  singleCommandAvailability,
  size,
}: Props) => {
  const { t } = useTranslation();
  const hasSelection = selectedUAVIds.length > 0;
  const isSelectionEmpty = !hasSelection && !broadcast;
  const isSelectionSingle = selectedUAVIds.length === 1 && !broadcast;
  const scope = broadcast
    ? t('UAVOpButtonGrp.scopeBroadcast')
    : hasSelection
      ? t('UAVOpButtonGrp.scopeSelection', { ids: selectedUAVIds.join(', ') })
      : t('UAVOpButtonGrp.scopeNone');
  const holdLabel = t('UAVOpButtonGrp.commandWithScope', {
    command: t('general.commands.positionHold'),
    scope,
  });
  const returnLabel = t('UAVOpButtonGrp.commandWithScope', {
    command: t('general.commands.returnToHome'),
    scope,
  });
  const landLabel = t('UAVOpButtonGrp.commandWithScope', {
    command: t('general.commands.land'),
    scope,
  });
  const removalLabel = hasSelection
    ? t('UAVOpButtonGrp.removeSelectedItems')
    : t('UAVOpButtonGrp.removeItemsMarkedGone');
  const takeoffLabel = t('singleUAVControl.takeoff');
  const takeoffUnavailable = getSingleUAVControlUnavailableLabel(
    t,
    singleCommandAvailability
  );
  const singleCommandId = singleCommandAvailability.eligible
    ? singleCommandAvailability.uavId
    : undefined;

  const {
    flashLight,
    holdPosition,
    land,
    reset,
    returnToHome,
    shutdown,
    turnMotorsOff,
    turnMotorsOn,
  } = bindActionCreators(
    createUAVOperationThunks({
      getTargetedUAVIds,
      getTransportOptions(state: RootState) {
        const result: TransportOptions = {
          channel: getPreferredCommunicationChannelIndex(state),
        };

        if (broadcast) {
          result.broadcast = true;
          result.ignoreIds = true;
        }

        return result;
      },
    }),
    dispatch
  );
  const { calibrateCompass } = bindActionCreators(
    createTaskOperationThunks({ getTargetedUAVIds: () => selectedUAVIds }),
    dispatch
  );

  const [keepFlashing, setKeepFlashing] = useState(false);
  const flashLightsButtonOnClick = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (keepFlashing) {
        setKeepFlashing(false);
      } else if (event.shiftKey) {
        setKeepFlashing(true);
        flashLight();
      } else {
        flashLight();
      }
    },
    [flashLight, keepFlashing, setKeepFlashing]
  );

  useInterval(flashLight, keepFlashing ? UAV_SIGNAL_DURATION * 1000 : null);

  const fontSize = size === 'small' ? 'small' : 'medium';
  const iconSize = size;
  const compassCalibrationColor =
    compassCalibrationStatus.numItems === 0
      ? undefined // No UAVs targeted
      : compassCalibrationStatus.numError > 0
        ? 'error' // At least one task failed
        : compassCalibrationStatus.numSuccess ===
            compassCalibrationStatus.numItems
          ? 'success' // All tasks succeeded
          : compassCalibrationStatus.numSuccess === 0
            ? undefined // No tasks were run
            : 'info'; // Partial result

  return (
    <>
      <Tooltip content={scope}>
        <Typography
          noWrap
          color='textSecondary'
          variant='caption'
          sx={
            hideSeparators
              ? {
                  gridColumn: showLabels ? '1 / -1' : undefined,
                  textAlign: 'center',
                  width: '100%',
                }
              : {
                  alignItems: 'center',
                  alignSelf: 'stretch',
                  bgcolor: (theme) =>
                    theme.palette.mode === 'dark'
                      ? '#424242'
                      : 'background.paper',
                  display: 'flex',
                  left: 0,
                  maxWidth: '30%',
                  ml: -0.5,
                  pl: 1,
                  position: 'sticky',
                  pr: 0.75,
                  zIndex: 1,
                }
          }
        >
          {scope}
        </Typography>
      </Tooltip>

      <ActionButton
        ariaLabel={takeoffLabel}
        disabled={!singleCommandAvailability.eligible}
        icon={<FlightTakeoff fontSize={fontSize} />}
        shortLabel={t('UAVOpButtonGrp.shortLabels.takeoff')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={takeoffUnavailable ?? takeoffLabel}
        wrapInSpan={Boolean(takeoffUnavailable)}
        onClick={() => {
          if (singleCommandId !== undefined) {
            dispatch(requestSingleUAVTakeoff(commandSource, singleCommandId));
          }
        }}
      />

      <ActionButton
        ariaLabel={holdLabel}
        disabled={isSelectionEmpty}
        icon={<PositionHold fontSize={fontSize} />}
        shortLabel={t('UAVOpButtonGrp.shortLabels.hold')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={holdLabel}
        onClick={holdPosition}
      />

      <ActionButton
        ariaLabel={returnLabel}
        disabled={isSelectionEmpty}
        icon={<Home fontSize={fontSize} />}
        shortLabel={t('UAVOpButtonGrp.shortLabels.returnToHome')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={returnLabel}
        onClick={returnToHome}
      />

      <ActionButton
        ariaLabel={landLabel}
        disabled={isSelectionEmpty}
        icon={<FlightLand fontSize={fontSize} />}
        shortLabel={t('UAVOpButtonGrp.shortLabels.land')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={landLabel}
        onClick={land}
      />

      <SingleUAVFlightModeMenu
        key={JSON.stringify([connectionId, singleCommandId])}
        availability={singleCommandAvailability}
        currentMode={currentMode}
        showLabel={showLabels}
        size={size}
        source={commandSource}
      />

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      {!hideDetails && (
        <ActionButton
          disabled={!isSelectionSingle}
          icon={<Assignment fontSize={fontSize} />}
          shortLabel={t('UAVOpButtonGrp.shortLabels.details')}
          showLabel={showLabels}
          size={iconSize}
          tooltip={t('UAVOpButtonGrp.details')}
          onClick={() => openUAVDetailsDialog(selectedUAVIds[0])}
        />
      )}

      <ActionButton
        disabled={isSelectionEmpty}
        icon={
          <WbSunny
            fontSize={fontSize}
            color={keepFlashing ? 'primary' : undefined}
          />
        }
        shortLabel={t('UAVOpButtonGrp.shortLabels.flashLights')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('UAVOpButtonGrp.flashLights')}
        onClick={flashLightsButtonOnClick}
      />

      <ActionButton
        color={compassCalibrationColor}
        disabled={!hasSelection}
        icon={<Explore fontSize={fontSize} />}
        loading={compassCalibrationStatus.loading}
        shortLabel={t('UAVOpButtonGrp.shortLabels.calibrateCompass')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('general.commands.calibrateCompass')}
        onClick={() => calibrateCompass()}
      />

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      <ActionButton
        disabled={isSelectionEmpty}
        icon={
          <PlayArrow
            fontSize={fontSize}
            htmlColor={isSelectionEmpty ? undefined : Colors.warning}
          />
        }
        shortLabel={t('UAVOpButtonGrp.shortLabels.armMotors')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('UAVOpButtonGrp.armMotors')}
        onClick={turnMotorsOn}
      />

      <ActionButton
        disabled={isSelectionEmpty}
        icon={
          <Clear
            fontSize={fontSize}
            htmlColor={isSelectionEmpty ? undefined : Colors.warning}
          />
        }
        shortLabel={t('UAVOpButtonGrp.shortLabels.disarmMotors')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('UAVOpButtonGrp.disarmMotors')}
        onClick={turnMotorsOff}
      />

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      <ActionButton
        disabled={isSelectionEmpty}
        icon={
          <Refresh
            htmlColor={isSelectionEmpty ? undefined : Colors.error}
            fontSize={fontSize}
          />
        }
        shortLabel={t('UAVOpButtonGrp.shortLabels.reboot')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('general.commands.reboot')}
        onClick={reset}
      />

      <ActionButton
        disabled={isSelectionEmpty}
        icon={
          <PowerSettingsNew
            htmlColor={isSelectionEmpty ? undefined : Colors.error}
            fontSize={fontSize}
          />
        }
        shortLabel={t('UAVOpButtonGrp.shortLabels.powerOff')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={t('general.commands.powerOff')}
        onClick={shutdown}
      />

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}
      <ActionButton
        ariaLabel={removalLabel}
        icon={<Delete fontSize={fontSize} />}
        shortLabel={t('UAVOpButtonGrp.shortLabels.remove')}
        showLabel={showLabels}
        size={iconSize}
        tooltip={removalLabel}
        onClick={() =>
          hasSelection
            ? requestRemovalOfUAVsByIds(selectedUAVIds)
            : requestRemovalOfUAVsMarkedAsGone()
        }
      />
    </>
  );
};

export default connect(
  // mapStateToProps factory
  () => {
    let current: OwnProps;
    const getTargetedUAVIds = (state: RootState): string[] =>
      current.broadcast ? getUAVIdList(state) : current.selectedUAVIds;

    const getCompassCalibrationStatus = createAggregatedTaskStateSelector(
      TASK_SPECS.compassCalibration
    );
    const getSingleCommandAvailability =
      createSingleUAVCommandAvailabilitySelector();

    return (state: RootState, ownProps: OwnProps) => {
      current = ownProps;
      const singleCommandAvailability = getSingleCommandAvailability(
        state,
        ownProps.commandSource ?? 'selection'
      );
      return {
        getTargetedUAVIds,
        connectionId: getCurrentServerConnection(state)?.id,
        currentMode: singleCommandAvailability.eligible
          ? getUAVById(state, singleCommandAvailability.uavId)?.mode
          : undefined,
        compassCalibrationStatus: getCompassCalibrationStatus(
          state,
          ownProps.selectedUAVIds
        ),
        singleCommandAvailability,
      };
    };
  },
  // mapDispatchToProps
  (dispatch) => ({
    ...bindActionCreators(
      {
        openUAVDetailsDialog,
        requestRemovalOfUAVsMarkedAsGone,
        requestRemovalOfUAVsByIds,
      },
      dispatch
    ),
    dispatch,
  })
)(UAVOperationsButtonGroup);
