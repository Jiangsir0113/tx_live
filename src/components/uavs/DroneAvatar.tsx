import { createSelector } from '@reduxjs/toolkit';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { ComplexAvatar, type ComplexAvatarProps } from '~/components/avatar';
import { getReverseMissionMapping } from '~/features/mission/selectors';
import { getBatteryFormatter } from '~/features/settings/selectors';
import { createSingleUAVStatusSummarySelector } from '~/features/uavs/selectors';
import { translateUAVStatus } from '~/flockwave/UAVErrorCode';
import type { RootState } from '~/store/reducers';
import { formatMissionId } from '~/utils/formatting';

type DroneAvatarVariant = 'full' | 'minimal';

type DroneAvatarStateProps = {
  batteryFormatter: ComplexAvatarProps['batteryFormatter'];
  hint?: string;
} & Partial<
  Pick<
    ComplexAvatarProps,
    'batteryStatus' | 'details' | 'gone' | 'status' | 'text' | 'textSemantics'
  >
>;

type DroneAvatarOwnProps = {
  id?: string;
  variant?: DroneAvatarVariant;
} & ComplexAvatarProps;

/**
 * Connected component that takes a ComplexAvatar and dresses it up to show the
 * status of a single drone.
 */
const DroneAvatar = ({ details, text, ...props }: ComplexAvatarProps) => {
  const { t } = useTranslation();
  const translatedText = text ? translateUAVStatus(text, t) : text;
  return (
    <ComplexAvatar
      {...props}
      text={translatedText}
      details={details === text ? translatedText : details}
    />
  );
};

export default connect(
  // mapStateToProps
  () => {
    const statusSummarySelector = createSingleUAVStatusSummarySelector();

    return createSelector(
      getBatteryFormatter,
      getReverseMissionMapping,
      (state: RootState, { id }: DroneAvatarOwnProps) =>
        statusSummarySelector(state, id ?? ''),
      (_state: RootState, ownProps: DroneAvatarOwnProps) => ownProps,
      (
        batteryFormatter,
        reverseMissionMapping,
        statusSummary,
        { hint, id, label, variant = 'full' }
      ): DroneAvatarStateProps => {
        const props: DroneAvatarStateProps = {
          batteryFormatter,
          ...statusSummary,
        };

        if (
          !hint &&
          (!label || label === id) &&
          id !== undefined &&
          id in reverseMissionMapping
        ) {
          props.hint = formatMissionId(reverseMissionMapping[id]);
        }

        if (variant !== 'full') {
          delete props.batteryStatus;
          delete props.text;
          delete props.details;
        }

        return props;
      }
    );
  },
  // mapDispatchToProps
  undefined,
  // mergeProps
  (
    stateProps: DroneAvatarStateProps,
    _dispatchProps,
    ownProps: DroneAvatarOwnProps
  ) => {
    const { variant: _variant, ...restOwnProps } = ownProps;
    return { ...restOwnProps, ...stateProps };
  }
)(DroneAvatar);
