/**
 * Client of the production API for the local helper. The key lives only here (read from the owner's env by the
 * Vite config) and goes out only in the Authorization header, over https or to this computer.
 */
export class RemoteError extends Error {
  constructor(status, detail) {
    super(`HTTP ${status}: ${detail}`);
    this.status = status;
    this.detail = detail;
  }
}

const LOCAL = /^(localhost|127\.0\.0\.1)$/;

export function createRemote({ api, token, fetch = globalThis.fetch } = {}) {
  const base = (api || '').replace(/\/+$/, '');
  if (base) {
    const url = new URL(base);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.test(url.hostname))) {
      throw new Error('WIDEO_API_URL musi zaczynać się od https:// (klucz nie może iść jawnym tekstem); http:// tylko dla localhost.');
    }
  }

  async function call(method, path, body) {
    if (!base) throw new Error('Brak WIDEO_API_URL.');
    if (!/^\/(?!\/)/.test(path) || path.includes('://')) throw new Error(`Zły adres zapytania: ${path}`);
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = `Token ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${base}/api${path}`, {
      method,
      signal: AbortSignal.timeout(10_000),
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) throw new RemoteError(res.status, data?.detail ?? (text.slice(0, 300) || res.statusText));
    return data;
  }

  return { get: (path) => call('GET', path), post: (path, body = {}) => call('POST', path, body), configured: Boolean(base) };
}
