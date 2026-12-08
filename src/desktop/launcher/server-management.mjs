import { randomUUID } from 'node:crypto';

import { BrowserWindow, ipcMain, session } from 'electron';

import {
  serverManagementContextChanged,
  serverManagementWindowArgument,
} from '../server-management-channels.mjs';
import * as localServer from './local-server.mjs';
import desktopI18n from './localization.mjs';
import { getMainWindow } from './main-window.mjs';
import {
  getManagementPageUrl,
  getServerManagementRequest,
  isSameManagementEndpoint,
} from './server-management-api.mjs';

const requestTimeout = 10_000;
let managementWindow;
let managementRendererUrl;
let liveRendererOrigin;
let originalWindow;
let webuiSession;
let context = {
  target: null,
  readonly: false,
  useLocalServer: true,
  language: undefined,
};
let requests = new AbortController();

const managementError = (name, options) =>
  new Error(desktopI18n.t(`serverManagementDesktop.${name}`, options));

const verifyManagementPage = (value) => {
  const page = getManagementPageUrl(value);
  if (page.origin === liveRendererOrigin) {
    throw managementError('invalidTarget');
  }
  return page;
};

const closeOriginalWindow = () => {
  if (originalWindow && !originalWindow.isDestroyed()) {
    originalWindow.destroy();
  }
  originalWindow = undefined;
};

const getManagedWebUiUrl = (status) => {
  if (status.state !== 'running' || !status.webuiReady || !status.webuiUrl) {
    return null;
  }
  try {
    return verifyManagementPage(status.webuiUrl).href;
  } catch {
    return null;
  }
};

const getEffectiveTarget = (status) => {
  const { target, useLocalServer, readonly, language } = context;
  const url = useLocalServer ? getManagedWebUiUrl(status) : null;
  if (target) {
    return url && isSameManagementEndpoint(target.url, url)
      ? { ...target, url }
      : target;
  }
  return url ? { url, readonly, language } : null;
};

const getContext = () => {
  const status = localServer.getStatus();
  return {
    target: getEffectiveTarget(status),
    readonly: context.readonly,
    useLocalServer: context.useLocalServer,
    language: context.language,
    localServer: status,
  };
};

const notifyContextChanged = () => {
  if (managementWindow && !managementWindow.isDestroyed()) {
    managementWindow.webContents.send(serverManagementContextChanged);
  }
};

const invalidateWebUi = () => {
  requests.abort();
  requests = new AbortController();
  closeOriginalWindow();
  const previous = webuiSession;
  webuiSession = undefined;
  if (previous) {
    void Promise.allSettled([
      previous.session.closeAllConnections(),
      previous.session.clearStorageData(),
    ]);
  }
};

const replaceContext = (target, options = {}) => {
  const readonly = options.readonly === true || target?.readonly === true;
  const language = options.language ?? target?.language;
  if (
    language !== undefined &&
    (typeof language !== 'string' || !/^[-a-z\d]{1,35}$/i.test(language))
  ) {
    throw managementError('invalidLanguage');
  }

  let verifiedTarget = null;
  if (target != null) {
    try {
      verifiedTarget = {
        url: verifyManagementPage(target.url).href,
        connectionId:
          typeof target.connectionId === 'string'
            ? target.connectionId
            : undefined,
        readonly,
        language,
      };
    } catch {
      throw managementError('invalidTarget');
    }
  }

  const useLocalServer = options.useLocalServer !== false;
  const previous = context;
  if (
    previous.target?.url !== verifiedTarget?.url ||
    previous.target?.connectionId !== verifiedTarget?.connectionId ||
    previous.readonly !== readonly ||
    previous.useLocalServer !== useLocalServer
  ) {
    invalidateWebUi();
  }
  context = { target: verifiedTarget, readonly, language, useLocalServer };
  notifyContextChanged();
};

const requireWritable = () => {
  if (context.readonly) {
    throw managementError('readonly');
  }
};

const requireLocalServerControl = () => {
  requireWritable();
  if (!context.useLocalServer) {
    throw managementError('external');
  }
  if (context.target) {
    const { httpUrl } = localServer.getStatus();
    if (
      !httpUrl ||
      !isSameManagementEndpoint(
        context.target.url,
        new URL('/extensions', httpUrl).href
      )
    ) {
      throw managementError('external');
    }
  }
};

const requireManagementPage = () => {
  const target = getEffectiveTarget(localServer.getStatus());
  if (!target) {
    throw managementError('unavailable');
  }

  try {
    return verifyManagementPage(target.url);
  } catch {
    throw managementError('invalidTarget');
  }
};

const getWebuiSession = (page) => {
  if (webuiSession?.origin === page.origin) {
    return webuiSession.session;
  }

  const webui = session.fromPartition(`tx-server-webui:${randomUUID()}`);
  const isolatedSession = { session: webui, origin: page.origin };
  webuiSession = isolatedSession;
  webui.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  );
  webui.setPermissionCheckHandler(() => false);
  webui.webRequest.onBeforeRequest(
    { urls: ['<all_urls>'] },
    ({ url }, callback) =>
      callback({
        cancel:
          webuiSession !== isolatedSession ||
          new URL(url).origin !== page.origin,
      })
  );
  webui.on('will-download', (event, item) => {
    const url = new URL(item.getURL());
    const prefix = page.pathname.slice(0, -'/extensions'.length);
    if (
      webuiSession !== isolatedSession ||
      url.origin !== page.origin ||
      ![
        `${prefix}/config/full.json`,
        `${prefix}/config/compact.json`,
        `${prefix}/config/full.toml`,
        `${prefix}/config/compact.toml`,
      ].includes(url.pathname)
    ) {
      event.preventDefault();
    }
  });
  return webui;
};

const requireSameOrigin = (event, origin) => {
  if (new URL(event.url).origin !== origin) {
    event.preventDefault();
  }
};

const openOriginal = async () => {
  requireWritable();
  const page = requireManagementPage();
  if (originalWindow && !originalWindow.isDestroyed()) {
    originalWindow.focus();
    return;
  }

  const window = new BrowserWindow({
    parent: managementWindow,
    show: false,
    width: 1100,
    height: 780,
    autoHideMenuBar: true,
    webPreferences: {
      session: getWebuiSession(page),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  });
  originalWindow = window;
  window.removeMenu();
  window.once('closed', () => {
    if (originalWindow === window) {
      originalWindow = undefined;
    }
  });

  const contents = window.webContents;
  // The app framework routes navigation from unmanaged hosts to the system
  // browser. The WebUI also needs its own same-origin form and redirect policy.
  contents.removeAllListeners('will-navigate');
  contents.on('will-frame-navigate', (event) =>
    requireSameOrigin(event, page.origin)
  );
  contents.on('will-redirect', (event) =>
    requireSameOrigin(event, page.origin)
  );
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', (event) => event.preventDefault());

  try {
    await window.loadURL(page.href);
    if (!window.isDestroyed()) {
      window.show();
    }
  } catch (error) {
    if (!window.isDestroyed()) {
      window.destroy();
      throw error;
    }
  }
};

const requestWebUi = async (request) => {
  const page = requireManagementPage();
  const { url, options, text } = getServerManagementRequest(page, request);
  if (options.method === 'POST') {
    requireWritable();
  }

  const currentRequests = requests;
  const signal = AbortSignal.any([
    currentRequests.signal,
    AbortSignal.timeout(requestTimeout),
  ]);
  const response = await getWebuiSession(page).fetch(url.href, {
    ...options,
    credentials: 'include',
    redirect: 'error',
    signal,
  });
  if (!response.ok) {
    throw managementError('requestFailed', { status: response.status });
  }
  const result = text ? await response.text() : await response.json();
  currentRequests.signal.throwIfAborted();
  return result;
};

const getLivePage = (window, liveRendererUrl) => {
  const url = new URL(window.webContents.getURL());
  const expected = new URL(liveRendererUrl);
  if (
    url.protocol !== expected.protocol ||
    url.origin !== expected.origin ||
    url.pathname !== expected.pathname ||
    url.searchParams.has('serverManagement')
  ) {
    throw managementError('invalidLivePage');
  }
  return url;
};

const openManagementWindow = async ({ url, preload }) => {
  if (managementWindow && !managementWindow.isDestroyed()) {
    managementWindow.focus();
    return;
  }

  const parent = getMainWindow();
  if (!parent) {
    throw managementError('invalidLivePage');
  }

  const page = getLivePage(parent, url);
  page.search = '';
  page.hash = '';
  page.searchParams.set('serverManagement', '1');

  const window = new BrowserWindow({
    parent,
    title: desktopI18n.t('serverManagementDesktop.title'),
    show: false,
    width: 1100,
    height: 780,
    minWidth: 780,
    minHeight: 520,
    autoHideMenuBar: true,
    webPreferences: {
      preload,
      additionalArguments: [serverManagementWindowArgument],
      // The bundled Live preload uses Node for the trusted Live application.
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  });
  window.removeMenu();
  managementWindow = window;
  managementRendererUrl = page.href;
  window.once('closed', () => {
    if (managementWindow === window) {
      managementWindow = undefined;
      managementRendererUrl = undefined;
      invalidateWebUi();
    }
  });

  const contents = window.webContents;
  contents.removeAllListeners('will-navigate');
  contents.on('will-frame-navigate', (event) => event.preventDefault());
  contents.on('will-redirect', (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', (event) => event.preventDefault());

  try {
    await window.loadURL(page.href);
    if (!window.isDestroyed()) {
      window.show();
    }
  } catch (error) {
    if (!window.isDestroyed()) {
      window.destroy();
      throw error;
    }
  }
};

const fromManagedRenderer =
  (handler) =>
  (event, ...args) => {
    if (
      !managementWindow ||
      event.sender !== managementWindow.webContents ||
      event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame?.url !== managementRendererUrl
    ) {
      throw managementError('invalidSender');
    }
    return handler(...args);
  };

const fromMainRenderer =
  (liveRendererUrl, handler) =>
  (event, ...args) => {
    const window = getMainWindow();
    if (
      !window ||
      event.sender !== window.webContents ||
      event.senderFrame !== event.sender.mainFrame
    ) {
      throw managementError('invalidSender');
    }
    getLivePage(window, liveRendererUrl);
    return handler(...args);
  };

const startLocalServer = async (options = {}) => {
  requireLocalServerControl();
  const { profile, port, protocol, forceRestart } = options;
  if (
    (profile === undefined
      ? forceRestart !== true || localServer.getStatus().state !== 'running'
      : !['virtual', 'real'].includes(profile)) ||
    (port !== undefined &&
      (!Number.isInteger(port) || port < 1 || port > 65535)) ||
    (protocol !== undefined && !['tcp', 'ws'].includes(protocol)) ||
    (forceRestart !== undefined && typeof forceRestart !== 'boolean')
  ) {
    throw managementError('invalidLaunchOptions');
  }
  invalidateWebUi();
  try {
    return await localServer.ensureRunning({
      profile,
      ...(port === undefined ? {} : { port }),
      ...(protocol === undefined ? {} : { protocol }),
      forceRestart,
    });
  } finally {
    notifyContextChanged();
  }
};

const stopLocalServer = async () => {
  requireLocalServerControl();
  invalidateWebUi();
  try {
    await localServer.terminate();
  } finally {
    notifyContextChanged();
  }
  return localServer.getStatus();
};

export const setupServerManagementIpc = (rendererLocation) => {
  // The original WebUI must never share Live's development certificate exception.
  liveRendererOrigin = new URL(rendererLocation.url).origin;
  let previousManagedUrl = getManagedWebUiUrl(localServer.getStatus());
  localServer.onStatusChanged((status) => {
    const managedUrl = getManagedWebUiUrl(status);
    const targetUrl = context.target?.url;
    if (
      context.useLocalServer &&
      previousManagedUrl !== managedUrl &&
      (!targetUrl ||
        (previousManagedUrl &&
          isSameManagementEndpoint(targetUrl, previousManagedUrl)) ||
        (managedUrl && isSameManagementEndpoint(targetUrl, managedUrl)))
    ) {
      invalidateWebUi();
    }
    previousManagedUrl = managedUrl;
    notifyContextChanged();
  });

  ipcMain.handle(
    'localServer.getStatus',
    fromMainRenderer(rendererLocation.url, () => localServer.getStatus())
  );
  ipcMain.handle(
    'serverManagement.open',
    fromMainRenderer(rendererLocation.url, async (target, options) => {
      replaceContext(target, options);
      await openManagementWindow(rendererLocation);
    })
  );
  ipcMain.handle(
    'serverManagement.updateTarget',
    fromMainRenderer(rendererLocation.url, replaceContext)
  );
  ipcMain.handle(
    'serverManagement.getContext',
    fromManagedRenderer(getContext)
  );
  ipcMain.handle('serverManagement.request', fromManagedRenderer(requestWebUi));
  ipcMain.handle(
    'serverManagement.openOriginal',
    fromManagedRenderer(openOriginal)
  );
  ipcMain.handle(
    'serverManagement.getLocalServerStatus',
    fromManagedRenderer(() => localServer.getStatus())
  );
  ipcMain.handle(
    'serverManagement.startLocalServer',
    fromManagedRenderer(startLocalServer)
  );
  ipcMain.handle(
    'serverManagement.stopLocalServer',
    fromManagedRenderer(stopLocalServer)
  );
};
