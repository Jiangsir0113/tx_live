import ConnectionIcon from '@mui/icons-material/Power';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { GenericHeaderButton, LazyTooltip } from '@skybrush/mui-components';
import type { GenericHeaderButtonProps } from '@skybrush/mui-components';

import ServerConnectionStatusMiniList from '~/components/ServerConnectionStatusMiniList';
import ServerConnectionStatusBadge from '~/components/badges/ServerConnectionStatusBadge';
import { showServerSettingsDialog } from '~/features/servers/actions';
import { getCurrentServerConnection } from '~/features/servers/selectors';
import type { ServerConnection } from '~/features/servers/types';
import type { RootState } from '~/store/reducers';

type Props = {
  connection?: ServerConnection;
  hideTooltip?: boolean;
} & GenericHeaderButtonProps;

const ServerConnectionSettingsButton = ({
  connection,
  hideTooltip,
  ...rest
}: Props) => {
  const { t } = useTranslation();
  const labels = {
    real: t('serverManagement.realProfile'),
    virtual: t('serverManagement.virtualProfile'),
    custom: t('serverManagement.customProfile'),
    external: t('serverConnectionStatus.external'),
  };
  const mode = connection?.managedInstance
    ? (connection.managedInstance.profile ?? 'custom')
    : 'external';
  const body = (
    <GenericHeaderButton {...rest}>
      <ServerConnectionStatusBadge />
      <ConnectionIcon />
    </GenericHeaderButton>
  );

  return (
    <Box sx={{ display: 'flex', alignItems: 'center' }}>
      {hideTooltip ? (
        body
      ) : (
        <LazyTooltip content={<ServerConnectionStatusMiniList />}>
          {body}
        </LazyTooltip>
      )}
      {connection && (
        <Chip
          label={labels[mode]}
          size='small'
          variant='outlined'
          sx={{ borderColor: 'grey.600', color: 'grey.200', mr: 1 }}
        />
      )}
    </Box>
  );
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({ connection: getCurrentServerConnection(state) }),
  // mapDispatchToProps
  {
    onClick: showServerSettingsDialog,
  }
)(ServerConnectionSettingsButton);
