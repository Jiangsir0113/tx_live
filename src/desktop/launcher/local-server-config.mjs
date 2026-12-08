import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import JSON5 from 'json5';

import desktopI18n from './localization.mjs';

export const LOCAL_SERVER_HOST = '127.0.0.1';

const DEFAULT_BASE_PORT = 5000;
const MAX_BASE_PORT = 32767;

export const isLocalServerProfile = (value) =>
  value === 'real' || value === 'virtual';

const configForProfile = (profile) => ({
  PORT: DEFAULT_BASE_PORT,
  EXTENSIONS: {
    http_server: { host: LOCAL_SERVER_HOST },
    tcp: { host: LOCAL_SERVER_HOST },
    udp: { enabled: false },
    ssdp: { enabled: false },
    webui: { public: false },
    mavlink: { enabled: false },
    crazyflie: { enabled: false },
    rtk: { add_serial_ports: false },
    virtual_uavs: {
      enabled: profile === 'virtual',
      count: 1,
      delay: 0.2,
      id_format: '{0:03}',
      origin: [18.915125, 47.486305, 215],
      orientation: 59,
      takeoff_area: { type: 'grid', spacing: 5 },
    },
  },
});

async function ensureProfileConfig(directory, profile) {
  const filename =
    profile === 'virtual' ? 'skybrush-virtual.jsonc' : 'skybrush.jsonc';
  const configPath = path.join(directory, filename);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(
      configPath,
      JSON.stringify(configForProfile(profile), null, 2) + '\n',
      { flag: 'wx', mode: 0o600 }
    );
  } catch (error) {
    if (error.code !== 'EEXIST') {
      throw error;
    }
  }
  return configPath;
}

const argument = /^(?:(--config|--port|--log-style)(?:=(.*))?|(-c|-p)(.*))$/u;

function splitArguments(args) {
  const remaining = [];
  let config;
  let basePort;

  for (let index = 0; index < args.length; index++) {
    const item = args[index];
    if (typeof item !== 'string' || item === '--') {
      throw new Error(
        desktopI18n.t('localizedShell.localServerInvalidArguments')
      );
    }

    const match = argument.exec(item);
    if (!match) {
      remaining.push(item);
      continue;
    }

    const [, long, longValue, short, shortValue] = match;
    const name = long ?? short;
    const value = longValue ?? (shortValue || args[++index]);
    if (typeof value !== 'string' || !value || value.startsWith('--')) {
      throw new Error(
        desktopI18n.t('localizedShell.localServerInvalidArguments')
      );
    }

    if (name === '--config' || name === '-c') {
      config = value;
    } else if (name === '--port' || name === '-p') {
      basePort = value;
    }
  }

  return { remaining, config, basePort };
}

function checkPort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidPort', { port: value })
    );
  }
  return port;
}

const isJsonConfig = (filename) => /\.json[5c]?$/iu.test(filename);

async function readConfig(configPath) {
  let config;
  try {
    const source = await readFile(configPath, 'utf8');
    config = JSON5.parse(source.replace(/^\s*#.*$/gmu, ''));
  } catch (error) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidConfig', {
        path: configPath,
      }),
      { cause: error }
    );
  }
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidConfig', {
        path: configPath,
      })
    );
  }
  return config;
}

export async function resolveLocalServerLaunch(
  directory,
  executablePath,
  bundled,
  { args = [], port, protocol = 'tcp', profile, isSecure }
) {
  if (!Array.isArray(args) || (protocol !== 'tcp' && protocol !== 'ws')) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidArguments')
    );
  }
  if (profile !== undefined && !isLocalServerProfile(profile)) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidArguments')
    );
  }

  const parsed = splitArguments(args);
  const cwd = path.dirname(executablePath);
  const selectedProfile = parsed.config
    ? null
    : (profile ?? (bundled ? 'real' : null));
  const configPath = parsed.config
    ? path.resolve(cwd, parsed.config)
    : selectedProfile
      ? await ensureProfileConfig(directory, selectedProfile)
      : null;

  // The Server owns port derivation for formats that Live cannot inspect.
  // A selected connection port still identifies the listener to probe.
  const opaqueConfig = Boolean(configPath && !isJsonConfig(configPath));
  const config =
    configPath && !opaqueConfig ? await readConfig(configPath) : {};
  const explicitServicePort =
    protocol === 'tcp'
      ? config.EXTENSIONS?.tcp?.port
      : config.EXTENSIONS?.http_server?.port;
  const requestedBase =
    opaqueConfig || port === undefined || explicitServicePort !== undefined
      ? undefined
      : checkPort(port) - (protocol === 'tcp' ? 1 : 0);
  const basePort =
    opaqueConfig && parsed.basePort === undefined
      ? null
      : checkPort(
          parsed.basePort ?? requestedBase ?? config.PORT ?? DEFAULT_BASE_PORT
        );
  if (basePort !== null && basePort > MAX_BASE_PORT) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerInvalidBasePort', {
        port: basePort,
        max: MAX_BASE_PORT,
      })
    );
  }
  const fallbackBase = basePort ?? DEFAULT_BASE_PORT;
  const httpPort = checkPort(
    (opaqueConfig && protocol === 'ws' ? port : undefined) ??
      config.EXTENSIONS?.http_server?.port ??
      fallbackBase
  );
  const tcpPort = checkPort(
    (opaqueConfig && protocol === 'tcp' ? port : undefined) ??
      config.EXTENSIONS?.tcp?.port ??
      fallbackBase + 1
  );
  const secure = Boolean(
    isSecure ||
    (config.EXTENSIONS?.http_server?.certfile &&
      config.EXTENSIONS?.http_server?.keyfile)
  );
  const httpUrl = `${secure ? 'https' : 'http'}://${LOCAL_SERVER_HOST}:${httpPort}`;
  const route = config.EXTENSIONS?.webui?.route ?? '/webui';
  const webuiPath =
    typeof route === 'string' &&
    /^\/(?:[\w.-]+(?:\/[\w.-]+)*)?\/?$/u.test(route)
      ? route.replace(/\/+$/u, '')
      : '/webui';

  return {
    executablePath,
    bundled,
    cwd,
    args: [
      ...parsed.remaining,
      '--log-style',
      'json',
      ...(basePort === null ? [] : ['--port', String(basePort)]),
      ...(configPath ? ['--config', configPath] : []),
    ],
    configPath,
    opaqueConfig,
    profile: selectedProfile,
    basePort,
    httpPort,
    tcpPort,
    httpUrl,
    webuiPath,
    protocol,
  };
}
