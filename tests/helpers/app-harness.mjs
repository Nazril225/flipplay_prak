/**
 * Harness pengujian FlipPlay.
 *
 * Mengharness src/index.html + src/script.js di dalam DOM jsdom, lalu
 * menyuntikkan fetch tiruan sehingga seluruh alur data (loading, error,
 * 429, retry, load more) dapat diuji TANPA menyentuh jaringan.
 *
 * Semua request dicatat di fetchMock.calls sehingga tes bisa memastikan
 * aplikasi tidak melakukan retry otomatis yang agresif.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SRC_DIR = path.resolve(HERE, '..', '..', 'src');
export const ROOT_DIR = path.resolve(HERE, '..', '..');

/** Membaca file sumber proyek sebagai teks. */
export function readSrc(name) {
  return readFileSync(path.join(SRC_DIR, name), 'utf8');
}

/** Path berkas katalog cadangan lokal yang dipakai aplikasi. */
export const FALLBACK_FILE = path.join(SRC_DIR, 'data', 'fallback-anime.json');

/** Base URL API Laravel default (src/config.js). */
export const API_BASE_URL = 'http://127.0.0.1:8000/api';

/** true bila URL tersebut menuju REST API Laravel. */
export function isApiUrl(url) {
  const value = String(url);
  return value === API_BASE_URL ||
    value.startsWith(`${API_BASE_URL}/`) ||
    value.startsWith(`${API_BASE_URL}?`);
}

/** Membaca isi berkas katalog cadangan lokal apa adanya. */
export function readFallbackPayload() {
  return JSON.parse(readFileSync(FALLBACK_FILE, 'utf8'));
}

/** true bila URL tersebut menuju berkas katalog cadangan lokal. */
export function isFallbackUrl(url) {
  return String(url).includes('fallback-anime.json');
}

/**
 * Membuat objek Response tiruan yang cukup untuk script.js:
 * dipakai oleh response.ok, response.status, response.headers.get(),
 * dan response.json().
 */
export function jsonResponse(data, options = {}) {
  const status = options.status === undefined ? 200 : options.status;
  const headers = options.headers || {};
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        const key = String(name).toLowerCase();
        return Object.prototype.hasOwnProperty.call(headers, key) ? headers[key] : null;
      },
    },
    json: async () => {
      if (options.invalidJson) {
        throw new SyntaxError('Unexpected token < in JSON');
      }
      return data;
    },
  };
}

/** One entry anime Jikan (bentuk mentah, sebelum dinormalisasi). */
export function makeAnime(overrides = {}) {
  const {
    mal_id = 1,
    title = 'Judul Uji',
    title_english = null,
    score = 8,
    episodes = 12,
    status = 'Finished Airing',
    genres = [],
    themes = [],
    synopsis = null,
    poster = 'https://cdn.example.com/poster.jpg',
    url = 'https://myanimelist.net/anime/1',
  } = overrides;

  return {
    mal_id,
    title,
    title_english,
    images: { jpg: { image_url: poster } },
    score,
    episodes,
    status,
    genres: genres.map((name, index) => ({ mal_id: index, name })),
    themes: themes.map((name, index) => ({ mal_id: index, name })),
    synopsis,
    url,
  };
}

/** Membentuk payload Jikan yang sesuai dengan format /anime. */
export function jikanPayload(items, options = {}) {
  return {
    pagination: {
      last_visible_page: options.lastVisiblePage === undefined ? 1 : options.lastVisiblePage,
      has_next_page: Boolean(options.hasNextPage),
      items: { count: items.length, total: items.length, per_page: 25 },
    },
    data: items,
  };
}

/**
 * Membuat fetch tiruan.
 * `handler(url, options, callIndex)` mengembalikan objek response tiruan
 * atau melempar error (untuk menguji kegagalan jaringan).
 *
 * Permintaan ke berkas katalog cadangan lokal (data/fallback-anime.json)
 * ditangani harness secara khusus supaya tes memakai berkas asli proyek:
 *   options.fallback = 'file'  (default) berkas lokal dilayani apa adanya
 *                      'error' berkas lokal gagal dimuat
 *                      'empty' berkas lokal dijawab dengan data kosong
 *
 * Permintaan ke REST API Laravel (GET /api/media) secara default dianggap
 * gagal (server tidak tersedia) agar tes lama tetap menguji jalur Jikan dan
 * fallback lokal. Tes Modul 6 dapat memberikan options.apiHandler(url, opts, index).
 */
export function createFetchMock(handler, options = {}) {
  const calls = [];
  const fallbackMode = options.fallback || 'file';
  const apiHandler = typeof options.apiHandler === 'function' ? options.apiHandler : null;

  const mock = async (url, opts = {}) => {
    calls.push({ url: String(url), options: opts });

    if (isFallbackUrl(url)) {
      if (fallbackMode === 'error') {
        throw new TypeError('Failed to fetch');
      }

      if (fallbackMode === 'empty') {
        return jsonResponse({ data: [] });
      }

      return jsonResponse(readFallbackPayload());
    }

    if (isApiUrl(url)) {
      if (!apiHandler) {
        throw new TypeError('Failed to fetch');
      }

      const apiCallIndex = calls.filter((call) => isApiUrl(call.url)).length;
      return apiHandler(String(url), opts, apiCallIndex);
    }

    const result = await handler(String(url), opts, calls.length);
    return result;
  };

  mock.calls = calls;
  mock.callCount = () => calls.length;
  mock.jikanCalls = () => calls.filter((call) => call.url.includes('api.jikan.moe'));
  mock.localCalls = () => calls.filter((call) => isFallbackUrl(call.url));
  mock.apiCalls = () => calls.filter((call) => isApiUrl(call.url));
  return mock;
}

/** Menunggu beberapa putaran event loop (agar promise microtask selesai). */
export function flush(times = 3) {
  let chain = Promise.resolve();
  for (let i = 0; i < times; i += 1) {
    chain = chain.then(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
  return chain;
}

/** Menunggu sampai sebuah kondisi benar (dengan batas waktu). */
export async function waitFor(predicate, options = {}) {
  const timeout = options.timeout === undefined ? 5000 : options.timeout;
  const label = options.label || 'kondisi';
  const started = Date.now();

  while (Date.now() - started < timeout) {
    let value;
    try {
      value = predicate();
    } catch (error) {
      value = false;
    }
    if (value) return value;
    await flush(1);
  }
  throw new Error(`Timeout ${timeout} ms menunggu: ${label}`);
}

/**
 * Menjalankan aplikasi FlipPlay di dalam jsdom.
 *
 * Opsi:
 *   fetchImpl  - fetch tiruan (wajib)
 *   desktop    - true bila matchMedia harus menandai tampilan sebagai desktop
 */
export async function createApp(options = {}) {
  const fetchImpl = options.fetchImpl;
  if (typeof fetchImpl !== 'function') {
    throw new Error('createApp membutuhkan fetchImpl');
  }

  const logs = [];
  const virtualConsole = new VirtualConsole();
  ['log', 'info', 'warn', 'error'].forEach((level) => {
    virtualConsole.on(level, (...args) => {
      logs.push({ level, message: args.map((arg) => String(arg)).join(' ') });
    });
  });
  virtualConsole.on('jsdomError', (error) => {
    logs.push({ level: 'jsdomError', message: error && error.message ? error.message : String(error) });
  });

  const dom = new JSDOM(readSrc('index.html'), {
    url: 'http://localhost:8080/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
  });

  const { window } = dom;
  const document = window.document;

  // jsdom tidak menyediakan matchMedia; sediakan tiruan yang bisa dikendalikan.
  const mediaState = { matches: Boolean(options.desktop) };
  window.matchMedia = (query) => ({
    media: query,
    get matches() {
      return mediaState.matches;
    },
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false;
    },
  });

  window.fetch = fetchImpl;

  if (options.apiBaseUrl) {
    window.FLIPPLAY_API_BASE_URL = options.apiBaseUrl;
  }

  // Tunggu dokumen selesai diparse sebelum script aplikasi dievaluasi.
  if (document.readyState !== 'complete') {
    await new Promise((resolve) => {
      window.addEventListener('load', resolve, { once: true });
    });
  }

  [
    'config.js',
    'api-client.js',
    'session.js',
    'account-ui.js',
    'collection.js',
    'creator.js',
    'script.js',
  ].forEach((name) => {
    window.eval(readSrc(name));
  });

  const app = {
    dom,
    window,
    document,
    logs,
    fetchImpl,
    mediaState,
    close() {
      window.close();
    },
    /** Menyalakan ulang mode desktop/mobile dan memberi tahu aplikasi. */
    setViewport(width) {
      mediaState.matches = width >= 768;
      window.dispatchEvent(new window.Event('resize'));
    },
    /** Mengetik karakter pada input pencarian (event 'input'). */
    type(selector, value) {
      const input = document.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
      return input;
    },
    /** Menjalankan DOM API yang dipakai script. */
    click(selector) {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Elemen tidak ditemukan: ${selector}`);
      element.click();
      return element;
    },
    cards() {
      return Array.from(document.querySelectorAll('#grid article'));
    },
    cardTitles() {
      return app.cards().map((card) => {
        const title = card.querySelector('[data-title]');
        return title ? title.textContent.trim() : '';
      });
    },
    statusText() {
      const status = document.getElementById('status');
      return status ? status.textContent.replace(/\s+/g, ' ').trim() : '';
    },
    resultCount() {
      const counter = document.getElementById('result-count');
      return counter ? counter.textContent.trim() : '';
    },
    /** Teks banner kejujuran sumber data (kosong bila banner disembunyikan). */
    noticeText() {
      const notice = document.getElementById('data-source-notice-text');
      return notice ? notice.textContent.replace(/\s+/g, ' ').trim() : '';
    },
    /** true bila banner sumber data terlihat di layar. */
    noticeVisible() {
      const notice = document.getElementById('data-source-notice');
      return Boolean(notice) && !notice.classList.contains('hidden');
    },
    /** Sumber gambar tiap kartu, sesuai urutan kartu di grid. */
    posterSources() {
      return app.cards().map((card) => {
        const poster = card.querySelector('[data-poster]');
        return poster ? poster.getAttribute('src') : '';
      });
    },
  };

  return app;
}

/** Data contoh: 6 anime dengan variasi agar semua aturan aura teruji. */
export function sampleAnime() {
  return [
    makeAnime({
      mal_id: 101,
      title: 'One Piece',
      title_english: 'One Piece',
      score: 9.1,
      episodes: 1100,
      status: 'Finished Airing',
      genres: ['Action', 'Adventure', 'Fantasy'],
      themes: ['Big Journey'],
      synopsis: 'Dunia yang luas dan petualangan panjang.',
    }),
    makeAnime({
      mal_id: 102,
      title: 'Kimi no Iru Machi',
      title_english: 'A Town Where You Live',
      score: 8.7,
      episodes: 26,
      status: 'Finished Airing',
      genres: ['Action', 'Drama', 'Sports'],
      themes: ['Tragedy'],
      synopsis: 'Kota kecil yang menyimpan banyak cerita.',
    }),
    makeAnime({
      mal_id: 103,
      title: 'Hikaru no Go',
      score: 7.9,
      episodes: 12,
      status: 'Finished Airing',
      genres: ['Drama'],
      themes: ['Psychological'],
      synopsis: 'Seorang anak menemukan permainan Go.',
    }),
    makeAnime({
      mal_id: 104,
      title: 'Kuroko no Basket',
      score: 8.2,
      episodes: 10,
      status: 'Currently Airing',
      genres: ['Sports'],
      themes: ['Team Sports'],
      synopsis: 'Tim basket yang dimainkan dari bayangan.',
    }),
    makeAnime({
      mal_id: 105,
      title: 'Serial Panjang',
      score: 7.1,
      episodes: 30,
      status: 'Finished Airing',
      genres: ['Slice of Life'],
      themes: ['Realistic'],
      synopsis: 'Serial yang bisa ditonton beruntun.',
    }),
    makeAnime({
      mal_id: 106,
      title: 'Tanpa Skor',
      score: null,
      episodes: null,
      status: 'Not yet aired',
      genres: [],
      themes: [],
      synopsis: null,
    }),
  ];
}
