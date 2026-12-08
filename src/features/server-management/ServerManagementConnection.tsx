import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import type { AppDispatch } from '~/store/reducers';

import {
  getManagementOptions,
  getManagementTarget,
  refreshLiveExtensionFeatures,
} from './connection';

const ServerManagementConnection = () => {
  const target = useSelector(getManagementTarget);
  const options = useSelector(getManagementOptions);
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    void window.bridge?.serverManagement
      ?.updateTarget(target, options)
      .catch((error: unknown) =>
        console.warn('Server management target update failed', error)
      );
  }, [target, options]);

  useEffect(() => {
    if (!window.bridge?.serverManagement) {
      return;
    }

    const refresh = () => {
      void dispatch(refreshLiveExtensionFeatures());
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [dispatch]);

  return null;
};

export default ServerManagementConnection;
