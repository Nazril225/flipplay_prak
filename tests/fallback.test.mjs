/**
 * Tes katalog cadangan lokal (fallback) dan penanganan poster.
 *
 * Skenario yang diuji:
 * 1. Jikan API gagal -> katalog contoh lokal tetap tampil dengan poster lokal.
 * 2. Poster lokal untuk setiap entri benar-benar ada di disk.
 * 3. Poster live yang rusak diganti ilustrasi lokal TANPA loop error handler.
 * 4. Pencarian dan filter aura tetap bekerja pada data fallback.
 * 5. Tombol "Muat lebih banyak" konsisten (nonaktif pada mode fallback).
 * 6. Skeleton hilang setelah pemuatan selesai; pesan "katalog kosong" hanya
 *    muncul setelah proses pemuatan selesai.
 * 7. Tidak ada exception JavaScript di alur katalog.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  SRC_DIR,
  createApp,
  createFetchMock,
  jikanPayload,
  jsonResponse,
  makeAnime,
  readFallbackPayload,
  sampleAnime,
  waitFor,
} from './helpers/app-harness.mjs';

const fallbackPayload = readFallbackPayload();

/** Aplikasi yang Jikan API-nya selalu gagal. */
async function appFallback(t, options = {}) {
  const fetchMock = createFetchMock(
    async () => {
      throw new TypeError('Failed to fetch');
    },
    options
  );

  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(() => app.cards().length > 0, { label: 'katalog fallback tampil' });

  return { app, fetchMock };
}

test('fallback: Jikan gagal -> katalog contoh lokal tampil dengan poster lokal', async (t) => {
  const { app, fetchMock } = await appFallback(t);

  assert.equal(
    app.cards().length,
    fallbackPayload.data.length,
    'semua entri berkas fallback ditampilkan'
  );

  assert.match(app.statusText(), /Katalog contoh lokal/);
  assert.equal(app.noticeVisible(), true, 'indikator sumber data tampil');
  assert.match(app.noticeText(), /bukan data live dari Jikan API/);
  assert.match(app.noticeText(), /Data live dari Jikan API tidak bisa dimuat/);

  // Setiap kartu harus menandai bahwa datanya contoh lokal.
  const badges = app.cards().map((card) => {
    const badge = card.querySelector('[data-source-badge]');
    return badge ? badge.textContent.trim() : '';
  });

  assert.ok(
    badges.every((badge) => badge === 'Data contoh lokal'),
    'setiap kartu fallback diberi penanda "Data contoh lokal"'
  );

  // Poster memakai aset lokal, bukan URL CDN.
  const posters = app.posterSources();
  assert.ok(
    posters.every((src) => src.startsWith('image/poster/')),
    `semua poster harus aset lokal, dapat: ${posters[0]}`
  );

  // Data contoh lokal tidak boleh memakai tautan detail eksternal.
  assert.equal(
    app.cards()[0].querySelector('[data-detail-link]'),
    null,
    'kartu fallback tidak menautkan halaman detail yang tidak terverifikasi'
  );

  assert.equal(fetchMock.jikanCalls().length, 1, 'hanya satu percobaan ke Jikan API');
});

test('fallback: berkas fallback dibaca dari URL lokal, bukan dari Jikan API', async (t) => {
  const { fetchMock } = await appFallback(t);

  assert.equal(fetchMock.localCalls().length, 1, 'satu permintaan ke berkas fallback');
  assert.ok(
    fetchMock.localCalls()[0].url.includes('data/fallback-anime.json'),
    'permintaan fallback menuju berkas JSON lokal'
  );
  assert.ok(
    !fetchMock.localCalls()[0].url.includes('api.jikan.moe'),
    'permintaan fallback tidak boleh menuju Jikan API'
  );
});

test('poster: setiap entri fallback punya berkas SVG yang benar-benar ada', () => {
  assert.ok(fallbackPayload.data.length >= 10, 'data fallback cukup banyak untuk demo');

  fallbackPayload.data.forEach((entry) => {
    const poster = entry.images.jpg.large_image_url;

    assert.ok(
      poster.startsWith('image/'),
      `poster ${entry.title} harus berupa aset lokal: ${poster}`
    );

    const target = path.join(SRC_DIR, poster);
    assert.ok(existsSync(target), `berkas poster tidak ada: ${poster}`);

    const isi = readFileSync(target, 'utf8');
    assert.ok(
      isi.includes('<svg') && isi.includes('viewBox'),
      `${poster} bukan SVG yang valid`
    );
    assert.ok(
      isi.includes('BUKAN POSTER RESMI'),
      `${poster} harus mencantumkan bahwa poster ini ilustrasi lokal`
    );
  });

  const placeholder = path.join(SRC_DIR, 'image', 'poster', 'placeholder.svg');
  assert.ok(existsSync(placeholder), 'poster cadangan placeholder.svg harus ada');
});

test('poster: gambar live yang gagal dimuat diganti ilustrasi lokal hanya sekali', async (t) => {
  const fetchMock = createFetchMock(async () =>
    jsonResponse(jikanPayload([makeAnime({ mal_id: 7, title: 'Poster Rusak' })]))
  );
  const app = await createApp({ fetchImpl: fetchMock });

  t.after(() => app.close());

  await waitFor(() => app.resultCount() === '1 anime ditampilkan', {
    label: 'katalog live termuat',
  });

  const poster = app.cards()[0].querySelector('[data-poster]');
  assert.equal(poster.getAttribute('src'), 'https://cdn.example.com/poster.jpg');

  // Simulasikan gambar yang gagal dimuat.
  poster.dispatchEvent(new app.window.Event('error'));

  assert.equal(
    poster.getAttribute('src'),
    'image/poster/placeholder.svg',
    'gambar rusak diganti poster cadangan lokal'
  );
  assert.match(poster.getAttribute('alt'), /Ilustrasi cadangan/);
  assert.equal(
    poster.getAttribute('data-poster-fallback'),
    'true',
    'penanda fallback terpasang supaya handler tidak berulang'
  );

  // Error kedua tidak boleh mengganti gambar lagi (tidak ada loop).
  poster.dispatchEvent(new app.window.Event('error'));
  assert.equal(
    poster.getAttribute('src'),
    'image/poster/placeholder.svg',
    'pencadangan poster tidak berulang'
  );
});

test('poster: poster lokal memakai alt yang jujur (bukan|poser resmi)', async (t) => {
  const { app } = await appFallback(t);

  const alt = app.cards()[0].querySelector('[data-poster]').getAttribute('alt');
  assert.match(alt, /Ilustrasi lokal/);
  assert.match(alt, /bukan poster resmi/);
  assert.match(
    app.cards()[0].querySelector('[data-poster]').getAttribute('loading'),
    /lazy/
  );
});

test('fallback: pencarian dan filter aura tetap bekerja pada data fallback', async (t) => {
  const { app } = await appFallback(t);

  const total = app.cards().length;
  assert.equal(app.resultCount(), `${total} anime ditampilkan`);

  // Pencarian judul lokal.
  app.type('#search-input', 'frieren');
  assert.equal(app.cards().length, 1, 'pencarian menyaring data fallback');
  assert.match(
    app.cards()[0].querySelector('[data-title]').textContent,
    /Frieren/
  );
  assert.equal(app.resultCount(), `Menampilkan 1 dari ${total} anime`);

  app.click('#search-reset');
  assert.equal(app.cards().length, total, 'reset mengembalikan seluruh katalog fallback');

  // Filter aura.
  app.click('#aura-high-energy');
  const highEnergy = app.cards().length;
  assert.ok(highEnergy > 0, 'aura High Energy menemukan judul pada data fallback');
  assert.ok(highEnergy < total, 'aura High Energy menyaring sebagian katalog fallback');
  assert.equal(
    app.document.getElementById('aura-high-energy').getAttribute('aria-pressed'),
    'true'
  );

  app.click('#aura-melancholy');
  const melancholy = app.cards().length;
  assert.ok(melancholy > 0, 'aura Melancholy menemukan judul pada data fallback');

  app.click('#aura-all');
  assert.equal(app.cards().length, total, 'aura Semua mengembalikan katalog fallback');
});

test('fallback: kombinasi aura dan pencarian tidak merusak katalog', async (t) => {
  const { app } = await appFallback(t);

  app.click('#aura-binge-mode');
  const binge = app.cards().length;
  assert.ok(binge > 0);

  app.type('#search-input', 'zzzzzz');
  assert.equal(app.cards().length, 0, 'tidak ada hasil yang cocok');
  assert.match(app.statusText(), /Tidak ada hasil yang cocok/);
  assert.match(app.resultCount(), /Menampilkan 0 dari/);

  app.click('#search-reset');
  assert.equal(app.cards().length, binge, 'katalog pulih setelah query dibersihkan');
});

test('fallback: tombol muat lebih banyak nonaktif dan penjelasannya jujur', async (t) => {
  const { app } = await appFallback(t);

  const button = app.document.getElementById('load-more-button');
  assert.equal(button.disabled, true, 'tombol muat lebih banyak nonaktif pada mode fallback');

  const note = app.document.getElementById('load-more-note').textContent;
  assert.match(note, /Katalog contoh lokal hanya berisi satu halaman/);

  // Klik paksa tidak boleh menambah kartu apa pun.
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(
    app.cards().length,
    fallbackPayload.data.length,
    'klik pada tombol nonaktif tidak menambah kartu'
  );
});

test('loading: skeleton hilang setelah data selesai dimuat', async (t) => {
  const { app } = await appFallback(t);

  const status = app.document.getElementById('status');
  assert.equal(
    status.querySelectorAll('.animate-pulse').length,
    0,
    'placeholder skeleton tidak boleh tersisa setelah data tampil'
  );
  assert.match(app.statusText(), /Katalog contoh lokal/);
  assert.notEqual(
    app.resultCount(),
    'Belum ada data untuk ditampilkan',
    'pesan kosong tidak boleh tampil ketika data sudah ada'
  );
});

test('loading: selama proses pemuatan belum ada pesan katalog kosong', async (t) => {
  let releaseJikan;
  const jikanReady = new Promise((resolve) => {
    releaseJikan = resolve;
  });

  const fetchMock = createFetchMock(async () => {
    await jikanReady;
    return jsonResponse(jikanPayload(sampleAnime()));
  });

  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  // Selama Jikan belum menjawab, katalog contoh lokal sudah tampil.
  await waitFor(() => app.cards().length > 0, { label: 'katalog fallback tampil' });

  assert.equal(
    app.resultCount(),
    `${fallbackPayload.data.length} anime ditampilkan`,
    'jumlah hasil sesuai data fallback'
  );
  assert.match(app.noticeText(), /Sedang|Sedang memeriksa|diperiksa/);

  releaseJikan();
  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'data live masuk',
  });
});

test('loading: panel error muncul hanya saat katalog benar-benar kosong', async (t) => {
  const fetchMock = createFetchMock(
    async () => {
      throw new TypeError('Failed to fetch');
    },
    { fallback: 'empty' }
  );

  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());

  await waitFor(
    () => app.document.getElementById('status').textContent.includes('Gagal memuat data anime'),
    { label: 'panel error' }
  );

  assert.equal(app.cards().length, 0);
  assert.equal(app.resultCount(), 'Katalog kosong');
});

test('katalog: tidak ada exception JavaScript di alur fallback maupun live', async (t) => {
  const { app } = await appFallback(t);

  app.type('#search-input', 'anime');
  app.click('#aura-high-energy');
  app.click('#aura-all');
  app.click('#search-reset');

  const errors = app.logs.filter((log) => log.level === 'jsdomError' || log.level === 'error');
  const fatal = errors.filter((log) => !log.message.includes('Gagal memuat Jikan API'));

  assert.deepEqual(
    fatal.map((log) => log.message),
    [],
    'tidak boleh ada error DOM yang tidak tertangani'
  );

  // Jalur live juga harus bebas exception.
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const appLive = await createApp({ fetchImpl: fetchMock });
  t.after(() => appLive.close());

  await waitFor(() => appLive.resultCount() === '6 anime ditampilkan', {
    label: 'katalog live termuat',
  });

  const errorLive = appLive.logs.filter(
    (log) => log.level === 'jsdomError' || log.level === 'error'
  );

  assert.deepEqual(
    errorLive.map((log) => log.message),
    [],
    'jalur live bebas exception'
  );
});
