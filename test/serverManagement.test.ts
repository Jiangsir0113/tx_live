import { describe, expect, it } from '@jest/globals';

import {
  canSaveConfiguration,
  checkActionResult,
  configurationForEnabledExtension,
  readExtension,
  readExtensions,
} from '../src/features/server-management/webui';

describe('Server WebUI responses', () => {
  it('keeps known extensions that are currently disabled', () => {
    const extensions = [
      { name: 'virtual_uavs', loaded: false },
      { name: 'rtk', loaded: true },
    ];
    expect(readExtensions({ extensions })).toEqual(extensions);
  });

  it('retains parameters that are absent from the extension schema', () => {
    const config = {
      count: 2,
      takeoff_area: {
        type: 'explicit',
        coordinates: [
          [0, 0],
          [4, 0],
        ],
      },
    };
    const detail = readExtension(
      {
        name: 'virtual_uavs',
        loaded: true,
        config,
        schema: { properties: { count: { type: 'number' } } },
      },
      'virtual_uavs'
    );

    expect(detail.config).toEqual(config);
    expect(detail.schema?.type).toBe('object');
  });

  it('reports a business error even if the HTTP request succeeded', () => {
    expect(() => checkActionResult({ result: true })).not.toThrow();
    expect(() => checkActionResult({ result: false })).toThrow();
    expect(() =>
      checkActionResult({ error: 'Extension cannot be unloaded' })
    ).toThrow('Extension cannot be unloaded');
  });

  it('only offers saving when the Server reports that it can save', () => {
    expect(canSaveConfiguration({ canSaveConfig: true })).toBe(true);
    expect(canSaveConfiguration({ canSaveConfig: false })).toBe(false);
    expect(canSaveConfiguration({})).toBe(false);
  });

  it('preserves the requested enable state when a WebUI form is reapplied', () => {
    const config = { count: 3, origin: [18, 47, 215] };
    expect(configurationForEnabledExtension(config)).toEqual({
      ...config,
      enabled: true,
    });
    expect(config).not.toHaveProperty('enabled');
    expect(configurationForEnabledExtension({ enabled: false }).enabled).toBe(
      true
    );
  });
});
