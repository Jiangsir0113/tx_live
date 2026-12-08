import i18n from '~/i18n';
import { showNotification } from '~/features/snackbar/actions';
import type { AppDispatch, RootState } from '~/store/reducers';

import { setBroadcast, setDeveloperMode } from './slice';
import { isBroadcast, isDeveloperModeEnabled } from './selectors';

export const toggleBroadcast =
  () =>
  (dispatch: AppDispatch, getState: () => RootState): void => {
    const state = getState();
    dispatch(setBroadcast(!isBroadcast(state)));
  };

export const toggleDeveloperMode =
  () =>
  (dispatch: AppDispatch, getState: () => RootState): void => {
    dispatch(setDeveloperMode(!isDeveloperModeEnabled(getState())));
    if (isDeveloperModeEnabled(getState())) {
      showNotification(i18n.t('localizedWorkflow.developerModeIsEnabled'));
    } else {
      showNotification(i18n.t('localizedWorkflow.developerModeIsDisabled'));
    }
  };
