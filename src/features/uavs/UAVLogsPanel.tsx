import Error from '@mui/icons-material/Error';
import Button from '@mui/material/Button';
import { memo } from 'react';
import { useAsyncRetry } from 'react-use';

import {
  BackgroundHint,
  LargeProgressIndicator,
} from '@skybrush/mui-components';

import i18n from '~/i18n';
import { listOf } from '~/components/helpers/lists';
import useMessageHub from '~/hooks/useMessageHub';
import type { FlightLogMetadata } from '~/model/flight-logs';

import UAVLogListItem from './UAVLogListItem';

type UAVLogListProps = {
  uavId: string;
  items: FlightLogMetadata[];
  dense?: boolean;
} & React.RefAttributes<HTMLUListElement>;

const UAVLogList = listOf<FlightLogMetadata, UAVLogListProps>(
  (item, { uavId }) => <UAVLogListItem key={item.id} uavId={uavId} {...item} />,
  {
    dataProvider: 'items',
    backgroundHint: i18n.t('localizedWorkflow.noLogsFound'),
  }
);

type UAVLogsPanelProps = {
  uavId?: string;
};

const UAVLogsPanel = memo(({ uavId }: UAVLogsPanelProps) => {
  const messageHub = useMessageHub();
  const state = useAsyncRetry(
    () =>
      uavId
        ? messageHub.query.getFlightLogList(uavId)
        : Promise.resolve(undefined),
    [messageHub, uavId]
  );

  if (uavId === undefined) {
    return <BackgroundHint text={i18n.t('localizedWorkflow.noUAVSelected')} />;
  }

  if (state.error && !state.loading) {
    return (
      <BackgroundHint
        icon={<Error />}
        text={i18n.t('localizedWorkflow.errorWhileLoadingLogList')}
        button={
          <Button onClick={state.retry}>
            {i18n.t('localizedWorkflow.tryAgain')}
          </Button>
        }
      />
    );
  }

  if (state.loading) {
    return (
      <LargeProgressIndicator
        fullHeight
        label={i18n.t('localizedWorkflow.retrievingLogList')}
      />
    );
  }

  if (!Array.isArray(state.value)) {
    return (
      <BackgroundHint
        text={i18n.t('localizedWorkflow.logListNotLoadedYet')}
        button={
          <Button onClick={state.retry}>
            {i18n.t('localizedWorkflow.tryAgain')}
          </Button>
        }
      />
    );
  }

  return <UAVLogList dense uavId={uavId} items={state.value} />;
});

UAVLogsPanel.displayName = 'UAVLogsPanel';

export default UAVLogsPanel;
