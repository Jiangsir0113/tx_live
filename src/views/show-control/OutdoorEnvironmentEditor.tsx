import Navigation from '@mui/icons-material/Navigation';
import VerticalAlignCenter from '@mui/icons-material/VerticalAlignCenter';
import Warning from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import type { SelectChangeEvent } from '@mui/material/Select';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import {
  FormHeader,
  SmallProgressIndicator,
  Tooltip,
} from '@skybrush/mui-components';

import { Colors } from '~/components/colors';
import CoordinateField from '~/components/CoordinateField';
import { SimpleDistanceField } from '~/components/forms/fields';
import RotationField from '~/components/RotationField';
import { estimateShowCoordinateSystemFromActiveUAVs } from '~/features/auto-fit/actions';
import { canEstimateShowCoordinateSystemFromActiveUAVs } from '~/features/auto-fit/selectors';
import {
  setOutdoorShowAltitudeReferenceToAverageAMSL,
  setOutdoorShowAltitudeReferenceType,
  setOutdoorShowAltitudeReferenceValue,
  setOutdoorShowLocation,
  updateOutdoorShowSettings,
} from '~/features/show/actions';
import {
  AltitudeReference,
  DEFAULT_TAKEOFF_HEADING,
  TakeoffHeadingMode,
  type AltitudeReferenceSpecification,
  type TakeoffHeadingSpecification,
} from '~/features/show/constants';
import {
  getEnvironmentFromLoadedShowData,
  getOutdoorShowOrientation,
  getOutdoorShowTakeoffHeadingSpecification,
} from '~/features/show/selectors';
import type { OutdoorCoordinateSystem } from '~/features/show/types';
import { showSuccess } from '~/features/snackbar/actions';
import {
  getAverageHeadingOfActiveUAVs,
  selectPreTakeoffAltitudeWarningProps,
  type PreTakeoffAltitudeWarningProps,
} from '~/features/uavs/selectors';
import i18n from '~/i18n';
import AutoFix from '~/icons/AutoFix';
import { scrollToMapLocation } from '~/signals';
import type { AppThunk, RootState } from '~/store/reducers';
import { formatAltitude, formatDistance } from '~/utils/formatting';
import { normalizeAngle } from '~/utils/geography';
import type { LonLat } from '~/utils/geography';

import { TakeoffHeadingSpecEditor } from './TakeoffHeadingSpecEditor';

type Props = {
  altitudeReference?: AltitudeReferenceSpecification;
  canEstimateShowCoordinateSystem: boolean;
  estimatingCoordinateSystem: boolean;
  hasFileLocation: boolean;
  preTakeoffAltitudeWarning?: PreTakeoffAltitudeWarningProps;
  onAltitudeReferenceTypeChanged: (event: SelectChangeEvent) => void;
  onAltitudeReferenceValueChanged: (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => void;
  onEstimateShowCoordinateSystem: () => void;
  onOriginChanged: (value: LonLat) => void;
  onOrientationChanged: (value: string) => void;
  onSetAltitudeReferenceToAverageAMSL: () => void;
  onSetCoordinateSystemFromFile: () => void;
  onSetTakeoffHeading: (value: TakeoffHeadingSpecification) => void;
  onSetTakeoffHeadingToAverageActiveUAVHeading: () => void;
  showCoordinateSystem: OutdoorCoordinateSystem;
  takeoffHeading: TakeoffHeadingSpecification;
};

/**
 * Presentation component for the form that allows the user to edit the
 * environment of an outdoor drone show.
 */
const OutdoorEnvironmentEditor = ({
  altitudeReference,
  canEstimateShowCoordinateSystem,
  estimatingCoordinateSystem,
  hasFileLocation,
  preTakeoffAltitudeWarning,
  onAltitudeReferenceTypeChanged,
  onAltitudeReferenceValueChanged,
  onEstimateShowCoordinateSystem,
  onOriginChanged,
  onOrientationChanged,
  onSetAltitudeReferenceToAverageAMSL,
  onSetCoordinateSystemFromFile,
  onSetTakeoffHeading,
  onSetTakeoffHeadingToAverageActiveUAVHeading,
  showCoordinateSystem,
  takeoffHeading,
}: Props) => {
  const { t } = useTranslation();
  const usingAMSLReference =
    altitudeReference && altitudeReference.type === AltitudeReference.AMSL;

  return (
    <>
      <FormHeader>{t('outdoorEnvironmentEditor.coordinateSystem')}</FormHeader>

      <Stack direction='row' spacing={2}>
        <CoordinateField
          fullWidth
          label={t('outdoorEnvironmentEditor.showOrigin')}
          value={showCoordinateSystem.origin}
          variant='filled'
          onChange={onOriginChanged}
        />
        <RotationField
          style={{ minWidth: 160 }}
          label={t('outdoorEnvironmentEditor.showOrientation')}
          value={showCoordinateSystem.orientation}
          variant='filled'
          onChange={onOrientationChanged}
        />
      </Stack>

      <Stack direction='row' spacing={1} sx={{ alignItems: 'center', my: 1 }}>
        <Tooltip
          content={t('outdoorEnvironmentEditor.fitCoordinateSysToCurrentDrone')}
        >
          {/* A wrapper preserves the tooltip when the button is disabled. */}
          <span>
            <Button
              disabled={
                !canEstimateShowCoordinateSystem || estimatingCoordinateSystem
              }
              size='large'
              startIcon={<AutoFix />}
              variant='contained'
              onClick={onEstimateShowCoordinateSystem}
            >
              {t('outdoorEnvironmentEditor.autoFit')}
            </Button>
          </span>
        </Tooltip>
        <Tooltip
          disabled={hasFileLocation}
          content={t('outdoorEnvironmentEditor.fileToShowTooltip')}
        >
          <span>
            <Button
              disabled={!hasFileLocation}
              onClick={onSetCoordinateSystemFromFile}
            >
              {t('outdoorEnvironmentEditor.fileToShow')}
            </Button>
          </span>
        </Tooltip>
      </Stack>

      <TakeoffHeadingSpecEditor
        takeoffHeading={takeoffHeading}
        onChange={onSetTakeoffHeading}
        onSetToAverageHeading={onSetTakeoffHeadingToAverageActiveUAVHeading}
      />

      <Box sx={{ pt: 1, display: 'flex', flexDirection: 'row' }}>
        <Box style={{ color: Colors.warning }}>
          <Warning />
        </Box>
        <Box sx={{ flex: 1, pl: 1 }}>
          <Typography color='textSecondary' variant='body2'>
            <Trans
              i18nKey='outdoorEnvironmentEditor.warningText'
              components={{ underline: <u /> }}
            />
          </Typography>
        </Box>
      </Box>

      <FormHeader>{t('outdoorEnvironmentEditor.altitudeControl')}</FormHeader>

      <Box sx={{ display: 'flex', flexDirection: 'row', pb: 1 }}>
        <FormControl fullWidth variant='filled'>
          <InputLabel htmlFor='altitude-reference-type'>
            {t('outdoorEnvironmentEditor.showIsControlledBasedOn')}
          </InputLabel>
          <Select
            value={
              (altitudeReference ? altitudeReference.type : null) ||
              AltitudeReference.AHL
            }
            inputProps={{ id: 'altitude-reference-type' }}
            onChange={onAltitudeReferenceTypeChanged}
          >
            <MenuItem value={AltitudeReference.AHL}>
              {t('outdoorEnvironmentEditor.AHL')}
            </MenuItem>
            <MenuItem value={AltitudeReference.AMSL}>
              {t('outdoorEnvironmentEditor.AMSL')}
            </MenuItem>
          </Select>
        </FormControl>
        <Box sx={{ p: 1 }} />
        <SimpleDistanceField
          disabled={!usingAMSLReference}
          label={t('outdoorEnvironmentEditor.AMSLReference')}
          value={(altitudeReference ? altitudeReference.value : null) || 0}
          step={0.1}
          min={-10000}
          max={10000}
          onChange={onAltitudeReferenceValueChanged}
        />
        <Box sx={{ alignSelf: 'bottom', pt: 1 }}>
          <Tooltip content={t('outdoorEnvironmentEditor.setToAverageAMSL')}>
            <span tabIndex={!usingAMSLReference ? 0 : undefined}>
              <IconButton
                disabled={!usingAMSLReference}
                edge='end'
                size='large'
                onClick={onSetAltitudeReferenceToAverageAMSL}
              >
                <VerticalAlignCenter />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </Box>

      {preTakeoffAltitudeWarning && (
        <Alert variant='filled' severity='warning'>
          {t('outdoorEnvironmentEditor.preTakeoffAltitudeWarning', {
            averageGroundAMSL: formatAltitude(
              preTakeoffAltitudeWarning.averageGroundAMSL
            ),
            amslReference: formatAltitude(
              preTakeoffAltitudeWarning.amslReference
            ),
            difference: formatDistance(preTakeoffAltitudeWarning.difference),
            sampleCount: preTakeoffAltitudeWarning.sampleCount,
            threshold: formatDistance(preTakeoffAltitudeWarning.threshold),
          })}
        </Alert>
      )}

      <Box sx={{ mb: -1 }}>
        <SmallProgressIndicator
          label={t('localizedWorkflow.fittingCoordinateSystem')}
          visible={estimatingCoordinateSystem}
        />
      </Box>
    </>
  );
};

/**
 * Thunk that sets the takeoff heading specification of the show to the
 * average heading of the active UAVs.
 */
const setTakeoffHeadingToAverageActiveUAVHeading =
  (): AppThunk => (dispatch, getState) => {
    const state = getState();
    const absoluteAngle = getAverageHeadingOfActiveUAVs(state);
    if (!Number.isFinite(absoluteAngle)) {
      return;
    }

    const takeoffHeading: TakeoffHeadingSpecification = {
      ...DEFAULT_TAKEOFF_HEADING,
      ...getOutdoorShowTakeoffHeadingSpecification(state),
    };
    if (takeoffHeading.type === TakeoffHeadingMode.ABSOLUTE) {
      takeoffHeading.value = normalizeAngle(absoluteAngle);
    } else {
      const showOrientation = getOutdoorShowOrientation(state);
      takeoffHeading.type = TakeoffHeadingMode.RELATIVE;
      takeoffHeading.value = normalizeAngle(absoluteAngle - showOrientation);
    }

    dispatch(
      updateOutdoorShowSettings({
        takeoffHeading,
        setupMission: true,
      })
    );
  };

const setCoordinateSystemFromFile = (): AppThunk => (dispatch, getState) => {
  const location = getEnvironmentFromLoadedShowData(getState())?.location;
  if (!location) {
    return;
  }

  const origin = dispatch(setOutdoorShowLocation(location));
  showSuccess(
    i18n.t('outdoorEnvironmentEditor.showCoordinateSystemUpdatedFromFile'),
    {
      buttons: [
        {
          label: i18n.t('general.action.navigate'),
          endIcon: <Navigation />,
          action: () => scrollToMapLocation(origin),
        },
      ],
      timeout: 10000,
      topic: 'coordinate-system-updated',
    }
  );
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    altitudeReference: state.show.environment.outdoor.altitudeReference,
    canEstimateShowCoordinateSystem:
      canEstimateShowCoordinateSystemFromActiveUAVs(state),
    estimatingCoordinateSystem: Boolean(
      state.show.environment.estimatingCoordinateSystem
    ),
    hasFileLocation: Boolean(getEnvironmentFromLoadedShowData(state)?.location),
    preTakeoffAltitudeWarning: selectPreTakeoffAltitudeWarningProps(state),
    showCoordinateSystem: state.show.environment.outdoor.coordinateSystem,
    takeoffHeading: getOutdoorShowTakeoffHeadingSpecification(state),
  }),

  // mapDispatchToProps
  {
    onAltitudeReferenceTypeChanged: (event: SelectChangeEvent) =>
      setOutdoorShowAltitudeReferenceType(
        event.target.value as AltitudeReference
      ),
    onAltitudeReferenceValueChanged: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => setOutdoorShowAltitudeReferenceValue(event.target.value),
    onEstimateShowCoordinateSystem: estimateShowCoordinateSystemFromActiveUAVs,

    onOrientationChanged: (value: string) =>
      updateOutdoorShowSettings({
        orientation: value,
        setupMission: true,
      }),

    onOriginChanged: (value: LonLat) =>
      updateOutdoorShowSettings({
        origin: value,
        setupMission: true,
      }),

    onSetAltitudeReferenceToAverageAMSL:
      setOutdoorShowAltitudeReferenceToAverageAMSL,
    onSetCoordinateSystemFromFile: setCoordinateSystemFromFile,

    onSetTakeoffHeading: (value: TakeoffHeadingSpecification) =>
      updateOutdoorShowSettings({
        takeoffHeading: value,
        setupMission: true,
      }),

    onSetTakeoffHeadingToAverageActiveUAVHeading:
      setTakeoffHeadingToAverageActiveUAVHeading,
  }
)(OutdoorEnvironmentEditor);
