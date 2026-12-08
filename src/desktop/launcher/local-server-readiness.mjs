import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createConnection, createServer } from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

import { io } from 'socket.io-client';

import { LOCAL_SERVER_HOST } from './local-server-config.mjs';
import desktopI18n from './localization.mjs';

const run = promisify(execFile);
const PROBE_TIMEOUT = 800;
const waitToRetry = (signal) =>
  delay(150, undefined, { signal }).catch((error) => {
    signal.throwIfAborted();
    throw error;
  });

function checkAvailablePort(port) {
  return new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once('error', (error) => {
      reject(
        error.code === 'EADDRINUSE'
          ? new Error(
              desktopI18n.t('localizedShell.localServerPortInUse', { port })
            )
          : error
      );
    });
    listener.listen({ host: LOCAL_SERVER_HOST, port, exclusive: true }, () => {
      listener.close(resolve);
    });
  });
}

export async function checkLocalServerPorts({
  httpPort,
  tcpPort,
  protocol,
  bundled,
  opaqueConfig,
}) {
  const checkBoth = bundled && !opaqueConfig;
  if (checkBoth && httpPort === tcpPort) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerPortInUse', { port: httpPort })
    );
  }

  const ports = checkBoth
    ? [httpPort, tcpPort]
    : [protocol === 'ws' ? httpPort : tcpPort];
  await Promise.all(ports.map(checkAvailablePort));
}

async function ownsWindowsPort(port, pid) {
  const app = path.join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'netstat.exe'
  );
  const { stdout } = await run(app, ['-ano', '-p', 'tcp'], {
    windowsHide: true,
    timeout: 2000,
  });
  const addresses = [
    `${LOCAL_SERVER_HOST}:${port}`,
    `0.0.0.0:${port}`,
    `[::]:${port}`,
  ];

  return stdout.split(/\r?\n/u).some((line) => {
    const [protocol, local, remote, , owner] = line.trim().split(/\s+/u);
    // A listening socket has no remote port. This avoids depending on the
    // locale of the text in the Windows connection-state column.
    return (
      protocol === 'TCP' &&
      addresses.includes(local) &&
      remote.endsWith(':0') &&
      Number(owner) === pid
    );
  });
}

function openFlockwaveTransport(plan, onMessage, onClose) {
  if (plan.protocol === 'ws') {
    const socket = io(plan.httpUrl, {
      autoConnect: false,
      forceNew: true,
      reconnection: false,
    });
    socket.on('fw', onMessage);
    socket.once('connect_error', onClose);
    socket.once('disconnect', onClose);
    return {
      start: (messages) => {
        socket.once('connect', () => {
          messages.forEach((message) => socket.emit('fw', message));
        });
        socket.connect();
      },
      close: () => socket.disconnect(),
    };
  }

  const socket = createConnection({
    host: LOCAL_SERVER_HOST,
    port: plan.tcpPort,
  });
  let pending = '';
  socket.setEncoding('utf8');
  socket.on('data', (data) => {
    pending += data;
    if (pending.length > 1024 * 1024) {
      onClose();
      return;
    }
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) {
      try {
        onMessage(JSON.parse(line));
      } catch {
        onClose();
      }
    }
  });
  socket.once('error', onClose);
  socket.once('close', onClose);
  return {
    start: (messages) => {
      socket.once('connect', () => {
        socket.write(
          messages.map((message) => JSON.stringify(message)).join('\n') + '\n'
        );
      });
    },
    close: () => socket.destroy(),
  };
}

function queryFlockwave(plan, signal) {
  return new Promise((resolve) => {
    const requests = ['SYS-VER', 'SYS-PORTS'].map((type) => ({
      '$fw.version': '1.0',
      id: randomUUID(),
      body: { type },
    }));
    let version;
    let ports;
    let finished = false;

    const finish = () => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      transport.close();
      resolve(version ? { version, ports } : null);
    };
    const transport = openFlockwaveTransport(
      plan,
      (message) => {
        if (
          message?.refs === requests[0].id &&
          message.body?.type === 'SYS-VER' &&
          typeof message.body.version === 'string'
        ) {
          version = message.body.version;
        } else if (
          message?.refs === requests[1].id &&
          message.body?.type === 'SYS-PORTS'
        ) {
          ports = message.body.ports;
        }
        if (version && ports) {
          finish();
        }
      },
      finish
    );
    const timer = setTimeout(finish, PROBE_TIMEOUT);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) {
      finish();
    } else {
      transport.start(requests);
    }
  });
}

async function probeWebui(url, signal) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(PROBE_TIMEOUT)]),
    });
    // The state endpoint verifies that this is WebUI, not just an HTTP listener.
    const state = response.ok ? await response.json() : null;
    return typeof state?.canSaveConfig === 'boolean';
  } catch {
    return false;
  }
}

const validPort = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 65535;

export async function waitForLocalServer(plan, pid, timeout, signal) {
  const deadline = Date.now() + timeout;
  const port = plan.protocol === 'ws' ? plan.httpPort : plan.tcpPort;
  const checkOwner = plan.bundled && process.platform === 'win32';
  let reply;

  while (Date.now() < deadline) {
    signal.throwIfAborted();
    if (!checkOwner || (await ownsWindowsPort(port, pid))) {
      reply = await queryFlockwave(plan, signal);
      if (reply) {
        break;
      }
    }
    await waitToRetry(signal);
  }

  signal.throwIfAborted();
  if (!reply) {
    throw new Error(
      desktopI18n.t('localizedShell.localServerReadinessTimedOut', { port })
    );
  }

  const httpPort = validPort(reply.ports?.http)
    ? reply.ports.http
    : reply.ports || (plan.opaqueConfig && plan.protocol === 'tcp')
      ? null
      : plan.httpPort;
  const tcpPort = validPort(reply.ports?.tcp) ? reply.ports.tcp : plan.tcpPort;
  const httpUrl = httpPort ? new URL(plan.httpUrl) : null;
  if (httpUrl) {
    httpUrl.port = String(httpPort);
  }

  let webuiReady = false;
  const webuiDeadline = Date.now() + 1500;
  if (httpUrl) {
    do {
      if (
        (!checkOwner || (await ownsWindowsPort(httpPort, pid))) &&
        (await probeWebui(
          new URL(`${plan.webuiPath}/api/state`, httpUrl),
          signal
        ))
      ) {
        webuiReady = true;
        break;
      }
      signal.throwIfAborted();
      await waitToRetry(signal);
    } while (Date.now() < webuiDeadline);
  }

  return {
    httpPort,
    tcpPort,
    httpUrl: httpUrl?.origin ?? null,
    webuiReady,
    webuiUrl: webuiReady
      ? new URL(`${plan.webuiPath}/extensions`, httpUrl).href
      : null,
  };
}
