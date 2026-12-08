import { useTranslation } from 'react-i18next';

import { Status } from '@skybrush/app-theme-mui';
import { StatusPill } from '@skybrush/mui-components';

import { abbreviateFlightMode, isFlightMode } from '~/model/enums';

export type FlightModeStatusPillProps = Readonly<{
  className?: string;
  mode?: string;
}>;

export const FlightModeStatusPill = ({
  mode,
  ...rest
}: FlightModeStatusPillProps) => {
  const { t } = useTranslation();
  const abbreviation = mode ? abbreviateFlightMode(mode) : '----';
  return (
    <StatusPill inline status={Status.OFF} {...rest}>
      {isFlightMode(mode)
        ? t(`localizedCore.flightMode.${mode}`, { defaultValue: abbreviation })
        : abbreviation}
    </StatusPill>
  );
};

export default FlightModeStatusPill;
