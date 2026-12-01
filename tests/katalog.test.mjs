/**
 * Tes alur katalog: pemuatan awal, rendering kartu, loading state,
 * penanganan error (jaringan, JSON, bentuk data, HTTP 429), tombol
 * "Coba lagi", serta "Muat lebih banyak".
 *
 * Semua data berasal dari mock lokal; tidak ada akses ke Jikan API.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createApp,
  createFetchMock,
  jikanPayload,
  jsonResponse,
  makeAnime,
  sampleAnime,
  waitFor,
} from './helpers/app-harness.mjs';

test('katalog: pemuatan awal merender kartu dari data Jikan', async (t) => {
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(() => app.cards().length === 6, { label: '6 kartu anime' });

  assert.equal(fetchMock.jikanCalls().length, 1, 'satu request ke Jikan untuk halaman pertama');
  assert.equal(fetchMock.localCalls().length, 1, 'satu request ke berkas katalog cadangan lokal');
  assert.ok(
    fetchMock.jikanCalls()[0].url.includes('api.jikan.moe/v4/anime'),
    'request menuju endpoint Jikan'
  );
  assert.ok(fetchMock.jikanCalls()[0].url.includes('sfw=true'), 'filter SFW aktif');
  assert.ok(fetchMock.jikanCalls()[0].url.includes('page=1'), 'halaman pertama');
  assert.ok(
    fetchMock.jikanCalls()[0].url.includes('order_by=members'),
    'urutan berdasarkan jumlah anggota'
  );
  assert.ok(fetchMock.jikanCalls()[0].url.includes('sort=desc'), 'urutan menurun');
  assert.ok(fetchMock.jikanCalls()[0].url.includes('limit=25'), 'batas 25 judul per halaman');

  assert.equal(app.resultCount(), '6 anime ditampilkan');
  assert.match(app.statusText(), /Katalog siap/);
  assert.equal(app.noticeVisible(), false, 'banner fallback tidak tampil saat data live berhasil');

  const first = app.cards()[0];
  assert.equal(first.querySelector('[data-title]').textContent.trim(), 'One Piece');
  assert.equal(
    first.querySelector('[data-subtitle]'),
    null,
    'judul Inggris yang identik dengan judul asli dihapus agar tidak ada baris kosong'
  );
  const kedua = app.cards()[1];
  assert.equal(
    kedua.querySelector('[data-subtitle]').textContent.trim(),
    'A Town Where You Live',
    'judul Inggris yang berbeda tetap ditampilkan'
  );
  assert.match(first.querySelector('[data-score]').textContent, /Skor: 9,1/);
  assert.match(first.querySelector('[data-meta]').textContent, /Episode: 1100/);
  assert.equal(first.querySelectorAll('[data-genres] li').length, 3);
  assert.match(first.querySelector('[data-synopsis]').textContent, /petualangan panjang/);

  const link = first.querySelector('[data-detail-link]');
  assert.equal(link.getAttribute('href'), 'https://myanimelist.net/anime/1');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');

  const poster = first.querySelector('[data-poster]');
  assert.equal(poster.getAttribute('src'), 'https://cdn.example.com/poster.jpg');
  assert.equal(poster.getAttribute('alt'), 'Poster One Piece');
  assert.equal(poster.getAttribute('loading'), 'lazy');
});

test('katalog: data live menggantikan katalog contoh lokal tanpa kartu duplikat', async (t) => {
  // Respons Jikan sengaja ditunda supaya fase katalog contoh lokal terlihat.
  const fetchMock = createFetchMock(async () => {
    await new Promise((resolve) => setTimeout(resolve, 150));
    return jsonResponse(jikanPayload(sampleAnime()));
  });
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  // Fase 1: katalog contoh lokal tampil lebih dulu.
  await waitFor(() => app.cards().length >= 12, { label: 'katalog contoh lokal tampil' });
  assert.ok(app.cards().length >= 12, 'katalog contoh lokal dimuat lebih dulu');
  assert.match(app.statusText(), /Katalog contoh lokal/);
  assert.match(app.noticeText(), /bukan data live dari Jikan API/);
  assert.equal(app.noticeVisible(), true, 'banner sumber data tampil saat memakai data contoh');

  // Fase 2: data live menggantikan katalog contoh.
  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'katalog live menggantikan katalog contoh',
  });

  assert.deepEqual(
    app.cardTitles(),
    ['One Piece', 'Kimi no Iru Machi', 'Hikaru no Go', 'Kuroko no Basket', 'Serial Panjang', 'Tanpa Skor'],
    'hanya data live yang tersisa, tidak ada kartu contoh yang tertinggal'
  );
  assert.equal(app.noticeVisible(), false, 'banner fallback hilang setelah data live masuk');
  assert.equal(
    new Set(app.cardTitles()).size,
    app.cardTitles().length,
    'tidak ada judul yang tampil dua kali'
  );
});

test('katalog: anime tanpa skor/episode/judul Inggris tidak diisi dengan nilai rekaan', async (t) => {
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(() => app.cards().length === 6, { label: '6 kartu anime' });

  const last = app.cards()[5];
  assert.equal(last.querySelector('[data-score]').textContent.trim(), 'Skor belum tersedia');
  assert.match(last.querySelector('[data-meta]').textContent, /Episode belum tersedia/);
  assert.equal(last.querySelector('[data-genres] li').textContent.trim(), 'Genre belum tersedia');
  assert.ok(
    last.querySelector('[data-synopsis]').classList.contains('hidden'),
    'sinopsis yang tidak tersedia harus disembunyikan, bukan diisi teks palsu'
  );
  assert.equal(
    last.querySelector('[data-subtitle]'),
    null,
    'judul Inggris yang identik dihapus agar tidak ada baris kosong'
  );
});

test('katalog: Jikan gagal ditampilkan katalog contoh lokal dengan indikator jujur', async (t) => {
  const fetchMock = createFetchMock(async () => {
    throw new TypeError('Failed to fetch');
  });
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(() => app.cards().length >= 12, { label: 'katalog contoh lokal' });

  assert.ok(app.cards().length >= 12, 'katalog contoh lokal tetap tampil');
  assert.match(app.statusText(), /Katalog contoh lokal/);
  assert.match(app.noticeText(), /Data live dari Jikan API tidak bisa dimuat/);
  assert.match(app.noticeText(), /bukan data live dari Jikan API/);
  assert.equal(app.noticeVisible(), true, 'banner sumber data terlihat');
  assert.match(
    app.document.getElementById('load-more-note').textContent,
    /Katalog contoh lokal hanya berisi satu halaman/
  );
  assert.equal(
    app.document.getElementById('load-more-button').disabled,
    true,
    'tombol muat lebih banyak nonaktif saat memakai data contoh lokal'
  );
});

test('katalog: Jikan dan berkas cadangan gagal → panel error dengan tombol Coba lagi', async (t) => {
  const fetchMock = createFetchMock(
    async () => {
      throw new TypeError('Failed to fetch');
    },
    { fallback: 'error' }
  );
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(
    () => app.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error' }
  );

  assert.equal(app.cards().length, 0, 'tidak ada data palsu yang ditampilkan');
  assert.match(app.statusText(), /Tidak dapat terhubung ke server anime/);
  assert.match(app.statusText(), /Katalog awal gagal dimuat/);
  assert.match(app.statusText(), /Katalog contoh lokal juga gagal dimuat/);
  assert.ok(app.document.getElementById('retry-button'), 'tombol Coba lagi tersedia');
  assert.equal(app.resultCount(), 'Katalog kosong');
});

test('katalog: tombol Coba lagi memuat ulang katalog setelah kegagalan', async (t) => {
  let gagal = true;
  const fetchMock = createFetchMock(
    async () => {
      if (gagal) throw new TypeError('Failed to fetch');
      return jsonResponse(jikanPayload(sampleAnime()));
    },
    { fallback: 'error' }
  );
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(
    () => app.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error' }
  );

  gagal = false;
  app.document.getElementById('retry-button').click();

  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'katalog pulih setelah retry',
  });
  assert.equal(fetchMock.jikanCalls().length, 2, 'retry ke Jikan dilakukan satu kali, dipicu tombol');
  assert.match(app.statusText(), /Katalog siap/);
});

test('katalog: HTTP 429 ditampilkan sebagai rate limit tanpa retry otomatis', async (t) => {
  const fetchMock = createFetchMock(async () =>
    jsonResponse(null, { status: 429, headers: { 'retry-after': '60' } })
  );
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(
    () => app.noticeText().includes('HTTP 429'),
    { label: 'indikator rate limit' }
  );

  assert.match(app.noticeText(), /HTTP 429/);
  assert.match(app.noticeText(), /Permintaan dibatasi server anime/);
  assert.match(app.noticeText(), /Terlalu banyak permintaan/);
  assert.match(app.noticeText(), /Server menyarankan jeda 60/);
  assert.match(app.noticeText(), /tekan "Coba lagi"/);
  assert.match(
    app.statusText(),
    /Katalog contoh lokal/,
    'katalog contoh lokal tetap dipakai ketika live dibatasi server'
  );

  // Tidak ada retry otomatis: jumlah request ke Jikan harus tetap satu.
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert.equal(fetchMock.jikanCalls().length, 1, 'tidak ada retry otomatis setelah HTTP 429');
});

test('katalog: JSON rusak dan bentuk data salah memberi pesan yang berbeda', async (t) => {
  const jsonMock = createFetchMock(
    async () => jsonResponse(null, { invalidJson: true }),
    { fallback: 'error' }
  );
  const appJson = await createApp({ fetchImpl: jsonMock });
  await waitFor(
    () => appJson.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error JSON' }
  );
  assert.match(appJson.statusText(), /format JSON-nya tidak valid/);
  appJson.close();

  const shapeMock = createFetchMock(
    async () => jsonResponse({ data: 'bukan-array' }),
    { fallback: 'error' }
  );
  const appShape = await createApp({ fetchImpl: shapeMock });
  await waitFor(
    () =>
      appShape.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error bentuk data' }
  );
  assert.match(appShape.statusText(), /tidak sesuai dengan yang diharapkan/);
  appShape.close();
});

test('katalog: Muat lebih banyak menambah halaman berikutnya tanpa duplikat', async (t) => {
  const halaman1 = sampleAnime().slice(0, 3);
  const halaman2 = [
    makeAnime({ mal_id: 104, title: 'Halaman Dua A', score: 8.2, episodes: 10 }),
    // mal_id yang sama dengan halaman pertama: harus tidak menggandakan kartu.
    makeAnime({ mal_id: 101, title: 'One Piece', score: 9.1, episodes: 1100 }),
  ];

  const fetchMock = createFetchMock(async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    if (page === 1) {
      return jsonResponse(jikanPayload(halaman1, { hasNextPage: true, lastVisiblePage: 2 }));
    }
    return jsonResponse(jikanPayload(halaman2, { hasNextPage: false }));
  });

  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '3 anime ditampilkan', {
    label: 'katalog halaman pertama',
  });

  const button = app.document.getElementById('load-more-button');
  assert.equal(button.disabled, false, 'tombol aktif setelah halaman pertama termuat');

  button.click();

  await waitFor(() => app.cards().length === 4, { label: 'katalog bertambah' });
  assert.equal(fetchMock.jikanCalls().length, 2, 'halaman kedua diambil satu kali');
  assert.deepEqual(
    app.cardTitles(),
    ['One Piece', 'Kimi no Iru Machi', 'Hikaru no Go', 'Halaman Dua A'],
    'anime dengan mal_id sama tidak digandakan'
  );
  assert.equal(
    app.document.getElementById('load-more-button').disabled,
    true,
    'tombol nonaktif setelah halaman terakhir'
  );
  assert.match(
    app.document.getElementById('load-more-note').textContent,
    /Semua halaman yang tersedia sudah dimuat/
  );
});

test('katalog: request kedua dijeda antar request (tidak agresif)', async (t) => {
  const fetchMock = createFetchMock(async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    return jsonResponse(
      jikanPayload(page === 1 ? sampleAnime().slice(0, 2) : [], { hasNextPage: page === 1 })
    );
  });

  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '2 anime ditampilkan', { label: 'halaman pertama' });
  const started = Date.now();
  app.document.getElementById('load-more-button').click();
  await waitFor(() => fetchMock.jikanCalls().length === 2, { label: 'request kedua' });
  const elapsed = Date.now() - started;

  assert.ok(elapsed >= 900, `request kedua harus dijeda (terukur ${elapsed} ms)`);
});

test('katalog: URL poster dan tautan detail yang tidak aman ditolak', async (t) => {
  const data = [
    makeAnime({
      mal_id: 201,
      title: 'Penceroboh',
      poster: 'javascript:alert(1)',
      url: 'javascript:alert(1)',
    }),
  ];
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(data)));
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(() => app.cards().length === 1, { label: 'kartu' });

  const card = app.cards()[0];
  assert.ok(
    !card.querySelector('[data-poster]').getAttribute('src').startsWith('javascript:'),
    'URL poster berbahaya ditolak'
  );
  assert.equal(card.querySelector('[data-detail-link]'), null, 'tautan berbahaya dihapus');
});
