import i18n from '~/i18n';
import { getProposedIdForNewFeature } from '~/features/map-features/selectors';
import {
  addFeatureById,
  removeFeaturesByIds,
} from '~/features/map-features/slice';
import {
  getGeofencePolygonId,
  getMissionType,
} from '~/features/mission/selectors';
import {
  clearGeofencePolygonId,
  setGeofencePolygonId,
} from '~/features/mission/slice';
import { showError } from '~/features/snackbar/actions';
import { type Feature, FeatureType } from '~/model/features';
import { type AppThunk } from '~/store/reducers';
import { type LonLat } from '~/utils/geography';

import {
  areGeofenceChangesBlocked,
  getAutomaticGeofencePolygonForCurrentMissionType,
} from './selectors';

/**
 * Thunk that adds a geofence polygon with the given coordinates and owner.
 */
export const addGeofencePolygon =
  (points: LonLat[], owner: string): AppThunk =>
  (dispatch, getState) => {
    const state = getState();
    if (areGeofenceChangesBlocked(state)) {
      return;
    }

    if (points.length < 3) {
      showError(
        i18n.t('localizedWorkflow.geofenceToBeAddedContainsLessThan3Points'),
        {
          permanent: true,
        }
      );
      return;
    }

    const geofencePolygon: Feature = {
      type: FeatureType.POLYGON,
      points,
    };
    const geofencePolygonId = getProposedIdForNewFeature(
      state,
      geofencePolygon
    );
    dispatch(
      addFeatureById({
        id: geofencePolygonId,
        feature: geofencePolygon,
        properties: { owner },
      })
    );
    dispatch(setGeofencePolygonId(geofencePolygonId));
  };

/**
 * Thunk that removes the current geofence polygon.
 */
export const removeGeofencePolygon = (): AppThunk => (dispatch, getState) => {
  const state = getState();
  if (areGeofenceChangesBlocked(state)) {
    return;
  }

  const geofencePolygonId = getGeofencePolygonId(state);
  if (geofencePolygonId !== undefined) {
    dispatch(clearGeofencePolygonId());
    dispatch(removeFeaturesByIds([geofencePolygonId]));
  }
};

/**
 * Thunk that updates (adds if missing, replaces if present) the geofence
 * polygon based on the current mission type.
 */
export const updateGeofencePolygon = (): AppThunk => (dispatch, getState) => {
  const state = getState();
  if (areGeofenceChangesBlocked(state)) {
    return;
  }

  const missionType = getMissionType(state);
  const geofencePolygon =
    getAutomaticGeofencePolygonForCurrentMissionType(state);

  geofencePolygon.match(
    (value) => {
      dispatch(removeGeofencePolygon());
      dispatch(addGeofencePolygon(value, missionType));
    },
    (error) => {
      showError(
        i18n.t('localizedWorkflow.geofenceUpdateFailed', {
          error: String(error),
        }),
        { permanent: true }
      );
    }
  );
};
