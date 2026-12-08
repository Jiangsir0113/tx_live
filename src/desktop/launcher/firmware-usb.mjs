import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { app, dialog, ipcMain } from 'electron';

import desktopI18n from './localization.mjs';
import { getMainWindow } from './main-window.mjs';

const channel = 'firmwareUsb';
const approvalTimeout = 3 * 60 * 1000;

const failure = (error) => ({ status: 'failed', error });

const getWorkerExecutable = () => {
  const executable = app.isPackaged
    ? path.join(process.resourcesPath, 'server', 'skybrushd.exe')
    : path.resolve('dist-server', 'skybrushd', 'skybrushd.exe');
  return existsSync(executable) ? executable : undefined;
};

const runWorker = (executable, args, report) =>
  new Promise((resolve) => {
    const child = spawn(executable, ['--tx-apj', ...args], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const messages = [];
    const reader = createInterface({ input: child.stdout });
    reader.on('line', (line) => {
      try {
        const message = JSON.parse(line);
        if (message && typeof message.status === 'string') {
          messages.push(message);
          report?.(message);
        }
      } catch {
        // The final response check covers missing worker output.
      }
    });
    child.once('error', () => resolve([failure('runtime')]));
    child.once('close', () => resolve(messages));
  });

const normalizePorts = (ports) => {
  if (
    !Array.isArray(ports) ||
    ports.length < 1 ||
    !ports.every(
      (port) => typeof port === 'string' && /^COM[1-9]\d{0,3}$/u.test(port)
    ) ||
    new Set(ports).size !== ports.length
  ) {
    return undefined;
  }
  return [...ports].sort();
};

const isTrustedRenderer = (event, rendererUrl) => {
  const window = getMainWindow();
  if (
    !window ||
    event.sender !== window.webContents ||
    !event.senderFrame ||
    event.senderFrame !== event.sender.mainFrame
  ) {
    return false;
  }
  const actual = new URL(event.senderFrame.url);
  const expected = new URL(rendererUrl);
  return (
    actual.protocol === expected.protocol &&
    actual.origin === expected.origin &&
    actual.pathname === expected.pathname
  );
};

export const setupFirmwareUsbIpc = (rendererUrl) => {
  if (process.platform !== 'win32') {
    return;
  }

  let selectedFile;
  let approval;
  let pending = false;

  ipcMain.handle(channel, async (event, operation, requestedPorts) => {
    if (!isTrustedRenderer(event, rendererUrl)) {
      return [failure('sender')];
    }
    if (pending) {
      return [failure('busy')];
    }
    const executable = getWorkerExecutable();
    if (!executable) {
      return [failure('runtime')];
    }

    pending = true;
    try {
      const window = getMainWindow();
      switch (operation) {
        case 'ports':
          return await runWorker(executable, ['list']);
        case 'bundled':
        case 'choose': {
          let file;
          if (operation === 'bundled') {
            file = app.isPackaged
              ? path.join(process.resourcesPath, 'firmware', 'arducopter.apj')
              : path.resolve('server', 'firmware', 'arducopter.apj');
            if (!existsSync(file)) {
              return [failure('bundled')];
            }
          } else {
            const result = await dialog.showOpenDialog(window, {
              filters: [{ name: 'ArduPilot APJ', extensions: ['apj'] }],
              properties: ['openFile'],
            });
            file = result.filePaths[0];
            if (result.canceled || !file) {
              return [{ status: 'cancelled' }];
            }
          }
          selectedFile = undefined;
          approval = undefined;
          const messages = await runWorker(executable, ['inspect', file]);
          const inspected = messages.find(
            (message) => message.status === 'image'
          );
          if (inspected) {
            selectedFile = { path: file, sha256: inspected.image.sha256 };
            inspected.filename = path.basename(file);
          }
          return messages;
        }
        case 'check': {
          approval = undefined;
          const ports = normalizePorts(requestedPorts);
          if (!ports || !selectedFile) {
            return [failure('ports')];
          }
          const messages = await runWorker(executable, [
            'check',
            selectedFile.path,
            selectedFile.sha256,
            ...ports,
          ]);
          const finished = messages.find(
            (message) => message.status === 'finished'
          );
          if (finished?.failures === 0) {
            approval = { ports, expires: Date.now() + approvalTimeout };
          }
          return messages;
        }
        case 'update': {
          const ports = normalizePorts(requestedPorts);
          if (
            !ports ||
            !selectedFile ||
            !approval ||
            approval.expires < Date.now() ||
            ports.join(',') !== approval.ports.join(',')
          ) {
            return [failure('preflight')];
          }
          const confirmation = await dialog.showMessageBox(window, {
            type: 'warning',
            buttons: [
              desktopI18n.t('general.action.cancel'),
              desktopI18n.t('firmwareUsb.start'),
            ],
            defaultId: 0,
            cancelId: 0,
            message: desktopI18n.t('firmwareUsb.confirm', {
              ports: ports.join(', '),
            }),
            detail: desktopI18n.t('firmwareUsb.confirmDetail'),
          });
          if (confirmation.response !== 1) {
            return [{ status: 'cancelled' }];
          }
          if (window.isDestroyed()) {
            return [failure('sender')];
          }
          approval = undefined;

          const preventClosing = (event) => event.preventDefault();
          app.on('before-quit', preventClosing);
          window.on('close', preventClosing);
          try {
            return await runWorker(
              executable,
              ['update', selectedFile.path, selectedFile.sha256, ...ports],
              (message) => {
                if (!event.sender.isDestroyed()) {
                  event.sender.send(`${channel}.progress`, message);
                }
              }
            );
          } finally {
            window.off('close', preventClosing);
            app.off('before-quit', preventClosing);
          }
        }
        default:
          return [failure('unsupported')];
      }
    } finally {
      pending = false;
    }
  });
};
