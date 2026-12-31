/**
 * PECEL Browser SDK
 * Public project database client. The API key grants write access to the
 * project's shared JSON document; never use it for private/user-sensitive data.
 */
(function (root) {
  'use strict';

  function init(options) {
    if (!options || typeof options.url !== 'string' || !options.url.trim()) {
      throw new Error('Pecel.init: url wajib diisi.');
    }
    if (typeof options.apiKey !== 'string' || !options.apiKey.trim()) {
      throw new Error('Pecel.init: apiKey wajib diisi.');
    }

    const url = options.url.trim();
    const apiKey = options.apiKey.trim();
    const pollInterval = Number.isFinite(options.pollInterval)
      ? Math.max(5000, options.pollInterval)
      : 15000;

    async function request(method, body) {
      const response = await fetch(url, {
        method,
        cache: 'no-store',
        headers: {
          'Accept': 'application/json',
          ...(method === 'PUT' ? {
            'Content-Type': 'application/json',
            'X-Pecel-Key': apiKey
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
      /** Returns { data, version }. */
      get: () => request('GET'),

      /**
       * Replaces the shared JSON document using optimistic concurrency.
       * Pass the version returned by get(). On HTTP 409, fetch again,
       * merge the changes, then retry; the SDK never silently overwrites.
       */
      save: (data, version) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new Error('Pecel.save: data harus berupa object JSON.');
        }
        if (!Number.isSafeInteger(version) || version < 0) {
          throw new Error('Pecel.save: version dari Pecel.get() wajib diisi.');
        }
        return request('PUT', { data, version });
      },

      /**
       * Polls the shared document. callback receives { data, version }.
       * Returns a stop() function. Polling does not write or merge data.
       */
      watch(callback, interval = pollInterval) {
        if (typeof callback !== 'function') {
          throw new Error('Pecel.watch: callback wajib berupa function.');
        }
        let stopped = false;
        let busy = false;
        const delay = Number.isFinite(interval) ? Math.max(5000, interval) : pollInterval;

        async function tick() {
          if (stopped || busy) return;
          busy = true;
          try {
            const result = await request('GET');
            if (!stopped) callback(result);
          } catch (error) {
            if (!stopped) callback(null, error);
          } finally {
            busy = false;
          }
        }

        tick();
        const timer = setInterval(tick, delay);
        return function stop() {
          stopped = true;
          clearInterval(timer);
        };
      }
    });
  }

  root.Pecel = Object.freeze({ init });
})(typeof window !== 'undefined' ? window : globalThis);
