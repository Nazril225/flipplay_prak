/**
 * FlipPlay — Sesi pengguna (Modul 6 Tahap 2).
 *
 * Token JWT hanya disimpan di dalam closure modul ini (memori JavaScript).
 * Modul tidak pernah menulis token ke DOM, URL, storage peramban, atau konsol.
 * Semua request terproteksi melewati API client FlipPlay dengan getToken.
 */

(function (global) {
  'use strict';

  const config = global.FlipPlayConfig || {};
  const endpoints = config.endpoints || {};
  const authEndpoints = endpoints.auth || {};

  const PATHS = Object.freeze({
    register: authEndpoints.register || '/auth/register',
    login: authEndpoints.login || '/auth/login',
    logout: authEndpoints.logout || '/auth/logout',
    me: authEndpoints.me || '/auth/me'
  });

  const SESSION_EVENT = 'flipplay:session-changed';
  const MAX_TIMER_DELAY = 2147483647;

  let token = null;
  let expiresAt = null;
  let user = null;
  let expiryTimer = null;
  let generation = 0;
  let publicClient = null;
  let authClient = null;

  function createLocalError(code, message, status) {
    const ApiErrorClass = global.FlipPlayApi && global.FlipPlayApi.ApiError;
    if (typeof ApiErrorClass === 'function') {
      return new ApiErrorClass('session', message, {
        status: status === undefined ? null : status,
        code
      });
    }

    const error = new Error(message);
    error.name = 'ApiError';
    error.kind = 'session';
    error.status = status === undefined ? null : status;
    error.code = code;
    return error;
  }

  function invalidResponseError() {
    return createLocalError(
      'invalid_response',
      'Respons autentikasi dari server tidak sesuai format yang diharapkan.',
      null
    );
  }

  function ensureClients() {
    const api = global.FlipPlayApi;

    if (!api || typeof api.createApiClient !== 'function') {
      throw createLocalError(
        'unavailable',
        'Modul API client FlipPlay tidak tersedia. Pastikan api-client.js dimuat.',
        null
      );
    }

    if (!publicClient) {
      publicClient = api.createApiClient({});
    }

    if (!authClient) {
      authClient = api.createApiClient({
        getToken: () => token
      });
    }
  }

  function normalizeUser(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const id = Number(raw.id);
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const email = typeof raw.email === 'string' ? raw.email.trim() : '';
    const role = typeof raw.role === 'string' ? raw.role.trim() : '';

    if (!Number.isInteger(id) || id <= 0 || !name || !role) return null;

    const count = Number(raw.media_collection_count);

    return {
      id,
      name,
      email,
      role,
      media_collection_count: Number.isFinite(count) ? count : null
    };
  }

  function buildSnapshot(reason, extra) {
    const authenticated = Boolean(token && user);
    const detail = extra && typeof extra === 'object' ? extra : {};

    return Object.freeze({
      authenticated,
      user: authenticated ? Object.freeze({ ...user }) : null,
      isCreator: authenticated && user.role === 'creator',
      expiresAt: authenticated ? expiresAt : null,
      reason: reason || 'state',
      message: typeof detail.message === 'string' ? detail.message : null
    });
  }

  function emitSessionChanged(reason, extra) {
    const detail = buildSnapshot(reason, extra);

    if (typeof global.dispatchEvent === 'function') {
      const event = typeof global.CustomEvent === 'function'
        ? new global.CustomEvent(SESSION_EVENT, { detail })
        : null;

      if (event) {
        global.dispatchEvent(event);
      } else if (typeof global.document !== 'undefined' && global.document.createEvent) {
        const fallbackEvent = global.document.createEvent('CustomEvent');
        fallbackEvent.initCustomEvent(SESSION_EVENT, false, false, detail);
        global.dispatchEvent(fallbackEvent);
      }
    }

    return detail;
  }

  function clearExpiryTimer() {
    if (expiryTimer !== null) {
      global.clearTimeout(expiryTimer);
      expiryTimer = null;
    }
  }

  function clearLocalSession() {
    clearExpiryTimer();
    token = null;
    expiresAt = null;
    user = null;
    generation += 1;
  }

  function isExpired() {
    return Boolean(token) && expiresAt !== null && Date.now() >= expiresAt;
  }

  function scheduleExpiry() {
    clearExpiryTimer();

    if (!token || expiresAt === null) return;

    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      expireSession();
      return;
    }

    const wait = Math.min(remaining, MAX_TIMER_DELAY);
    expiryTimer = global.setTimeout(() => {
      expiryTimer = null;
      if (!token) return;

      if (Date.now() >= expiresAt) {
        expireSession();
        return;
      }

      scheduleExpiry();
    }, wait);
  }

  function expireSession(message) {
    if (!token && !user) return null;

    clearLocalSession();
    return emitSessionChanged('expired', {
      message: message || 'Sesi login berakhir. Silakan login kembali.'
    });
  }

  function extractSessionPayload(payload) {
    if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
      throw invalidResponseError();
    }

    const rawToken = payload.data.access_token;
    const expiresIn = Number(payload.data.expires_in);

    if (typeof rawToken !== 'string' || rawToken.trim() === '') {
      throw invalidResponseError();
    }

    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw invalidResponseError();
    }

    return {
      token: rawToken.trim(),
      expiresIn
    };
  }

  async function authenticatedRequest(method, path, options = {}, configOptions = {}) {
    ensureClients();

    if (!token) {
      throw createLocalError(
        'unauthorized',
        'Silakan login terlebih dahulu.',
        401
      );
    }

    if (isExpired()) {
      expireSession();
      throw createLocalError(
        'unauthorized',
        'Sesi login sudah berakhir. Silakan login kembali.',
        401
      );
    }

    const requestGeneration = generation;

    try {
      return await authClient.request(method, path, options);
    } catch (error) {
      const shouldExpire = configOptions.handleUnauthorized !== false;

      if (
        shouldExpire &&
        error &&
        error.status === 401 &&
        requestGeneration === generation &&
        token
      ) {
        clearLocalSession();
        emitSessionChanged('expired', {
          message: 'Sesi login berakhir. Silakan login kembali.'
        });
      }

      throw error;
    }
  }

  async function establishSession(payload, reason) {
    ensureClients();

    const extracted = extractSessionPayload(payload);
    const successReason = reason === 'register' ? 'register' : 'login';

    clearLocalSession();
    token = extracted.token;
    expiresAt = Date.now() + extracted.expiresIn * 1000;
    const loginGeneration = generation;

    try {
      const profilePayload = await authenticatedRequest(
        'GET',
        PATHS.me,
        {},
        { handleUnauthorized: false }
      );

      if (loginGeneration !== generation || !token) {
        throw createLocalError(
          'cancelled',
          'Proses login dibatalkan karena sesi berubah.',
          null
        );
      }

      if (Date.now() >= expiresAt) {
        throw createLocalError(
          'unauthorized',
          'Sesi login sudah berakhir. Silakan login kembali.',
          401
        );
      }

      const profile = profilePayload &&
        profilePayload.data &&
        typeof profilePayload.data === 'object'
        ? profilePayload.data
        : null;
      const normalized = normalizeUser(profile);

      if (!normalized) throw invalidResponseError();

      // Role dan identitas kanonik selalu berasal dari GET /auth/me.
      user = normalized;
      scheduleExpiry();
      emitSessionChanged(successReason);
      return buildSnapshot(successReason);
    } catch (error) {
      if (loginGeneration === generation) {
        clearLocalSession();
      }
      throw error;
    }
  }

  async function register(data) {
    ensureClients();

    const input = data && typeof data === 'object' ? data : {};
    const payload = {
      name: typeof input.name === 'string' ? input.name.trim() : '',
      email: typeof input.email === 'string' ? input.email.trim() : '',
      password: typeof input.password === 'string' ? input.password : '',
      password_confirmation: typeof input.password_confirmation === 'string'
        ? input.password_confirmation
        : ''
    };

    // Field role sengaja tidak pernah dikirim dari frontend.
    const response = await publicClient.post(PATHS.register, payload);
    return establishSession(response, 'register');
  }

  async function login(credentials) {
    ensureClients();

    const input = credentials && typeof credentials === 'object' ? credentials : {};
    const payload = {
      email: typeof input.email === 'string' ? input.email.trim() : '',
      password: typeof input.password === 'string' ? input.password : ''
    };

    const response = await publicClient.post(PATHS.login, payload);
    return establishSession(response, 'login');
  }

  async function logout() {
    ensureClients();

    if (!token) {
      return {
        ok: true,
        serverNotified: true,
        message: 'Anda belum login.'
      };
    }

    if (isExpired()) {
      expireSession('Sesi sudah berakhir. Silakan login kembali.');
      return {
        ok: false,
        serverNotified: false,
        expired: true,
        message: 'Sesi sudah berakhir. Silakan login kembali.'
      };
    }

    const logoutGeneration = generation;
    let serverNotified = true;
    let message = 'Logout berhasil.';

    try {
      const response = await authClient.request('POST', PATHS.logout, {});
      if (response && typeof response.message === 'string' && response.message.trim() !== '') {
        message = response.message.trim();
      }
    } catch (error) {
      serverNotified = false;
      if (error && error.status === 401) {
        message = 'Sesi sudah berakhir; data sesi lokal telah dihapus.';
      } else {
        message = 'Sesi lokal telah dihapus, tetapi server belum mengonfirmasi logout.';
      }
    }

    if (logoutGeneration === generation && token) {
      clearLocalSession();
      emitSessionChanged('logout', { message });
    }

    return {
      ok: serverNotified,
      serverNotified,
      message
    };
  }

  async function refreshProfile() {
    const requestGeneration = generation;
    const payload = await authenticatedRequest('GET', PATHS.me, {});

    if (requestGeneration !== generation || !token) {
      return buildSnapshot('state');
    }

    const normalized = normalizeUser(payload && payload.data);
    if (!normalized) throw invalidResponseError();

    user = normalized;
    emitSessionChanged('profile');
    return buildSnapshot('profile');
  }

  function getSnapshot() {
    return buildSnapshot('state');
  }

  async function publicGet(path, options = {}) {
    ensureClients();
    return publicClient.get(path, options);
  }

  const exported = Object.freeze({
    register,
    login,
    logout,
    refreshProfile,
    publicGet,
    get: (path, options = {}) => authenticatedRequest('GET', path, options),
    post: (path, body, options = {}) => authenticatedRequest('POST', path, { ...options, body }),
    patch: (path, body, options = {}) => authenticatedRequest('PATCH', path, { ...options, body }),
    delete: (path, options = {}) => authenticatedRequest('DELETE', path, options),
    getSnapshot,
    isAuthenticated: () => Boolean(token && user),
    isCreator: () => Boolean(token && user && user.role === 'creator')
  });

  global.FlipPlaySession = exported;
})(typeof window !== 'undefined' ? window : globalThis);
