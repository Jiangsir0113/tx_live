import DnsOutlined from '@mui/icons-material/DnsOutlined';
import Button from '@mui/material/Button';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';

import { showError } from '~/features/snackbar/actions';

import { getManagementOptions, getManagementTarget } from './connection';

const ServerManagementButton = () => {
  const { t } = useTranslation();
  const target = useSelector(getManagementTarget);
  const options = useSelector(getManagementOptions);
  const [opening, setOpening] = useState(false);
  const management = window.bridge?.serverManagement;

  if (!management) {
    return null;
  }

  const open = async () => {
    setOpening(true);
    try {
      await management.open(target, options);
    } catch (error) {
      showError(t('serverManagement.openFailed', { reason: String(error) }));
    } finally {
      setOpening(false);
    }
  };

  return (
    <Button
      disabled={opening}
      startIcon={<DnsOutlined />}
      sx={{ mx: 2, mt: 1, alignSelf: 'start' }}
      onClick={() => void open()}
    >
      {t('serverManagement.title')}
    </Button>
  );
};

export default ServerManagementButton;
