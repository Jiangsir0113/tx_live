const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export const getManagementPageUrl = (value) => {
  if (typeof value !== 'string') {
    throw new Error('Invalid server management URL');
  }

  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !loopbackHosts.has(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/(?:[a-z\d_-]+\/)*extensions\/?$/i.test(url.pathname)
  ) {
    throw new Error('Server management requires a local WebUI address');
  }

  url.pathname = url.pathname.replace(/\/$/, '');
  return url;
};

export const isSameManagementEndpoint = (first, second) => {
  const left = getManagementPageUrl(first);
  const right = getManagementPageUrl(second);
  return left.protocol === right.protocol && left.port === right.port;
};

export const getServerManagementRequest = (page, request) => {
  const operation = request?.operation;
  const prefix = page.pathname.slice(0, -'/extensions'.length);
  const get = (route, text = false) => ({
    url: new URL(prefix + route, page),
    options: { method: 'GET' },
    text,
  });
  const post = (route, body = {}) => ({
    url: new URL(prefix + route, page),
    options: {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    },
  });

  switch (operation) {
    case 'state':
      return get('/api/state');
    case 'list':
      return get('/api/extensions');
    case 'save':
      return post('/config/save');
    case 'export': {
      const format = request.format ?? 'json';
      if (format !== 'json' && format !== 'toml') {
        throw new Error('Unknown server configuration format');
      }
      return get(`/config/compact.${format}`, true);
    }
    case 'details':
    case 'load':
    case 'unload':
    case 'reload': {
      const { name, config } = request;
      if (typeof name !== 'string' || !/^[a-z\d_-]+$/i.test(name)) {
        throw new Error('Invalid server extension name');
      }
      if (operation === 'details') {
        return get(`/api/extensions/${name}`);
      }
      if (
        config !== undefined &&
        (typeof config !== 'object' || config === null || Array.isArray(config))
      ) {
        throw new Error('Invalid server extension configuration');
      }
      return post(
        `/extensions/${name}/${operation}`,
        operation !== 'unload' && config !== undefined ? { config } : {}
      );
    }
    default:
      throw new Error('Unknown server management operation');
  }
};
