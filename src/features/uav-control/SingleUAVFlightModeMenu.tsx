import Tune from '@mui/icons-material/Tune';
import IconButton from '@mui/material/IconButton';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';

import { TooltipWithContainerFromContext as Tooltip } from '~/containerContext';
import useDropdown from '~/hooks/useDropdown';
import { getFlightModeLabel } from '~/model/enums';
import type { AppDispatch } from '~/store/reducers';

import {
  getSingleUAVControlUnavailableLabel,
  getSingleUAVFlightModeLabels,
} from './labels';
import { requestSingleUAVFlightMode } from './single-uav-commands';
import type { getSingleUAVCommandAvailability } from './single-uav-commands';
import type { SingleUAVCommandSource, SingleUAVFlightMode } from './types';

const flightModes: readonly SingleUAVFlightMode[] = [
  'loiter',
  'poshold',
  'guided',
  'stabilize',
  'althold',
  'rtl',
  'land',
];

type Props = {
  availability: ReturnType<typeof getSingleUAVCommandAvailability>;
  currentMode?: string;
  size?: 'small' | 'medium';
  source: SingleUAVCommandSource;
};

const SingleUAVFlightModeMenu = ({
  availability,
  currentMode,
  size,
  source,
}: Props) => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const menuId = useId();
  const [anchorElement, openMenu, closeMenu, closeMenuWith] = useDropdown();
  const isOpen = availability.eligible && Boolean(anchorElement);
  const label = t('singleUAVControl.changeMode');
  const unavailable = getSingleUAVControlUnavailableLabel(t, availability);
  const modeLabels = getSingleUAVFlightModeLabels(t);

  return (
    <>
      <Tooltip content={unavailable ?? label}>
        <span tabIndex={unavailable ? 0 : undefined}>
          <IconButton
            aria-controls={isOpen ? menuId : undefined}
            aria-expanded={isOpen ? true : undefined}
            aria-haspopup='menu'
            aria-label={label}
            disabled={!availability.eligible}
            size={size}
            onClick={openMenu}
          >
            <Tune fontSize={size} />
          </IconButton>
        </span>
      </Tooltip>
      {availability.eligible && (
        <Menu
          anchorEl={anchorElement}
          id={menuId}
          open={isOpen}
          onClose={closeMenu}
        >
          <ListSubheader>
            {currentMode
              ? t('singleUAVControl.currentMode', {
                  mode: getFlightModeLabel(currentMode, t),
                })
              : t('singleUAVControl.noModeTelemetry')}
          </ListSubheader>
          {flightModes.map((mode) => (
            <MenuItem
              key={mode}
              onClick={closeMenuWith(() => {
                dispatch(
                  requestSingleUAVFlightMode(mode, source, availability.uavId)
                );
              })}
            >
              {modeLabels[mode]}
            </MenuItem>
          ))}
        </Menu>
      )}
    </>
  );
};

export default SingleUAVFlightModeMenu;
