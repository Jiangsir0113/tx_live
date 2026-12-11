import Collection from 'ol/Collection';
import { primaryAction } from 'ol/events/condition';
import Feature from 'ol/Feature';
import Polygon from 'ol/geom/Polygon';
import type { ModifyEvent } from 'ol/interaction/Modify';
import type Map from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import { useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'react-redux';

import { interaction, withMap } from '@collmot/ol-react';

import { Tool } from '~/components/map/tools';
import { updateFeaturePropertiesByIds } from '~/features/map-features/slice';
import type { FeatureWithProperties } from '~/features/map-features/types';
import { getSelectedTool, isMapLocked } from '~/features/map/tools';
import { getGeofencePolygon } from '~/features/mission/selectors';
import { areGeofenceChangesBlocked } from '~/features/safety/selectors';
import { SHOW_UPLOAD_JOB } from '~/features/show/constants';
import { showError } from '~/features/snackbar/actions';
import { clearUploadHistoryForJobType } from '~/features/upload/slice';
import i18n from '~/i18n';
import { FeatureType } from '~/model/features';
import { featureIdToGlobalId } from '~/model/identifiers';
import { createFeaturesFromOpenLayers } from '~/model/openlayers';
import type { RootState } from '~/store/reducers';
import { findFeaturesById } from '~/utils/geography';

type Props = {
  geofencePolygonId: string;
  map?: Map;
};

type Edit = {
  feature: Feature;
  geometry: Polygon;
  coordinates: ReturnType<Polygon['getCoordinates']>;
  storedFeature: FeatureWithProperties;
};

const GeofenceVertexEditor = ({ geofencePolygonId, map }: Props) => {
  const store = useStore<RootState>();
  const editRef = useRef<Edit | undefined>(undefined);
  const [features] = useState(() => new Collection<Feature>());
  const globalId = featureIdToGlobalId(geofencePolygonId);

  useLayoutEffect(() => {
    const candidate = map && findFeaturesById(map, [globalId])[0];
    if (
      candidate instanceof Feature &&
      candidate.getGeometry() instanceof Polygon
    ) {
      features.push(candidate);
    }

    return () => {
      const current = editRef.current;
      editRef.current = undefined;
      if (
        current &&
        getGeofencePolygon(store.getState()) === current.storedFeature
      ) {
        current.geometry.setCoordinates(current.coordinates);
      }
      features.clear();
    };
  }, [features, globalId, map, store]);

  const canEdit = (state: RootState) =>
    getSelectedTool(state) === Tool.EDIT_FEATURE &&
    getGeofencePolygon(state)?.id === geofencePolygonId &&
    !isMapLocked(state) &&
    !areGeofenceChangesBlocked(state);

  const onModifyStart = ({ features }: ModifyEvent) => {
    const feature = features.item(0);
    const geometry = feature?.getGeometry();
    const storedFeature = getGeofencePolygon(store.getState());
    if (
      feature?.getId() === globalId &&
      geometry instanceof Polygon &&
      storedFeature?.id === geofencePolygonId
    ) {
      editRef.current = {
        feature,
        geometry,
        coordinates: geometry.getCoordinates(),
        storedFeature,
      };
    }
  };

  const onModifyEnd = () => {
    const current = editRef.current;
    editRef.current = undefined;
    if (!current) {
      return;
    }

    const state = store.getState();
    if (getGeofencePolygon(state) !== current.storedFeature) {
      return;
    }

    if (!canEdit(state)) {
      current.geometry.setCoordinates(current.coordinates);
      return;
    }

    let updated;
    try {
      const [polygon, ...otherPolygons] = createFeaturesFromOpenLayers(
        current.feature
      );
      if (polygon?.type === FeatureType.POLYGON && otherPolygons.length === 0) {
        updated = polygon;
      }
    } catch {
      // Invalid geometry can fail polygon normalization.
    }

    if (!updated) {
      current.geometry.setCoordinates(current.coordinates);
      showError(i18n.t('map.invalidGeofencePolygon'));
      return;
    }

    store.dispatch(
      updateFeaturePropertiesByIds({
        [geofencePolygonId]: { ...current.storedFeature, ...updated },
      })
    );
    store.dispatch(clearUploadHistoryForJobType(SHOW_UPLOAD_JOB.type));
  };

  return (
    <interaction.Modify
      condition={(event: MapBrowserEvent) =>
        primaryAction(event) && canEdit(store.getState())
      }
      features={features}
      onModifyStart={onModifyStart}
      onModifyEnd={onModifyEnd}
    />
  );
};

export default withMap(GeofenceVertexEditor);
