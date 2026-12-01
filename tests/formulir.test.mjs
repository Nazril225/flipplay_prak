/**
 * Tes formulir kontak (interaksi Modul 1 + validasi per-field Modul 2).
 *
 * Formulir ini adalah simulasi: tidak boleh ada request jaringan,
 * tidak boleh ada penyimpanan di peramban, dan isi pesan tidak boleh
 * bocor ke konsol.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createApp,
  createFetchMock,
  jikanPayload,
  jsonResponse,
  sampleAnime,
  waitFor,
} from './helpers/app-harness.mjs';

async function appSiap(t) {
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());
  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'katalog live termuat',
  });
  return app;
}

test('form: submit kosong menampilkan tiga pesan error dan memfokuskan field pertama', async (t) => {
  const app = await appSiap(t);

  app.click('#contact-submit');

  assert.equal(
    app.document.getElementById('contact-name-error').textContent.trim(),
    'Nama wajib diisi.'
  );
  assert.equal(
    app.document.getElementById('contact-email-error').textContent.trim(),
    'Email wajib diisi.'
  );
  assert.equal(
    app.document.getElementById('contact-message-error').textContent.trim(),
    'Pesan wajib diisi.'
  );
  assert.equal(
    app.document.getElementById('contact-name').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('contact-email').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.getElementById('contact-message').getAttribute('aria-invalid'),
    'true'
  );
  assert.equal(
    app.document.activeElement,
    app.document.getElementById('contact-name'),
    'fokus diarahkan ke field pertama yang tidak valid'
  );
  assert.match(app.document.getElementById('contact-status').textContent, /belum valid/i);
});

test('form: nilai dengan format salah ditolak per field', async (t) => {
  const app = await appSiap(t);

  app.type('#contact-name', 'A');
  app.type('#contact-email', 'bukan-email');
  app.type('#contact-message', 'pendek');

  app.click('#contact-submit');

  assert.equal(
    app.document.getElementById('contact-name-error').textContent.trim(),
    'Nama minimal 2 karakter.'
  );
  assert.equal(
    app.document.getElementById('contact-email-error').textContent.trim(),
    'Format email belum benar. Contoh: nama@email.com'
  );
  assert.equal(
    app.document.getElementById('contact-message-error').textContent.trim(),
    'Pesan minimal 10 karakter.'
  );
});

test('form: pesan error per field hilang saat isian diperbaiki', async (t) => {
  const app = await appSiap(t);

  app.click('#contact-submit');
  assert.notEqual(app.document.getElementById('contact-name-error').textContent.trim(), '');

  app.type('#contact-name', 'Nazril');

  assert.equal(app.document.getElementById('contact-name-error').textContent.trim(), '');
  assert.equal(
    app.document.getElementById('contact-name').getAttribute('aria-invalid'),
    null,
    'atribut aria-invalid dilepas setelah nilai benar'
  );
});

test('form: submit valid menampilkan pesan jujur, mengosongkan form, tanpa request', async (t) => {
  const app = await appSiap(t);
  const requestSebelum = app.fetchImpl.jikanCalls().length;

  app.type('#contact-name', 'Nazril');
  app.type('#contact-email', 'nazril@example.com');
  app.type('#contact-message', 'Halo, saya ingin rekomendasi anime untuk akhir pekan.');
  app.click('#contact-submit');

  const status = app.document.getElementById('contact-status').textContent;
  assert.match(status, /Validasi selesai/);
  assert.match(status, /tidak dikirim ke server/);
  assert.match(status, /tidak disimpan di peramban/);

  assert.equal(app.document.getElementById('contact-name').value, '', 'form dikosongkan');
  assert.equal(app.document.getElementById('contact-email').value, '');
  assert.equal(app.document.getElementById('contact-message').value, '');
  assert.equal(app.fetchImpl.jikanCalls().length, requestSebelum, 'tidak ada request jaringan dari form');
});

test('form: isi formulir tidak bocor ke konsol', async (t) => {
  const app = await appSiap(t);
  const rahasia = 'rahasia-untuk-dicek-123456';

  app.type('#contact-name', 'Nazril');
  app.type('#contact-email', 'nazril@example.com');
  app.type('#contact-message', rahasia);
  app.click('#contact-submit');

  const gabungan = app.logs.map((log) => log.message).join('\n');
  assert.ok(!gabungan.includes(rahasia), 'isi pesan tidak dicetak ke konsol');
  assert.ok(!gabungan.includes('nazril@example.com'), 'isi email tidak dicetak ke konsol');
});

test('form: tidak ada penyimpanan di localStorage/sessionStorage', async (t) => {
  const app = await appSiap(t);

  app.type('#contact-name', 'Nazril');
  app.type('#contact-email', 'nazril@example.com');
  app.type('#contact-message', 'Halo, saya ingin rekomendasi anime untuk akhir pekan.');
  app.click('#contact-submit');

  assert.equal(app.window.localStorage.length, 0, 'localStorage tetap kosong');
  assert.equal(app.window.sessionStorage.length, 0, 'sessionStorage tetap kosong');
});
