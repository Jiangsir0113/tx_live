import { delay, put, putResolve, race, select, take } from 'redux-saga/effects';

import { updateMapViewSettings } from '~/features/map/view';
import { isConnected } from '~/features/servers/selectors';
import { setCurrentServerConnectionState } from '~/features/servers/slice';
import { getMapViewCenterPosition } from '~/selectors/map';
import type { LonLat } from '~/utils/geography';

import { updateWeatherData } from './actions';
import { setLastUpdateTimestamp, setLastUpdateAttemptTimestamp } from './slice';

const MAP_REFRESH_INTERVAL = 5 * 1000;
const PERIODIC_REFRESH_INTERVAL = 30 * 60 * 1000;
const RETRY_INTERVAL = 60 * 1000;

/**
 * Saga related to the background update of the weather information from the
 * upstream Skybrush server.
 */
export default function* weatherSaga(): Generator {
  while (true) {
    if (!(yield select(isConnected))) {
      yield take(setCurrentServerConnectionState.type);
      continue;
    }

    let lastCenter: LonLat | undefined;
    let nextPeriodicRefreshAt = 0;
    let nextMapRefreshAt = 0;

    while (yield select(isConnected)) {
      const center: LonLat = yield select(getMapViewCenterPosition);
      const centerChanged =
        lastCenter?.[0] !== center[0] || lastCenter?.[1] !== center[1];
      const nextRefreshAt = centerChanged
        ? Math.min(nextMapRefreshAt, nextPeriodicRefreshAt)
        : nextPeriodicRefreshAt;
      const wait = nextRefreshAt - Date.now();

      if (wait > 0) {
        const {
          connectionChanged,
        }: {
          connectionChanged?: ReturnType<
            typeof setCurrentServerConnectionState
          >;
        } = yield race({
          connectionChanged: take(setCurrentServerConnectionState.type),
          mapMoved: take(updateMapViewSettings.type),
          refresh: delay(wait),
        });
        if (connectionChanged) {
          break;
        }
        continue;
      }

      lastCenter = center;
      yield put(setLastUpdateAttemptTimestamp(Date.now()));
      try {
        yield putResolve(updateWeatherData(center));
        const updatedAt = Date.now();
        nextPeriodicRefreshAt = updatedAt + PERIODIC_REFRESH_INTERVAL;
        nextMapRefreshAt = updatedAt + MAP_REFRESH_INTERVAL;
        yield put(setLastUpdateTimestamp(updatedAt));
      } catch {
        // The rejected action already records the error in the weather slice.
        nextPeriodicRefreshAt = nextMapRefreshAt = Date.now() + RETRY_INTERVAL;
      }
    }
  }
}
