/**
 * Tes Modul 6 Tahap 2 — autentikasi, UI akun, dan keamanan sesi.
 *
 * Mencakup: tamu tanpa request auth, dialog login/register, validasi klien,
 * pemetaan error 422, profil kanonik dari GET /auth/me, logout, expiry sesi,
 * refresh profil, aksesibilitas dialog, dan token yang tidak bocor.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  API_BASE_URL,
  createApp,
  createFetchMock,
  jsonResponse,
  waitFor,
} from './helpers/app-harness.mjs';
import { createMockBackend } from './helpers/module6-backend.mjs';

function normalizeHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return null;
  const target = name.toLowerCase();
  const key = Object.keys(headers).find((item) => item.toLowerCase() === target);
  return key ? headers[key] : null;
}

function isHidden(app, id) {
  const element = app.document.getElementById(id);
  assert.ok(element, `elemen #${id} harus ada`);
  return element.classList.contains('hidden');
}

function setInput(app, selector, value) {
  const input = app.document.querySelector(selector);
  assert.ok(input, `input ${selector} harus ada`);
  input.value = value;
  input.dispatchEvent(new app.window.Event('input', { bubbles: true }));
  return input;
}

function submitForm(app, selector) {
  const form = app.document.querySelector(selector);
  form.dispatchEvent(
    new app.window.Event('submit', { bubbles: true, cancelable: true })
  );
}

function pressKey(app, key, options = {}) {
  app.document.dispatchEvent(
    new app.window.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    })
  );
}

async function startApp(t, backend, options = {}) {
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil saat API FlipPlay tersedia');
    },
    { apiHandler: backend }
  );
  const app = await createApp({ fetchImpl: fetchMock, ...options });
  t.after(() => app.close());

  await waitFor(() => app.cards().length >= 1, {
    label: 'katalog API awal tampil',
  });

  return { app, fetchMock };
}

function assertNoTokenLeak(app, token) {
  assert.equal(typeof token, 'string');
  assert.ok(token.length > 0);

  assert.ok(
    !app.document.body.textContent.includes(token),
    'token tidak boleh muncul di teks DOM'
  );
  assert.ok(
    !app.document.documentElement.outerHTML.includes(token),
    'token tidak boleh muncul di atribut DOM'
  );
  assert.ok(
    !app.window.location.href.includes(token),
    'token tidak boleh muncul di URL'
  );
  assert.ok(
    !app.logs.some((entry) => entry.message.includes(token)),
    'token tidak boleh muncul di konsol'
  );
  assert.equal(
    app.window.localStorage.length,
    0,
    'localStorage harus kosong'
  );
  assert.equal(
    app.window.sessionStorage.length,
    0,
    'sessionStorage harus kosong'
  );

  const snapshot = app.window.FlipPlaySession.getSnapshot();
  assert.equal(
    Object.prototype.hasOwnProperty.call(snapshot, 'token'),
    false,
    'snapshot publik tidak memuat token'
  );
  assert.ok(!JSON.stringify(snapshot).includes(token));
}

test('auth: tamu tidak memicu request auth/koleksi/creator dan navbar menampilkan Masuk/Daftar', async (t) => {
  const backend = createMockBackend();
  const { app, fetchMock } = await startApp(t, backend);

  assert.equal(fetchMock.apiCalls().length, 1);
  assert.equal(backend.calls.length, 1);
  assert.equal(backend.calls[0].path, '/media');
  assert.equal(
    backend.calls.some((call) =>
      call.path.startsWith('/auth') ||
      call.path.startsWith('/users') ||
      call.path.startsWith('/creator')
    ),
    false,
    'tamu tidak boleh memicu endpoint auth/koleksi/creator'
  );

  assert.equal(isHidden(app, 'account-desktop-guest'), false);
  assert.equal(isHidden(app, 'account-desktop-user'), true);
  assert.equal(isHidden(app, 'account-mobile-guest'), false);
  assert.equal(isHidden(app, 'account-mobile-user'), true);
  assert.equal(isHidden(app, 'auth-dialog'), true);
  assert.equal(isHidden(app, 'account-notice'), true);

  assert.equal(isHidden(app, 'collection-guest'), false);
  assert.equal(isHidden(app, 'collection-panel'), true);
  assert.match(
    app.document.getElementById('collection-guest').textContent,
    /Masuk untuk melihat koleksi/
  );

  assert.equal(isHidden(app, 'creator-guest'), false);
  assert.equal(isHidden(app, 'creator-locked'), true);
  assert.equal(isHidden(app, 'creator-panel'), true);

  const snapshot = app.window.FlipPlaySession.getSnapshot();
  assert.equal(snapshot.authenticated, false);
  assert.equal(snapshot.user, null);
  assert.equal(snapshot.expiresAt, null);
  assert.equal(app.window.FlipPlayAccount ? true : false, true);
  assert.equal(app.window.FlipPlayCollection ? true : false, true);
  assert.equal(app.window.FlipPlayCreator ? true : false, true);
});

test('auth: dialog register memvalidasi field, tidak mengirim role, dan menampilkan profil dari /auth/me', async (t) => {
  const backend = createMockBackend();
  const { app } = await startApp(t, backend);

  const trigger = app.document.querySelector(
    '#account-desktop-guest [data-auth-open="register"]'
  );
  trigger.click();

  assert.equal(isHidden(app, 'auth-dialog'), false);
  assert.equal(
    app.document.getElementById('auth-tab-register').getAttribute('aria-selected'),
    'true'
  );
  assert.equal(isHidden(app, 'auth-login-form'), true);
  assert.equal(isHidden(app, 'auth-register-form'), false);
  assert.equal(app.document.activeElement, app.document.getElementById('auth-register-name'));

  // Submit kosong: validasi klien per field, tanpa request.
  submitForm(app, '#auth-register-form');

  assert.match(
    app.document.getElementById('auth-register-name-error').textContent,
    /Nama wajib diisi/
  );
  assert.match(
    app.document.getElementById('auth-register-email-error').textContent,
    /Email wajib diisi/
  );
  assert.match(
    app.document.getElementById('auth-register-password-error').textContent,
    /Password wajib diisi/
  );
  assert.match(
    app.document.getElementById('auth-register-password-confirmation-error').textContent,
    /Konfirmasi password wajib diisi/
  );
  assert.equal(app.document.activeElement, app.document.getElementById('auth-register-name'));
  assert.equal(backend.calls.filter((call) => call.path.startsWith('/auth')).length, 0);

  // Format salah.
  setInput(app, '#auth-register-name', 'Pengguna Baru');
  setInput(app, '#auth-register-email', 'bukan-email');
  setInput(app, '#auth-register-password', '123');
  setInput(app, '#auth-register-password-confirmation', '456');
  submitForm(app, '#auth-register-form');

  assert.match(
    app.document.getElementById('auth-register-email-error').textContent,
    /Format email/
  );
  assert.match(
    app.document.getElementById('auth-register-password-error').textContent,
    /minimal 8 karakter/i
  );
  assert.match(
    app.document.getElementById('auth-register-password-confirmation-error').textContent,
    /tidak cocok/
  );
  assert.equal(app.document.activeElement, app.document.getElementById('auth-register-email'));
  assert.equal(backend.calls.filter((call) => call.path.startsWith('/auth')).length, 0);

  // Data valid.
  setInput(app, '#auth-register-email', 'baru@flipplay.test');
  setInput(app, '#auth-register-password', 'rahasia123');
  setInput(app, '#auth-register-password-confirmation', 'rahasia123');

  const submitButton = app.document.getElementById('auth-register-submit');
  submitForm(app, '#auth-register-form');

  assert.equal(submitButton.disabled, true, 'tombol submit dinonaktifkan saat loading');
  assert.equal(submitButton.textContent.trim(), 'Memproses…');

  await waitFor(
    () => app.document.getElementById('account-desktop-name').textContent === 'Pengguna Baru',
    { label: 'nama pengguna tampil setelah register' }
  );

  assert.equal(isHidden(app, 'auth-dialog'), true);
  assert.equal(modelValue(app, '#account-desktop-role'), 'Pengguna');
  assert.equal(modelValue(app, '#account-mobile-name'), 'Pengguna Baru');
  assert.equal(modelValue(app, '#account-mobile-role'), 'Pengguna');
  assert.equal(isHidden(app, 'account-desktop-guest'), true);
  assert.equal(isHidden(app, 'account-desktop-user'), false);
  assert.equal(isHidden(app, 'account-mobile-guest'), true);
  assert.equal(isHidden(app, 'account-mobile-user'), false);

  const notice = app.document.getElementById('account-notice');
  assert.equal(notice.classList.contains('hidden'), false);
  assert.match(notice.textContent, /Registrasi berhasil/);
  assert.match(notice.textContent, /Pengguna Baru/);

  const registerCall = backend.calls.find((call) => call.path === '/auth/register');
  assert.ok(registerCall, 'POST /auth/register harus terkirim');
  assert.equal(registerCall.method, 'POST');
  assert.equal(normalizeHeader(registerCall.headers, 'Authorization'), null);
  assert.match(normalizeHeader(registerCall.headers, 'Content-Type'), /application\/json/);

  const sent = JSON.parse(registerCall.body);
  assert.deepEqual(Object.keys(sent).sort(), [
    'email',
    'name',
    'password',
    'password_confirmation',
  ]);
  assert.equal(Object.prototype.hasOwnProperty.call(sent, 'role'), false);
  assert.equal(sent.role, undefined);

  const meCall = backend.calls.find((call) => call.path === '/auth/me');
  assert.ok(meCall, 'GET /auth/me harus dipanggil untuk profil kanonik');
  const token = Array.from(backend.state.sessions.keys())[0];
  assert.equal(
    normalizeHeader(meCall.headers, 'Authorization'),
    `Bearer ${token}`
  );

  // User biasa yang baru daftar: Creator Studio terkunci, tanpa request creator.
  assert.equal(isHidden(app, 'creator-locked'), false);
  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.match(
    app.document.getElementById('creator-locked-message').textContent,
    /role creator/
  );
  assert.equal(
    backend.calls.some((call) => call.path.startsWith('/creator')),
    false
  );

  // Koleksi kosong dimuat dari GET /users/{id} setelah register.
  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      app.document.getElementById('collection-summary').textContent.includes('0 media'),
    { label: 'koleksi kosong pengguna baru tampil' }
  );
  const userCall = backend.calls.find((call) => call.path === '/users/50');
  assert.ok(userCall, 'GET /users/{id} dipanggil setelah register');
  assert.equal(normalizeHeader(userCall.headers, 'Authorization'), null);

  assertNoTokenLeak(app, token);
});

test('auth: login salah 401 bukan sesi kedaluwarsa, lalu login valid menampilkan nama/role dari /auth/me dan logout membersihkan sesi', async (t) => {
  const backend = createMockBackend({
    loginUserResponse: (account) => ({
      id: account.id,
      name: 'Nama Dari Respons Login (tidak kanonik)',
      email: account.email,
      role: 'creator',
    }),
  });
  const { app } = await startApp(t, backend);

  const trigger = app.document.querySelector(
    '#account-desktop-guest [data-auth-open="login"]'
  );
  trigger.click();

  assert.equal(isHidden(app, 'auth-dialog'), false);
  assert.equal(app.document.activeElement, app.document.getElementById('auth-login-email'));

  submitForm(app, '#auth-login-form');
  assert.match(
    app.document.getElementById('auth-login-email-error').textContent,
    /Email wajib diisi/
  );
  assert.match(
    app.document.getElementById('auth-login-password-error').textContent,
    /Password wajib diisi/
  );
  assert.equal(app.document.activeElement, app.document.getElementById('auth-login-email'));

  setInput(app, '#auth-login-email', 'format-salah');
  setInput(app, '#auth-login-password', 'apapun');
  submitForm(app, '#auth-login-form');
  assert.match(
    app.document.getElementById('auth-login-email-error').textContent,
    /Format email/
  );
  assert.equal(backend.calls.filter((call) => call.path === '/auth/login').length, 0);

  setInput(app, '#auth-login-email', 'demo@flipplay.test');
  setInput(app, '#auth-login-password', 'password-salah');
  submitForm(app, '#auth-login-form');

  await waitFor(
    () => {
      const feedback = app.document.getElementById('auth-feedback');
      return !feedback.classList.contains('hidden') &&
        /Email atau password salah/.test(feedback.textContent);
    },
    { label: 'pesan 401 login salah tampil' }
  );

  assert.equal(isHidden(app, 'auth-dialog'), false, 'dialog tetap terbuka setelah 401');
  assert.equal(app.document.activeElement, app.document.getElementById('auth-login-password'));
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), false);
  assert.equal(isHidden(app, 'account-notice'), true, '401 login bukan sesi kedaluwarsa');
  assert.equal(
    app.window.localStorage.length,
    0
  );
  assert.equal(
    app.window.sessionStorage.length,
    0
  );

  // Login valid: respon login sengaja membawa nama/role palsu; UI wajib memakai /auth/me.
  setInput(app, '#auth-login-password', 'password');
  const submitButton = app.document.getElementById('auth-login-submit');
  submitForm(app, '#auth-login-form');
  submitForm(app, '#auth-login-form');
  assert.equal(submitButton.disabled, true, 'loading menonaktifkan tombol');

  await waitFor(
    () => app.document.getElementById('account-desktop-name').textContent === 'Pengguna Demo',
    { label: 'profil kanonik dari /auth/me tampil' }
  );

  assert.equal(modelValue(app, '#account-desktop-role'), 'Pengguna');
  assert.equal(modelValue(app, '#account-mobile-role'), 'Pengguna');
  assert.equal(isHidden(app, 'auth-dialog'), true);
  assert.match(
    app.document.getElementById('account-notice').textContent,
    /Berhasil masuk sebagai Pengguna Demo/
  );

  const loginCalls = backend.calls.filter((call) => call.path === '/auth/login');
  assert.equal(loginCalls.length, 2, 'submit ganda saat loading tidak mengirim request tambahan');
  const meCall = backend.calls.find((call) => call.path === '/auth/me');
  assert.ok(meCall);
  const token = Array.from(backend.state.sessions.keys())[0];

  assert.equal(app.window.FlipPlaySession.isAuthenticated(), true);
  assert.equal(app.window.FlipPlaySession.isCreator(), false);
  assert.equal(isHidden(app, 'creator-locked'), false);
  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.equal(
    backend.calls.some((call) => call.path.startsWith('/creator')),
    false,
    'user biasa tidak memicu request creator'
  );

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      app.document.getElementById('collection-summary').textContent.includes('Pengguna Demo'),
    { label: 'koleksi pengguna login tampil' }
  );

  assertNoTokenLeak(app, token);

  // Logout lewat tombol desktop.
  app.click('#account-desktop-logout');

  await waitFor(
    () => !isHidden(app, 'account-desktop-guest'),
    { label: 'UI kembali tamu setelah logout' }
  );

  assert.equal(isHidden(app, 'account-desktop-user'), true);
  assert.equal(modelValue(app, '#account-desktop-name'), '');
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), false);
  assert.equal(isHidden(app, 'collection-guest'), false);
  assert.equal(isHidden(app, 'collection-panel'), true);
  assert.equal(isHidden(app, 'creator-guest'), false);
  assert.match(
    app.document.getElementById('account-notice').textContent,
    /Logout berhasil/
  );

  const logoutCall = backend.calls.find((call) => call.path === '/auth/logout');
  assert.ok(logoutCall, 'POST /auth/logout harus terkirim');
  assert.equal(normalizeHeader(logoutCall.headers, 'Authorization'), `Bearer ${token}`);
  assert.equal(backend.state.sessions.has(token), false, 'token di-blacklist server');
  assert.equal(modelValue(app, '#account-notice').includes(token), false);

  assertNoTokenLeak(app, token);
});

test('auth: error validasi Laravel 422 dipetakan per field dan fokus pindah ke field pertama yang salah', async (t) => {
  const backend = createMockBackend({
    override: async (call) => {
      if (call.path === '/auth/register' && call.method === 'POST') {
        return jsonResponse(
          {
            message: 'Data belum valid.',
            errors: {
              email: ['Email sudah dipakai.'],
              password: ['Password terlalu lemah.'],
            },
          },
          { status: 422 }
        );
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);

  app.document.querySelector('#account-desktop-guest [data-auth-open="register"]').click();
  setInput(app, '#auth-register-name', 'Nama Valid');
  setInput(app, '#auth-register-email', 'valid@flipplay.test');
  setInput(app, '#auth-register-password', 'password123');
  setInput(app, '#auth-register-password-confirmation', 'password123');
  submitForm(app, '#auth-register-form');

  await waitFor(
    () => app.document.getElementById('auth-register-email-error').textContent === 'Email sudah dipakai.',
    { label: 'error 422 email tampil' }
  );

  assert.equal(
    app.document.getElementById('auth-register-password-error').textContent,
    'Password terlalu lemah.'
  );
  assert.equal(
    app.document.getElementById('auth-register-name-error').textContent,
    ''
  );
  assert.equal(
    app.document.getElementById('auth-register-email').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('auth-register-password').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('auth-register-name').getAttribute('aria-invalid'),
    null
  );
  assert.equal(app.document.activeElement, app.document.getElementById('auth-register-email'));
  assert.equal(isHidden(app, 'auth-dialog'), false);
  assert.match(
    app.document.getElementById('auth-feedback').textContent,
    /Data belum valid/
  );
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), false);
  assert.equal(backend.calls.some((call) => call.path === '/auth/me'), false);
});

test('auth: dialog mendukung Escape, backdrop, focus trap, dan pemulihan fokus ke pemicu', async (t) => {
  const backend = createMockBackend();
  const { app } = await startApp(t, backend);

  const trigger = app.document.querySelector(
    '#account-desktop-guest [data-auth-open="login"]'
  );
  trigger.click();

  const dialog = app.document.getElementById('auth-dialog');
  assert.equal(dialog.classList.contains('hidden'), false);
  assert.equal(app.document.activeElement, app.document.getElementById('auth-login-email'));

  // Tab dari elemen terakhir kembali ke tombol tutup.
  app.document.getElementById('auth-login-submit').focus();
  pressKey(app, 'Tab');
  assert.equal(app.document.activeElement, app.document.getElementById('auth-close'));

  // Shift+Tab dari elemen pertama kembali ke elemen terakhir.
  app.document.getElementById('auth-close').focus();
  pressKey(app, 'Tab', { shiftKey: true });
  assert.equal(app.document.activeElement, app.document.getElementById('auth-login-submit'));

  // Escape menutup dialog dan mengembalikan fokus ke tombol pemicu.
  pressKey(app, 'Escape');
  assert.equal(dialog.classList.contains('hidden'), true);
  assert.equal(app.document.activeElement, trigger);

  // Klik backdrop menutup dialog.
  trigger.click();
  assert.equal(dialog.classList.contains('hidden'), false);
  dialog.click();
  assert.equal(dialog.classList.contains('hidden'), true);
  assert.equal(app.document.activeElement, trigger);

  // Klik konten di dalam dialog tidak menutup dialog.
  trigger.click();
  const panel = dialog.querySelector('div');
  panel.click();
  assert.equal(dialog.classList.contains('hidden'), false);
  app.click('#auth-close');
  assert.equal(dialog.classList.contains('hidden'), true);
  assert.equal(app.document.activeElement, trigger);
});

test('auth: sesi kedaluwarsa otomatis menghapus token dan mengembalikan UI ke tamu', async (t) => {
  const backend = createMockBackend({ expiresIn: 0.2 });
  const { app } = await startApp(t, backend);

  const snapshot = await app.window.FlipPlaySession.login({
    email: 'demo@flipplay.test',
    password: 'password',
  });
  assert.equal(snapshot.authenticated, true);
  const token = Array.from(backend.state.sessions.keys())[0];

  await waitFor(
    () => !isHidden(app, 'account-desktop-user') &&
      app.document.getElementById('account-desktop-name').textContent === 'Pengguna Demo',
    { label: 'login singkat berhasil' }
  );
  assertNoTokenLeak(app, token);

  await waitFor(
    () => app.window.FlipPlaySession.getSnapshot().authenticated === false &&
      !isHidden(app, 'account-notice') &&
      /Sesi login berakhir/.test(app.document.getElementById('account-notice').textContent),
    { label: 'sesi kedaluwarsa otomatis' }
  );

  assert.equal(isHidden(app, 'account-desktop-guest'), false);
  assert.equal(isHidden(app, 'account-desktop-user'), true);
  assert.equal(isHidden(app, 'collection-guest'), false);
  assert.equal(isHidden(app, 'collection-panel'), true);
  assert.equal(isHidden(app, 'creator-guest'), false);
  assert.equal(isHidden(app, 'creator-panel'), true);
  assertNoTokenLeak(app, token);
});

test('auth: refreshProfile memuat ulang identitas dan role kanonik dari /auth/me', async (t) => {
  const backend = createMockBackend();
  const { app } = await startApp(t, backend);

  await app.window.FlipPlaySession.login({
    email: 'demo@flipplay.test',
    password: 'password',
  });

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      app.document.getElementById('collection-summary').textContent.includes('Pengguna Demo'),
    { label: 'koleksi awal siap' }
  );
  assert.equal(isHidden(app, 'creator-locked'), false);
  assert.equal(isHidden(app, 'creator-panel'), true);

  const account = backend.findAccountByEmail('demo@flipplay.test');
  account.name = 'Nama Setelah Refresh';
  account.role = 'creator';

  const snapshot = await app.window.FlipPlaySession.refreshProfile();
  assert.equal(snapshot.user.name, 'Nama Setelah Refresh');
  assert.equal(snapshot.isCreator, true);

  await waitFor(
    () => app.document.getElementById('account-desktop-name').textContent === 'Nama Setelah Refresh',
    { label: 'nama terbaru tampil' }
  );

  assert.equal(modelValue(app, '#account-desktop-role'), 'Creator');
  assert.equal(modelValue(app, '#account-mobile-role'), 'Creator');
  assert.equal(
    app.window.FlipPlaySession.isCreator(),
    true
  );
  assert.match(
    app.document.getElementById('collection-summary').textContent,
    /Nama Setelah Refresh/
  );

  await waitFor(
    () => !isHidden(app, 'creator-panel'),
    { label: 'Creator Studio terbuka setelah role berubah' }
  );

  const creatorCall = backend.calls.find((call) => call.path === '/creator/media');
  assert.ok(creatorCall, 'daftar creator dimuat setelah refresh profil creator');
  const token = Array.from(backend.state.sessions.keys())[0];
  assert.equal(
    normalizeHeader(creatorCall.headers, 'Authorization'),
    `Bearer ${token}`
  );

  // Pastikan endpoint /auth/me dipanggil dua kali: saat login dan saat refresh.
  const meCalls = backend.calls.filter((call) => call.path === '/auth/me');
  assert.equal(meCalls.length, 2);
  assert.equal(meCalls[1].url, `${API_BASE_URL}/auth/me`);
});

function modelValue(app, selector) {
  const element = app.document.querySelector(selector);
  return element ? element.textContent.trim() : '';
}
