/**
 * @file Context menu using a Popover element that displays connands to send to the
 * currently selected UAVs.
 */

import { createSelector } from '@reduxjs/toolkit';
import { connect } from 'react-redux';

import { MapContextMenu } from '~/components/map';
import { isMapLocked } from '~/features/map/tools';
import { addNewWaypointMissionItem } from '~/features/mission/actions';
import { updateOutdoorShowSettings } from '~/features/show/actions';
import { openFlyToTargetDialogWithCoordinate } from '~/features/uav-control/actions';
import { openUAVDetailsDialog } from '~/features/uavs/details';
import { getSelectedUAVIds } from '~/features/uavs/selectors';
import type { RootState } from '~/store/reducers';
import { hasFeature } from '~/utils/configuration';
import type { LonLat } from '~/utils/geography';

const hasMissionEditor = hasFeature('missionEditor');
const hasShowControl = hasFeature('showControl');

type MapContextMenuContext = Record<string, unknown>;

const getContextProvider = createSelector(
  getSelectedUAVIds,
  (selectedUAVIds) => (context: MapContextMenuContext) => ({
    selectedUAVIds,
    ...context,
  })
);

const MapContextMenuContainer = connect(
  // mapStateToProps
  (state: RootState) => ({
    contextProvider: getContextProvider(state),
    mapLocked: isMapLocked(state),
  }),
  // mapDispatchToProps
  {
    addPointToMission: hasMissionEditor ? addNewWaypointMissionItem : null,
    openUAVDetailsDialog,
    setShowCoordinateSystemOrigin: hasShowControl
      ? (coords: LonLat) =>
          updateOutdoorShowSettings({ origin: coords, setupMission: true })
      : null,
    showFlyToTargetDialog: openFlyToTargetDialogWithCoordinate,
  },
  null,
  { forwardRef: true }
)(MapContextMenu);

export default MapContextMenuContainer;
