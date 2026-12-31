/**
 * PECEL Browser SDK
 * Automatically discovers the PECEL database for a *.pages.dev project.
 * Public API access is intentionally public; do not store private data.
 */
(function (root) {
  'use strict';

  const loadedScript = document.currentScript;
  const sdkOrigin = loadedScript && loadedScript.src
    ? new URL(loadedScript.src, location.href).origin
    : null;

  function inferProjectName() {
    const host = location.hostname.toLowerCase();
    if (!host.endsWith('.pages.dev')) {
      throw new Error('PECEL: auto-discovery saat ini membutuhkan domain project *.pages.dev.');
    }
    const name = host.slice(0, -'.pages.dev'.length);
    if (!/^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(name)) {
      throw new Error('PECEL: nama project tidak dapat dikenali dari domain website.');
    }
    return name;
  }

  function init(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new Error('Pecel.init: options harus berupa object.');
    }
    const pollInterval = Number.isFinite(options.pollInterval)
      ? Math.max(5000, options.pollInterval) : 15000;
    const explicit = typeof options.url === 'string' && options.url.trim()
      && typeof options.apiKey === 'string' && options.apiKey.trim();

    const configPromise = explicit
      ? Promise.resolve({ url: options.url.trim(), apiKey: options.apiKey.trim() })
      : (async () => {
          if (!sdkOrigin) throw new Error('PECEL: origin SDK tidak terdeteksi. Muat pecel.js langsung dari domain Worker PECEL.');
          const project = inferProjectName();
          const endpoint = new URL('/api/database/' + encodeURIComponent(project) + '/config', sdkOrigin);
          const response = await fetch(endpoint, { method: 'GET', cache: 'no-store' });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || 'PECEL: konfigurasi database tidak ditemukan.');
          if (typeof result.url !== 'string' || typeof result.apiKey !== 'string') {
            throw new Error('PECEL: konfigurasi database dari server tidak valid.');
          }
          return result;
        })();

    async function request(method, body) {
      const config = await configPromise;
      const response = await fetch(config.url, {
        method, cache: 'no-store',
        headers: {
          'Accept': 'application/json',
          ...(method === 'PUT' ? {
            'Content-Type': 'application/json',
            'X-Pecel-Key': config.apiKey
          } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error || 'PECEL API request failed.');
        error.status = response.status;
        error.version = result.version;
        throw error;
      }
      return result;
    }

    return Object.freeze({
      ready: () => configPromise.then(() => true),
      get: () => request('GET'),
      save: (data, version) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new Error('Pecel.save: data harus berupa object JSON.');
        }
        if (!Number.isSafeInteger(version) || version < 0) {
          throw new Error('Pecel.save: version dari Pecel.get() wajib diisi.');
        }
        return request('PUT', { data, version });
      },
      watch(callback, interval = pollInterval) {
        if (typeof callback !== 'function') throw new Error('Pecel.watch: callback wajib berupa function.');
        let stopped = false, busy = false;
        const delay = Number.isFinite(interval) ? Math.max(5000, interval) : pollInterval;
        async function tick() {
          if (stopped || busy) return;
          busy = true;
          try { const result = await request('GET'); if (!stopped) callback(result); }
          catch (error) { if (!stopped) callback(null, error); }
          finally { busy = false; }
        }
        tick();
        const timer = setInterval(tick, delay);
        return () => { stopped = true; clearInterval(timer); };
      }
    });
  }

  root.Pecel = Object.freeze({ init });
})(typeof window !== 'undefined' ? window : globalThis);
