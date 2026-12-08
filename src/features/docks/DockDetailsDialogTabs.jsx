import Tab from '@mui/material/Tab';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';

import { DialogTabs } from '@skybrush/mui-components';

import i18n from '~/i18n';
import {
  getSelectedTabInDockDetailsDialog,
  setSelectedTabInDockDetailsDialog,
} from './details';

/**
 * Presentation component for the dialog that allows the user to inspect the
 * details of a specific docking station.
 */
const DockDetailsDialogTabs = ({ dragHandleId, value = 'status', ...rest }) => (
  <DialogTabs
    alignment='left'
    dragHandle={dragHandleId}
    value={value}
    {...rest}
  >
    <Tab label={i18n.t('sorting.label.status')} value='status' />
    <Tab label={i18n.t('localizedWorkflow.schedule')} value='schedule' />
    <Tab label={i18n.t('localizedWorkflow.storage')} value='storage' />
    <Tab label={i18n.t('localizedWorkflow.liveCam')} value='liveCam' />
  </DialogTabs>
);

DockDetailsDialogTabs.propTypes = {
  dragHandleId: PropTypes.string,
  value: PropTypes.string,
};

export default connect(
  // mapStateToProps
  (state) => ({
    value: getSelectedTabInDockDetailsDialog(state),
  }),

  // mapDispatchToProps
  {
    onChange: (_event, value) => setSelectedTabInDockDetailsDialog(value),
  }
)(DockDetailsDialogTabs);
