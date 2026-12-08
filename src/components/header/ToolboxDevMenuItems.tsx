import Pause from '@mui/icons-material/Pause';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import { useTranslation } from 'react-i18next';

type ToolboxDevMenuItemsProps = Readonly<{
  createClickListener: (func: () => void) => () => void;
}>;

const freezeUI = (seconds = 3): void => {
  const deadline = performance.now() + seconds * 1000;
  while (performance.now() < deadline) {
    // Do nothing
  }
};

const ToolboxDevMenuItems = ({
  createClickListener,
}: ToolboxDevMenuItemsProps) => {
  const { t } = useTranslation();
  return (
    <>
      <Divider />
      <MenuItem onClick={createClickListener(freezeUI)}>
        <ListItemIcon>
          <Pause />
        </ListItemIcon>
        <ListItemText primary={t('localizedShell.freezeUI')} />
      </MenuItem>
    </>
  );
};

export default ToolboxDevMenuItems;
