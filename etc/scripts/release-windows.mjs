import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const serverOutput = path.join(root, 'dist-server', 'skybrushd');
const python = '3.14.10';
const pyInstaller = '6.22.3';
const electronBuilder = '26.18.0';
const serverBaseline = '0f643977a95ad2393a28041d3fdb471957e8fee5';

const run = (file, args, capture = false) =>
  execFileSync(file, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    windowsHide: true,
  });

const writeMetadata = (filename, data) => {
  writeFileSync(filename, JSON.stringify(data, null, 2) + '\n');
};

const buildServer = () => {
  run('uv.exe', [
    'run',
    '--project',
    'server',
    '--locked',
    '--no-dev',
    '--python',
    python,
    '--with',
    `pyinstaller==${pyInstaller}`,
    '--',
    'python',
    '-m',
    'PyInstaller',
    '--noconfirm',
    '--distpath',
    'dist-server',
    '--workpath',
    'dist-server/work',
    'etc/packaging/skybrushd.spec',
  ]);

  const version = run(
    path.join(serverOutput, 'skybrushd.exe'),
    ['--version'],
    true
  ).trim();
  copyFileSync(
    path.join(root, 'server', 'LICENSE.txt'),
    path.join(serverOutput, 'LICENSE.txt')
  );
  const metadata = {
    version,
    source: 'https://github.com/Jiangsir0113/tx-skybrush-server',
    sourceBaseline: serverBaseline,
    python,
    pyInstaller,
    uv: run('uv.exe', ['--version'], true).trim(),
  };
  writeMetadata(path.join(serverOutput, 'build-info.json'), metadata);
  return metadata;
};

const buildInstaller = async (server) => {
  const npm = process.env.npm_execpath;
  if (!npm) {
    throw new Error('Start this build with npm run package:win.');
  }

  run(process.execPath, [npm, 'run', 'bundle:electron']);
  run(process.execPath, [
    npm,
    'exec',
    '--yes',
    `--package=electron-builder@${electronBuilder}`,
    '--',
    'electron-builder',
    '--win',
    'nsis',
    '--x64',
    '--publish',
    'never',
  ]);

  const { version } = JSON.parse(
    readFileSync(path.join(root, 'package.json'), 'utf8')
  );
  const installer = `TX-Live-${version}-server-win-x64-setup.exe`;
  const output = path.join(root, 'dist');
  const sha256 = createHash('sha256');
  for await (const chunk of createReadStream(path.join(output, installer))) {
    sha256.update(chunk);
  }

  writeMetadata(path.join(output, `${installer}.json`), {
    installer,
    sha256: sha256.digest('hex'),
    live: {
      version,
      revision: run('git.exe', ['rev-parse', 'HEAD'], true).trim(),
      dirty: Boolean(run('git.exe', ['status', '--porcelain'], true).trim()),
    },
    server,
    node: process.version,
    electronBuilder,
  });
};

const mode = process.argv[2];
if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Build the Windows x64 release with Windows x64 Node.js.');
}
if (mode !== 'server' && mode !== 'installer') {
  throw new Error('Choose npm run bundle:server:win or npm run package:win.');
}

const server = buildServer();
if (mode === 'installer') {
  await buildInstaller(server);
}
