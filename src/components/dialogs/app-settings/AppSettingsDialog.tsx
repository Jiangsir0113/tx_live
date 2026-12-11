import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import Tab from '@mui/material/Tab';
import type { SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { DialogTabs } from '@skybrush/mui-components';

import {
  closeAppSettingsDialog,
  setAppSettingsDialogTab,
} from '~/features/settings/actions';
import { AppSettingsDialogTab } from '~/features/settings/types';
import type { RootState } from '~/store/reducers';

import DisplayTab from './DisplayTab';
import ServerTab from './ServerTab';
import ThreeDViewTab from './ThreeDViewTab';
import UAVsTab from './UAVsTab';

/* ===================================================================== */

const tabNameToComponent = {
  display: <DisplayTab />,
  server: <ServerTab />,
  threeD: <ThreeDViewTab />,
  uavs: <UAVsTab />,
};

type Props = {
  onClose: () => void;
  onTabSelected: (event: SyntheticEvent, value: AppSettingsDialogTab) => void;
  open?: boolean;
  selectedTab?: AppSettingsDialogTab;
};

/**
 * Presentation component for the dialog that shows the form that the user
 * can use to edit the app settings.
 */
const AppSettingsDialogPresentation = ({
  onClose,
  onTabSelected,
  open = false,
  selectedTab = AppSettingsDialogTab.DISPLAY,
}: Props) => {
  const { t } = useTranslation();
  const isElectron = Boolean(window.bridge?.isElectron);
  const activeTab =
    selectedTab === AppSettingsDialogTab.PREFLIGHT ||
    selectedTab === AppSettingsDialogTab.API_KEYS ||
    (selectedTab === AppSettingsDialogTab.SERVER && !isElectron)
      ? AppSettingsDialogTab.DISPLAY
      : selectedTab;

  return (
    <Dialog fullWidth open={open} maxWidth='sm' onClose={onClose}>
      <DialogTabs alignment='center' value={activeTab} onChange={onTabSelected}>
        <Tab value='display' label={t('settings.tabs.display')} />
        <Tab value='threeD' label={t('settings.tabs.threeDView')} />
        <Tab value='uavs' label={t('settings.tabs.uavs')} />
        {isElectron ? (
          <Tab value='server' label={t('settings.tabs.server')} />
        ) : null}
      </DialogTabs>
      <DialogContent style={{ minHeight: 200 }}>
        {tabNameToComponent[activeTab]}
      </DialogContent>
    </Dialog>
  );
};

/**
 * Container of the dialog that shows the form that the user can use to
 * edit the server settings.
 */
const AppSettingsDialog = connect(
  // mapStateToProps
  (state: RootState) => state.dialogs.appSettings,
  // mapDispatchToProps
  (dispatch) => ({
    onClose() {
      dispatch(closeAppSettingsDialog());
    },
    onTabSelected(_event: SyntheticEvent, value: AppSettingsDialogTab) {
      dispatch(setAppSettingsDialogTab(value));
    },
  })
)(AppSettingsDialogPresentation);

export default AppSettingsDialog;
