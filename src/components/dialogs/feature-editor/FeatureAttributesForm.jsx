import Button from '@mui/material/Button';
import FormHelperText from '@mui/material/FormHelperText';
import InputAdornment from '@mui/material/InputAdornment';
import { Checkboxes, TextField } from 'mui-rff';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Form, FormSpy } from 'react-final-form';
import { connect } from 'react-redux';

import { BackgroundHint } from '@skybrush/mui-components';

import { updateFeatureAttributes } from '~/features/map-features/slice';
import { getGeofencePolygonId } from '~/features/mission/selectors';
import { clearGeofencePolygonId } from '~/features/mission/slice';
import Fence from '~/icons/PlacesFence';
import { FeatureType } from '~/model/features';
import { createValidator, optional, positive } from '~/utils/validation';

// PERF: Optimize this, it has lots of unnecessary recomputes
const FeatureAttributesForm = ({
  clearGeofencePolygonId,
  feature,
  isGeofence,
  onSetFeatureAttributes,
}) => {
  const { t } = useTranslation();
  switch (feature.type) {
    case FeatureType.POLYGON: {
      if (isGeofence) {
        return (
          <BackgroundHint
            icon={<Fence />}
            header={t('localizedShell.featureIsGeofence')}
            text={t('localizedShell.fenceNotExclusionZone')}
            button={
              <Button onClick={clearGeofencePolygonId}>
                {t('general.action.clear')}
              </Button>
            }
          />
        );
      }

      return (
        <Form
          initialValues={feature.attributes}
          validate={createValidator({
            minAltitude: optional(positive),
            maxAltitude: optional(positive),
          })}
          onSubmit={({ isExclusionZone, minAltitude, maxAltitude }) => {
            onSetFeatureAttributes({
              isExclusionZone,
              minAltitude: Number(minAltitude) || undefined,
              maxAltitude: Number(maxAltitude) || undefined,
            });
          }}
        >
          {({ form, values }) => (
            <div>
              <Checkboxes
                name='isExclusionZone'
                data={{ label: t('localizedShell.exclusionZone') }}
              />
              <FormHelperText style={{ marginTop: -8, marginBottom: 8 }}>
                {t('localizedShell.exclusionZoneInfo')}
              </FormHelperText>

              <TextField
                name='minAltitude'
                label={t('localizedShell.minAGLAltitude')}
                disabled={!values.isExclusionZone}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position='end'>m</InputAdornment>
                    ),
                    inputProps: {
                      inputMode: 'numeric',
                    },
                  },
                }}
              />
              <FormHelperText style={{ marginBottom: 8 }}>
                {t('localizedShell.minObstacleAltitudeInfo')}
              </FormHelperText>

              <TextField
                name='maxAltitude'
                label={t('localizedShell.maxAGLAltitude')}
                disabled={!values.isExclusionZone}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position='end'>m</InputAdornment>
                    ),
                    inputProps: {
                      inputMode: 'numeric',
                    },
                  },
                }}
              />
              <FormHelperText style={{ marginBottom: 8 }}>
                {t('localizedShell.maxObstacleAltitudeInfo')}
              </FormHelperText>

              {/* HACK: Forms are not meant to be used like this... */}
              <FormSpy
                subscription={{ values: true }}
                onChange={() => form.submit()}
              />
            </div>
          )}
        </Form>
      );
    }

    default: {
      return <BackgroundHint text={t('localizedShell.featureNoAttributes')} />;
    }
  }
};

FeatureAttributesForm.propTypes = {
  clearGeofencePolygonId: PropTypes.func,
  feature: PropTypes.object.isRequired,
  isGeofence: PropTypes.bool,
  onSetFeatureAttributes: PropTypes.func,
};

export default connect(
  // mapStateToProps
  (state, { featureId }) => ({
    isGeofence: getGeofencePolygonId(state) === featureId,
  }),
  // mapDispatchToProps
  (dispatch, { featureId }) => ({
    clearGeofencePolygonId: () => dispatch(clearGeofencePolygonId()),
    onSetFeatureAttributes(attributes) {
      dispatch(updateFeatureAttributes({ id: featureId, attributes }));
    },
  })
)(FeatureAttributesForm);
