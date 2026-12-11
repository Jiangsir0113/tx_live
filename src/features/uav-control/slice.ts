/**
 * @file Slice of the state object that handles widgets and dialogs related to
 * the direct control of UAVs.
 */

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { type SetOptional } from 'type-fest';

import { noPayload } from '~/utils/redux';

import type { FlyToTargetParameters, SingleUAVCommand } from './types';

type UAVControlSliceState = {
  flyToTargetDialog: {
    open: boolean;
    initialValues: FlyToTargetParameters;
  };
  lastSingleUAVTakeoffAltitude: number;
  singleUAVCommand?: SingleUAVCommand;
};

const initialState: UAVControlSliceState = {
  flyToTargetDialog: {
    open: false,
    initialValues: {
      coords: '',
      mode: 'relative',
      altitude: 0,
    },
  },
  lastSingleUAVTakeoffAltitude: 2.5,
};

const { actions, reducer } = createSlice({
  name: 'uav-control',
  initialState,
  reducers: {
    closeFlyToTargetDialog: noPayload<UAVControlSliceState>((state) => {
      state.flyToTargetDialog.open = false;
    }),

    openFlyToTargetDialog(
      state,
      {
        payload: { coords, mode = 'ahl', altitude = 10 },
      }: PayloadAction<SetOptional<FlyToTargetParameters, 'mode' | 'altitude'>>
    ) {
      state.flyToTargetDialog.initialValues = { coords, mode, altitude };
      state.flyToTargetDialog.open = true;
    },

    openSingleUAVCommand(state, { payload }: PayloadAction<SingleUAVCommand>) {
      state.singleUAVCommand = payload;
    },

    closeSingleUAVCommand(state, { payload }: PayloadAction<string>) {
      if (state.singleUAVCommand?.id === payload) {
        delete state.singleUAVCommand;
      }
    },

    rememberSingleUAVTakeoffAltitude(
      state,
      { payload }: PayloadAction<number>
    ) {
      state.lastSingleUAVTakeoffAltitude = payload;
    },
  },
});

export const {
  closeFlyToTargetDialog,
  closeSingleUAVCommand,
  openFlyToTargetDialog,
  openSingleUAVCommand,
  rememberSingleUAVTakeoffAltitude,
} = actions;

export default reducer;
