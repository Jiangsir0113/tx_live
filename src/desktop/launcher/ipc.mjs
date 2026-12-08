import { Menu } from 'electron';
import { ipcMain as ipc } from 'electron-better-ipc';

import getApplicationFolder from './app-folder.mjs';
import createAppMenu from './app-menu.mjs';
import { setupFirmwareUsbIpc } from './firmware-usb.mjs';
import {
  openPath,
  readBufferFromFile,
  removeTemporaryFile,
  writeBufferToFile,
  writeBufferToTemporaryFile,
} from './filesystem.mjs';
import * as localServer from './local-server.mjs';
import desktopI18n from './localization.mjs';
import * as powerSaving from './power-saving.mjs';
import { setupServerManagementIpc } from './server-management.mjs';
import { setUIScale } from './ui-scale.mjs';
import { isMac } from '../platform.mjs';

const setupIpc = (rendererLocation) => {
  setupFirmwareUsbIpc(rendererLocation.url);
  setupServerManagementIpc(rendererLocation);
  ipc.answerRenderer('getApplicationFolder', getApplicationFolder);
  ipc.answerRenderer('localServer.ensureRunning', localServer.ensureRunning);
  ipc.answerRenderer('localServer.search', localServer.search);
  ipc.answerRenderer('localServer.selectPath', localServer.selectPath);
  ipc.answerRenderer('localServer.terminate', localServer.terminate);
  ipc.answerRenderer('openPath', openPath);
  ipc.answerRenderer('readBufferFromFile', readBufferFromFile);
  ipc.answerRenderer('removeTemporaryFile', removeTemporaryFile);
  ipc.answerRenderer('setLanguage', async (language) => {
    if (typeof language === 'string' && desktopI18n.language !== language) {
      await desktopI18n.changeLanguage(language);
      if (isMac) {
        Menu.setApplicationMenu(createAppMenu());
      }
    }
  });
  ipc.answerRenderer('setUIScale', setUIScale);
  ipc.answerRenderer('writeBufferToFile', writeBufferToFile);
  ipc.answerRenderer('writeBufferToTemporaryFile', writeBufferToTemporaryFile);
  ipc.answerRenderer(
    'powerSaving.setSleepModePrevented',
    powerSaving.setSleepModePrevented
  );
};

export default setupIpc;
