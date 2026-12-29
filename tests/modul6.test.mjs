/**
 * Tes integrasi Modul 6 Tahap 1:
 * - GET /api/media ditampilkan di katalog,
 * - loading, error, dan empty state,
 * - fallback Jikan ketika API FlipPlay tidak tersedia,
 * - GET /api/media/{id} di dialog detail,
 * - Unified Search + Aura Filter tetap bekerja pada data API.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  API_BASE_URL,
  createApp,
  createFetchMock,
  jikanPayload,
  jsonResponse,
  sampleAnime,
  waitFor
} from './helpers/app-harness.mjs';

function makeMedia(overrides = {}) {
  return {
    id: 1,
    title: 'Frieren: Beyond Journey\'s End',
    type: 'anime',
    genres: ['Adventure', 'Drama'],
    status: 'Finished Airing',
    release_year: 2023,
    episodes: 28,
    studio: 'Madhouse',
    score: 9,
    synopsis: 'Perjalanan Frieren, penyihir elf, mengenang sahabat-sahabatnya.',
    poster_url: null,
    file_path: null,
    file_url: null,
    users_count: 2,
    created_at: '2026-12-29T09:19:20+00:00',
    updated_at: '2026-12-29T09:19:20+00:00',
    ...overrides
  };
}

function sampleMedia() {
  return [
    makeMedia(),
    makeMedia({
      id: 5,
      title: 'Berserk',
      type: 'manga',
      genres: ['Action', 'Dark Fantasy', 'Adventure'],
      status: 'Finished Airing',
      release_year: 1989,
      episodes: null,
      studio: null,
      score: 9.4,
      synopsis: 'Guts berjuang di dunia gelap penuh pertempuran.',
      poster_url: 'https://cdn.example.com/berserk.jpg',
      users_count: 1
    }),
    makeMedia({
      id: 9,
      title: 'Senja di Jakarta',
      type: 'drama',
      genres: ['Drama'],
      status: 'Completed',
      release_year: 2024,
      episodes: 8,
      studio: 'Studio Nusantara',
      score: 7.8,
      synopsis: null,
      users_count: 0
    })
  ];
}

function createApiHandler(mediaItems, users = []) {
  const calls = [];

  const handler = async (url, options) => {
    calls.push({ url, options });
    const parsed = new URL(url);

    if (options.method === 'GET' && parsed.pathname === '/api/media') {
      return jsonResponse({ data: mediaItems });
    }

    const detailMatch = parsed.pathname.match(/^\/api\/media\/(\d+)$/);
    if (options.method === 'GET' && detailMatch) {
      const id = Number(detailMatch[1]);
      const found = mediaItems.find((item) => item.id === id);
      if (!found) {
        return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
      }
      return jsonResponse({ data: { ...found, users } });
    }

    return jsonResponse({ message: 'Endpoint tidak ditemukan.' }, { status: 404 });
  };

  handler.calls = calls;
  return handler;
}

test('modul 6: GET /api/media ditampilkan sebagai katalog utama tanpa memanggil Jikan', async (t) => {
  const apiHandler = createApiHandler(sampleMedia(), [
    { id: 1, name: 'Pengguna Demo', role: 'user' }
  ]);
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil saat API FlipPlay berhasil');
    },
    { apiHandler }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '3 media ditampilkan', {
    label: '3 media dari API FlipPlay'
  });

  assert.equal(app.cards().length, 3);
  assert.deepEqual(app.cardTitles(), [
    'Frieren: Beyond Journey\'s End',
    'Berserk',
    'Senja di Jakarta'
  ]);
  assert.equal(fetchMock.apiCalls().length, 1);
  assert.equal(fetchMock.jikanCalls().length, 0, 'Jikan tidak dipanggil jika API tersedia');
  assert.equal(fetchMock.localCalls().length, 1);
  assert.equal(fetchMock.apiCalls()[0].url, `${API_BASE_URL}/media`);
  assert.equal(fetchMock.apiCalls()[0].options.method, 'GET');
  assert.equal(fetchMock.apiCalls()[0].options.headers.Accept, 'application/json');
  assert.equal(fetchMock.apiCalls()[0].options.headers.Authorization, undefined);

  assert.match(app.statusText(), /Katalog siap/);
  assert.match(app.statusText(), /3 media berhasil dimuat dari API FlipPlay/);
  assert.equal(app.noticeVisible(), false);
  assert.equal(app.resultCount(), '3 media ditampilkan');

  const first = app.cards()[0];
  assert.equal(
    first.querySelector('[data-subtitle]').textContent.trim(),
    'Anime · 2023 · Madhouse'
  );
  assert.match(first.querySelector('[data-score]').textContent, /Skor: 9/);
  assert.match(first.querySelector('[data-meta]').textContent, /Episode: 28/);
  assert.equal(first.querySelectorAll('[data-genres] li').length, 2);
  assert.match(first.querySelector('[data-synopsis]').textContent, /penyihir elf/);
  assert.equal(
    first.querySelector('[data-source-badge]').textContent.trim(),
    'Katalog FlipPlay'
  );
  assert.equal(
    first.querySelector('[data-poster]').getAttribute('src'),
    'image/poster/placeholder.svg',
    'media tanpa poster memakai ilustrasi cadangan lokal'
  );
  assert.match(first.querySelector('[data-poster]').getAttribute('alt'), /Ilustrasi cadangan/);

  const detailLink = first.querySelector('[data-detail-link]');
  assert.equal(detailLink.getAttribute('href'), '#media-detail-dialog');
  assert.equal(detailLink.getAttribute('target'), null);

  assert.equal(app.document.getElementById('load-more-button').disabled, true);
  assert.match(
    app.document.getElementById('load-more-note').textContent,
    /3 media dimuat dari API FlipPlay/
  );
});

test('modul 6: GET /api/media/{id} membuka dialog detail dengan kolektor tanpa email', async (t) => {
  const mediaItems = sampleMedia();
  const apiHandler = createApiHandler(mediaItems, [
    { id: 1, name: 'Pengguna Demo', role: 'user' },
    { id: 2, name: 'Pengguna Kedua', role: 'user' }
  ]);
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil');
    },
    { apiHandler }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.cards().length === 3, { label: 'katalog API siap' });

  const link = app.cards()[0].querySelector('[data-detail-link]');
  link.click();

  const dialog = app.document.getElementById('media-detail-dialog');
  assert.equal(dialog.classList.contains('hidden'), false, 'dialog detail terbuka');

  await waitFor(
    () => app.document.getElementById('media-detail-body').textContent.includes('Koleksi (2)'),
    { label: 'detail media dari API' }
  );

  const bodyText = app.document.getElementById('media-detail-body').textContent;
  assert.match(bodyText, /Frieren: Beyond Journey's End/);
  assert.match(bodyText, /Koleksi \(2\): Pengguna Demo, Pengguna Kedua/);
  assert.doesNotMatch(bodyText, /email|@flipplay\.test/i, 'detail publik tidak menampilkan email');
  assert.equal(fetchMock.apiCalls().length, 2);
  assert.equal(fetchMock.apiCalls()[1].url, `${API_BASE_URL}/media/1`);
  assert.equal(fetchMock.apiCalls()[1].options.method, 'GET');

  assert.equal(app.document.activeElement, app.document.getElementById('media-detail-close'));

  app.click('#media-detail-close');
  assert.equal(dialog.classList.contains('hidden'), true, 'dialog detail tertutup');
  assert.equal(app.document.activeElement, link, 'fokus kembali ke tombol pemicu');
});

test('modul 6: detail media menampilkan error HTTP 404 dengan tombol Coba lagi', async (t) => {
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil');
    },
    {
      apiHandler: async (url, options) => {
        const parsed = new URL(url);
        if (options.method === 'GET' && parsed.pathname === '/api/media') {
          return jsonResponse({ data: sampleMedia() });
        }
        return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
      }
    }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.cards().length === 3, { label: 'katalog API siap untuk detail 404' });

  app.cards()[0].querySelector('[data-detail-link]').click();
  await waitFor(
    () => app.document.getElementById('media-detail-body').textContent.includes('HTTP 404'),
    { label: 'error detail 404' }
  );

  const bodyText = app.document.getElementById('media-detail-body').textContent;
  assert.match(bodyText, /HTTP 404/);
  assert.match(bodyText, /Data tidak ditemukan/);
  assert.ok(
    app.document.getElementById('media-detail-body').querySelector('button'),
    'tombol Coba lagi tersedia di dialog'
  );
});

test('modul 6: API FlipPlay kosong menampilkan empty state tanpa fallback Jikan', async (t) => {
  const apiHandler = createApiHandler([]);
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil saat API mengembalikan data kosong');
    },
    { apiHandler }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === 'Katalog kosong', {
    label: 'empty state API'
  });

  assert.equal(app.cards().length, 0);
  assert.match(app.statusText(), /Belum ada media untuk ditampilkan/);
  assert.match(app.statusText(), /Katalog media di API FlipPlay masih kosong/);
  assert.equal(app.document.getElementById('retry-button'), null, 'bukan panel error');
  assert.equal(fetchMock.jikanCalls().length, 0);
  assert.equal(fetchMock.apiCalls().length, 1);
  assert.equal(app.noticeVisible(), false);
  assert.equal(app.document.getElementById('load-more-button').disabled, true);
});

test('modul 6: API FlipPlay error HTTP 500 -> fallback Jikan tetap berjalan', async (t) => {
  const fetchMock = createFetchMock(
    async () => jsonResponse(jikanPayload(sampleAnime())),
    {
      apiHandler: async () => jsonResponse({ message: 'Server sedang gangguan.' }, { status: 500 })
    }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'fallback Jikan dari API error'
  });

  assert.equal(app.cards().length, 6);
  assert.equal(fetchMock.apiCalls().length, 1);
  assert.equal(fetchMock.jikanCalls().length, 1);
  assert.equal(app.noticeVisible(), false, 'Jikan live berhasil sehingga banner tidak tampil');
  assert.match(app.statusText(), /6 anime berhasil dimuat dari Jikan API/);
  assert.equal(app.document.getElementById('load-more-button').disabled, true);
});

test('modul 6: API FlipPlay error + Jikan error + fallback lokal gagal -> error state', async (t) => {
  const fetchMock = createFetchMock(
    async () => jsonResponse({ message: 'Jikan error.' }, { status: 500 }),
    {
      fallback: 'error',
      apiHandler: async () => jsonResponse({ message: 'Server sedang gangguan.' }, { status: 500 })
    }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(
    () => app.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error gabungan' }
  );

  assert.equal(app.cards().length, 0);
  assert.match(app.statusText(), /Katalog awal gagal dimuat/);
  assert.match(app.statusText(), /Server anime sedang mengalami gangguan \(HTTP 500\)/);
  assert.match(app.statusText(), /API FlipPlay juga gagal dimuat/);
  assert.match(app.statusText(), /Katalog contoh lokal juga gagal dimuat/);
  assert.ok(app.document.getElementById('retry-button'));
  assert.equal(app.resultCount(), 'Katalog kosong');
});

test('modul 6: loading state tampil selama menunggu API FlipPlay', async (t) => {
  const apiHandler = async () => {
    await new Promise((resolve) => setTimeout(resolve, 120));
    return jsonResponse({ data: sampleMedia() });
  };
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil');
    },
    { fallback: 'error', apiHandler }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  const skeletonCount = () => Array.from(
    app.document.querySelectorAll('#status [class]')
  ).filter((element) => element.className.includes('animate-pulse')).length;

  assert.ok(
    skeletonCount() > 0,
    'skeleton loading tampil saat API belum menjawab'
  );
  assert.match(app.statusText(), /Memuat data anime/);
  assert.equal(app.resultCount(), 'Memuat katalog…');

  await waitFor(() => app.cards().length === 3, { label: 'katalog API setelah loading' });

  assert.equal(skeletonCount(), 0);
  assert.equal(app.resultCount(), '3 media ditampilkan');
  assert.equal(fetchMock.jikanCalls().length, 0);
});

test('modul 6: pencarian dan filter aura tetap bekerja pada data API FlipPlay', async (t) => {
  const apiHandler = createApiHandler(sampleMedia());
  const fetchMock = createFetchMock(
    async () => {
      throw new Error('Jikan tidak boleh dipanggil');
    },
    { apiHandler }
  );
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '3 media ditampilkan', {
    label: 'katalog API siap untuk filter'
  });

  app.type('#search-input', 'senja');
  assert.deepEqual(app.cardTitles(), ['Senja di Jakarta']);
  assert.equal(app.resultCount(), 'Menampilkan 1 dari 3 media');

  app.click('#search-reset');
  app.click('#aura-high-energy');
  assert.deepEqual(app.cardTitles(), [
    'Frieren: Beyond Journey\'s End',
    'Berserk'
  ]);
  assert.equal(app.resultCount(), 'Menampilkan 2 dari 3 media');
  assert.equal(fetchMock.apiCalls().length, 1, 'filter tidak memicu request API baru');

  app.click('#aura-binge-mode');
  assert.deepEqual(app.cardTitles(), ['Frieren: Beyond Journey\'s End']);

  app.type('#search-input', 'tidak-ada');
  assert.equal(app.cards().length, 0);
  assert.match(app.statusText(), /Tidak ada hasil yang cocok/);
});
