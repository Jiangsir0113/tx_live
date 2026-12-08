import { execFile, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';

import { app, dialog } from 'electron';
import ElectronStore from 'electron-store';
import ndjson from 'ndjson';
import pTimeout from 'p-timeout';
import which from 'which';

import getApplicationFolder from './app-folder.mjs';
import {
  LOCAL_SERVER_HOST,
  isLocalServerProfile,
  resolveLocalServerLaunch,
} from './local-server-config.mjs';
import {
  checkLocalServerPorts,
  waitForLocalServer,
} from './local-server-readiness.mjs';
import desktopI18n from './localization.mjs';

import makeEventProxy from '../event-proxy.mjs';
import { isMac, isWindows } from '../platform.mjs';

const events = makeEventProxy('localServer');
const stateEvents = new EventEmitter();
const run = promisify(execFile);

const STATUS_CONTROL_C_EXIT = 0xc000013a;
const DEFAULT_START_TIMEOUT = 15000;
const STOP_TIMEOUT = 3500;

let localServerPath;
let instance;
let queue = Promise.resolve();
let profileStore;
let quitting = false;
let quitAfterStop = false;
let recentLogs = [];

let status = {
  state: 'stopped',
  executablePath: null,
  bundled: false,
  pid: null,
  configPath: null,
  profile: null,
  host: LOCAL_SERVER_HOST,
  basePort: null,
  httpPort: null,
  tcpPort: null,
  httpUrl: null,
  webuiReady: false,
  webuiUrl: null,
  error: null,
};

const endsWith = (string, target) =>
  string.slice(string.length - target.length) === target;

/**
 * Returns an array containing the names of all directories to scan on
 * the system when looking for the server executable, _in addition to_ the
 * system path.
 *
 * These directories are derived from the current installed location of
 * the application, with a few platform-specific tweaks.
 *
 * @return {string[]}  the names of the directories to search for the local
 *         Skybrush server executable, besides the system path and the
 *         directories added explicitly by the user in the settings
 */
function getPathsRelatedToAppLocation() {
  const appFolder = getApplicationFolder();
  const folders = [];

  if (isMac) {
    // First, search in /usr/local/opt/skybrush-server/current/bin, which is
    // the standard folder on macOS
    folders.push('/usr/local/opt/skybrush-server/current/bin');

    if (endsWith(appFolder, '.app/Contents/MacOS')) {
      // This is an .app bundle so let's search the Resources folder within
      // the bundle
      folders.push(path.resolve(path.dirname(appFolder), 'Resources'));
    } else {
      // Probably not an .app bundle so let's just assume that the server
      // might be in the same folder
      folders.push(appFolder);
    }
  } else {
    folders.push(appFolder);
  }

  // On Windows, we also look for the server one level higher for a folder
  // named "Skybrush Server". This allows us to find it when the server and
  // Live are installed in two folders in C:\Program Files, next to each
  // other. We also add "Program Files" and "Program Files (x86)" explicitly,
  // and also search in "%LOCALAPPDATA%\Programs"
  if (isWindows) {
    const SERVER_FOLDER_NAME = 'Skybrush Server';
    const rootFolders = [
      path.dirname(appFolder),
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA
        ? path.resolve(process.env.LOCALAPPDATA, 'Programs')
        : null,
    ];

    for (const folder of rootFolders) {
      if (typeof folder === 'string' && folder.length > 0) {
        folders.push(path.resolve(folder, SERVER_FOLDER_NAME));
      }
    }
  }

  return folders;
}

const pathsRelatedToAppLocation = Object.freeze(
  getPathsRelatedToAppLocation().filter(
    (x) => typeof x === 'string' && x.length > 0
  )
);

function getBundledExecutable() {
  if (isWindows && process.resourcesPath) {
    const executable = path.join(
      process.resourcesPath,
      'server',
      'skybrushd.exe'
    );
    return existsSync(executable) ? executable : null;
  }
  return null;
}

function settings() {
  profileStore ??= new ElectronStore({ name: 'local-server' });
  return profileStore;
}

function preferredProfile(executablePath, bundled) {
  if (bundled) {
    const value = settings().get('profile');
    return isLocalServerProfile(value) ? value : 'real';
  }

  const external = executablePath ? settings().get('externalProfile') : null;
  return external?.executablePath === executablePath &&
    isLocalServerProfile(external?.profile)
    ? external.profile
    : null;
}

export function getStatus() {
  const bundledPath = getBundledExecutable();
  const executablePath =
    status.executablePath ?? localServerPath ?? bundledPath;
  const bundled = Boolean(bundledPath && executablePath === bundledPath);

  return {
    ...status,
    executablePath,
    bundled,
    profile: status.executablePath
      ? status.profile
      : preferredProfile(executablePath, bundled),
    recentLogs: [...recentLogs],
  };
}

function updateStatus(patch) {
  status = { ...status, ...patch };
  const snapshot = getStatus();
  events.emit('emit', 'status', snapshot);
  stateEvents.emit('status', snapshot);
}

export function onStatusChanged(handler) {
  stateEvents.on('status', handler);
  return () => stateEvents.off('status', handler);
}

function enqueue(operation) {
  const result = queue.then(operation);
  queue = result.catch(() => {});
  return result;
}

function clearEndpoint() {
  return {
    pid: null,
    httpPort: null,
    tcpPort: null,
    httpUrl: null,
    webuiReady: false,
    webuiUrl: null,
  };
}

function showLog(item) {
  if (typeof item?.message !== 'string') {
    return;
  }

  recentLogs.push({
    message: item.message,
    levelname: typeof item.levelname === 'string' ? item.levelname : undefined,
    name: typeof item.name === 'string' ? item.name : undefined,
    id: typeof item.id === 'string' ? item.id : undefined,
  });
  if (recentLogs.length > 50) {
    recentLogs.shift();
  }
  events.emit('emit', 'log', item);
}

function createProcess(plan) {
  const { args, cwd, executablePath } = plan;
  const script = isWindows && /\.(?:bat|cmd)$/iu.test(executablePath);
  const spawnOptions = {
    cwd,
    stdio: ['ignore', 'inherit', 'pipe'],
    windowsHide: true,
  };
  let child;

  if (script) {
    const quote = (item) => {
      if (/["%\r\n]/u.test(item)) {
        throw new Error(
          desktopI18n.t('localizedShell.localServerInvalidArguments')
        );
      }
      return '"' + item + '"';
    };
    const command = [executablePath, ...args].map(quote).join(' ');
    child = spawn(
      process.env.ComSpec ?? 'cmd.exe',
      ['/D', '/S', '/V:OFF', '/C', '"' + command + '"'],
      { ...spawnOptions, windowsVerbatimArguments: true }
    );
  } else {
    child = spawn(executablePath, args, spawnOptions);
  }

  const controller = new AbortController();
  const active = {
    child,
    controller,
    plan,
    ready: false,
    stopping: false,
    script,
  };

  active.exited = new Promise((resolve) => {
    const done = (code, signal, spawnError) => {
      if (isWindows && code === STATUS_CONTROL_C_EXIT) {
        code = 0;
      }
      const reason =
        spawnError ??
        new Error(
          desktopI18n.t('localizedShell.localServerExitDetails', {
            detail: signal ?? code,
          })
        );
      controller.abort(reason);
      if (instance === active && !active.stopping && active.ready) {
        instance = undefined;
        updateStatus({
          state: 'failed',
          error: reason.message,
          ...clearEndpoint(),
        });
        events.emit('emit', 'exit', code, signal);
      }
      resolve();
    };

    child.once('error', (error) => {
      if (!child.pid) {
        done(null, null, error);
      } else {
        showLog({ levelname: 'ERROR', message: error.message });
      }
    });
    child.once('exit', (code, signal) => done(code, signal));
  });

  child.stderr
    .pipe(ndjson.parse({ strict: false }))
    .on('data', (item) => {
      if (instance === active) {
        showLog(item);
      }
    })
    .on('error', (error) => {
      if (instance === active) {
        showLog({
          levelname: 'ERROR',
          message: desktopI18n.t('localizedShell.serverOutputError', {
            message: error.message || String(error),
          }),
        });
      }
    });

  return active;
}

async function signalProcess(active, force) {
  const { child, script } = active;
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) {
    return;
  }

  if (isWindows && script) {
    // A batch launcher owns a wrapper and may have started child processes.
    const taskkill = path.join(
      process.env.SystemRoot ?? 'C:\\Windows',
      'System32',
      'taskkill.exe'
    );
    try {
      await run(
        taskkill,
        ['/PID', String(child.pid), '/T', ...(force ? ['/F'] : [])],
        { windowsHide: true, timeout: 2000 }
      );
    } catch {
      if (force) {
        child.kill('SIGKILL');
      }
    }
  } else {
    child.kill(force ? 'SIGKILL' : 'SIGTERM');
  }
}

async function stopInstance(active) {
  active.stopping = true;
  active.controller.abort();
  const waitForExit = (milliseconds) =>
    pTimeout(
      active.exited.then(() => true),
      {
        milliseconds,
        fallback: () => false,
      }
    );

  await signalProcess(active, false);
  if (!(await waitForExit(STOP_TIMEOUT))) {
    await signalProcess(active, true);
    if (!(await waitForExit(1500))) {
      throw new Error(desktopI18n.t('localizedShell.localServerStopTimedOut'));
    }
  }

  if (instance === active) {
    instance = undefined;
  }
}

/**
 * Search explicit user locations first, then the bundled executable, standard
 * installation locations, and PATH.
 */
export const search = async (paths = []) => {
  const searchDirectories = (directories) => {
    const validPaths = directories.filter(
      (folder) => typeof folder === 'string' && folder.length > 0
    );
    return validPaths.length > 0
      ? which.sync('skybrushd', {
          nothrow: true,
          path: validPaths.join(path.delimiter),
        })
      : null;
  };

  const candidate =
    searchDirectories(paths) ??
    getBundledExecutable() ??
    searchDirectories([
      ...pathsRelatedToAppLocation,
      ...(process.env.PATH ?? '').split(path.delimiter),
    ]);

  localServerPath = candidate ? path.resolve(candidate) : null;
  return localServerPath;
};

export const ensureRunning = (options = {}) =>
  enqueue(async () => {
    if (quitting) {
      throw new Error(desktopI18n.t('localizedShell.localServerAppClosing'));
    }

    let active;
    try {
      const executablePath = Array.isArray(options.searchPaths)
        ? await search(options.searchPaths)
        : localServerPath === undefined
          ? await search()
          : localServerPath;
      if (!executablePath) {
        throw new Error(desktopI18n.t('localizedShell.localServerNotFound'));
      }

      const previous = instance?.plan;
      const bundled = executablePath === getBundledExecutable();
      const preferred = preferredProfile(executablePath, bundled);
      const protocol = options.protocol ?? previous?.protocol;
      const args =
        options.args ??
        (options.forceRestart === true &&
        previous &&
        (options.profile === undefined || options.profile === previous.profile)
          ? instance.launchArgs
          : undefined);
      let inheritedPort;
      if (previous?.opaqueConfig) {
        if (args === instance.launchArgs) {
          inheritedPort =
            protocol === 'ws'
              ? (status.httpPort ?? previous.httpPort)
              : (status.tcpPort ?? previous.tcpPort);
        }
      } else if (previous) {
        inheritedPort = previous.basePort + (protocol === 'tcp' ? 1 : 0);
      }
      const plan = await resolveLocalServerLaunch(
        app.getPath('userData'),
        executablePath,
        bundled,
        {
          ...options,
          args,
          protocol,
          port: options.port ?? inheritedPort,
          profile: options.profile ?? preferred ?? undefined,
        }
      );
      const key = JSON.stringify([
        plan.executablePath,
        plan.args,
        plan.httpUrl,
        plan.tcpPort,
      ]);

      if (
        options.forceRestart !== true &&
        instance?.ready &&
        instance.key === key
      ) {
        const snapshot = getStatus();
        events.emit('emit', 'status', snapshot);
        return snapshot;
      }

      if (instance) {
        updateStatus({ state: 'stopping', ...clearEndpoint() });
        await stopInstance(instance);
      }

      recentLogs = [];
      updateStatus({
        state: 'starting',
        executablePath: plan.executablePath,
        bundled: plan.bundled,
        configPath: plan.configPath,
        profile: plan.profile,
        basePort: plan.basePort,
        error: null,
        ...clearEndpoint(),
      });
      await checkLocalServerPorts(plan);
      active = createProcess(plan);
      active.key = key;
      active.launchArgs = args;
      instance = active;

      const timeout =
        Number.isFinite(options.timeout) && options.timeout > 0
          ? Math.min(options.timeout, 60000)
          : DEFAULT_START_TIMEOUT;
      const endpoint = await waitForLocalServer(
        plan,
        active.child.pid,
        timeout,
        active.controller.signal
      );

      active.controller.signal.throwIfAborted();
      if (plan.profile && plan.bundled) {
        settings().set('profile', plan.profile);
      } else if (plan.profile) {
        settings().set('externalProfile', {
          executablePath: plan.executablePath,
          profile: plan.profile,
        });
      }

      active.ready = true;
      updateStatus({ state: 'running', pid: active.child.pid, ...endpoint });
      return getStatus();
    } catch (error) {
      if (active) {
        try {
          await stopInstance(active);
        } catch (stopError) {
          showLog({ levelname: 'ERROR', message: stopError.message });
        }
      }
      if (active?.cancelled) {
        return getStatus();
      }
      if (!instance?.ready || instance?.stopping) {
        updateStatus({
          state: 'failed',
          error: error.message,
          ...clearEndpoint(),
        });
      }
      throw error;
    }
  });

/**
 * Shows a dialog that allows the user to select a single directory that will be
 * scanned for the server executable.
 *
 * @param {string | null} defaultPath - the default path to open in the dialog,
 *        or null to use the system default
 * @param {import("electron").BrowserWindow} browserWindow - the browser window to
 *        show the dialog for
 * @return {Promise<string | null>} a promise that resolves to the selected path,
 *         or null if the user cancelled the dialog
 */
export const selectPath = async (defaultPath, browserWindow) => {
  const options = {
    title: desktopI18n.t('localizedShell.selectServerDirectory'),
    properties: ['openDirectory'],
  };

  if (typeof defaultPath === 'string') {
    options.defaultPath = defaultPath;
  }

  const { canceled, filePaths } = await dialog.showOpenDialog(
    browserWindow,
    options
  );

  return canceled ? null : filePaths[0];
};

/** Stops only the child process spawned by this Live process. */
export const terminate = () => {
  if (instance && !instance.ready) {
    instance.cancelled = true;
    updateStatus({ state: 'stopping', ...clearEndpoint() });
    instance.controller.abort(
      new Error(desktopI18n.t('localizedShell.localServerStartCancelled'))
    );
  }

  return enqueue(async () => {
    if (instance) {
      updateStatus({ state: 'stopping', ...clearEndpoint() });
      try {
        await stopInstance(instance);
      } catch (error) {
        updateStatus({ state: 'failed', error: error.message });
        throw error;
      }
    }
    updateStatus({ state: 'stopped', error: null, ...clearEndpoint() });
  });
};

export function stopBeforeQuit(event) {
  if (quitAfterStop) {
    return;
  }

  event.preventDefault();
  if (quitting) {
    return;
  }
  quitting = true;
  void terminate()
    .catch((error) => console.error(error))
    .finally(() => {
      quitAfterStop = true;
      app.quit();
    });
}
