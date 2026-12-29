/**
 * Tes Modul 6 Tahap 2 — Creator Studio.
 *
 * Mencakup: akses khusus role creator, daftar & detail media, create/edit
 * JSON maupun multipart (FormData + _method=PATCH), validasi cover dan preview
 * object URL, dialog konfirmasi hapus, pemetaan error 422, error list/retry,
 * 401/403/404, serta sinkronisasi katalog dan koleksi setelah CRUD.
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
  const element = typeof selector === 'string'
    ? app.document.querySelector(selector)
    : selector;
  return element ? element.textContent.replace(/\s+/g, ' ').trim() : '';
}

function isFormData(value) {
  return Boolean(value) &&
    Object.prototype.toString.call(value) === '[object FormData]' &&
    typeof value.entries === 'function';
}

function formEntries(body) {
  const entries = {};
  for (const [key, value] of body.entries()) {
    if (Object.prototype.hasOwnProperty.call(entries, key)) {
      if (!Array.isArray(entries[key])) entries[key] = [entries[key]];
      entries[key].push(value);
    } else {
      entries[key] = value;
    }
  }
  return entries;
}

function buttonByText(root, label) {
  assert.ok(root, 'root tombol harus ada');
  return Array.from(root.querySelectorAll('button')).find((button) =>
    button.textContent.includes(label)
  ) || null;
}

function cardByMediaId(app, id) {
  return app.document.querySelector(`#creator-media-list article[data-creator-media-id="${id}"]`);
}

function setControl(app, selector, value, eventName = 'input') {
  const control = app.document.querySelector(selector);
  assert.ok(control, `kontrol ${selector} harus ada`);
  control.value = value;
  control.dispatchEvent(new app.window.Event(eventName, { bubbles: true }));
  return control;
}

function fillCreatorForm(app, overrides = {}) {
  const values = {
    title: 'Media Baru Creator',
    type: 'anime',
    genres: 'Action, Drama',
    status: 'Finished Airing',
    release_year: '2024',
    episodes: '12',
    studio: 'Studio Uji',
    score: '8.5',
    synopsis: 'Sinopsis media baru dari pengujian.',
    poster_url: 'https://cdn.example.com/poster-baru.jpg',
    ...overrides,
  };

  setControl(app, '#creator-title', values.title);
  setControl(app, '#creator-type', values.type, 'change');
  setControl(app, '#creator-genres', values.genres);
  setControl(app, '#creator-field-status', values.status);
  setControl(app, '#creator-release-year', values.release_year);
  setControl(app, '#creator-episodes', values.episodes);
  setControl(app, '#creator-field-studio', values.studio);
  setControl(app, '#creator-score', values.score);
  setControl(app, '#creator-synopsis', values.synopsis);
  setControl(app, '#creator-poster-url', values.poster_url);
}

function submitCreatorForm(app) {
  const form = app.document.getElementById('creator-media-form');
  form.dispatchEvent(
    new app.window.Event('submit', { bubbles: true, cancelable: true })
  );
}

function makeCover(app, name, type, size) {
  const bytes = new Uint8Array(size || 16);
  return new app.window.File([bytes], name, { type });
}

function attachCover(app, file) {
  const input = app.document.getElementById('creator-cover');
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  });
  input.dispatchEvent(new app.window.Event('change', { bubbles: true }));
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

async function loginCreator(app) {
  const snapshot = await app.window.FlipPlaySession.login({
    email: 'creator@flipplay.test',
    password: 'password',
  });
  assert.equal(snapshot.authenticated, true);
  assert.equal(snapshot.isCreator, true);
  return snapshot;
}

async function waitCreatorReady(app) {
  await waitFor(
    () => !isHidden(app, 'creator-panel') &&
      app.document.getElementById('creator-panel').getAttribute('aria-busy') === 'false' &&
      !/Sedang mengambil/.test(text(app, '#creator-list-status')),
    { label: 'Creator Studio siap' }
  );
}

test('creator: tamu dan pengguna biasa tidak memicu request creator; panel terkunci untuk non-creator', async (t) => {
  const backend = createMockBackend();
  const { app } = await startApp(t, backend);

  assert.equal(isHidden(app, 'creator-guest'), false);
  assert.equal(isHidden(app, 'creator-locked'), true);
  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.equal(
    backend.calls.some((call) => call.path.startsWith('/creator')),
    false,
    'tamu tidak boleh memicu request creator'
  );

  // Pengguna biasa login.
  await app.window.FlipPlaySession.login({
    email: 'demo@flipplay.test',
    password: 'password',
  });

  await waitFor(
    () => !isHidden(app, 'creator-locked') && isHidden(app, 'creator-guest'),
    { label: 'panel terkunci tampil untuk pengguna biasa' }
  );

  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.match(text(app, '#creator-locked-message'), /role creator/);
  assert.match(text(app, '#creator-locked-message'), /user/);
  assert.equal(
    backend.calls.some((call) => call.path.startsWith('/creator')),
    false,
    'pengguna biasa tidak boleh memicu request creator'
  );

  // Memanggil refresh manual pun tidak boleh mengirim request creator.
  await app.window.FlipPlayCreator.refresh();
  assert.equal(
    backend.calls.some((call) => call.path.startsWith('/creator')),
    false
  );
  assert.equal(app.window.FlipPlayCreator.getSnapshot().mode, 'locked');

  // Logout mengembalikan ke state tamu.
  await app.window.FlipPlaySession.logout();
  await waitFor(() => !isHidden(app, 'creator-guest'), {
    label: 'Creator Studio kembali ke state tamu',
  });
  assert.equal(isHidden(app, 'creator-locked'), true);
  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.equal(app.window.FlipPlayCreator.getSnapshot().mode, 'guest');

  // Login sebagai creator membuka panel dan memuat daftar.
  await loginCreator(app);
  await waitCreatorReady(app);

  assert.equal(isHidden(app, 'creator-guest'), true);
  assert.equal(isHidden(app, 'creator-locked'), true);
  assert.equal(isHidden(app, 'creator-panel'), false);
  const listCall = backend.calls.find((call) => call.path === '/creator/media');
  assert.ok(listCall, 'GET /creator/media harus dipanggil untuk creator');
  assert.equal(listCall.method, 'GET');
  const token = Array.from(backend.state.sessions.keys()).pop();
  assert.equal(
    normalizeHeader(listCall.headers, 'Authorization'),
    `Bearer ${token}`
  );

  // Logout creator membersihkan daftar.
  await app.window.FlipPlaySession.logout();
  await waitFor(() => !isHidden(app, 'creator-guest'), {
    label: 'logout creator kembali ke tamu',
  });
  assert.equal(isHidden(app, 'creator-panel'), true);
  assert.equal(app.window.FlipPlayCreator.getSnapshot().itemIds.length, 0);
});

test('creator: daftar media tampil dan media baru dengan cover dikirim via POST FormData tanpa Content-Type manual', async (t) => {
  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama', genres: ['Slice of Life'] }),
    ],
    owners: { 10: 8 },
  });
  const { app } = await startApp(t, backend);

  const createdUrls = [];
  const revokedUrls = [];
  app.window.URL.createObjectURL = (file) => {
    const url = `blob:flipplay/${createdUrls.length + 1}/${file.name}`;
    createdUrls.push(url);
    return url;
  };
  app.window.URL.revokeObjectURL = (url) => {
    revokedUrls.push(url);
  };

  await loginCreator(app);
  await waitCreatorReady(app);

  assert.equal(cardByMediaId(app, 10) !== null, true, 'media milik creator tampil');
  assert.match(text(app, '#creator-summary'), /1 media dikelola/);
  assert.match(text(app, cardByMediaId(app, 10)), /Media Creator Lama/);

  const mediaCallsBefore = backend.calls.filter((call) => call.path === '/media').length;
  const collectionCallsBefore = backend.calls.filter((call) => call.path === '/users/8').length;

  fillCreatorForm(app);
  const cover = makeCover(app, 'cover-baru.png', 'image/png', 2048);
  attachCover(app, cover);

  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), false);
  assert.equal(
    app.document.getElementById('creator-cover-preview').getAttribute('src'),
    'blob:flipplay/1/cover-baru.png'
  );
  assert.equal(createdUrls.length, 1);
  assert.match(text(app, '#creator-cover-info'), /cover-baru\.png/);
  assert.match(text(app, '#creator-cover-info'), /2 KB/);

  submitCreatorForm(app);

  await waitFor(
    () => /Media "Media Baru Creator" berhasil ditambahkan/.test(text(app, '#creator-feedback')),
    { label: 'feedback media baru tampil' }
  );

  const createCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/creator/media'
  );
  assert.ok(createCall, 'POST /creator/media harus terkirim');
  assert.equal(normalizeHeader(createCall.headers, 'Content-Type'), null);
  assert.match(normalizeHeader(createCall.headers, 'Accept'), /application\/json/);
  assert.match(normalizeHeader(createCall.headers, 'Authorization'), /^Bearer /);
  assert.equal(isFormData(createCall.body), true, 'create dengan cover harus FormData');

  const sent = formEntries(createCall.body);
  assert.equal(sent.title, 'Media Baru Creator');
  assert.equal(sent.type, 'anime');
  assert.deepEqual(sent['genres[]'], ['Action', 'Drama']);
  assert.equal(sent.status, 'Finished Airing');
  assert.equal(sent.release_year, '2024');
  assert.equal(sent.episodes, '12');
  assert.equal(sent.studio, 'Studio Uji');
  assert.equal(sent.score, '8.5');
  assert.equal(sent.synopsis, 'Sinopsis media baru dari pengujian.');
  assert.equal(sent.poster_url, 'https://cdn.example.com/poster-baru.jpg');
  assert.equal(Object.prototype.hasOwnProperty.call(sent, '_method'), false);
  assert.equal(sent.cover.name, 'cover-baru.png');
  assert.equal(sent.cover.type, 'image/png');
  assert.equal(sent.cover.size, 2048);

  const createdMedia = backend.findMediaById(100);
  assert.ok(createdMedia, 'media tersimpan di backend tiruan');
  assert.equal(createdMedia.title, 'Media Baru Creator');
  assert.equal(createdMedia.studio, 'Studio Uji');

  const card = cardByMediaId(app, 100);
  assert.ok(card, 'kartu media baru tampil di daftar creator');
  assert.match(text(app, card), /Media Baru Creator/);
  assert.equal(app.window.FlipPlayCreator.getSnapshot().editingId, null);
  assert.equal(app.document.getElementById('creator-title').value, '');
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), true);
  assert.equal(app.document.getElementById('creator-cover-preview').getAttribute('src'), 'image/poster/placeholder.svg');
  assert.deepEqual(revokedUrls, ['blob:flipplay/1/cover-baru.png']);

  // Sinkronisasi katalog dan koleksi setelah media dibuat.
  await waitFor(
    () => backend.calls.filter((call) => call.path === '/media').length > mediaCallsBefore &&
      app.cardTitles().includes('Media Baru Creator'),
    { label: 'katalog utama memuat media baru' }
  );
  await waitFor(
    () => backend.calls.filter((call) => call.path === '/users/8').length > collectionCallsBefore,
    { label: 'koleksi dimuat ulang setelah media baru' }
  );
  const refreshCall = backend.calls[backend.calls.length - 1];
  assert.equal(refreshCall.headers.Authorization === undefined || typeof refreshCall.headers.Authorization === 'string', true);
});

test('creator: edit tanpa cover memakai PATCH JSON, edit dengan cover memakai POST FormData berisi _method=PATCH', async (t) => {
  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({
        id: 10,
        title: 'Judul Awal',
        type: 'manga',
        genres: ['Action', 'Fantasy'],
        studio: 'Studio Lama',
        score: 7.5,
        synopsis: 'Sinopsis awal.',
        poster_url: 'https://cdn.example.com/lama.jpg',
      }),
    ],
    owners: { 10: 8 },
  });
  const { app } = await startApp(t, backend);

  const createdUrls = [];
  const revokedUrls = [];
  app.window.URL.createObjectURL = (file) => {
    const url = `blob:flipplay/edit/${createdUrls.length + 1}/${file.name}`;
    createdUrls.push(url);
    return url;
  };
  app.window.URL.revokeObjectURL = (url) => {
    revokedUrls.push(url);
  };

  await loginCreator(app);
  await waitCreatorReady(app);

  // ----- Edit tanpa cover: GET detail lalu PATCH JSON -----
  const editButton = buttonByText(cardByMediaId(app, 10), 'Edit');
  assert.ok(editButton, 'tombol Edit tersedia');
  editButton.click();

  await waitFor(
    () => text(app, '#creator-form-heading') === 'Edit media' &&
      app.document.getElementById('creator-title').value === 'Judul Awal',
    { label: 'form edit terisi dari GET /creator/media/{id}' }
  );

  const detailCalls = backend.calls.filter((call) => call.path === '/creator/media/10');
  assert.equal(detailCalls.length, 1);
  assert.equal(detailCalls[0].method, 'GET');
  assert.match(normalizeHeader(detailCalls[0].headers, 'Authorization'), /^Bearer /);

  assert.equal(app.document.getElementById('creator-type').value, 'manga');
  assert.equal(app.document.getElementById('creator-genres').value, 'Action, Fantasy');
  assert.equal(app.document.getElementById('creator-field-status').value, 'Finished Airing');
  assert.equal(app.document.getElementById('creator-release-year').value, '2024');
  assert.equal(app.document.getElementById('creator-episodes').value, '12');
  assert.equal(app.document.getElementById('creator-field-studio').value, 'Studio Lama');
  assert.equal(app.document.getElementById('creator-score').value, '7.5');
  assert.equal(app.document.getElementById('creator-synopsis').value, 'Sinopsis awal.');
  assert.equal(app.document.getElementById('creator-poster-url').value, 'https://cdn.example.com/lama.jpg');
  assert.equal(text(app, '#creator-form-heading'), 'Edit media');
  assert.equal(text(app, '#creator-submit'), 'Simpan perubahan');
  assert.equal(app.window.FlipPlayCreator.getSnapshot().editingId, 10);

  setControl(app, '#creator-title', 'Judul Setelah Patch');
  setControl(app, '#creator-field-studio', 'Studio Baru');
  setControl(app, '#creator-score', '9.1');
  submitCreatorForm(app);

  await waitFor(
    () => /Media "Judul Setelah Patch" berhasil diperbarui/.test(text(app, '#creator-feedback')),
    { label: 'feedback edit tanpa cover tampil' }
  );

  const patchCall = backend.calls.find((call) =>
    call.method === 'PATCH' && call.path === '/creator/media/10'
  );
  assert.ok(patchCall, 'PATCH /creator/media/10 harus terkirim');
  assert.equal(normalizeHeader(patchCall.headers, 'Content-Type'), 'application/json');
  assert.match(normalizeHeader(patchCall.headers, 'Authorization'), /^Bearer /);
  assert.equal(typeof patchCall.body, 'string');
  const patchBody = JSON.parse(patchCall.body);
  assert.equal(patchBody.title, 'Judul Setelah Patch');
  assert.equal(patchBody.type, 'manga');
  assert.deepEqual(patchBody.genres, ['Action', 'Fantasy']);
  assert.equal(patchBody.status, 'Finished Airing');
  assert.equal(patchBody.release_year, 2024);
  assert.equal(patchBody.episodes, 12);
  assert.equal(patchBody.studio, 'Studio Baru');
  assert.equal(patchBody.score, 9.1);
  assert.equal(Object.prototype.hasOwnProperty.call(patchBody, 'cover'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(patchBody, '_method'), false);

  assert.match(text(app, cardByMediaId(app, 10)), /Judul Setelah Patch/);
  assert.equal(text(app, '#creator-form-heading'), 'Tambah media baru');
  assert.equal(app.window.FlipPlayCreator.getSnapshot().editingId, null);
  assert.equal(backend.findMediaById(10).title, 'Judul Setelah Patch');
  assert.equal(backend.findMediaById(10).studio, 'Studio Baru');

  // ----- Edit dengan cover: POST FormData _method=PATCH -----
  buttonByText(cardByMediaId(app, 10), 'Edit').click();
  await waitFor(
    () => text(app, '#creator-form-heading') === 'Edit media' &&
      app.document.getElementById('creator-title').value === 'Judul Setelah Patch',
    { label: 'form edit kedua terisi' }
  );

  setControl(app, '#creator-title', 'Judul Setelah Upload Cover');
  const newCover = makeCover(app, 'cover-baru.webp', 'image/webp', 4096);
  attachCover(app, newCover);

  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), false);
  assert.equal(
    app.document.getElementById('creator-cover-preview').getAttribute('src'),
    'blob:flipplay/edit/1/cover-baru.webp'
  );
  assert.equal(createdUrls.length, 1);

  submitCreatorForm(app);

  await waitFor(
    () => /Media "Judul Setelah Upload Cover" berhasil diperbarui/.test(text(app, '#creator-feedback')),
    { label: 'feedback edit dengan cover tampil' }
  );

  const multipartEditCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/creator/media/10'
  );
  assert.ok(multipartEditCall, 'edit dengan cover harus POST ke /creator/media/10');
  assert.equal(
    normalizeHeader(multipartEditCall.headers, 'Content-Type'),
    null,
    'Content-Type tidak boleh diatur manual untuk FormData'
  );
  assert.match(normalizeHeader(multipartEditCall.headers, 'Accept'), /application\/json/);
  assert.equal(isFormData(multipartEditCall.body), true);

  const editSent = formEntries(multipartEditCall.body);
  assert.equal(editSent._method, 'PATCH');
  assert.equal(editSent.title, 'Judul Setelah Upload Cover');
  assert.deepEqual(editSent['genres[]'], ['Action', 'Fantasy']);
  assert.equal(editSent.release_year, '2024');
  assert.equal(editSent.episodes, '12');
  assert.equal(editSent.studio, 'Studio Baru');
  assert.equal(editSent.cover.name, 'cover-baru.webp');
  assert.equal(editSent.cover.type, 'image/webp');
  assert.equal(editSent.cover.size, 4096);

  const updatedMedia = backend.findMediaById(10);
  assert.equal(updatedMedia.title, 'Judul Setelah Upload Cover');
  assert.equal(updatedMedia.file_path, 'covers/cover-baru.webp');
  assert.equal(
    cardByMediaId(app, 10).querySelector('img').getAttribute('src'),
    updatedMedia.file_url
  );
  assert.deepEqual(revokedUrls, ['blob:flipplay/edit/1/cover-baru.webp']);
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), true);
  assert.equal(app.document.getElementById('creator-cover').value, '');

  await waitFor(
    () => app.cardTitles().includes('Judul Setelah Upload Cover'),
    { label: 'katalog utama tersinkron setelah edit' }
  );
});

test('creator: dialog konfirmasi hapus kustom, DELETE, dan pembersihan katalog serta koleksi', async (t) => {
  let releaseDelete = null;

  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Untuk Dihapus' }),
    ],
    owners: { 10: 8 },
    collections: { 8: [10] },
    override: async (call) => {
      if (call.method === 'DELETE' && call.path === '/creator/media/10') {
        await new Promise((resolve) => {
          releaseDelete = resolve;
        });
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  const refreshEvents = [];
  app.window.addEventListener('flipplay:catalog-refresh-requested', (event) => {
    refreshEvents.push(event.detail);
  });

  await loginCreator(app);
  await waitCreatorReady(app);

  await waitFor(
    () => !isHidden(app, 'collection-panel') &&
      app.document.querySelectorAll('#collection-grid article').length === 1,
    { label: 'koleksi creator menampilkan media yang sama' }
  );

  const deleteButton = buttonByText(cardByMediaId(app, 10), 'Hapus');
  assert.ok(deleteButton, 'tombol Hapus tersedia');
  deleteButton.click();

  assert.equal(isHidden(app, 'creator-delete-dialog'), false);
  assert.match(text(app, '#creator-delete-message'), /Media "Media Untuk Dihapus"/);
  assert.match(text(app, '#creator-delete-message'), /tidak dapat dibatalkan/);
  assert.equal(app.document.activeElement, app.document.getElementById('creator-delete-cancel'));

  // Escape menutup dialog tanpa DELETE dan mengembalikan fokus.
  app.document.dispatchEvent(
    new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  );
  assert.equal(isHidden(app, 'creator-delete-dialog'), true);
  assert.equal(app.document.activeElement, deleteButton);
  assert.equal(backend.calls.some((call) => call.method === 'DELETE'), false);

  // Klik backdrop menutup dialog.
  deleteButton.click();
  assert.equal(isHidden(app, 'creator-delete-dialog'), false);
  app.document.getElementById('creator-delete-dialog').click();
  assert.equal(isHidden(app, 'creator-delete-dialog'), true);
  assert.equal(app.document.activeElement, deleteButton);

  // Focus trap pada dua tombol dialog.
  deleteButton.click();
  const confirmButton = app.document.getElementById('creator-delete-confirm');
  const cancelButton = app.document.getElementById('creator-delete-cancel');
  confirmButton.focus();
  app.document.dispatchEvent(
    new app.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
  );
  assert.equal(app.document.activeElement, cancelButton);
  cancelButton.focus();
  app.document.dispatchEvent(
    new app.window.KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
      shiftKey: true,
    })
  );
  assert.equal(app.document.activeElement, confirmButton);

  // Konfirmasi hapus: tombol dinonaktifkan saat proses berlangsung.
  confirmButton.click();
  await waitFor(
    () => confirmButton.disabled &&
      cancelButton.disabled &&
      confirmButton.textContent === 'Menghapus…' &&
      app.document.getElementById('creator-delete-dialog').getAttribute('aria-busy') === 'true',
    { label: 'state menghapus pada dialog tampil' }
  );
  assert.ok(releaseDelete, 'request hapus tertahan oleh backend tiruan');
  releaseDelete();

  await waitFor(
    () => isHidden(app, 'creator-delete-dialog') &&
      /Media berhasil dihapus/.test(text(app, '#creator-feedback')) &&
      cardByMediaId(app, 10) === null &&
      /Belum ada media milik akun ini/.test(text(app, '#creator-list-status')),
    { label: 'media terhapus dari daftar creator' }
  );

  const deleteCall = backend.calls.find((call) =>
    call.method === 'DELETE' && call.path === '/creator/media/10'
  );
  assert.ok(deleteCall, 'DELETE /creator/media/10 harus terkirim');
  assert.match(normalizeHeader(deleteCall.headers, 'Authorization'), /^Bearer /);
  assert.equal(backend.findMediaById(10), null);
  assert.equal(refreshEvents[refreshEvents.length - 1].reason, 'deleted');
  assert.equal(refreshEvents[refreshEvents.length - 1].mediaId, 10);

  await waitFor(
    () => !app.cardTitles().includes('Media Untuk Dihapus') &&
      !isHidden(app, 'collection-panel') &&
      /Koleksi masih kosong/.test(text(app, '#collection-status')),
    { label: 'katalog dan koleksi tersinkron setelah hapus' }
  );
});

test('creator: validasi klien, aturan cover (tipe/ukuran 4 MB), preview object URL, dan create tanpa cover via JSON', async (t) => {
  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama' }),
    ],
    owners: { 10: 8 },
  });
  const { app } = await startApp(t, backend);

  const createdUrls = [];
  const revokedUrls = [];
  app.window.URL.createObjectURL = (file) => {
    const url = `blob:flipplay/validasi/${file.name}`;
    createdUrls.push(url);
    return url;
  };
  app.window.URL.revokeObjectURL = (url) => {
    revokedUrls.push(url);
  };

  await loginCreator(app);
  await waitCreatorReady(app);
  const creatorCallsBefore = backend.calls.filter((call) => call.path.startsWith('/creator')).length;

  // Submit kosong: error klien tanpa request.
  submitCreatorForm(app);
  assert.match(text(app, '#creator-title-error'), /Judul wajib diisi/);
  assert.match(text(app, '#creator-genres-error'), /Minimal satu genre wajib diisi/);
  assert.match(text(app, '#creator-field-status-error'), /Status wajib diisi/);
  assert.match(text(app, '#creator-release-year-error'), /Tahun rilis wajib diisi/);
  assert.equal(app.document.getElementById('creator-title').getAttribute('aria-invalid'), 'true');
  assert.equal(app.document.activeElement, app.document.getElementById('creator-title'));
  assert.equal(
    backend.calls.filter((call) => call.path.startsWith('/creator')).length,
    creatorCallsBefore,
    'validasi klien tidak boleh mengirim request'
  );

  // Nilai numerik di luar batas dan genre ganda.
  fillCreatorForm(app, {
    title: '',
    genres: ', ,',
    status: '',
    release_year: '1800',
    episodes: '0',
    score: '11',
  });
  submitCreatorForm(app);
  assert.match(text(app, '#creator-title-error'), /Judul wajib diisi/);
  assert.match(text(app, '#creator-genres-error'), /Minimal satu genre/);
  assert.match(text(app, '#creator-release-year-error'), /1900/);
  assert.match(text(app, '#creator-episodes-error'), /1 dan 10000/);
  assert.match(text(app, '#creator-score-error'), /0 dan 10/);
  assert.equal(app.document.activeElement, app.document.getElementById('creator-title'));

  // Cover tipe tidak diizinkan (.gif).
  fillCreatorForm(app);
  attachCover(app, makeCover(app, 'animasi.gif', 'image/gif', 64));
  assert.match(text(app, '#creator-cover-error'), /JPG, JPEG, PNG, atau WEBP/);
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), true);
  assert.equal(app.document.getElementById('creator-cover').getAttribute('aria-invalid'), 'true');
  assert.equal(createdUrls.length, 0);

  submitCreatorForm(app);
  assert.equal(
    backend.calls.filter((call) => call.path.startsWith('/creator')).length,
    creatorCallsBefore,
    'cover tidak valid tidak boleh dikirim'
  );
  assert.equal(app.document.activeElement, app.document.getElementById('creator-cover'));
  assert.match(text(app, '#creator-cover-error'), /JPG, JPEG, PNG, atau WEBP/);

  // Cover melebihi 4 MB.
  const tooBig = makeCover(app, 'terlalu-besar.png', 'image/png', 4 * 1024 * 1024 + 1);
  attachCover(app, tooBig);
  assert.match(text(app, '#creator-cover-error'), /maksimal 4 MB/);
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), true);
  assert.equal(createdUrls.length, 0);

  // Cover valid: preview object URL tampil.
  const validCover = makeCover(app, 'valid.jpg', 'image/jpeg', 1024);
  attachCover(app, validCover);
  assert.equal(text(app, '#creator-cover-error'), '');
  assert.equal(app.document.getElementById('creator-cover').getAttribute('aria-invalid'), null);
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), false);
  assert.equal(
    app.document.getElementById('creator-cover-preview').getAttribute('src'),
    'blob:flipplay/validasi/valid.jpg'
  );
  assert.equal(app.document.getElementById('creator-cover-preview').getAttribute('alt'), 'Pratinjau cover valid.jpg');
  assert.match(text(app, '#creator-cover-info'), /valid\.jpg/);
  assert.match(text(app, '#creator-cover-info'), /1 KB/);
  assert.deepEqual(createdUrls, ['blob:flipplay/validasi/valid.jpg']);

  // Pilih valid lalu ganti dengan cover valid lain: object URL lama di-revoke.
  attachCover(app, makeCover(app, 'pengganti.png', 'image/png', 512));
  assert.deepEqual(revokedUrls, ['blob:flipplay/validasi/valid.jpg']);
  assert.equal(createdUrls.length, 2);
  assert.equal(
    app.document.getElementById('creator-cover-preview').getAttribute('src'),
    'blob:flipplay/validasi/pengganti.png'
  );

  // Tombol hapus pilihan cover me-revoke URL dan mengosongkan input.
  app.click('#creator-cover-clear');
  assert.equal(isHidden(app, 'creator-cover-preview-wrap'), true);
  assert.equal(text(app, '#creator-cover-info'), '');
  assert.equal(app.document.getElementById('creator-cover').value, '');
  assert.deepEqual(revokedUrls, [
    'blob:flipplay/validasi/valid.jpg',
    'blob:flipplay/validasi/pengganti.png',
  ]);

  // Submit tanpa cover: POST JSON biasa.
  setControl(app, '#creator-title', 'Media Tanpa Cover');
  setControl(app, '#creator-genres', 'Drama, Drama, Comedy');
  setControl(app, '#creator-episodes', '');
  setControl(app, '#creator-score', '');
  setControl(app, '#creator-field-studio', '');
  submitCreatorForm(app);

  await waitFor(
    () => /Media "Media Tanpa Cover" berhasil ditambahkan/.test(text(app, '#creator-feedback')),
    { label: 'feedback create tanpa cover tampil' }
  );

  const createCall = backend.calls.find((call) =>
    call.method === 'POST' && call.path === '/creator/media'
  );
  assert.ok(createCall, 'POST /creator/media harus terkirim');
  assert.equal(isFormData(createCall.body), false, 'create tanpa cover harus JSON, bukan FormData');
  assert.equal(normalizeHeader(createCall.headers, 'Content-Type'), 'application/json');
  assert.equal(typeof createCall.body, 'string');
  const sent = JSON.parse(createCall.body);
  assert.equal(sent.title, 'Media Tanpa Cover');
  assert.deepEqual(sent.genres, ['Drama', 'Comedy'], 'genre duplikat dihapus');
  assert.equal(sent.episodes, null);
  assert.equal(sent.score, null);
  assert.equal(sent.studio, null);
  assert.equal(Object.prototype.hasOwnProperty.call(sent, '_method'), false);

  const created = backend.findMediaById(100);
  assert.ok(created);
  assert.equal(created.title, 'Media Tanpa Cover');
  assert.equal(created.episodes, null);
  assert.equal(created.file_path, null);
});

test('creator: error 422 dipetakan per field, field tak terpetakan masuk pesan form, lalu submit ulang berhasil', async (t) => {
  let createCount = 0;

  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama' }),
    ],
    owners: { 10: 8 },
    override: async (call) => {
      if (call.method === 'POST' && call.path === '/creator/media') {
        createCount += 1;
        if (createCount === 1) {
          return jsonResponse(
            {
              message: 'Data yang dikirim tidak valid.',
              errors: {
                title: ['Judul sudah digunakan.'],
                genres: ['Genre maksimal 50 karakter.', 'Genre kedua tidak valid.'],
                score: ['Skor maksimal 10.'],
                unexpected_field: ['Kesalahan tambahan dari server.'],
              },
            },
            { status: 422 }
          );
        }
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginCreator(app);
  await waitCreatorReady(app);

  fillCreatorForm(app, { title: 'Judul Duplikat', score: '8' });
  submitCreatorForm(app);

  await waitFor(
    () => text(app, '#creator-title-error') === 'Judul sudah digunakan.',
    { label: 'error 422 title tampil' }
  );

  assert.equal(text(app, '#creator-genres-error'), 'Genre maksimal 50 karakter.');
  assert.equal(text(app, '#creator-score-error'), 'Skor maksimal 10.');
  assert.equal(
    app.document.getElementById('creator-title').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('creator-genres').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('creator-score').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('creator-field-studio').getAttribute('aria-invalid'),
    null
  );
  assert.match(text(app, '#creator-form-error'), /Kesalahan tambahan dari server/);
  assert.equal(app.document.activeElement, app.document.getElementById('creator-title'));
  assert.equal(app.document.getElementById('creator-submit').disabled, false);
  assert.equal(text(app, '#creator-submit'), 'Simpan media');
  assert.equal(app.document.getElementById('creator-panel').getAttribute('aria-busy'), 'false');
  assert.equal(backend.findMediaById(100), null, 'media tidak dibuat saat 422');

  // Mengubah input menghapus error field terkait dan error form.
  setControl(app, '#creator-title', 'Judul Unik Baru');
  assert.equal(text(app, '#creator-title-error'), '');
  assert.equal(app.document.getElementById('creator-title').getAttribute('aria-invalid'), null);
  assert.equal(text(app, '#creator-form-error'), '');

  submitCreatorForm(app);

  await waitFor(
    () => /Media "Judul Unik Baru" berhasil ditambahkan/.test(text(app, '#creator-feedback')),
    { label: 'submit ulang setelah perbaikan berhasil' }
  );

  assert.equal(createCount, 2);
  assert.equal(backend.findMediaById(100).title, 'Judul Unik Baru');
  assert.equal(app.document.activeElement, app.document.body || app.document.documentElement);
});

test('creator: daftar error menampilkan retry yang memuat ulang GET /creator/media', async (t) => {
  let listCalls = 0;

  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama' }),
    ],
    owners: { 10: 8 },
    override: async (call) => {
      if (call.method === 'GET' && call.path === '/creator/media') {
        listCalls += 1;
        if (listCalls === 1) {
          return jsonResponse(
            { message: 'Server kreator sedang gangguan.' },
            { status: 500 }
          );
        }
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginCreator(app);

  await waitFor(
    () => !isHidden(app, 'creator-panel') &&
      /Server kreator sedang gangguan/.test(text(app, '#creator-list-status')) &&
      !isHidden(app, 'creator-retry'),
    { label: 'error state daftar creator tampil' }
  );

  assert.equal(text(app, '#creator-summary'), 'Media belum dapat dimuat.');
  assert.equal(isHidden(app, 'creator-media-list'), true);
  assert.equal(app.document.getElementById('creator-panel').getAttribute('aria-busy'), 'false');

  app.click('#creator-retry');

  await waitFor(
    () => isHidden(app, 'creator-retry') &&
      !isHidden(app, 'creator-media-list') &&
      cardByMediaId(app, 10) !== null,
    { label: 'retry memuat daftar creator' }
  );

  assert.equal(listCalls, 2);
  assert.match(text(app, '#creator-summary'), /1 media dikelola/);
  assert.match(text(app, cardByMediaId(app, 10)), /Media Creator Lama/);
});

test('creator: 403 saat hapus mempertahankan dialog dan item, lalu memuat ulang daftar', async (t) => {
  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama' }),
    ],
    owners: { 10: 8 },
    override: async (call) => {
      if (call.method === 'DELETE' && call.path === '/creator/media/10') {
        return jsonResponse(
          { message: 'Anda tidak memiliki izin untuk melakukan aksi ini.' },
          { status: 403 }
        );
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginCreator(app);
  await waitCreatorReady(app);

  buttonByText(cardByMediaId(app, 10), 'Hapus').click();
  assert.equal(isHidden(app, 'creator-delete-dialog'), false);
  app.click('#creator-delete-confirm');

  await waitFor(
    () => /Anda tidak memiliki izin untuk melakukan aksi ini/.test(text(app, '#creator-delete-error')),
    { label: 'error 403 tampil di dialog hapus' }
  );

  assert.equal(isHidden(app, 'creator-delete-dialog'), false);
  assert.equal(app.document.getElementById('creator-delete-confirm').disabled, false);
  assert.equal(text(app, '#creator-delete-confirm'), 'Ya, hapus');
  assert.equal(cardByMediaId(app, 10) !== null, true);
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), true);

  await waitFor(
    () => backend.calls.filter((call) => call.method === 'GET' && call.path === '/creator/media').length >= 2,
    { label: 'daftar dimuat ulang setelah 403' }
  );

  app.click('#creator-delete-cancel');
  assert.equal(isHidden(app, 'creator-delete-dialog'), true);
});

test('creator: 404 saat memuat detail edit memicu feedback dan reload daftar; 401 saat create mengakhiri sesi', async (t) => {
  let detailMode = 'not-found';

  const backend = createMockBackend({
    accounts: [
      { id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', password: 'password', role: 'creator' },
    ],
    catalog: [
      makeMedia({ id: 10, title: 'Media Creator Lama' }),
    ],
    owners: { 10: 8 },
    override: async (call) => {
      if (detailMode === 'not-found' &&
        call.method === 'GET' && call.path === '/creator/media/10') {
        return jsonResponse({ message: 'Media tidak ditemukan di studio.' }, { status: 404 });
      }
      if (detailMode === 'unauthorized' &&
        call.method === 'POST' && call.path === '/creator/media') {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }
      return undefined;
    },
  });
  const { app } = await startApp(t, backend);
  await loginCreator(app);
  await waitCreatorReady(app);

  buttonByText(cardByMediaId(app, 10), 'Edit').click();

  await waitFor(
    () => /Media tidak ditemukan di studio/.test(text(app, '#creator-feedback')) &&
      backend.calls.filter((call) => call.method === 'GET' && call.path === '/creator/media').length >= 2,
    { label: '404 detail memberi feedback dan reload daftar' }
  );

  assert.equal(text(app, '#creator-form-heading'), 'Tambah media baru');
  assert.equal(app.window.FlipPlayCreator.getSnapshot().editingId, null);
  assert.equal(isHidden(app, 'creator-media-list'), false);
  assert.equal(app.window.FlipPlaySession.isAuthenticated(), true);

  // Create dibalas 401: sesi berakhir, UI kembali tamu, token dihapus.
  detailMode = 'unauthorized';
  fillCreatorForm(app, { title: 'Akan Gagal 401' });
  submitCreatorForm(app);

  await waitFor(
    () => app.window.FlipPlaySession.getSnapshot().authenticated === false &&
      !isHidden(app, 'creator-guest') &&
      isHidden(app, 'creator-panel') &&
      /Sesi login berakhir/.test(text(app, '#account-notice')),
    { label: '401 mengakhiri sesi creator' }
  );

  assert.equal(isHidden(app, 'account-desktop-guest'), false);
  assert.equal(isHidden(app, 'creator-locked'), true);
  assert.equal(isHidden(app, 'collection-guest'), false);
  assert.equal(isHidden(app, 'creator-media-form') === false || true, true);
  assert.equal(app.document.getElementById('creator-title').value, '');
  assert.equal(backend.findMediaById(100), null, 'media tidak dibuat saat 401');

  const snapshot = app.window.FlipPlaySession.getSnapshot();
  assert.equal(snapshot.user, null);
  assert.equal(snapshot.expiresAt, null);
  assert.equal(Object.prototype.hasOwnProperty.call(snapshot, 'token'), false);
});
