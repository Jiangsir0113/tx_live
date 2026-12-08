import Box from '@mui/material/Box';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import { useTranslation } from 'react-i18next';

import { StatusPill } from '@skybrush/mui-components';

import { Status } from '~/components/semantics';
import { translateUAVStatus } from '~/flockwave/UAVErrorCode';
import { formatIdsAndTruncateTrailingItems as formatUAVIds } from '~/utils/formatting';

type UAVStatusMiniListEntryProps = {
  id: string;
  gone?: boolean;
  label: string;
  onClick?: (event: React.MouseEvent) => void;
  pillWidth?: number;
  status: Status;
  uavIds: string[];
};

const UAVStatusMiniListEntry = ({
  id,
  gone,
  label,
  onClick,
  pillWidth = 80,
  status,
  uavIds,
}: UAVStatusMiniListEntryProps) => {
  const { t } = useTranslation();
  return (
    <ListItem key={id} disablePadding>
      <ListItemButton
        disableGutters
        onClick={onClick ?? undefined}
        sx={{ px: 1 }}
      >
        <Box sx={{ width: pillWidth }}>
          <StatusPill hollow={gone} status={status}>
            {translateUAVStatus(label, t)}
          </StatusPill>
        </Box>
        <Box sx={{ width: 36, mx: 1 }}>
          <StatusPill status={Status.OFF}>{uavIds.length}</StatusPill>
        </Box>
        {formatUAVIds(uavIds, { maxCount: 5 })}
      </ListItemButton>
    </ListItem>
  );
};

export default UAVStatusMiniListEntry;
