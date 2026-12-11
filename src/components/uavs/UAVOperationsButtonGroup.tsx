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
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { bindActionCreators } from '@reduxjs/toolkit';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';
import { useInterval } from 'react-use';

import type { TransportOptions } from '@skybrush/flockwave-spec';

import Colors from '~/components/colors';
import ToolbarDivider from '~/components/ToolbarDivider';
import { TooltipWithContainerFromContext as Tooltip } from '~/containerContext';
import { getPreferredCommunicationChannelIndex } from '~/features/mission/selectors';
import { UAV_SIGNAL_DURATION } from '~/features/settings/constants';
import {
  createAggregatedTaskStateSelector,
  createTaskOperationThunks,
  TASK_SPECS,
} from '~/features/tasks';
import type { AggregatedTaskState } from '~/features/tasks';
import {
  requestRemovalOfUAVsByIds,
  requestRemovalOfUAVsMarkedAsGone,
} from '~/features/uavs/actions';
import { openUAVDetailsDialog } from '~/features/uavs/details';
import { getUAVIdList } from '~/features/uavs/selectors';
import type { AppDispatch, RootState } from '~/store/reducers';
import { createUAVOperationThunks } from '~/utils/messaging';

type OwnProps = {
  broadcast: boolean;
  hideDetails?: boolean;
  hideSeparators?: boolean;
  selectedUAVIds: string[];
  size?: 'small' | 'medium';
};

type Props = OwnProps & {
  compassCalibrationStatus: AggregatedTaskState;
  dispatch: AppDispatch;
  getTargetedUAVIds: (state: RootState) => string[];
  openUAVDetailsDialog: (id: string) => void;
  requestRemovalOfUAVsByIds: (ids: string[]) => void;
  requestRemovalOfUAVsMarkedAsGone: () => void;
};

/**
 * Main toolbar for controlling the UAVs.
 */
const UAVOperationsButtonGroup = ({
  broadcast,
  compassCalibrationStatus,
  dispatch,
  getTargetedUAVIds,
  hideDetails,
  hideSeparators,
  openUAVDetailsDialog,
  requestRemovalOfUAVsByIds,
  requestRemovalOfUAVsMarkedAsGone,
  selectedUAVIds,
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

  const {
    flashLight,
    holdPosition,
    land,
    reset,
    returnToHome,
    shutdown,
    takeOff,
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
  return (
    <>
      <Tooltip content={scope}>
        <Typography
          noWrap
          color='textSecondary'
          variant='caption'
          sx={
            hideSeparators
              ? { width: '100%', textAlign: 'center' }
              : {
                  position: 'sticky',
                  left: 0,
                  zIndex: 1,
                  maxWidth: '30%',
                  bgcolor: 'background.paper',
                  px: 0.75,
                }
          }
        >
          {scope}
        </Typography>
      </Tooltip>

      <Tooltip content={t('general.commands.takeoff')}>
        <IconButton
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={takeOff}
        >
          <FlightTakeoff fontSize={fontSize} />
        </IconButton>
      </Tooltip>

      <Tooltip content={holdLabel}>
        <IconButton
          aria-label={holdLabel}
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={holdPosition}
        >
          <PositionHold fontSize={fontSize} />
        </IconButton>
      </Tooltip>

      <Tooltip content={returnLabel}>
        <IconButton
          aria-label={returnLabel}
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={returnToHome}
        >
          <Home fontSize={fontSize} />
        </IconButton>
      </Tooltip>

      <Tooltip content={landLabel}>
        <IconButton
          aria-label={landLabel}
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={land}
        >
          <FlightLand fontSize={fontSize} />
        </IconButton>
      </Tooltip>

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      {!hideDetails && (
        <Tooltip content={t('UAVOpButtonGrp.details')}>
          <IconButton
            disabled={!isSelectionSingle}
            size={iconSize}
            onClick={() => openUAVDetailsDialog(selectedUAVIds[0])}
          >
            <Assignment fontSize={fontSize} />
          </IconButton>
        </Tooltip>
      )}

      <Tooltip content={t('UAVOpButtonGrp.flashLights')}>
        <IconButton
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={flashLightsButtonOnClick}
        >
          <WbSunny
            fontSize={fontSize}
            color={keepFlashing ? 'primary' : undefined}
          />
        </IconButton>
      </Tooltip>

      <Tooltip content={t('general.commands.calibrateCompass')}>
        <IconButton
          size={iconSize}
          disabled={!hasSelection}
          onClick={() => calibrateCompass()}
          loading={compassCalibrationStatus.loading}
          color={
            compassCalibrationStatus.numItems === 0
              ? undefined // No UAVs targeted
              : compassCalibrationStatus.numError > 0
                ? 'error' // At least one task failed
                : compassCalibrationStatus.numSuccess ===
                    compassCalibrationStatus.numItems
                  ? 'success' // All tasks succeeded
                  : compassCalibrationStatus.numSuccess === 0
                    ? undefined // No tasks were run
                    : 'info' // Partial result
          }
        >
          <Explore fontSize={fontSize} />
        </IconButton>
      </Tooltip>

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      <Tooltip content={t('UAVOpButtonGrp.armMotors')}>
        <IconButton
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={turnMotorsOn}
        >
          <PlayArrow
            fontSize={fontSize}
            htmlColor={isSelectionEmpty ? undefined : Colors.warning}
          />
        </IconButton>
      </Tooltip>

      <Tooltip content={t('UAVOpButtonGrp.disarmMotors')}>
        <IconButton
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={turnMotorsOff}
        >
          <Clear
            fontSize={fontSize}
            htmlColor={isSelectionEmpty ? undefined : Colors.warning}
          />
        </IconButton>
      </Tooltip>

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}

      <Tooltip content={t('general.commands.reboot')}>
        <IconButton disabled={isSelectionEmpty} size={iconSize} onClick={reset}>
          <Refresh
            htmlColor={isSelectionEmpty ? undefined : Colors.error}
            fontSize={fontSize}
          />
        </IconButton>
      </Tooltip>

      <Tooltip content={t('general.commands.powerOff')}>
        <IconButton
          disabled={isSelectionEmpty}
          size={iconSize}
          onClick={shutdown}
        >
          <PowerSettingsNew
            htmlColor={isSelectionEmpty ? undefined : Colors.error}
            fontSize={fontSize}
          />
        </IconButton>
      </Tooltip>

      {!hideSeparators && <ToolbarDivider orientation='vertical' />}
      <Tooltip content={removalLabel}>
        <IconButton
          aria-label={removalLabel}
          size={iconSize}
          onClick={() =>
            hasSelection
              ? requestRemovalOfUAVsByIds(selectedUAVIds)
              : requestRemovalOfUAVsMarkedAsGone()
          }
        >
          <Delete fontSize={fontSize} />
        </IconButton>
      </Tooltip>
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

    return (state: RootState, ownProps: OwnProps) => {
      current = ownProps;
      return {
        getTargetedUAVIds,
        compassCalibrationStatus: getCompassCalibrationStatus(
          state,
          ownProps.selectedUAVIds
        ),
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
