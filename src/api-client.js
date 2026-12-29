/**
 * FlipPlay — API Client reusable (JavaScript Vanilla).
 *
 * Fitur:
 * - Method HTTP: GET, POST, PATCH, DELETE.
 * - Authorization: Bearer token bila disediakan (tidak menyimpan token).
 * - Request/response JSON.
 * - Multipart FormData untuk kebutuhan upload di tahap berikutnya
 *   (Content-Type TIDAK diatur manual untuk FormData).
 * - Timeout dengan AbortController.
 * - Error terstruktur untuk HTTP error, network error, JSON tidak valid,
 *   timeout, pembatalan, serta status 401/403/404/409/422.
 *
 * Modul ini tidak menyimpan token/kredensial di mana pun.
 */

(function (global) {
  'use strict';

  const HTTP_ERROR_MESSAGES = Object.freeze({
    401: 'Sesi login tidak valid atau sudah berakhir. Silakan login kembali.',
    403: 'Anda tidak memiliki izin untuk melakukan aksi ini.',
    404: 'Data tidak ditemukan.',
    409: 'Permintaan bertentangan dengan data yang sudah ada.',
    422: 'Data yang dikirim tidak valid. Periksa kembali isian Anda.'
  });

  const HTTP_ERROR_CODES = Object.freeze({
    401: 'unauthorized',
    403: 'forbidden',
    404: 'not_found',
    409: 'conflict',
    422: 'validation'
  });

  class ApiError extends Error {
    constructor(kind, message, options = {}) {
      super(message);
      this.name = 'ApiError';
      this.kind = kind;
      this.status = options.status === undefined ? null : options.status;
      this.code = options.code === undefined ? kind : options.code;
      this.payload = options.payload === undefined ? null : options.payload;
      this.errors = options.errors === undefined ? null : options.errors;
      this.retryAfter = options.retryAfter === undefined ? null : options.retryAfter;
      if (options.cause !== undefined) this.cause = options.cause;
    }
  }

  function normalizeBaseUrl(value) {
    if (typeof value !== 'string') return '';
    return value.trim().replace(/\/+$/, '');
  }

  function isFormData(value) {
    if (!value || typeof value !== 'object') return false;
    if (typeof global.FormData === 'function' && value instanceof global.FormData) {
      return true;
    }
    return Object.prototype.toString.call(value) === '[object FormData]';
  }

  function hasHeader(headers, name) {
    const target = name.toLowerCase();
    return Object.keys(headers).some((key) => key.toLowerCase() === target);
  }

  function deleteHeader(headers, name) {
    const target = name.toLowerCase();
    Object.keys(headers).forEach((key) => {
      if (key.toLowerCase() === target) delete headers[key];
    });
  }

  function getHeader(headers, name) {
    if (!headers || typeof headers.get !== 'function') return null;
    const value = headers.get(name);
    if (value !== null && value !== undefined) return value;
    const fallback = headers.get(name.toLowerCase());
    return fallback === undefined ? null : fallback;
  }

  function codeForStatus(status) {
    if (HTTP_ERROR_CODES[status]) return HTTP_ERROR_CODES[status];
    if (status >= 500) return 'server_error';
    return 'http_error';
  }

  function buildUrl(baseUrl, path, query) {
    if (typeof path !== 'string' || path.trim() === '') {
      throw new TypeError('Path endpoint API wajib berupa string yang tidak kosong.');
    }

    const trimmedPath = path.trim();
    if (/^https?:\/\//i.test(trimmedPath)) {
      throw new TypeError('Path API harus relatif terhadap apiBaseUrl.');
    }

    const normalizedPath = trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`;
    const url = new URL(`${baseUrl}${normalizedPath}`);

    if (query && typeof query === 'object') {
      Object.keys(query).forEach((key) => {
        const value = query[key];
        if (value === undefined || value === null) return;
        if (Array.isArray(value)) {
          value.forEach((item) => url.searchParams.append(key, String(item)));
          return;
        }
        url.searchParams.set(key, String(value));
      });
    }

    return url.toString();
  }

  async function readResponseBody(response) {
    if (response.status === 204 || response.status === 205) {
      return { value: null, empty: true, parseError: null };
    }

    if (typeof response.text === 'function') {
      const text = await response.text();
      if (text === null || text === undefined || text === '') {
        return { value: null, empty: true, parseError: null };
      }
      try {
        return { value: JSON.parse(text), empty: false, parseError: null };
      } catch (error) {
        return { value: null, empty: false, parseError: error };
      }
    }

    if (typeof response.json === 'function') {
      try {
        const value = await response.json();
        return {
          value: value === undefined ? null : value,
          empty: value === undefined,
          parseError: null
        };
      } catch (error) {
        return { value: null, empty: false, parseError: error };
      }
    }

    return { value: null, empty: true, parseError: null };
  }

  function createApiClient(options = {}) {
    const config = global.FlipPlayConfig || {};
    const baseUrl = normalizeBaseUrl(
      typeof options.baseUrl === 'string' && options.baseUrl.trim() !== ''
        ? options.baseUrl
        : config.apiBaseUrl
    );

    if (!baseUrl) {
      throw new Error(
        'apiBaseUrl belum dikonfigurasi. Muat config.js sebelum api-client.js.'
      );
    }

    const configuredTimeout = Number(options.timeoutMs);
    const timeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout >= 0
      ? configuredTimeout
      : (Number(config.requestTimeoutMs) || 8000);

    const getToken = typeof options.getToken === 'function'
      ? options.getToken
      : null;

    function resolveFetch() {
      if (typeof options.fetchImpl === 'function') return options.fetchImpl;
      if (typeof global.fetch === 'function') return global.fetch.bind(global);
      return null;
    }

    async function request(method, path, requestOptions = {}) {
      const upperMethod = String(method || 'GET').toUpperCase();
      const url = buildUrl(baseUrl, path, requestOptions.query);
      const headers = { Accept: 'application/json' };

      if (requestOptions.headers && typeof requestOptions.headers === 'object') {
        Object.keys(requestOptions.headers).forEach((key) => {
          headers[key] = requestOptions.headers[key];
        });
      }

      const rawToken = typeof requestOptions.token === 'string'
        ? requestOptions.token
        : (getToken ? getToken() : null);

      if (typeof rawToken === 'string' && rawToken.trim() !== '') {
        const stripped = rawToken.trim().replace(/^Bearer\s+/i, '');
        if (stripped !== '') headers.Authorization = `Bearer ${stripped}`;
      }

      let body = requestOptions.body;
      if (isFormData(body)) {
        // Biarkan browser/fetch menentukan boundary multipart secara otomatis.
        deleteHeader(headers, 'Content-Type');
      } else if (body !== undefined && body !== null) {
        const isObjectBody = typeof body === 'object' && !(body instanceof ArrayBuffer);
        if (requestOptions.json === true || isObjectBody) {
          if (typeof body !== 'string') {
            body = JSON.stringify(body);
          }
          if (!hasHeader(headers, 'Content-Type')) {
            headers['Content-Type'] = 'application/json';
          }
        }
      }

      const fetchFn = resolveFetch();
      if (!fetchFn) {
        throw new ApiError('network', 'Fetch API tidak tersedia di lingkungan ini.');
      }

      const controller = new AbortController();
      let timedOut = false;
      let cancelled = false;
      let timeoutId = null;

      const externalSignal = requestOptions.signal;
      const onExternalAbort = () => {
        cancelled = true;
        controller.abort();
      };

      if (externalSignal) {
        if (externalSignal.aborted) {
          onExternalAbort();
        } else if (typeof externalSignal.addEventListener === 'function') {
          externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
      }

      if (timeoutMs > 0) {
        timeoutId = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs);
      }

      const init = {
        method: upperMethod,
        headers,
        signal: controller.signal
      };
      if (body !== undefined && body !== null) init.body = body;

      let response;
      try {
        response = await fetchFn(url, init);
      } catch (error) {
        if (timedOut) {
          throw new ApiError(
            'timeout',
            `Permintaan API melebihi batas waktu ${timeoutMs} ms.`,
            { cause: error }
          );
        }
        if (cancelled || (error && error.name === 'AbortError')) {
          throw new ApiError('cancelled', 'Permintaan API dibatalkan.', { cause: error });
        }
        throw new ApiError(
          'network',
          'Tidak dapat terhubung ke API FlipPlay. Periksa koneksi atau pastikan server backend berjalan.',
          { cause: error }
        );
      } finally {
        if (timeoutId !== null) clearTimeout(timeoutId);
        if (externalSignal && typeof externalSignal.removeEventListener === 'function') {
          externalSignal.removeEventListener('abort', onExternalAbort);
        }
      }

      const parsed = await readResponseBody(response);

      if (!response.ok) {
        const payload = parsed.value;
        const serverMessage = payload && typeof payload.message === 'string'
          ? payload.message.trim()
          : '';
        const message = serverMessage ||
          HTTP_ERROR_MESSAGES[response.status] ||
          `Permintaan gagal (HTTP ${response.status}).`;

        throw new ApiError('http', message, {
          status: response.status,
          code: codeForStatus(response.status),
          payload,
          errors: payload && typeof payload.errors === 'object' ? payload.errors : null,
          retryAfter: getHeader(response.headers, 'Retry-After')
        });
      }

      if (parsed.parseError) {
        throw new ApiError(
          'invalid-json',
          'Respons API bukan JSON yang valid.',
          { status: response.status, cause: parsed.parseError }
        );
      }

      return parsed.value;
    }

    return Object.freeze({
      baseUrl,
      timeoutMs,
      request,
      get(path, requestOptions = {}) {
        return request('GET', path, requestOptions);
      },
      post(path, body, requestOptions = {}) {
        return request('POST', path, { ...requestOptions, body });
      },
      patch(path, body, requestOptions = {}) {
        return request('PATCH', path, { ...requestOptions, body });
      },
      delete(path, requestOptions = {}) {
        return request('DELETE', path, requestOptions);
      }
    });
  }

  const exported = Object.freeze({
    ApiError,
    createApiClient,
    HTTP_ERROR_MESSAGES
  });

  global.FlipPlayApi = exported;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
