/**
 * @file Context menu using a Popover element that displays connands to send to the
 * currently selected UAVs.
 */

import Add from '@mui/icons-material/Add';
import Assignment from '@mui/icons-material/Assignment';
import PositionHold from '@mui/icons-material/Flag';
import Flight from '@mui/icons-material/Flight';
import FlightLand from '@mui/icons-material/FlightLand';
import FlightTakeoff from '@mui/icons-material/FlightTakeoff';
import Grain from '@mui/icons-material/Grain';
import Home from '@mui/icons-material/Home';
import ActionPowerSettingsNew from '@mui/icons-material/PowerSettingsNew';
import Refresh from '@mui/icons-material/Refresh';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import PropTypes from 'prop-types';
import { Translation } from 'react-i18next';

import ContextMenu from '~/components/ContextMenu';
import * as messaging from '~/utils/messaging';

const getTakeoffUnavailableMessage = (t, reason) => {
  switch (reason) {
    case 'offline':
      return t('singleUAVControl.targetOffline');
    case 'connection':
      return t('singleUAVControl.connectionRequired');
    default:
      return t('singleUAVControl.selectionRequired');
  }
};

/**
 * Context menu that shows the menu items that should appear when the
 * user right-clicks on the map.
 */
class MapContextMenu extends React.Component {
  static propTypes = {
    addPointToMission: PropTypes.func,
    contextProvider: PropTypes.func,
    geofenceChangesBlocked: PropTypes.bool,
    mapLocked: PropTypes.bool,
    openUAVDetailsDialog: PropTypes.func,
    requestTakeoff: PropTypes.func,
    setShowCoordinateSystemOrigin: PropTypes.func,
    showFlyToTargetDialog: PropTypes.func,
    takeoffTarget: PropTypes.string,
    takeoffUnavailableReason: PropTypes.string,
  };

  constructor() {
    super();
    this._contextMenu = React.createRef();
  }

  /**
   * Public method to open the context menu.
   *
   * @param {Object} position Coordinates where the absolutely positioned popup
   * should appear.
   * @property {number} x The value to forward as `left` into the style object.
   * @property {number} y The value to forward as `top` into the style object.
   * @param {Object} context  Context object to pass to the click handlers of
   *        the menu items in the context menu as their second argument
   */
  open = (position, context) => {
    if (this._contextMenu.current) {
      this._contextMenu.current.open(position, context);
    }
  };

  render() {
    const {
      geofenceChangesBlocked,
      mapLocked,
      takeoffTarget,
      takeoffUnavailableReason,
    } = this.props;

    return (
      <Translation>
        {(t) => (
          <ContextMenu
            ref={this._contextMenu}
            contextProvider={this.props.contextProvider}
          >
            {({ selectedUAVIds }) => {
              const result = [];
              const hasSelectedUAVs = selectedUAVIds?.length > 0;
              const hasSingleSelectedUAV = selectedUAVIds?.length === 1;
              const canTakeoff =
                hasSingleSelectedUAV &&
                takeoffTarget !== undefined &&
                selectedUAVIds[0] === takeoffTarget;

              if (hasSelectedUAVs) {
                result.push(
                  <MenuItem
                    key='fly'
                    dense
                    onClick={this._moveSelectedUAVsAtCurrentAltitude}
                  >
                    <ListItemIcon>
                      <Flight />
                    </ListItemIcon>
                    {t('mapContextMenu.flyHere')}
                  </MenuItem>,
                  <MenuItem
                    key='flyAtAltitude'
                    dense
                    onClick={this._moveSelectedUAVsAtGivenAltitude}
                  >
                    <ListItemIcon>
                      <Flight />
                    </ListItemIcon>
                    {t('mapContextMenu.flyHereAtAltitude')}
                  </MenuItem>,
                  <Divider key='div1' />,
                  <MenuItem
                    key='takeoff'
                    dense
                    disabled={!canTakeoff}
                    onClick={this._requestTakeoff}
                  >
                    <ListItemIcon>
                      <FlightTakeoff />
                    </ListItemIcon>
                    <ListItemText
                      primary={t('singleUAVControl.takeoff')}
                      secondary={
                        canTakeoff
                          ? undefined
                          : getTakeoffUnavailableMessage(
                              t,
                              hasSingleSelectedUAV
                                ? takeoffUnavailableReason
                                : 'selection'
                            )
                      }
                    />
                  </MenuItem>,
                  <MenuItem
                    key='poshold'
                    dense
                    onClick={this._positionHoldSelectedUAVs}
                  >
                    <ListItemIcon>
                      <PositionHold />
                    </ListItemIcon>
                    {t('general.commands.positionHold')}
                  </MenuItem>,
                  <MenuItem key='home' dense onClick={this._returnSelectedUAVs}>
                    <ListItemIcon>
                      <Home />
                    </ListItemIcon>
                    {t('general.commands.returnToHome')}
                  </MenuItem>,
                  <MenuItem key='land' dense onClick={this._landSelectedUAVs}>
                    <ListItemIcon>
                      <FlightLand />
                    </ListItemIcon>
                    {t('general.commands.land')}
                  </MenuItem>,
                  <Divider key='div2' />,
                  <MenuItem
                    key='message'
                    dense
                    disabled={!hasSingleSelectedUAV}
                    onClick={this._openDetailsDialogForSelectedUAVs}
                  >
                    <ListItemIcon>
                      <Assignment />
                    </ListItemIcon>
                    {t('mapContextMenu.details')}
                  </MenuItem>,
                  <Divider key='div3' />,
                  <MenuItem key='reset' dense onClick={this._resetUAVs}>
                    <ListItemIcon>
                      <Refresh color='secondary' />
                    </ListItemIcon>
                    {t('general.commands.reboot')}
                  </MenuItem>,
                  <MenuItem
                    key='shutdown'
                    dense
                    onClick={this._shutdownSelectedUAVs}
                  >
                    <ListItemIcon>
                      <ActionPowerSettingsNew color='secondary' />
                    </ListItemIcon>
                    {t('general.commands.powerOff')}
                  </MenuItem>,
                  <Divider key='div4' />
                );
              }

              if (this.props.addPointToMission) {
                result.push(
                  <MenuItem
                    key='addPointToMission'
                    dense
                    disabled={mapLocked}
                    onClick={this._addPointToMission}
                  >
                    <ListItemIcon>
                      <Add />
                    </ListItemIcon>
                    {t('localizedShell.addPointToMission')}
                  </MenuItem>
                );
              }

              if (this.props.setShowCoordinateSystemOrigin) {
                result.push(
                  <MenuItem
                    key='setShowCoordinateSystemOrigin'
                    dense
                    disabled={mapLocked || geofenceChangesBlocked}
                    onClick={this._setShowCoordinateSystemOrigin}
                  >
                    <ListItemIcon>
                      <Grain />
                    </ListItemIcon>
                    {t('mapContextMenu.setShowOriginHere')}
                  </MenuItem>
                );
              }

              return result;
            }}
          </ContextMenu>
        )}
      </Translation>
    );
  }

  _addPointToMission = (_event, context) => {
    const { coords } = context;
    const { addPointToMission } = this.props;
    if (addPointToMission) {
      addPointToMission({ lat: coords[1], lon: coords[0] });
    }
  };

  _moveSelectedUAVsAtCurrentAltitude = (_event, context) => {
    const { coords, selectedUAVIds } = context;
    messaging.moveUAVs(selectedUAVIds, {
      target: {
        lat: coords[1],
        lon: coords[0],
      },
    });
  };

  _moveSelectedUAVsAtGivenAltitude = async (_event, context) => {
    const coords = [...context.coords];
    const selectedUAVIds = [...context.selectedUAVIds];
    /* TODO(ntamas): use AHL of selected UAVs */
    this.props.showFlyToTargetDialog({ coords, uavIds: selectedUAVIds });
  };

  _requestTakeoff = (_event, context) => {
    const { selectedUAVIds } = context;
    if (selectedUAVIds.length === 1) {
      this.props.requestTakeoff(selectedUAVIds[0]);
    }
  };

  _landSelectedUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    messaging.landUAVs(selectedUAVIds);
  };

  _positionHoldSelectedUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    messaging.positionHoldUAVs(selectedUAVIds);
  };

  _openDetailsDialogForSelectedUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    const { openUAVDetailsDialog } = this.props;

    if (openUAVDetailsDialog && selectedUAVIds.length > 0) {
      openUAVDetailsDialog(selectedUAVIds[0]);
    }
  };

  _resetUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    messaging.resetUAVs(selectedUAVIds);
  };

  _returnSelectedUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    messaging.returnToHomeUAVs(selectedUAVIds);
  };

  _setShowCoordinateSystemOrigin = (_event, context) => {
    const { coords } = context;
    if (coords) {
      this.props.setShowCoordinateSystemOrigin(coords);
    }
  };

  _shutdownSelectedUAVs = (_event, context) => {
    const { selectedUAVIds } = context;
    messaging.shutdownUAVs(selectedUAVIds);
  };
}

export default MapContextMenu;
