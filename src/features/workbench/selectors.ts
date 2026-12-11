import { createSelector } from '@reduxjs/toolkit';

import type { AppSelector } from '~/store/reducers';
import { hasFeature } from '~/utils/configuration';

export const areWorkbenchHeadersHidden: AppSelector<boolean> = (state) =>
  state.workbench.hideHeaders;

export const isWorkbenchLayoutFixed: AppSelector<boolean> = (state) =>
  hasFeature('sidebar') && state.workbench.isFixed;

export const shouldSidebarBeShown = createSelector(
  areWorkbenchHeadersHidden,
  isWorkbenchLayoutFixed,
  (hideHeaders, isFixed) => hasFeature('sidebar') && !hideHeaders && !isFixed
);
