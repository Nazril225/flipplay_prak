/**
 * FlipPlay — Konfigurasi publik API.
 *
 * Satu-satunya tempat alamat dasar REST API Laravel didefinisikan untuk
 * frontend. Untuk deployment, ubah DEFAULT_API_BASE_URL di berkas ini
 * (atau setel window.FLIPPLAY_API_BASE_URL sebelum config.js dimuat).
 *
 * Jangan menyimpan token, password, atau kredensial lain di berkas publik ini.
 */

(function (global) {
  'use strict';

  const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000/api';
  const DEFAULT_REQUEST_TIMEOUT_MS = 8000;

  function normalizeBaseUrl(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (trimmed === '') return '';
    return trimmed.replace(/\/+$/, '');
  }

  const runtimeOverride = normalizeBaseUrl(global.FLIPPLAY_API_BASE_URL);
  const apiBaseUrl = runtimeOverride || DEFAULT_API_BASE_URL;

  const config = Object.freeze({
    apiBaseUrl,
    requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    endpoints: Object.freeze({
      media: '/media',
      users: '/users',
      creatorMedia: '/creator/media',
      auth: Object.freeze({
        register: '/auth/register',
        login: '/auth/login',
        logout: '/auth/logout',
        me: '/auth/me'
      })
    })
  });

  global.FlipPlayConfig = config;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = config;
  }
})(typeof window !== 'undefined' ? window : globalThis);
