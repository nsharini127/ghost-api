// Management API client. No JSX/React so it can be imported from node.

export class ApiError extends Error {
  constructor({ code, message, details, status } = {}) {
    super(message || 'Request failed');
    this.name = 'ApiError';
    this.code = code || 'INTERNAL_ERROR';
    this.details = details;
    this.status = status ?? 0;
  }
}

const NETWORK_MESSAGE = 'Cannot reach the ghost. Check your connection.';

function networkError() {
  return new ApiError({ code: 'NETWORK_ERROR', message: NETWORK_MESSAGE, status: 0 });
}

export async function request(method, path, body, { signal } = {}) {
  const init = { method, headers: { Accept: 'application/json' }, signal };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, init);
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
    throw networkError();
  }

  if (res.status === 204) return null;

  let json;
  try {
    json = await res.json();
  } catch {
    throw networkError();
  }

  if (!res.ok) {
    const e = (json && json.error) || {};
    throw new ApiError({
      code: e.code || 'INTERNAL_ERROR',
      message: e.message || `Request failed (${res.status})`,
      details: e.details,
      status: res.status,
    });
  }
  return json && 'data' in json ? json.data : json;
}

const enc = encodeURIComponent;

function logsQuery({ slug, limit } = {}) {
  const params = [];
  if (slug) params.push(`slug=${enc(slug)}`);
  if (limit !== undefined) params.push(`limit=${enc(limit)}`);
  return params.length ? `?${params.join('&')}` : '';
}

export const api = {
  health: (opts) => request('GET', '/api/health', undefined, opts),
  fieldTypes: (opts) => request('GET', '/api/field-types', undefined, opts),
  listEndpoints: (opts) => request('GET', '/api/endpoints', undefined, opts),
  createEndpoint: (body, opts) => request('POST', '/api/endpoints', body, opts),
  updateEndpoint: (slug, patch, opts) =>
    request('PATCH', `/api/endpoints/${enc(slug)}`, patch, opts),
  deleteEndpoint: (slug, opts) =>
    request('DELETE', `/api/endpoints/${enc(slug)}`, undefined, opts),
  listLogs: ({ slug, limit = 50 } = {}, opts) =>
    request('GET', `/api/logs${logsQuery({ slug, limit })}`, undefined, opts),
  clearLogs: ({ slug } = {}, opts) =>
    request('DELETE', `/api/logs${logsQuery({ slug })}`, undefined, opts),
};
