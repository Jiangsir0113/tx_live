import Sync from '@mui/icons-material/Sync';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';

import { StatusLight } from '@skybrush/mui-components';

import i18n from '~/i18n';
import {
  getSelectedDockIdInDockDetailsDialog,
  getSelectedTabInDockDetailsDialog,
} from './details';

const DockDetailsDialogBody = ({ dockId, selectedTab }) => {
  switch (selectedTab) {
    case 'status':
      return (
        <List>
          <ListItem>
            <ListItemButton>
              <StatusLight status='success' />
              <ListItemText primary={i18n.t('localizedWorkflow.doorClosed')} />
            </ListItemButton>
          </ListItem>

          <ListItem>
            <ListItemButton>
              <StatusLight status='success' />
              <ListItemText primary={i18n.t('localizedWorkflow.tiltAngle07')} />
            </ListItemButton>
          </ListItem>

          <ListSubheader>
            {i18n.t('localizedWorkflow.landingPad1')}
          </ListSubheader>
          <ListItem>
            <ListItemButton>
              <StatusLight status='success' />
              <ListItemText
                primary={i18n.t('localizedWorkflow.landingPadIsAtTheBottom')}
              />
            </ListItemButton>
          </ListItem>
          <ListItem>
            <ListItemButton>
              <StatusLight status='success' />
              <ListItemText
                primary={i18n.t(
                  'localizedWorkflow.tweezersTouchingDroneLegLeftRight'
                )}
              />
            </ListItemButton>
          </ListItem>
          <ListItem>
            <ListItemButton>
              <StatusLight status='info' />
              <ListItemText
                primary={i18n.t('localizedWorkflow.droneIsCharging')}
                secondary='11.6V • Time until full: 17m 12s'
              />
            </ListItemButton>
          </ListItem>
        </List>
      );

    case 'schedule':
      return (
        <List dense>
          <ListSubheader>
            {i18n.t('localizedWorkflow.upcomingMissions')}
          </ListSubheader>
          <ListItem>
            <StatusLight status='next' size='small' />
            <ListItemText
              primary={i18n.t('localizedWorkflow.takeoffLandingTest')}
              secondary={i18n.t('localizedWorkflow.scheduled202107261810UTC')}
            />
          </ListItem>
          <ListItem>
            <StatusLight status='off' size='small' />
            <ListItemText
              primary={i18n.t('localizedWorkflow.takeoffLandingTest')}
              secondary={i18n.t('localizedWorkflow.scheduled202107261910UTC')}
            />
          </ListItem>
          <ListSubheader>
            {i18n.t('localizedWorkflow.pastMissions')}
          </ListSubheader>
          <ListItem>
            <StatusLight status='success' size='small' />
            <ListItemText
              primary={i18n.t('localizedWorkflow.takeoffLandingTest')}
              secondary='2021-07-26 17:10 UTC • 0m 57s'
            />
          </ListItem>
          <ListItem>
            <StatusLight status='success' size='small' />
            <ListItemText
              primary={i18n.t('localizedWorkflow.takeoffLandingTest')}
              secondary='2021-07-26 16:10 UTC • 0m 57s'
            />
          </ListItem>
          <ListItem>
            <StatusLight status='error' size='small' />
            <ListItemText
              primary={i18n.t('localizedWorkflow.takeoffLandingTest')}
              secondary='2021-07-26 15:10 UTC • Prearm checks failed'
            />
          </ListItem>
        </List>
      );

    case 'storage':
      return (
        <>
          <List>
            <ListItem>
              <StatusLight status='success' />
              <ListItemText
                primary='/dev/mmcblk0p1 • System'
                secondary='4.0 GB used • 9.8 GB free • 29%'
              />
            </ListItem>
            <ListItem
              secondaryAction={
                <IconButton size='large'>
                  <Sync />
                </IconButton>
              }
            >
              <StatusLight status='success' />
              <ListItemText
                primary='/dev/mmcblk0p5 • Data storage'
                secondary='0.5 GB used • 63.1 GB free • 0.8%'
              />
            </ListItem>
            <Divider />
          </List>
          <List>
            <ListSubheader>
              {i18n.t('localizedWorkflow.synchronizationLog')}
            </ListSubheader>
            <ListItem>
              <StatusLight status='info' />
              <ListItemText
                primary={i18n.t('localizedWorkflow.clickOnASyncButtonToStart')}
              />
            </ListItem>
          </List>
        </>
      );

    case 'liveCam':
      return (
        <video
          autoPlay
          loop
          muted
          poster='//cam.idokep.hu/cam/schonherz1/thumbnail.jpg'
          width='380'
          height='284'
        >
          <source src='//cam.idokep.hu/cam/schonherz1/animation.webm' />
          <source src='//cam.idokep.hu/cam/schonherz1/animation.mp4' />
          <img
            src='//cam.idokep.hu/cam/schonherz1/thumbnail.jpg'
            width='380'
            height='284'
            id='schonherz1'
          />
        </video>
      );
    default:
      return null;
  }
};

DockDetailsDialogBody.propTypes = {
  dockId: PropTypes.string,
  selectedTab: PropTypes.oneOf(['status', 'schedule', 'storage', 'liveCam']),
};

export default connect(
  // mapStateToProps
  (state) => ({
    dockId: getSelectedDockIdInDockDetailsDialog(state),
    selectedTab: getSelectedTabInDockDetailsDialog(state),
  })
)(DockDetailsDialogBody);
