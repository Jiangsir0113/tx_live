import CheckBox from '@mui/icons-material/CheckBox';
import CheckBoxOutlineBlank from '@mui/icons-material/CheckBoxOutlineBlank';
import Edit from '@mui/icons-material/Edit';
import Explore from '@mui/icons-material/Explore';
import Layers from '@mui/icons-material/Layers';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import { easeOut } from 'ol/easing';
import type Map from 'ol/Map';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { withMap } from '@collmot/ol-react';

import FitAllFeaturesButton from '~/components/map/buttons/FitAllFeaturesButton';
import { Tool } from '~/components/map/tools';
import Widget from '~/components/Widget';
import { TooltipWithContainerFromContext as Tooltip } from '~/containerContext';
import { selectMapSource, setLayerParameterById } from '~/features/map/layers';
import {
  getSelectedTool,
  isMapLocked,
  setSelectedTool,
} from '~/features/map/tools';
import { getGeofencePolygon } from '~/features/mission/selectors';
import { areGeofenceChangesBlocked } from '~/features/safety/selectors';
import { FeatureType } from '~/model/features';
import { Source } from '~/model/sources';
import { getLayerById } from '~/selectors/layers';
import type { AppDispatch } from '~/store/reducers';
import { isRecord } from '~/utils/types';

import MapLockButton from './MapLockButton';

const getBaseLayer = getLayerById('base');
const getHomeLayer = getLayerById('home');

const MapDisplayMenu = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const baseLayer = useSelector(getBaseLayer);
  const homeLayer = useSelector(getHomeLayer);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const baseParameters = isRecord(baseLayer?.parameters)
    ? baseLayer.parameters
    : {};
  const homeParameters = isRecord(homeLayer?.parameters)
    ? homeLayer.parameters
    : {};
  const sources = [
    { value: Source.ARCGIS_SATELLITE, label: t('map.sourceArcgisSatellite') },
    { value: Source.AMAP_ROAD, label: t('map.sourceAmapRoad') },
    { value: Source.AMAP_SATELLITE, label: t('map.sourceAmapSatellite') },
    { value: Source.OFFLINE, label: t('mapCachingDialog.offlineMaps') },
  ] as const;
  const options = [
    { key: 'showLandingPositions', label: t('map.showLandingPositions') },
    {
      key: 'showTrajectoriesOfSelection',
      label: t('map.showSelectedTrajectories'),
    },
  ];
  const activeSource = sources.find(
    ({ value }) => value === baseParameters.source
  );

  return (
    <>
      <Button
        color='inherit'
        startIcon={<Layers />}
        aria-haspopup='menu'
        aria-expanded={Boolean(anchor)}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        {activeSource?.label ?? t('map.baseLayer')}
      </Button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
      >
        {sources.map(({ value, label }) => (
          <MenuItem
            key={value}
            role='menuitemradio'
            selected={value === activeSource?.value}
            aria-checked={value === activeSource?.value}
            disabled={!baseLayer}
            onClick={() => {
              dispatch(selectMapSource({ layerId: 'base', source: value }));
              setAnchor(null);
            }}
          >
            {label}
          </MenuItem>
        ))}
        <Divider />
        {options.map(({ key, label }) => {
          const checked = Boolean(homeParameters[key]);
          return (
            <MenuItem
              key={key}
              role='menuitemcheckbox'
              selected={checked}
              aria-checked={checked}
              disabled={!homeLayer}
              onClick={() =>
                dispatch(setLayerParameterById('home', key, !checked))
              }
            >
              <ListItemIcon>
                {checked ? <CheckBox /> : <CheckBoxOutlineBlank />}
              </ListItemIcon>
              {label}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
};

const MapToolbar = ({ map }: { map?: Map }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const changesBlocked = useSelector(areGeofenceChangesBlocked);
  const geofence = useSelector(getGeofencePolygon);
  const mapLocked = useSelector(isMapLocked);
  const editing = useSelector(getSelectedTool) === Tool.EDIT_FEATURE;
  const hasFence = geofence?.type === FeatureType.POLYGON;
  const editLabel = t('map.editGeofenceVertices');
  const editTooltip = changesBlocked
    ? t('map.geofenceChangesBlocked')
    : mapLocked
      ? t('map.geofenceEditMapLocked')
      : hasFence
        ? editLabel
        : t('map.noGeofenceToEdit');

  return (
    <Widget style={{ top: 8, right: 8 }}>
      <Stack direction='row' alignItems='center'>
        <MapDisplayMenu />
        <Tooltip content={editTooltip}>
          <span>
            <IconButton
              aria-label={editLabel}
              aria-pressed={editing}
              color={editing ? 'primary' : 'default'}
              disabled={changesBlocked || mapLocked || !hasFence}
              size='large'
              onClick={() =>
                dispatch(
                  setSelectedTool(editing ? Tool.SELECT : Tool.EDIT_FEATURE)
                )
              }
            >
              <Edit />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip content={t('map.resetRotation')}>
          <IconButton
            aria-label={t('map.resetRotation')}
            size='large'
            onClick={() =>
              map
                ?.getView()
                .animate({ rotation: 0, duration: 500, easing: easeOut })
            }
          >
            <Explore />
          </IconButton>
        </Tooltip>
        <FitAllFeaturesButton duration={500} margin={80} />
        <MapLockButton />
      </Stack>
    </Widget>
  );
};

export default withMap(MapToolbar);
