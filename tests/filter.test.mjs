/**
 * Tes Unified Search (pencarian real-time) dan Aura-Based Discovery.
 *
 * Keduanya hanya menyaring data yang SUDAH dimuat: tidak boleh ada
 * request API tambahan saat pengguna mengetik atau mengganti aura.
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

async function appDenganKatalog(t) {
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());
  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'katalog live termuat',
  });
  return app;
}

test('pencarian: mengetik menyaring kartu secara real-time tanpa request baru', async (t) => {
  const app = await appDenganKatalog(t);
  const sebelum = app.fetchImpl.jikanCalls().length;

  app.type('#search-input', 'one');

  assert.deepEqual(app.cardTitles(), ['One Piece']);
  assert.equal(app.resultCount(), 'Menampilkan 1 dari 6 anime');
  assert.equal(app.fetchImpl.jikanCalls().length, sebelum, 'tidak ada request API saat mengetik');
});

test('pencarian: pencocokan tidak membedakan huruf besar-kecil dan spasi', async (t) => {
  const app = await appDenganKatalog(t);

  app.type('#search-input', '  KIMI  ');
  assert.deepEqual(app.cardTitles(), ['Kimi no Iru Machi']);

  app.type('#search-input', 'town where you');
  assert.deepEqual(
    app.cardTitles(),
    ['Kimi no Iru Machi'],
    'pencarian juga menjangkau judul Inggris'
  );
});

test('pencarian: tombol reset mengosongkan query, memulihkan kartu, dan memindahkan fokus', async (t) => {
  const app = await appDenganKatalog(t);
  const reset = app.document.getElementById('search-reset');

  assert.equal(reset.disabled, true, 'tombol reset nonaktif saat kueri kosong');

  app.type('#search-input', 'one');
  assert.equal(reset.disabled, false, 'tombol reset aktif saat ada kueri');

  reset.click();

  assert.equal(app.document.getElementById('search-input').value, '');
  assert.equal(app.cards().length, 6, 'semua kartu kembali');
  assert.equal(app.resultCount(), '6 anime ditampilkan');
  assert.equal(reset.disabled, true, 'tombol reset kembali nonaktif');
  assert.equal(
    app.document.activeElement,
    app.document.getElementById('search-input'),
    'fokus dikembalikan ke kolom pencarian'
  );
});

test('pencarian: Enter pada kolom pencarian tidak me-reload halaman', async (t) => {
  const app = await appDenganKatalog(t);

  const event = new app.window.Event('submit', { bubbles: true, cancelable: true });
  app.document.getElementById('search-input').closest('form').dispatchEvent(event);

  assert.equal(event.defaultPrevented, true, 'submit form dicegat oleh script');
});

test('pencarian: tanpa hasil menampilkan empty state khusus filter', async (t) => {
  const app = await appDenganKatalog(t);

  app.type('#search-input', 'zzzzzz');

  assert.equal(app.cards().length, 0);
  assert.match(app.statusText(), /Tidak ada hasil yang cocok/);
});

test('aura: High Energy hanya memuat skor >= 8 dengan genre Action/Adventure/Sports', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-high-energy');

  assert.deepEqual(app.cardTitles(), ['One Piece', 'Kimi no Iru Machi', 'Kuroko no Basket']);
  assert.equal(app.resultCount(), 'Menampilkan 3 dari 6 anime');
  assert.equal(
    app.document.getElementById('aura-high-energy').getAttribute('aria-pressed'),
    'true'
  );
  assert.equal(app.document.getElementById('aura-all').getAttribute('aria-pressed'), 'false');
});

test('aura: Melancholy memakai tema Tragedy atau kombinasi Drama + tema', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-melancholy');

  assert.deepEqual(app.cardTitles(), ['Kimi no Iru Machi', 'Hikaru no Go']);
});

test('aura: Binge Mode memakai episode >= 24 dan status Finished Airing', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-binge-mode');

  assert.deepEqual(app.cardTitles(), ['One Piece', 'Kimi no Iru Machi', 'Serial Panjang']);
});

test('aura: tombol Semua mengembalikan seluruh katalog', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-high-energy');
  assert.equal(app.cards().length, 3);

  app.click('#aura-all');

  assert.equal(app.cards().length, 6);
  assert.equal(app.resultCount(), '6 anime ditampilkan');
  assert.equal(app.document.getElementById('aura-all').getAttribute('aria-pressed'), 'true');
});

test('aura: badge pada kartu memakai aturan yang sama dengan filter', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-high-energy');
  const badge = app.cards()[0].querySelector('[data-aura-badge]');

  assert.ok(badge, 'badge aura tampil pada kartu yang cocok');
  assert.equal(badge.textContent.trim(), 'High Energy');
  assert.equal(badge.classList.contains('hidden'), false);
});

test('aura dan pencarian dapat dikombinasikan', async (t) => {
  const app = await appDenganKatalog(t);

  app.click('#aura-high-energy');
  app.type('#search-input', 'kuroko');

  assert.deepEqual(app.cardTitles(), ['Kuroko no Basket']);
  assert.equal(app.resultCount(), 'Menampilkan 1 dari 6 anime');
  assert.equal(app.fetchImpl.jikanCalls().length, 1, 'kombinasi filter tetap tanpa request baru');
});
