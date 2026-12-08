/**
 * @file Generic single-line input dialog to act as a replacement
 * for `window.prompt()`.
 */

import config from 'config';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

const SessionExpiryDialog = ({ onClose, open }) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open}>
      <DialogTitle>{t('localizedShell.sessionExpired')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t('localizedShell.demoSessionExpired')}
        </DialogContentText>
        <Button fullWidth onClick={onClose}>
          {t('localizedShell.returnToSkybrushAccount')}
        </Button>
      </DialogContent>
    </Dialog>
  );
};

SessionExpiryDialog.propTypes = {
  onClose: PropTypes.func,
  open: PropTypes.bool,
};

export default connect(
  // mapStateToProps
  (state) => ({
    open: state.session.isExpired,
  }),

  // mapDispatchToProps
  () => ({
    onClose(_event, reason) {
      if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
        return;
      }

      window.location.replace(config.urls.exit || 'https://skybrush.io');
    },
  })
)(SessionExpiryDialog);
