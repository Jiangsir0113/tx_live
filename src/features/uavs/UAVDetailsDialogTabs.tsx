import Tab from '@mui/material/Tab';
import { connect } from 'react-redux';

import { DialogTabs, type DialogTabsProps } from '@skybrush/mui-components';

import i18n from '~/i18n';
import type { AppDispatch, RootState } from '~/store/reducers';

import {
  getSelectedTabInUAVDetailsDialog,
  setSelectedTabInUAVDetailsDialog,
} from './details';
import { isUAVDetailsDialogTab, UAVDetailsDialogTab } from './types';

type UAVDetailsDialogTabsOwnProps = {
  dragHandleId?: string;
};

type UAVDetailsDialogTabsStateProps = {
  value: UAVDetailsDialogTab;
};

type UAVDetailsDialogTabsDispatchProps = {
  onChange: DialogTabsProps['onChange'];
};

type Props = UAVDetailsDialogTabsOwnProps &
  UAVDetailsDialogTabsStateProps &
  UAVDetailsDialogTabsDispatchProps;

/**
 * Presentation component for the dialog that allows the user to inspect the
 * details of a specific UAV.
 */
const UAVDetailsDialogTabs = ({
  dragHandleId,
  value = UAVDetailsDialogTab.PREFLIGHT,
  ...rest
}: Props) => (
  <DialogTabs
    alignment='left'
    dragHandle={dragHandleId}
    value={value}
    {...rest}
  >
    <Tab
      label={i18n.t('localizedWorkflow.preflight')}
      value={UAVDetailsDialogTab.PREFLIGHT}
    />
    <Tab
      label={i18n.t('localizedWorkflow.tests')}
      value={UAVDetailsDialogTab.TESTS}
    />
    <Tab
      label={i18n.t('localizedWorkflow.messages')}
      value={UAVDetailsDialogTab.MESSAGES}
    />
    <Tab
      label={i18n.t('localizedWorkflow.logs')}
      value={UAVDetailsDialogTab.LOGS}
    />
  </DialogTabs>
);

const ConnectedUAVDetailsDialogTabs = connect(
  (state: RootState) => ({
    value: getSelectedTabInUAVDetailsDialog(state),
  }),
  (dispatch: AppDispatch) => ({
    onChange: (_event: unknown, value: string) => {
      if (isUAVDetailsDialogTab(value)) {
        dispatch(setSelectedTabInUAVDetailsDialog(value));
      }
    },
  })
)(UAVDetailsDialogTabs);

export default ConnectedUAVDetailsDialogTabs;
