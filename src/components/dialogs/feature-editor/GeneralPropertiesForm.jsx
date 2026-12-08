import CheckBox from '@mui/icons-material/CheckBox';
import CheckBoxOutlineBlank from '@mui/icons-material/CheckBoxOutlineBlank';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import PropTypes from 'prop-types';
import { Trans, useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import SwatchesColorPicker from '~/components/SwatchesColorPicker';
import {
  shouldFillFeature,
  shouldShowPointsOfFeature,
  suggestedColorForFeature,
} from '~/features/map-features/selectors-style-suggestions';
import {
  renameFeature,
  setFeatureColor,
  toggleFeatureFillVisible,
  toggleFeatureMeasurementVisible,
  toggleFeaturePointsVisible,
  updateFeatureVisibility,
} from '~/features/map-features/slice';
import { shouldOptimizeUIForTouch } from '~/features/settings/selectors';
import AutoCheckBox from '~/icons/AutoCheckBox';
import {
  featureTypeCanBeMeasured,
  featureTypeHasInterior,
  featureTypeHasPoints,
} from '~/model/features';

const GeneralPropertiesForm = ({
  feature,
  onSetFeatureColor,
  onSetFeatureLabel,
  onToggleFeatureFillVisible,
  onToggleFeatureMeasurementVisible,
  onToggleFeaturePointsVisible,
  onToggleFeatureVisibility,
  optimizeUIForTouch,
  shouldFill,
  shouldShowPoints,
  suggestedColor,
}) => {
  const { t } = useTranslation();
  return (
    <div>
      <Box sx={{ display: 'flex', alignItems: 'center', py: '1em' }}>
        <Box sx={{ flex: 'auto' }}>
          <TextField
            fullWidth
            autoFocus={!optimizeUIForTouch}
            label={t('localizedShell.featureLabel')}
            variant='filled'
            value={feature.label || ''}
            onChange={onSetFeatureLabel}
          />
        </Box>
        <Switch
          checked={feature.visible}
          onChange={onToggleFeatureVisibility}
        />
      </Box>
      <Box sx={{ display: 'flex' }}>
        <SwatchesColorPicker
          styles={{ default: { picker: { flexShrink: 0 } } }}
          color={feature.color ?? suggestedColor}
          onChangeComplete={onSetFeatureColor}
        />
        <Button
          disabled={feature.color === undefined}
          onClick={() => onSetFeatureColor()}
        >
          <div>
            <AutoCheckBox fontSize='large' />
            {t('localizedShell.automaticColor')}
          </div>
        </Button>
      </Box>
      <div>
        {featureTypeHasInterior(feature.type) && (
          <FormControlLabel
            control={
              <Checkbox
                checked={feature.filled ?? shouldFill}
                indeterminate={feature.filled === undefined}
                indeterminateIcon={<AutoCheckBox />}
                onChange={onToggleFeatureFillVisible}
              />
            }
            label={t('localizedShell.fillInterior')}
          />
        )}
        {featureTypeHasPoints(feature.type) && (
          <FormControlLabel
            control={
              <Checkbox
                checked={feature.showPoints ?? shouldShowPoints}
                indeterminate={feature.showPoints === undefined}
                indeterminateIcon={<AutoCheckBox />}
                onChange={onToggleFeaturePointsVisible}
              />
            }
            label={t('localizedShell.showIndividualPoints')}
          />
        )}
        {featureTypeCanBeMeasured(feature.type) && (
          <FormControlLabel
            control={
              <Checkbox
                checked={feature.measure ?? false}
                indeterminate={feature.measure === undefined}
                indeterminateIcon={<AutoCheckBox />}
                onChange={onToggleFeatureMeasurementVisible}
              />
            }
            label={t('localizedShell.showMeasurements')}
          />
        )}
      </div>
      {(() => {
        const iconProps = {
          fontSize: 'inherit',
          style: { verticalAlign: 'text-top' },
        };

        return (
          <FormHelperText style={{ marginTop: -8 }}>
            <Trans
              i18nKey='localizedShell.cycleFeatureState'
              components={{
                automatic: <AutoCheckBox {...iconProps} />,
                enabled: <CheckBox {...iconProps} />,
                disabled: <CheckBoxOutlineBlank {...iconProps} />,
              }}
            />
          </FormHelperText>
        );
      })()}
    </div>
  );
};

GeneralPropertiesForm.propTypes = {
  feature: PropTypes.object.isRequired,
  onSetFeatureColor: PropTypes.func,
  onSetFeatureLabel: PropTypes.func,
  onToggleFeatureFillVisible: PropTypes.func,
  onToggleFeatureMeasurementVisible: PropTypes.func,
  onToggleFeaturePointsVisible: PropTypes.func,
  onToggleFeatureVisibility: PropTypes.func,
  optimizeUIForTouch: PropTypes.bool,
  shouldFill: PropTypes.bool,
  shouldShowPoints: PropTypes.bool,
  suggestedColor: PropTypes.string,
};

export default connect(
  // mapStateToProps
  (state, { featureId }) => ({
    optimizeUIForTouch: shouldOptimizeUIForTouch(state),
    shouldFill: shouldFillFeature(state, featureId),
    shouldShowPoints: shouldShowPointsOfFeature(state, featureId),
    suggestedColor: suggestedColorForFeature(state, featureId),
  }),
  // mapDispatchToProps
  (dispatch, { featureId }) => ({
    onSetFeatureColor(color) {
      dispatch(setFeatureColor({ id: featureId, color: color?.hex }));
    },
    onSetFeatureLabel(event) {
      dispatch(renameFeature({ id: featureId, name: event.target.value }));
    },
    onToggleFeatureFillVisible() {
      dispatch(toggleFeatureFillVisible({ id: featureId }));
    },
    onToggleFeatureMeasurementVisible() {
      dispatch(toggleFeatureMeasurementVisible({ id: featureId }));
    },
    onToggleFeaturePointsVisible() {
      dispatch(toggleFeaturePointsVisible({ id: featureId }));
    },
    onToggleFeatureVisibility(event) {
      dispatch(
        updateFeatureVisibility({
          id: featureId,
          visible: event.target.checked,
        })
      );
    },
  })
)(GeneralPropertiesForm);
