/**
 * @file Context menu using a Popover element that displays connands to send to the
 * currently selected UAVs.
 */

import { connect } from 'react-redux';

import { MapContextMenu } from '~/components/map';
import { isMapLocked } from '~/features/map/tools';
import { addNewWaypointMissionItem } from '~/features/mission/actions';
import { areGeofenceChangesBlocked } from '~/features/safety/selectors';
import { updateOutdoorShowSettings } from '~/features/show/actions';
import { openFlyToTargetDialogWithCoordinate } from '~/features/uav-control/actions';
import {
  getSingleUAVCommandAvailability,
  requestSingleUAVTakeoff,
} from '~/features/uav-control/single-uav-commands';
import { openUAVDetailsDialog } from '~/features/uavs/details';
import { getSelectedUAVIds } from '~/features/uavs/selectors';
import store from '~/store';
import type { RootState } from '~/store/reducers';
import { hasFeature } from '~/utils/configuration';
import type { LonLat } from '~/utils/geography';

const hasMissionEditor = hasFeature('missionEditor');
const hasShowControl = hasFeature('showControl');

type MapContextMenuContext = Record<string, unknown>;

const getContextAtOpening = (context: MapContextMenuContext) => ({
  ...context,
  // Right-click can add a UAV to the selection just before opening the menu.
  selectedUAVIds: getSelectedUAVIds(store.getState()),
});

const MapContextMenuContainer = connect(
  // mapStateToProps
  (state: RootState) => {
    const takeoff = getSingleUAVCommandAvailability(state, 'selection');
    return {
      contextProvider: getContextAtOpening,
      geofenceChangesBlocked: areGeofenceChangesBlocked(state),
      mapLocked: isMapLocked(state),
      takeoffTarget: takeoff.eligible ? takeoff.uavId : undefined,
      takeoffUnavailableReason: takeoff.eligible ? undefined : takeoff.reason,
    };
  },
  // mapDispatchToProps
  {
    addPointToMission: hasMissionEditor ? addNewWaypointMissionItem : null,
    openUAVDetailsDialog,
    requestTakeoff: (uavId: string) =>
      requestSingleUAVTakeoff('selection', uavId),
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
