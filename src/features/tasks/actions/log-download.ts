import i18n from '~/i18n';
import { errorToString } from '~/error-handling';
import { showNotification } from '~/features/snackbar/actions';
import { MessageSemantics } from '~/features/snackbar/types';
import type { ProgressStatus } from '~/flockwave/messages';
import messageHub from '~/message-hub';
import type { FlightLog } from '~/model/flight-logs';
import { convertFlightLogToBlob } from '~/model/flight-logs';
import type { AppThunk } from '~/store/reducers';
import { writeBlobToFile } from '~/utils/filesystem';

import { writeTaskPayload } from '../payload-store';
import { _completeTask, _failTask, _setTaskProgress } from '../slice';
import type { LogDownloadTaskSpec, StartOptions } from '../types';
import { getTaskKey } from '../utils';

const saveLogToFile = (log: FlightLog) => {
  const { filename, blob } = convertFlightLogToBlob(log);
  void writeBlobToFile(blob, filename);
};

export const runLogDownloadTask =
  (
    spec: LogDownloadTaskSpec,
    { retry }: { retry: () => void },
    { silent = false }: StartOptions = {}
  ): AppThunk<Promise<void>> =>
  async (dispatch) => {
    const { uavId, params } = spec;
    const { logId } = params;
    const key = getTaskKey(spec);

    const onProgress = ({ progress }: ProgressStatus) => {
      dispatch(_setTaskProgress({ key, progress }));
    };

    try {
      const log = await messageHub.query.getFlightLog(uavId, logId, {
        onProgress,
      });
      const hash = await writeTaskPayload(log);
      dispatch(_completeTask({ key, result: { hash } }));
      if (!silent) {
        showNotification({
          message: i18n.t('localizedWorkflow.flightLogDownloaded', {
            logId,
            uavId,
          }),
          semantics: MessageSemantics.SUCCESS,
          buttons: [
            {
              label: i18n.t('general.action.save'),
              action: () => saveLogToFile(log),
            },
          ],
          timeout: 20000,
          topic: key,
        });
      }
    } catch (error: unknown) {
      const errorMessage = errorToString(error);
      dispatch(_failTask({ key, error: errorMessage }));
      if (!silent) {
        showNotification({
          message: i18n.t('localizedWorkflow.flightLogDownloadFailed', {
            logId,
            uavId,
            error: errorMessage,
          }),
          semantics: MessageSemantics.ERROR,
          buttons: [{ label: i18n.t('general.action.retry'), action: retry }],
          timeout: 20000,
          topic: key,
        });
      }
    }
  };
