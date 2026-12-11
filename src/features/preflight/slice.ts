/**
 * @file State for the manual preflight checklist and its completion status.
 */

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import {
  clearOrderedCollection,
  type Collection,
  createCollectionFromArray,
  type Identifier,
} from '~/utils/collections';

import { type PreflightCheckGroup, type PreflightCheckItem } from './types';

type PreflightSliceState = {
  groups: Collection<PreflightCheckGroup>;
  items: Collection<PreflightCheckItem>;
  checked: Identifier[];
};

const defaultItems: PreflightCheckItem[] = [
  {
    id: 'outdoor-weather',
    label: 'Wind speed and weather are suitable for outdoor flight',
  },
  {
    id: 'outdoor-flight-area',
    label:
      'The takeoff and landing area is cordoned off, and there are no people or obstacles below the flight path',
  },
  {
    id: 'outdoor-equipment',
    label:
      'The drones and propellers show no visible damage, and the remote controllers and drones have sufficient battery charge',
  },
  {
    id: 'outdoor-permissions',
    label: 'Airspace authorization and site safety clearance are confirmed',
  },
];

const initialState: PreflightSliceState = {
  groups: createCollectionFromArray([]),
  items: createCollectionFromArray(defaultItems),
  checked: [],
};

const { actions, reducer } = createSlice({
  name: 'preflight',
  initialState,
  reducers: {
    /**
     * Clears all preflight check groups.
     */
    clearPreflightCheckGroups(state) {
      clearOrderedCollection(state.items);
      clearOrderedCollection(state.groups);
      state.checked = [];
    },

    /**
     * Clears the list of preflight checks.
     */
    clearPreflightCheckListItems(state) {
      clearOrderedCollection(state.items);
      state.checked = [];
    },

    /**
     * Clears the checked status of all preflight checks without removing them.
     */
    resetPreflightCheckStatuses(state) {
      state.checked = [];
    },

    /**
     * Sets the list of preflight checks and groups.
     */
    setPreflightCheckListItems(
      state,
      action: PayloadAction<{
        groups: Collection<PreflightCheckGroup>;
        items: Collection<PreflightCheckItem>;
      }>
    ) {
      const { groups, items } = action.payload;

      if (!groups.byId || !groups.order || !items.byId || !items.order) {
        return;
      }

      state.items = {
        byId: items.byId,
        order: items.order,
      };

      state.groups = {
        byId: groups.byId,
        order: groups.order,
      };

      state.checked = [];
    },

    /**
     * Sets the checked status of a preflight check.
     */
    setPreflightCheckStatus(
      state,
      action: PayloadAction<{ id: Identifier; checked: boolean }>
    ) {
      const { id, checked } = action.payload;
      const item = state.items.byId[id];
      const index = state.checked.indexOf(id);

      if (item) {
        if (checked && index < 0) {
          state.checked.push(id);
        } else if (!checked && index >= 0) {
          state.checked.splice(index, 1);
        }
      }
    },

    /**
     * Toggles the checked status of a preflight check.
     */
    togglePreflightCheckStatus(state, action: PayloadAction<Identifier>) {
      const id = action.payload;
      const item = state.items.byId[id];
      const index = state.checked.indexOf(id);

      if (item) {
        if (index < 0) {
          state.checked.push(id);
        } else if (index >= 0) {
          state.checked.splice(index, 1);
        }
      }
    },
  },
});

export const {
  clearPreflightCheckGroups,
  clearPreflightCheckListItems,
  resetPreflightCheckStatuses,
  setPreflightCheckListItems,
  setPreflightCheckStatus,
  togglePreflightCheckStatus,
} = actions;

export default reducer;
