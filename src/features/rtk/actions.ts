import type {
  ECEFCoordinate,
  RTKConfigurationPreset,
  RTKSurveySettings,
} from '@skybrush/flockwave-spec';
import copy from 'copy-to-clipboard';
import isEqual from 'lodash-es/isEqual';
import i18n from '~/i18n';
import { showError, showNotification } from '~/features/snackbar/actions';
import { MessageSemantics } from '~/features/snackbar/types';
import messageHub from '~/message-hub';
import type { AppThunk } from '~/store/reducers';

import {
  getFormattedAntennaPosition,
  getSavedCoordinates,
  isShowingAntennaPositionInECEF,
} from './selectors';
import {
  _setCurrentRTKPresetIdAndTimestamp,
  closeSurveySettingsPanel,
  saveCoordinateForPreset,
  setAntennaPositionFormat,
} from './slice';
import { RTKAntennaPositionFormat, type RTKSavedCoordinate } from './types';
import { shouldSaveCoordinate } from './utils';

export const setCurrentRTKPresetId =
  (presetId: string | undefined): AppThunk =>
  (dispatch) => {
    dispatch(
      _setCurrentRTKPresetIdAndTimestamp({
        id: presetId,
        lastUpdatedAt: Date.now(),
      })
    );
  };

export const copyAntennaPositionToClipboard =
  (): AppThunk => async (_dispatch, getState) => {
    const position = getFormattedAntennaPosition(getState());
    if (position) {
      const success = await copy(position);
      if (success) {
        showNotification(
          i18n.t('localizedWorkflow.coordinatesCopiedToClipboard')
        );
      } else {
        showError(
          i18n.t('localizedWorkflow.failedToCopyCoordinatesToClipboard')
        );
      }
    }
  };

export const startNewSurveyOnServer =
  (settings: RTKSurveySettings): AppThunk =>
  async (dispatch) => {
    try {
      await messageHub.execute.startRTKSurvey(settings);
    } catch {
      showError(i18n.t('localizedWorkflow.failedToStartRTKSurveyOnTheServer'));
      return;
    }

    dispatch(closeSurveySettingsPanel());
  };

export const toggleAntennaPositionFormat =
  (): AppThunk => (dispatch, getState) => {
    dispatch(
      setAntennaPositionFormat(
        isShowingAntennaPositionInECEF(getState())
          ? RTKAntennaPositionFormat.LON_LAT
          : RTKAntennaPositionFormat.ECEF
      )
    );
  };

/**
 * Restores the saved coordinate from a preset and sets it as the current antenna
 * position.
 *
 * @param presetId  the ID of the preset, for logging purposes
 * @param savedCoordinate  the saved coordinates in the preset
 */
export const restoreSavedCoordinateFromPreset =
  (
    presetId: string | undefined,
    savedCoordinate: RTKSavedCoordinate
  ): AppThunk =>
  async () => {
    try {
      // Set the saved coordinate as the current antenna position
      await messageHub.execute.setRTKAntennaPosition({
        position: savedCoordinate.positionECEF,
        accuracy: savedCoordinate.accuracy,
      });

      showNotification({
        message: i18n.t('localizedWorkflow.usingSavedCoordinate', {
          preset: presetId,
        }),
        semantics: MessageSemantics.SUCCESS,
      });
    } catch (error) {
      console.warn('Failed to set saved coordinate:', error);

      showNotification({
        message: i18n.t('localizedWorkflow.failedToUseSavedCoordinate'),
        semantics: MessageSemantics.ERROR,
      });
    }
  };

export const saveCurrentCoordinateForPreset =
  (presetId: string): AppThunk =>
  async (dispatch, getState) => {
    const state = getState();
    const { antenna, survey } = state.rtk.stats;

    if (!antenna.position || !antenna.positionECEF || !survey.accuracy) {
      showNotification({
        message: i18n.t(
          'localizedWorkflow.noValidCoordinateDataAvailableToSave'
        ),
        semantics: MessageSemantics.ERROR,
      });
      return;
    }

    const savedCoordinate = {
      position: antenna.position,
      positionECEF: antenna.positionECEF,
      accuracy: survey.accuracy,
      savedAt: Date.now(),
    };

    // Check if this exact coordinate is already the latest saved one
    const savedCoordinates = state.rtk.savedCoordinates[presetId] ?? [];
    if (savedCoordinates.length > 0) {
      const latest = savedCoordinates[0];
      if (
        latest &&
        isEqual(latest.positionECEF, savedCoordinate.positionECEF)
      ) {
        // Coordinate is already saved as the latest, do nothing
        return;
      }
    }

    dispatch(
      saveCoordinateForPreset({ presetId, coordinate: savedCoordinate })
    );

    let presetName = presetId;
    try {
      const presets: RTKConfigurationPreset[] =
        await messageHub.query.getRTKPresets();
      const preset = presets.find((p) => p.id === presetId);
      if (preset) {
        presetName = preset.title;
      }
    } catch (error) {
      console.warn('Failed to fetch RTK presets:', error);
    }

    showNotification({
      message: i18n.t('localizedWorkflow.savedCoordinate', {
        preset: presetName,
      }),
      semantics: MessageSemantics.SUCCESS,
    });
  };

/**
 * Saves the current antenna position for the given preset unless it is
 * already the latest saved coordinate of the preset.
 */
export const autosaveCurrentCoordinateForPreset =
  (presetId: string, positionECEF: ECEFCoordinate | undefined): AppThunk =>
  (dispatch, getState) => {
    if (
      shouldSaveCoordinate(
        positionECEF,
        getSavedCoordinates(getState()),
        presetId
      )
    ) {
      void dispatch(saveCurrentCoordinateForPreset(presetId));
    }
  };
