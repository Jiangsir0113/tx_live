import UAVErrorCode from '~/flockwave/UAVErrorCode';
import type Flock from '~/model/flock';
import { isWarningCodeOrMoreSevere } from '~/model/status-codes';

type ObservationKind =
  'takeoff' | 'landing' | 'landed' | 'faultRaised' | 'faultCleared';

export type FlightObservation = {
  timestampUtc: string;
  uavId: string;
  event: ObservationKind;
  code: UAVErrorCode;
};

const markers = new Map<UAVErrorCode, ObservationKind>([
  [UAVErrorCode.TAKEOFF, 'takeoff'],
  [UAVErrorCode.LANDING, 'landing'],
  [UAVErrorCode.LANDED, 'landed'],
]);

const snapshotCodes = (codes: UAVErrorCode[]) =>
  new Set(
    codes.filter(
      (code) => Number.isInteger(code) && code >= UAVErrorCode.NO_ERROR
    )
  );

export const observeFlightTelemetry = (
  flock: Flock,
  record: (events: FlightObservation[]) => void
) => {
  const previous = new Map(
    flock.getAllUAVs().map((uav) => [uav.id, snapshotCodes(uav.errors)])
  );
  const updated = flock.uavsUpdated.add((uavs) => {
    const events: FlightObservation[] = [];
    const timestampUtc = new Date().toISOString();

    for (const uav of uavs) {
      const before = previous.get(uav.id);
      const after = snapshotCodes(uav.errors);
      previous.set(uav.id, after);
      if (!before) {
        continue;
      }

      for (const code of after) {
        const event =
          markers.get(code) ??
          (isWarningCodeOrMoreSevere(code) ? 'faultRaised' : undefined);
        if (!before.has(code) && event) {
          events.push({ timestampUtc, uavId: uav.id, event, code });
        }
      }
      for (const code of before) {
        if (!after.has(code) && isWarningCodeOrMoreSevere(code)) {
          events.push({
            timestampUtc,
            uavId: uav.id,
            event: 'faultCleared',
            code,
          });
        }
      }
    }

    if (events.length > 0) {
      record(events);
    }
  });
  const removed = flock.uavsRemoved.add((uavs) => {
    for (const uav of uavs) {
      previous.delete(uav.id);
    }
  });

  return () => {
    flock.uavsUpdated.detach(updated);
    flock.uavsRemoved.detach(removed);
  };
};

const quoteCsv = (value: string): string => `"${value.replaceAll('"', '""')}"`;

export const observationsToCsv = (events: readonly FlightObservation[]) => {
  const lines = ['timestampUtc,uavId,event,code'];
  for (const { timestampUtc, uavId, event, code } of events) {
    const safeId = /^[=+@\-\s]/.test(uavId) ? `'${uavId}` : uavId;
    lines.push(`${timestampUtc},${quoteCsv(safeId)},${event},${code}`);
  }
  return `${lines.join('\r\n')}\r\n`;
};
