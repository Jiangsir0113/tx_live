import type { RJSFSchema } from '@rjsf/utils';

export type Configuration = Record<string, unknown>;

export type Extension = {
  name: string;
  loaded: boolean;
  version?: string;
  description?: string;
};

export type ExtensionDetails = Extension & {
  config: Configuration;
  schema?: RJSFSchema;
};

export function isRecord(value: unknown): value is Configuration {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readExtensions(response: unknown): Extension[] {
  if (!isRecord(response) || !Array.isArray(response.extensions)) {
    throw new Error('Invalid WebUI extension list');
  }

  return response.extensions.filter(
    (entry): entry is Extension =>
      isRecord(entry) &&
      typeof entry.name === 'string' &&
      typeof entry.loaded === 'boolean'
  );
}

export function readExtension(
  response: unknown,
  name: string
): ExtensionDetails {
  if (
    !isRecord(response) ||
    response.name !== name ||
    typeof response.loaded !== 'boolean' ||
    !isRecord(response.config)
  ) {
    throw new Error('Invalid WebUI extension details');
  }

  return {
    name,
    loaded: response.loaded,
    description:
      typeof response.description === 'string'
        ? response.description
        : undefined,
    version:
      typeof response.version === 'string' ? response.version : undefined,
    config: response.config,
    schema:
      isRecord(response.schema) && isRecord(response.schema.properties)
        ? { type: 'object', ...response.schema }
        : undefined,
  };
}

export function canSaveConfiguration(response: unknown): boolean {
  return isRecord(response) && response.canSaveConfig === true;
}

export function configurationForEnabledExtension(
  config: Configuration
): Configuration {
  // WebUI omits this field from its detail response. The extension manager
  // replaces the snapshot, so a loaded extension needs it for the next boot.
  return { ...config, enabled: true };
}

export function checkActionResult(response: unknown) {
  if (!isRecord(response) || response.result !== true) {
    throw new Error(
      isRecord(response) && typeof response.error === 'string'
        ? response.error
        : 'Server rejected the request'
    );
  }
}
