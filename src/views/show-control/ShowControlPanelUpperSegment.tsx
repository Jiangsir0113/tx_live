import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import { connect } from 'react-redux';

import MultiPagePanel, { Page } from '~/components/MultiPagePanel';
import { isShowAuthorizedToStartLocally } from '~/features/show/selectors';
import type { RootState } from '~/store/reducers';

import EnvironmentButton from './EnvironmentButton';
import GeofenceButton from './GeofenceButton';
import LargeControlButtonGroup from './LargeControlButtonGroup';
import LoadShowFromFileButton from './LoadShowFromFileButton';
import ManualPreflightChecksButton from './ManualPreflightChecksButton';
import OnboardPreflightChecksButton from './OnboardPreflightChecksButton';
import ShowUploadDialogButton from './ShowUploadDialogButton';
import StartTimeButton from './StartTimeButton';
import TakeoffAreaButton from './TakeoffAreaButton';

type Props = {
  isAuthorized: boolean;
};

/**
 * Panel that shows the widgets that are needed to load and configure a drone
 * show.
 */
const ShowControlPanelUpperSegment = ({ isAuthorized }: Props) => (
  <MultiPagePanel flex={1} selectedPage={isAuthorized ? 'execution' : 'setup'}>
    <Page scrollable id='setup'>
      <List dense>
        <LoadShowFromFileButton />

        <Divider />

        <EnvironmentButton />
        <TakeoffAreaButton />
        <GeofenceButton />
        <ShowUploadDialogButton />

        <Divider />

        <OnboardPreflightChecksButton />
        <ManualPreflightChecksButton />

        <Divider />

        <StartTimeButton />
      </List>
    </Page>
    <Page scrollable id='execution' display='flex' flexDirection='column'>
      <LargeControlButtonGroup />
    </Page>
  </MultiPagePanel>
);

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    isAuthorized: isShowAuthorizedToStartLocally(state),
  })
)(ShowControlPanelUpperSegment);
