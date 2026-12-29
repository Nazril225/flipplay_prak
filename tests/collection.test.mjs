/**
 * Tes Modul 6 Tahap 2 — Koleksi Saya.
 *
 * Mencakup: tamu diarahkan login tanpa request koleksi, daftar koleksi,
 * tambah/hapus dari dialog detail maupun section, sinkronisasi status,
 * loading/empty/error/retry, penanganan 401/403/404/409, dan refresh koleksi
 * setelah media berubah.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createApp,
  createFetchMock,
  jsonResponse,
  waitFor,
} from './helpers/app-harness.mjs';
import {
  createMockBackend,
  makeMedia,
} from './helpers/module6-backend.mjs';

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

function text(app, selector) {
  const element = app.document.querySelector(selector);
  return element ? element.textContent.replace(/\s+/g, ' ').trim() : '';
}

function buttonByText(root, label) {
  assert.ok(root, 'root tombol harus ada');
  return Array.from(root.querySelectorAll('button')).find((button) =>
    button.textContent.includes(label)
  ) || null;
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

async function loginUser(app, email = 'demo@flipplay.test') {
  const snapshot = await app.window.FlipPlaySession.login({
    email,
    password: 'password',
  });
  assert.equal(snapshot.authenticated, true);
  return snapshot;
}

async function openDetail(app, cardIndex = 0) {
  const cards = app.cards();
  const link = cards[cardIndex].querySelector('[data-detail-link]');
  assert.ok(link, 'tautan detail kartu katalog harus ada');
  link.click();

  await waitFor(
    () => !isHidden(app, 'media-detail-dialog') &&
      app.document.getElementById('detail-collection-action'),
    { label: 'dialog detail beserta aksi koleksi tampil' }
  );

  return app.document.getElementById('detail-collection-action');
}

test('koleksi: tamu tidak memicu request koleksi; CTA section dan detail membuka dialog login', async (t) => {
  const backend = createMockBackend();
  const { app } = await startApp(t, backend);

  assert.equal(isHidden(app, 'collection-guest'), false);
  assert.equal(isHidden(app, 'collection-panel'), true);
  assert.equal(isHidden(app, 'auth-dialog'), true);

  const guestLoginButton = app.document.querySelector(
    '#collection-guest [data-auth-open="login"]'
  );
  assert.ok(guestLoginButton, 'tombol masuk di section koleksi harus ada');
  guestLoginButton.click();
  assert.equal(isHidden(app, 'auth-dialog'), false);
  app.click('#auth-close');
  assert.equal(isHidden(app, 'auth-dialog'), true);

  const action = await openDetail(app, 0);
  assert.match(action.textContent, /Masuk untuk menambah media ini ke koleksi/);
  const detailLoginButton = buttonByText(action, 'Masuk untuk menambah koleksi');
  assert.ok(detailLoginButton);

  detailLoginButton.click();
  assert.equal(isHidden(app, 'auth-dialog'), false);
  app.click('#auth-close');

  const authOrCollectionCalls = backend.calls.filter((call) =>
    call.path.startsWith('/auth') ||
    call.path.startsWith('/users') ||
    call.path.startsWith('/creator')
  );
  assert.deepEqual(authOrCollectionCalls, [], 'tamu tidak boleh memicu request auth/koleksi/creator');
});

test('koleksi: daftar dari GET /users/{id} tampil dan status detail sinkron saat tambah/hapus', async (t) => {
  const backend = createMockBackend({
    catalog: [
      makeMedia({ id: 1, title: 'Media Satu' }),
      makeMedia({ id: 2, title: 'Media Dua' }),
    ],
    collections: { 7: [1] },
  });
  const { app } = await startApp(t, backend);

  const changedEvents = [];
  app.window.addEventListener('flipplay:collection-changed', (event) => {
    changedEvents.push(event.detail);
  });

  await loginUser(app);

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'koleksi awal pengguna tampil' }
  );

  assert.equal(isHidden(app, 'collection-guest'), true);
  assert.match(text(app, '#collection-summary'), /1 media tersimpan di koleksi Pengguna Demo/);
  assert.match(text(app, '#collection-grid article h3'), /Media Satu/);

  const listCall = backend.calls.find((call) => call.path === '/users/7');
  assert.ok(listCall, 'GET /users/{id} harus dipanggil');
  assert.equal(listCall.method, 'GET');
  assert.equal(normalizeHeader(listCall.headers, 'Authorization'), null);

  const snapshot = app.window.FlipPlayCollection.getSnapshot();
  assert.deepEqual(Array.from(snapshot.mediaIds), [1]);

  // Detail media yang sudah ada di koleksi.
  const action = await openDetail(app, 0);
  assert.match(action.textContent, /Sudah ada di koleksi/);
  assert.ok(buttonByText(action, 'Hapus dari koleksi'));

  // Hapus dari dialog detail -> DELETE + sinkronisasi section.
  buttonByText(action, 'Hapus dari koleksi').click();

  await waitFor(
    () => /Belum ada di koleksi/.test(action.textContent) &&
      /Media berhasil dihapus dari koleksi/.test(action.textContent),
    { label: 'status detail berubah setelah hapus' }
  );

  assert.ok(buttonByText(action, 'Tambah ke koleksi'));
  assert.equal(isHidden(app, 'collection-grid'), true);
  assert.match(text(app, '#collection-summary'), /0 media tersimpan/);
  assert.match(text(app, '#collection-status'), /Koleksi masih kosong/);

  const deleteCall = backend.calls.find((call) =>
    call.method === 'DELETE' && call.path === '/users/7/collection/1'
  );
  assert.ok(deleteCall, 'DELETE koleksi harus terkirim');
  assert.match(
    normalizeHeader(deleteCall.headers, 'Authorization'),
    /^Bearer jwt-rahasia-/
  );
  assert.equal(backend.state.collections.get(7).length, 0);
  assert.deepEqual(
    Array.from(changedEvents[changedEvents.length - 1].mediaIds),
    []
  );

  // Tambah lagi dari dialog detail -> POST + kartu kembali ke section.
  buttonByText(action, 'Tambah ke koleksi').click();

  await waitFor(
    () => /Sudah ada di koleksi/.test(action.textContent) &&
      !isHidden(app, 'collection-grid') &&
      app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'media kembali masuk koleksi' }
  );

  assert.ok(buttonByText(action, 'Hapus dari koleksi'));
  assert.match(text(app, '#collection-summary'), /1 media tersimpan/);
  assert.match(text(app, '#collection-grid article h3'), /Media Satu/);

  const addCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/users/7/collection/1'
  );
  assert.ok(addCall, 'POST koleksi harus terkirim');
  assert.match(
    normalizeHeader(addCall.headers, 'Authorization'),
    /^Bearer jwt-rahasia-/
  );
  assert.equal(addCall.body, undefined, 'POST koleksi tidak mengirim body');
  assert.deepEqual(backend.state.collections.get(7), [1]);
  assert.deepEqual(
    Array.from(changedEvents[changedEvents.length - 1].mediaIds),
    [1]
  );

  // Hapus lewat tombol kartu di section Koleksi Saya.
  const removeCardButton = buttonByText(
    app.document.querySelector('#collection-grid article'),
    'Hapus dari koleksi'
  );
  assert.ok(removeCardButton);
  removeCardButton.click();

  await waitFor(
    () => isHidden(app, 'collection-grid') &&
      /Koleksi masih kosong/.test(text(app, '#collection-status')) &&
      isHidden(app, 'media-detail-dialog') === false &&
      /Belum ada di koleksi/.test(action.textContent),
    { label: 'hapus dari kartu koleksi menyinkronkan detail' }
  );

  assert.equal(
    backend.calls.filter((call) => call.method === 'DELETE' && call.path === '/users/7/collection/1').length,
    2
  );
});

test('koleksi: loading, error, retry, dan empty state bekerja', async (t) => {
  let userCallCount = 0;
  let releaseSecond = null;

  const backend = createMockBackend({
    override: async (call) => {
      if (call.path === '/users/7' && call.method === 'GET') {
        userCallCount += 1;
        if (userCallCount === 1) {
          return jsonResponse(
            { message: 'Koleksi sedang tidak tersedia.' },
            { status: 500 }
          );
        }
        if (userCallCount === 2) {
          return new Promise((resolve) => {
            releaseSecond = () => resolve(jsonResponse({
              data: {
                id: 7,
                name: 'Pengguna Demo',
                role: 'user',
                media_collection: [],
                media_collection_count: 0,
                created_at: '2026-12-29T09:00:00+00:00',
                updated_at: '2026-12-29T09:00:00+00:00',
              },
            }));
          });
        }
      }
      return undefined;
    },
  });

  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      /Koleksi sedang tidak tersedia/.test(text(app, '#collection-status')),
    { label: 'error state koleksi tampil' }
  );

  assert.equal(isHidden(app, 'collection-retry'), false);
  assert.equal(isHidden(app, 'collection-grid'), true);
  assert.match(text(app, '#collection-summary'), /Koleksi belum dapat dimuat/);
  assert.equal(app.document.getElementById('collection-panel').getAttribute('aria-busy'), 'false');

  app.click('#collection-retry');

  await waitFor(
    () => app.document.getElementById('collection-panel').getAttribute('aria-busy') === 'true',
    { label: 'loading state koleksi tampil' }
  );

  assert.match(text(app, '#collection-status'), /Sedang mengambil daftar koleksi/);
  assert.match(text(app, '#collection-summary'), /Memuat koleksi/);
  assert.equal(isHidden(app, 'collection-retry'), true);
  assert.equal(isHidden(app, 'collection-grid'), true);
  await waitFor(() => typeof releaseSecond === 'function', { label: 'respons kedua tertahan' });

  releaseSecond();

  await waitFor(
    () => app.document.getElementById('collection-panel').getAttribute('aria-busy') === 'false' &&
      /Koleksi masih kosong/.test(text(app, '#collection-status')),
    { label: 'empty state koleksi tampil' }
  );

  assert.equal(isHidden(app, 'collection-grid'), true);
  assert.equal(isHidden(app, 'collection-retry'), true);
  assert.match(text(app, '#collection-summary'), /0 media tersimpan di koleksi Pengguna Demo/);
  assert.equal(userCallCount, 2);
});

test('koleksi: konflik 409 menampilkan pesan dan menyinkronkan ulang daftar dari server', async (t) => {
  const backend = createMockBackend({
    catalog: [
      makeMedia({ id: 1, title: 'Media Satu' }),
      makeMedia({ id: 2, title: 'Media Dua' }),
    ],
    collections: { 7: [1] },
  });
  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'koleksi awal siap' }
  );

  const action = await openDetail(app, 1);
  await waitFor(
    () => /Belum ada di koleksi/.test(action.textContent),
    { label: 'detail media kedua belum dikoleksi' }
  );

  // Server menambahkan media lebih dulu (mis. dari tab lain) sebelum klik pengguna.
  backend.state.collections.get(7).push(2);

  buttonByText(action, 'Tambah ke koleksi').click();

  await waitFor(
    () => /Media sudah ada dalam koleksi user/.test(action.textContent) &&
      /Sudah ada di koleksi/.test(action.textContent) &&
      app.document.querySelectorAll('#collection-grid article').length === 2,
    { label: '409 ditangani dan daftar disinkronkan' }
  );

  const postCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/users/7/collection/2'
  );
  assert.ok(postCall);
  assert.match(normalizeHeader(postCall.headers, 'Authorization'), /^Bearer /);
  assert.equal(
    backend.calls.filter((call) => call.path === '/users/7' && call.method === 'GET').length,
    2,
    '409 memicu GET ulang koleksi'
  );
  assert.match(text(app, '#collection-summary'), /2 media tersimpan/);
});

test('koleksi: error 403 saat hapus mempertahankan item dan menampilkan pesan server', async (t) => {
  const backend = createMockBackend({
    catalog: [makeMedia({ id: 1, title: 'Media Satu' })],
    collections: { 7: [1] },
    override: async (call) => {
      if (call.method === 'DELETE' && call.path === '/users/7/collection/1') {
        return jsonResponse(
          { message: 'Anda tidak memiliki izin untuk melakukan aksi ini.' },
          { status: 403 }
        );
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'koleksi siap' }
  );

  const action = await openDetail(app, 0);
  await waitFor(
    () => /Sudah ada di koleksi/.test(action.textContent),
    { label: 'status koleksi detail siap' }
  );

  buttonByText(action, 'Hapus dari koleksi').click();

  await waitFor(
    () => /Anda tidak memiliki izin untuk melakukan aksi ini/.test(action.textContent),
    { label: 'pesan 403 tampil di detail' }
  );

  assert.match(action.textContent, /Sudah ada di koleksi/);
  assert.match(text(app, '#collection-feedback'), /Anda tidak memiliki izin/);
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), true);
  assert.equal(app.document.querySelectorAll('#collection-grid article').length, 1);
  assert.deepEqual(backend.state.collections.get(7), [1]);
});

test('koleksi: error 404 saat hapus menampilkan pesan dan memuat ulang koleksi', async (t) => {
  const backend = createMockBackend({
    catalog: [makeMedia({ id: 1, title: 'Media Satu' })],
    collections: { 7: [1] },
  });
  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'koleksi siap' }
  );

  // Data sudah dihapus di server (stale di klien).
  backend.state.collections.set(7, []);

  const removeButton = buttonByText(
    app.document.querySelector('#collection-grid article'),
    'Hapus dari koleksi'
  );
  removeButton.click();

  await waitFor(
    () => isHidden(app, 'collection-grid') &&
      /Media tidak ditemukan dalam koleksi user/.test(text(app, '#collection-feedback')) &&
      /Koleksi masih kosong/.test(text(app, '#collection-status')),
    { label: '404 ditangani dan daftar kosong tampil' }
  );

  assert.equal(app.window.FlipPlaySession.isAuthenticated(), true);
  assert.ok(
    backend.calls.filter((call) => call.path === '/users/7').length >= 2,
    '404 memicu GET ulang koleksi'
  );
});

test('koleksi: 401 pada aksi terproteksi mengakhiri sesi dan mengembalikan UI ke tamu', async (t) => {
  const backend = createMockBackend({
    catalog: [makeMedia({ id: 1, title: 'Media Satu' })],
    collections: { 7: [] },
    override: async (call) => {
      if (call.method === 'POST' && call.path === '/users/7/collection/1') {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      /Koleksi masih kosong/.test(text(app, '#collection-status')),
    { label: 'koleksi kosong siap' }
  );

  const action = await openDetail(app, 0);
  await waitFor(
    () => /Belum ada di koleksi/.test(action.textContent),
    { label: 'detail siap ditambah' }
  );

  buttonByText(action, 'Tambah ke koleksi').click();

  await waitFor(
    () => app.window.FlipPlaySession.getSnapshot().authenticated === false &&
      !isHidden(app, 'collection-guest') &&
      isHidden(app, 'collection-panel') &&
      /Sesi login berakhir/.test(text(app, '#account-notice')),
    { label: '401 mengakhiri sesi' }
  );

  assert.equal(isHidden(app, 'account-desktop-guest'), false);
  assert.match(action.textContent, /Masuk untuk menambah media ini ke koleksi/);

  const postCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/users/7/collection/1'
  );
  assert.ok(postCall);
  assert.match(normalizeHeader(postCall.headers, 'Authorization'), /^Bearer /);
});

test('koleksi: event catalog-refresh-requested memuat ulang koleksi setelah media berubah', async (t) => {
  const backend = createMockBackend({
    catalog: [makeMedia({ id: 1, title: 'Judul Lama' })],
    collections: { 7: [1] },
  });
  const { app } = await startApp(t, backend);
  await loginUser(app);

  await waitFor(
    () => !isHidden(app, 'collection-grid') &&
      /Judul Lama/.test(text(app, '#collection-grid article h3')),
    { label: 'koleksi awal tampil' }
  );

  backend.state.catalog[0].title = 'Judul Baru Setelah Edit';
  app.window.dispatchEvent(
    new app.window.CustomEvent('flipplay:catalog-refresh-requested', {
      detail: { reason: 'updated', mediaId: 1 },
    })
  );

  await waitFor(
    () => /Judul Baru Setelah Edit/.test(text(app, '#collection-grid article h3')),
    { label: 'koleksi tersinkron setelah media berubah' }
  );

  assert.equal(
    backend.calls.filter((call) => call.path === '/users/7' && call.method === 'GET').length,
    2
  );
});
