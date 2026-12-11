import config from 'config';

import Box from '@mui/material/Box';
import { connect } from 'react-redux';
import Shapeshifter from 'react-shapeshifter';

import UAVStatusSummary from '~/components/uavs/UAVStatusSummary';
import PerspectiveBar from '~/features/perspectives/PerspectiveBar';
import RTKStatusHeaderButton from '~/features/rtk/RTKStatusHeaderButton';
import { toggleSidebar } from '~/features/sidebar/actions';
import { isSidebarOpen } from '~/features/sidebar/selectors';
import AltitudeSummaryHeaderButton from '~/features/uavs/AltitudeSummaryHeaderButton';
import BatteryStatusHeaderButton from '~/features/uavs/BatteryStatusHeaderButton';
import { shouldSidebarBeShown } from '~/features/workbench/selectors';
import type { RootState } from '~/store/reducers';
import { hasFeature } from '~/utils/configuration';

import AlertButton from './AlertButton';
import AppSettingsButton from './AppSettingsButton';
import FullScreenButton from './FullScreenButton';
import HelpButton from './HelpButton';
import ServerConnectionSettingsButton from './ServerConnectionSettingsButton';
import ToolboxButton from './ToolboxButton';

const style = {
  backgroundColor: '#333',
  flexGrow: 0,
  minHeight: 48,
};

const innerStyle = {
  display: 'flex',
  flexFlow: 'row nowrap',
};

const componentRegistry: Record<string, React.ComponentType> = {
  'alert-button': AlertButton,
  'altitude-summary-header-button': AltitudeSummaryHeaderButton,
  'app-settings-button': AppSettingsButton,
  'battery-status-header-button': BatteryStatusHeaderButton,
  'full-screen-button': FullScreenButton,
  'help-button': () => (config.urls.help ? <HelpButton /> : null),
  'rtk-status-header-button': () =>
    hasFeature('toolboxMenu') && <RTKStatusHeaderButton />,
  'server-connection-settings-button': () => (
    <ServerConnectionSettingsButton
      hideTooltip={Boolean(config.optimizeUIForTouch.default)}
    />
  ),
  'toolbox-button': () => hasFeature('toolboxMenu') && <ToolboxButton />,
  'uav-status-summary': UAVStatusSummary,
};

const headerGroups = config.headerComponents
  .map((group) =>
    group.filter((component) => Object.hasOwn(componentRegistry, component))
  )
  .filter((group) => group.length > 0);

type Props = {
  isSidebarOpen: boolean;
  showSidebar?: boolean;
  toggleSidebar: () => void;
};

/**
 * Presentation component for the header at the top edge of the main
 * window.
 */
const Header = ({ isSidebarOpen, showSidebar, toggleSidebar }: Props) => (
  <div id='header' style={{ ...style, overflow: 'hidden' }}>
    <div id='header-inner' style={innerStyle}>
      {showSidebar && (
        <Shapeshifter
          color='#999'
          style={{ cursor: 'pointer' }}
          shape={isSidebarOpen ? 'close' : 'menu'}
          onClick={toggleSidebar}
        />
      )}

      {hasFeature('perspectives') && <PerspectiveBar />}
      <Box sx={{ pr: 0.5 }} />

      {headerGroups
        .flatMap((group) => [
          <hr key={`header-group:${group.join(',')}`} />,
          ...group.map((component) => {
            const Component = componentRegistry[component];
            return <Component key={component} />;
          }),
        ])
        .slice(1)}
    </div>
  </div>
);

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    isSidebarOpen: isSidebarOpen(state),
    showSidebar: shouldSidebarBeShown(state),
  }),
  // mapDispatchToProps
  { toggleSidebar }
)(Header);
