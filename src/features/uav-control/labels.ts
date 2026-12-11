import type { TFunction } from 'i18next';

import type { getSingleUAVCommandAvailability } from './single-uav-commands';
import type { SingleUAVFlightMode } from './types';

export const getSingleUAVControlUnavailableLabel = (
  t: TFunction,
  availability: ReturnType<typeof getSingleUAVCommandAvailability>
) => {
  if (availability.eligible) {
    return undefined;
  }

  switch (availability.reason) {
    case 'selection': {
      return t('singleUAVControl.selectionRequired');
    }

    case 'offline': {
      return t('singleUAVControl.targetOffline');
    }

    case 'connection': {
      return t('singleUAVControl.connectionRequired');
    }
  }
};

export const getSingleUAVFlightModeLabels = (t: TFunction) =>
  ({
    loiter: t('singleUAVControl.modes.loiter'),
    poshold: t('singleUAVControl.modes.poshold'),
    guided: t('singleUAVControl.modes.guided'),
    stabilize: t('singleUAVControl.modes.stabilize'),
    althold: t('singleUAVControl.modes.althold'),
    rtl: t('singleUAVControl.modes.rtl'),
    land: t('singleUAVControl.modes.land'),
  }) satisfies Record<SingleUAVFlightMode, string>;
