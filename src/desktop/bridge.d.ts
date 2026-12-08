import type { FileOptions } from 'tempy';

type Disposer = () => void;

export type ServerManagementTarget = {
  url: string;
  connectionId?: string;
  readonly?: boolean;
  language?: string;
};

export type ServerManagementOptions = {
  readonly?: boolean;
  language?: string;
  useLocalServer?: boolean;
};

type LocalServerProfile = 'real' | 'virtual';

export type LocalServerStatus = {
  state: 'stopped' | 'starting' | 'running' | 'stopping' | 'failed';
  pid: number | null;
  executablePath: string | null;
  bundled: boolean;
  configPath: string | null;
  profile: LocalServerProfile | null;
  host: '127.0.0.1';
  basePort: number | null;
  httpPort: number | null;
  tcpPort: number | null;
  httpUrl: string | null;
  webuiUrl: string | null;
  webuiReady: boolean;
  error: string | null;
  recentLogs: Array<{
    levelname?: string;
    name?: string;
    id?: string;
    message: string;
  }>;
};

export type ServerManagementRequest =
  | { operation: 'state' | 'list' | 'save' }
  | { operation: 'export'; format?: 'json' | 'toml' }
  | { operation: 'details' | 'unload'; name: string }
  | {
      operation: 'load' | 'reload';
      name: string;
      config?: Record<string, unknown>;
    };

export type ServerManagementContext = {
  target: ServerManagementTarget | null;
  readonly: boolean;
  useLocalServer: boolean;
  language?: string;
  localServer: LocalServerStatus;
};

type ServerManagementBridge = {
  open: (
    target: ServerManagementTarget | null,
    options?: ServerManagementOptions
  ) => Promise<void>;
  updateTarget: (
    target: ServerManagementTarget | null,
    options?: ServerManagementOptions
  ) => Promise<void>;
  getContext: () => Promise<ServerManagementContext>;
  onContextChanged: (handler: () => void) => Disposer;
  request: (request: ServerManagementRequest) => Promise<unknown>;
  openOriginal: () => Promise<void>;
  getLocalServerStatus: () => Promise<LocalServerStatus>;
  startLocalServer: (options: {
    profile?: LocalServerProfile;
    port?: number;
    protocol?: 'tcp' | 'ws';
    forceRestart?: boolean;
  }) => Promise<LocalServerStatus>;
  stopLocalServer: () => Promise<LocalServerStatus>;
};

export type UsbFirmwareDevice = {
  boardId: number;
  boardRevision: number;
  bootloaderRevision: number;
  flashSize: number;
};

export type UsbFirmwareReply =
  | { status: 'ports'; ports: Array<{ port: string; description: string }> }
  | {
      status: 'image';
      filename: string;
      image: {
        boardId: number;
        boardRevision: number | null;
        size: number;
        sha256: string;
        name: string;
        version: string;
      };
    }
  | { status: 'ready'; port: string; device: UsbFirmwareDevice }
  | {
      status: 'erasing' | 'writing' | 'verifying' | 'finalizing' | 'complete';
      port: string;
      percent: number;
    }
  | { status: 'failed'; error: string; port?: string }
  | { status: 'finished'; failures: number }
  | { status: 'cancelled' };

export type UsbFirmwareBridge = {
  request: (
    operation: 'ports' | 'choose' | 'bundled' | 'check' | 'update',
    ports?: string[]
  ) => Promise<UsbFirmwareReply[]>;
  onProgress: (handler: (reply: UsbFirmwareReply) => void) => Disposer;
};

export type Bridge = {
  isElectron: boolean;

  createTCPSocket: unknown;
  localServer?: {
    getStatus: () => Promise<LocalServerStatus>;
    onStatusChanged: (handler: (status: LocalServerStatus) => void) => Disposer;
    selectPath: (currentPath: string | null) => Promise<string | null>;
  };
  serverManagement?: ServerManagementBridge;
  firmwareUsb?: UsbFirmwareBridge;
  openPath: (path: string) => Promise<void>;
  readBufferFromFile: (options?: {
    maxSize?: number;
    dialogOptions?: Electron.OpenDialogOptions;
  }) => Promise<Uint8Array>;
  removeTemporaryFile: (path: string) => Promise<void>;
  setLanguage?: (language: string) => Promise<void>;
  setUIScale: (scale: number) => Promise<void>;
  watchFile: (
    filename: string,
    handler: (event: 'update' | 'remove') => void
  ) => Disposer;
  writeBufferToFile: (
    buffer: ArrayBuffer,
    preferredFilename: string,
    options?: Electron.SaveDialogOptions
  ) => Promise<void>;
  writeBufferToTemporaryFile: (
    buffer: ArrayBuffer,
    options?: FileOptions
  ) => Promise<string>;

  /**
   * Reads the file with the given name from the disk and returns a Blob object
   * that is compatible with Electron's File objects so they can be used
   * interchangeably.
   */
  getFileAsBlob: (
    filename: string,
    mimeType?: string,
    options?: { start?: number; end?: number }
  ) => Promise<{
    buffer: ArrayBuffer;
    props: {
      // We need an absolute path because we are trying to mimic Electron's
      // File object here, which contains the _full_, absolute path in the
      // path attribute
      path: string;
      name: string;
    };
  }>;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    bridge?: Bridge;
  }
}
