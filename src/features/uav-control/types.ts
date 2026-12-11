import type { ServerConnection } from '~/features/servers/types';

export type FlyToTargetParameters = {
  coords: string;
  mode: string;
  altitude: number;
};

export type SingleUAVCommandSource = 'selection' | 'details';

export type SingleUAVFlightMode =
  'loiter' | 'poshold' | 'guided' | 'stabilize' | 'althold' | 'rtl' | 'land';

export type SingleUAVCommandKind =
  { type: 'takeoff' } | { type: 'mode'; mode: SingleUAVFlightMode };

export type SingleUAVCommand = SingleUAVCommandKind & {
  id: string;
  uavId: string;
  source: SingleUAVCommandSource;
  connection: ServerConnection;
};
