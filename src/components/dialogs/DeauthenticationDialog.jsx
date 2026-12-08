/**
 * @file The authentication dialog that appears on top of the main window when
 * the user needs to (or tries to) authenticate to the current server.
 */

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Typography from '@mui/material/Typography';
import PropTypes from 'prop-types';
import { Trans, useTranslation } from 'react-i18next';
import { batch, connect } from 'react-redux';

import { DraggableDialog } from '@skybrush/mui-components';

import {
  closeDeauthenticationDialog,
  disconnectFromServer,
} from '~/features/servers/actions';
import { getAuthenticatedUser } from '~/features/servers/selectors';
import { clearAuthenticationToken } from '~/features/servers/slice';

/**
 * Presentation component for the authentication dialog.
 *
 * @returns  {Object}  the rendered component
 */
const DeauthenticationDialogPresentation = ({
  onCancel,
  onDisconnect,
  open = false,
  user,
}) => {
  const { t } = useTranslation();
  return (
    <DraggableDialog
      maxWidth='xs'
      open={open}
      title={t('localizedShell.logOutFromServer')}
    >
      <DialogContent>
        <Box>
          <Typography sx={{ marginBottom: '16px' }}>
            {user ? (
              <Trans
                i18nKey='localizedShell.confirmDisconnectUser'
                values={{ user }}
                components={{ code: <code /> }}
              />
            ) : (
              t('localizedShell.confirmDisconnect')
            )}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button color='secondary' onClick={onDisconnect}>
          {t('serverSettingsDialog.disconnect')}
        </Button>
        <Button onClick={onCancel}>{t('general.action.cancel')}</Button>
      </DialogActions>
    </DraggableDialog>
  );
};

DeauthenticationDialogPresentation.propTypes = {
  onCancel: PropTypes.func,
  onDisconnect: PropTypes.func,
  open: PropTypes.bool,
  user: PropTypes.string,
};

/**
 * Authentication dialog.
 */
const DeauthenticationDialog = connect(
  // mapStateToProps
  (state) => ({
    ...state.dialogs.deauthentication,
    user: getAuthenticatedUser(state),
  }),
  // mapDispatchToProps
  (dispatch) => ({
    onCancel() {
      dispatch(closeDeauthenticationDialog());
    },

    onDisconnect() {
      batch(() => {
        dispatch(closeDeauthenticationDialog());
        dispatch(clearAuthenticationToken());
        dispatch(disconnectFromServer());
      });
    },
  })
)(DeauthenticationDialogPresentation);

export default DeauthenticationDialog;
