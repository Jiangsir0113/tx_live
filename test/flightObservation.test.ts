import { expect, it, jest } from '@jest/globals';

import {
  observationsToCsv,
  observeFlightTelemetry,
} from '~/features/flight-observation/observation';
import type { FlightObservation } from '~/features/flight-observation/observation';
import UAVErrorCode from '~/flockwave/UAVErrorCode';
import Flock from '~/model/flock';

jest.mock('~/model/enums', () => ({ GPSFixType: { NO_GPS: 0 } }));

it('records marker and fault transitions without duplicating or inferring events', () => {
  const flock = new Flock();
  const events: FlightObservation[] = [];
  const send = (id: string, ...errors: UAVErrorCode[]) => {
    flock.handleUAVInformationMessage({
      type: 'UAV-INF',
      status: { [id]: { id, timestamp: Date.now(), errors } },
    });
  };
  const id = 'drone-01';
  send(id, UAVErrorCode.ON_GROUND, UAVErrorCode.GPS_SIGNAL_LOST);

  const stop = observeFlightTelemetry(flock, (batch) => events.push(...batch));
  send(id, UAVErrorCode.TAKEOFF, UAVErrorCode.GPS_SIGNAL_LOST);
  send(id, UAVErrorCode.TAKEOFF, UAVErrorCode.GPS_SIGNAL_LOST);
  send(id, UAVErrorCode.LANDING, UAVErrorCode.BATTERY_LOW_WARNING);
  send(id, UAVErrorCode.LANDED);
  flock.removeUAVById(id);
  send(id, UAVErrorCode.TAKEOFF);
  stop();
  send(id, UAVErrorCode.LANDING);

  expect(events.map(({ event, code }) => [event, code])).toEqual([
    ['takeoff', UAVErrorCode.TAKEOFF],
    ['landing', UAVErrorCode.LANDING],
    ['faultRaised', UAVErrorCode.BATTERY_LOW_WARNING],
    ['faultCleared', UAVErrorCode.GPS_SIGNAL_LOST],
    ['landed', UAVErrorCode.LANDED],
    ['faultCleared', UAVErrorCode.BATTERY_LOW_WARNING],
  ]);
  expect(
    events.every(
      ({ timestampUtc, uavId }) => timestampUtc.endsWith('Z') && uavId === id
    )
  ).toBe(true);
});

it('escapes CSV cells and protects spreadsheet readers from formulas in vehicle IDs', () => {
  expect(
    observationsToCsv([
      {
        timestampUtc: '2026-12-08T09:00:00.000Z',
        uavId: '=1+"2"',
        event: 'takeoff',
        code: UAVErrorCode.TAKEOFF,
      },
    ])
  ).toBe(
    'timestampUtc,uavId,event,code\r\n2026-12-08T09:00:00.000Z,"\'=1+""2""",takeoff,5\r\n'
  );
});
