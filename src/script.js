
/**
 * FlipPlay — The Vibe Grid
 * Praktikum Modul 2 — JavaScript Fundamentals & DOM Manipulation
 *
 * Perbaikan:
 * - Endpoint Jikan API yang benar.
 * - Fetch JSON, timeout, rate-limit, dan retry manual.
 * - Poster anime dari Jikan, dengan poster cadangan jika API gagal.
 * - Unified Search, filter Aura, load more, navbar mobile,
 *   dan validasi form kontak.
 * - Semua teks dinamis dipasang lewat textContent/setAttribute.
 * - Tidak menggunakan innerHTML, eval, atau document.write.
 * - Modul 6 Tahap 1: katalog API FlipPlay, API client terpusat,
 *   dan detail media, dengan fallback Jikan + katalog lokal.
 */

(function () {
  'use strict';

  // =========================================================
  // 1. KONSTANTA
  // =========================================================

  const JIKAN_API_URL = 'https://api.jikan.moe/v4/anime';

  const FLIPPLAY_CONFIG = window.FlipPlayConfig || {};
  const FLIPPLAY_ENDPOINTS = FLIPPLAY_CONFIG.endpoints || {};
  const MEDIA_ENDPOINT = FLIPPLAY_ENDPOINTS.media || '/media';
  const FLIPPLAY_REQUEST_TIMEOUT_MS = Number(FLIPPLAY_CONFIG.requestTimeoutMs) || 8000;

  const API_QUERY = {
    sfw: 'true',
    order_by: 'members',
    sort: 'desc',
    limit: '25'
  };

  const REQUEST_TIMEOUT_MS = 8000;
  const FALLBACK_REQUEST_TIMEOUT_MS = 5000;
  const MIN_REQUEST_GAP_MS = 1000;
  const FIRST_PAGE = 1;
  const DESKTOP_BREAKPOINT = '(min-width: 768px)';

  // Katalog cadangan: berkas JSON lokal di dalam proyek (src/data/fallback-anime.json).
  // Berkas ini dibaca lewat permintaan terpisah ke server statis, bukan ke Jikan API.
  const FALLBACK_DATA_URL = 'data/fallback-anime.json';

  // Poster cadangan lokal untuk gambar live yang gagal dimuat.
  const LOCAL_POSTER_FALLBACK = 'image/poster/placeholder.svg';

  // Aset gambar lokal yang aman dipakai sebagai poster (relative path di src/image).
  const LOCAL_ASSET_PATTERN = /^image\/[A-Za-z0-9_\-\/]+\.(svg|png|jpe?g|webp)$/;

  const STATUS_LABELS = {
    'Finished Airing': 'Selesai tayang',
    'Currently Airing': 'Sedang tayang',
    'Not yet aired': 'Belum tayang',
    'Unknown': 'Status tidak diketahui'
  };

  const AURA_HIGH_ENERGY_GENRES = ['Action', 'Adventure', 'Sports'];
  const AURA_MELANCHOLY_THEMES = ['Psychological', 'School', 'Realistic'];

  const AURA_RULES = [
    {
      key: 'all',
      label: 'Semua',
      test: () => true
    },
    {
      key: 'high-energy',
      label: 'High Energy',
      test: (anime) =>
        anime.score !== null &&
        anime.score >= 8 &&
        AURA_HIGH_ENERGY_GENRES.some((genre) =>
          hasName(anime.genres, genre)
        )
    },
    {
      key: 'melancholy',
      label: 'Melancholy',
      test: (anime) =>
        hasName(anime.themes, 'Tragedy') ||
        (
          hasName(anime.genres, 'Drama') &&
          AURA_MELANCHOLY_THEMES.some((theme) =>
            hasName(anime.themes, theme)
          )
        )
    },
    {
      key: 'binge-mode',
      label: 'Binge Mode',
      test: (anime) =>
        anime.episodes !== null &&
        anime.episodes >= 24 &&
        normalizeName(anime.status) === 'finished airing'
    }
  ];

  const AURA_BUTTONS = [
    { key: 'all', id: 'aura-all' },
    { key: 'high-energy', id: 'aura-high-energy' },
    { key: 'melancholy', id: 'aura-melancholy' },
    { key: 'binge-mode', id: 'aura-binge-mode' }
  ];

  const state = {
    animeList: [],
    currentPage: 0,
    hasNextPage: false,
    isLoading: false,
    pendingPage: null,
    requestController: null,
    lastRequestAt: 0,
    activeAura: 'all',
    searchQuery: '',
    statusMode: 'idle',
    statusRenderedCount: -1,
    dataSource: 'none',
    liveStatus: 'idle',
    liveError: null,
    apiError: null
  };

  let els = null;
  let retryAction = null;
  let flipplayApiClient = null;
  let detailModal = null;
  let detailRequestSeq = 0;
  let detailTrigger = null;
  let pendingCatalogRefresh = false;

  // =========================================================
  // 2. ERROR API
  // =========================================================

  class ApiError extends Error {
    constructor(kind, status, detail) {
      super(`FlipPlay API error: ${kind}`);
      this.name = 'ApiError';
      this.kind = kind;
      this.status = status;
      this.detail = detail;
    }
  }

  function getFlipplayApiClient() {
    if (flipplayApiClient) return flipplayApiClient;

    if (
      !window.FlipPlayApi ||
      typeof window.FlipPlayApi.createApiClient !== 'function'
    ) {
      return null;
    }

    flipplayApiClient = window.FlipPlayApi.createApiClient({
      timeoutMs: FLIPPLAY_REQUEST_TIMEOUT_MS
    });
    return flipplayApiClient;
  }

  function convertApiClientError(error) {
    if (error instanceof ApiError) return error;

    const status = error && typeof error.status === 'number'
      ? error.status
      : null;

    switch (error && error.kind) {
      case 'network':
        return new ApiError('api-network', null, error);
      case 'timeout':
        return new ApiError('api-timeout', null, error);
      case 'invalid-json':
        return new ApiError('api-json', status, error);
      case 'http':
        return new ApiError('api-http', status, error);
      case 'cancelled':
        return new ApiError('cancelled', null, error);
      default:
        return new ApiError('api-unknown', status, error);
    }
  }

  function describeApiError(error) {
    if (!(error instanceof ApiError)) {
      return 'Terjadi kesalahan saat memuat API FlipPlay.';
    }

    const serverMessage = error.detail &&
      typeof error.detail.message === 'string' &&
      error.detail.message.trim() !== ''
      ? error.detail.message.trim()
      : '';

    switch (error.kind) {
      case 'api-network':
        return 'Tidak dapat terhubung ke API FlipPlay. Pastikan server backend Laravel berjalan di alamat yang dikonfigurasi.';

      case 'api-timeout':
        return `API FlipPlay tidak merespons dalam ${Math.round(FLIPPLAY_REQUEST_TIMEOUT_MS / 1000)} detik. Periksa koneksi, lalu coba lagi.`;

      case 'api-json':
        return 'Respons API FlipPlay tidak valid: format JSON-nya tidak valid.';

      case 'api-shape':
        return 'Format data dari API FlipPlay tidak sesuai dengan yang diharapkan.';

      case 'api-http': {
        if (serverMessage) {
          return `API FlipPlay membalas HTTP ${error.status}: ${serverMessage}`;
        }

        if (error.status === 401) {
          return 'API FlipPlay menolak permintaan (HTTP 401): sesi login tidak valid atau sudah berakhir.';
        }

        if (error.status === 403) {
          return 'API FlipPlay menolak permintaan (HTTP 403): Anda tidak memiliki izin.';
        }

        if (error.status === 404) {
          return 'Data tidak ditemukan di API FlipPlay (HTTP 404).';
        }

        if (error.status === 409) {
          return 'Permintaan API FlipPlay bentrok dengan data yang sudah ada (HTTP 409).';
        }

        if (error.status === 422) {
          return 'Data yang dikirim ke API FlipPlay tidak valid (HTTP 422).';
        }

        return `Permintaan ke API FlipPlay gagal (HTTP ${error.status}).`;
      }

      case 'api-unavailable':
        return 'Modul API client FlipPlay tidak tersedia. Pastikan api-client.js dimuat.';

      default:
        return 'Terjadi kesalahan saat memuat API FlipPlay.';
    }
  }

  function describeApiErrorBriefly(error) {
    if (!(error instanceof ApiError)) return 'terjadi kesalahan tidak terduga';

    switch (error.kind) {
      case 'api-network':
        return 'koneksi ke API FlipPlay gagal';
      case 'api-timeout':
        return 'API FlipPlay tidak merespons';
      case 'api-json':
        return 'respons API FlipPlay bukan JSON yang valid';
      case 'api-shape':
        return 'format data API FlipPlay tidak sesuai';
      case 'api-http':
        return `API FlipPlay membalas HTTP ${error.status}`;
      case 'api-unavailable':
        return 'modul API client tidak tersedia';
      default:
        return 'permintaan ke API FlipPlay gagal';
    }
  }

  // =========================================================
  // 3. NORMALISASI DATA
  // =========================================================

  function buildAnimeUrl(page) {
    const url = new URL(JIKAN_API_URL);

    Object.keys(API_QUERY).forEach((key) => {
      url.searchParams.set(key, API_QUERY[key]);
    });

    url.searchParams.set('page', String(page));
    return url.toString();
  }

  function toNumberOrNull(value) {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }

    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    return null;
  }

  function toTextOrNull(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }

  function toNameList(value) {
    if (!Array.isArray(value)) return [];

    return value
      .map((item) =>
        item && typeof item === 'object'
          ? toTextOrNull(item.name)
          : null
      )
      .filter((name) => name !== null);
  }

  function cleanSynopsis(value) {
    if (typeof value !== 'string') return null;

    const cleaned = value
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();

    return cleaned || null;
  }

  function normalizeAnime(raw, origin) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const images =
      source.images && typeof source.images === 'object'
        ? source.images
        : {};
    const jpg =
      images.jpg && typeof images.jpg === 'object'
        ? images.jpg
        : {};

    return {
      mal_id: toNumberOrNull(source.mal_id),
      title: toTextOrNull(source.title) || 'Judul tidak tersedia',
      title_english: toTextOrNull(source.title_english),
      poster_url:
        toTextOrNull(jpg.large_image_url) ||
        toTextOrNull(jpg.image_url),
      score: toNumberOrNull(source.score),
      episodes: toNumberOrNull(source.episodes),
      status: toTextOrNull(source.status),
      genres: toNameList(source.genres),
      themes: toNameList(source.themes),
      synopsis: cleanSynopsis(source.synopsis),
      url: toTextOrNull(source.url),
      origin: origin === 'fallback' ? 'fallback' : 'live'
    };
  }

  const MEDIA_TYPE_LABELS = {
    anime: 'Anime',
    manga: 'Manga',
    drama: 'Drama',
    light_novel: 'Light Novel'
  };

  function normalizeMediaGenres(value) {
    if (!Array.isArray(value)) return [];

    return value
      .map((item) => {
        if (typeof item === 'string') return toTextOrNull(item);
        return item && typeof item === 'object'
          ? toTextOrNull(item.name)
          : null;
      })
      .filter((name) => name !== null);
  }

  function buildMediaSubtitle(media) {
    const parts = [];
    const typeLabel = MEDIA_TYPE_LABELS[media.type] || toTextOrNull(media.type);

    if (typeLabel) parts.push(typeLabel);
    if (media.release_year !== null) parts.push(String(media.release_year));
    if (media.studio) parts.push(media.studio);

    return parts.length > 0 ? parts.join(' · ') : null;
  }

  function normalizeFlipplayMedia(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const normalized = {
      id: toNumberOrNull(source.id),
      type: toTextOrNull(source.type),
      release_year: toNumberOrNull(source.release_year),
      studio: toTextOrNull(source.studio),
      users_count: toNumberOrNull(source.users_count)
    };

    return {
      mal_id: null,
      api_id: normalized.id,
      title: toTextOrNull(source.title) || 'Judul tidak tersedia',
      title_english: buildMediaSubtitle(normalized),
      poster_url:
        toTextOrNull(source.poster_url) ||
        toTextOrNull(source.file_url),
      score: toNumberOrNull(source.score),
      episodes: toNumberOrNull(source.episodes),
      status: toTextOrNull(source.status),
      genres: normalizeMediaGenres(source.genres),
      themes: [],
      synopsis: cleanSynopsis(source.synopsis),
      url: null,
      media_type: normalized.type,
      release_year: normalized.release_year,
      studio: normalized.studio,
      users_count: normalized.users_count,
      origin: 'api'
    };
  }

  // =========================================================
  // 4. FETCH API, TIMEOUT, DAN RATE LIMIT
  // =========================================================

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitForRequestGap() {
    const elapsed = Date.now() - state.lastRequestAt;
    const remaining = MIN_REQUEST_GAP_MS - elapsed;

    if (remaining > 0) {
      await sleep(remaining);
    }
  }

  async function requestAnimePage(page) {
    const url = buildAnimeUrl(page);

    if (state.requestController) {
      state.requestController.abort();
      state.requestController = null;
    }

    const controller = new AbortController();
    state.requestController = controller;

    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    state.lastRequestAt = Date.now();

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        const retryAfter = response.headers.get('Retry-After');

        let kind = 'client';
        if (response.status === 429) kind = 'rate-limit';
        else if (response.status >= 500) kind = 'server';

        throw new ApiError(kind, response.status, retryAfter);
      }

      let payload;

      try {
        payload = await response.json();
      } catch (error) {
        throw new ApiError('json', response.status, error);
      }

      if (!payload || !Array.isArray(payload.data)) {
        throw new ApiError('shape', response.status, null);
      }

      return {
        page,
        items: payload.data.map((item) => normalizeAnime(item, 'live')),
        hasNextPage: Boolean(
          payload.pagination && payload.pagination.has_next_page
        )
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;

      if (error && error.name === 'AbortError') {
        throw timedOut
          ? new ApiError('timeout', null, null)
          : new ApiError('cancelled', null, null);
      }

      throw new ApiError('network', null, error);
    } finally {
      clearTimeout(timeoutId);

      if (state.requestController === controller) {
        state.requestController = null;
      }
    }
  }

  function describeError(error) {
    if (!(error instanceof ApiError)) {
      return 'Terjadi kesalahan saat memuat katalog. Silakan coba lagi.';
    }

    switch (error.kind) {
      case 'network':
        return 'Tidak dapat terhubung ke server anime. Periksa internet, lalu coba lagi.';

      case 'timeout':
        return `Server anime tidak merespons dalam ${Math.round(REQUEST_TIMEOUT_MS / 1000)} detik. Periksa koneksi, lalu coba lagi.`;

      case 'rate-limit': {
        const retry = error.detail
          ? ` Server menyarankan jeda ${error.detail} detik.`
          : '';

        return `Permintaan dibatasi server anime (HTTP 429). Terlalu banyak permintaan.${retry} Tunggu sebentar, lalu tekan "Coba lagi".`;
      }

      case 'server':
        return `Server anime sedang mengalami gangguan (HTTP ${error.status}). Coba lagi nanti.`;

      case 'client':
        return `Permintaan ditolak server (HTTP ${error.status}). Coba muat ulang katalog.`;

      case 'json':
        return 'Respons server tidak valid: format JSON-nya tidak valid. Silakan coba lagi.';

      case 'shape':
        return 'Format data dari server tidak sesuai dengan yang diharapkan. Silakan coba lagi.';

      case 'fallback-network':
        return 'Berkas katalog cadangan lokal tidak dapat dibaca dari server statis.';

      case 'fallback-timeout':
        return 'Permintaan berkas katalog cadangan lokal terlalu lama.';

      case 'fallback-http':
        return `Berkas katalog cadangan lokal gagal dimuat (HTTP ${error.status}).`;

      case 'fallback-json':
        return 'Berkas katalog cadangan lokal tidak berisi JSON yang valid.';

      case 'fallback-shape':
        return 'Isi berkas katalog cadangan lokal tidak sesuai dengan format yang diharapkan.';

      default:
        return 'Terjadi kesalahan saat memuat katalog. Silakan coba lagi.';
    }
  }

  /** Ringkasan singkat untuk banner indicator sumber data. */
  function describeErrorBriefly(error) {
    if (!(error instanceof ApiError)) {
      return 'terjadi kesalahan tidak terduga';
    }

    switch (error.kind) {
      case 'network':
        return 'koneksi ke Jikan API gagal';

      case 'timeout':
        return `Jikan API tidak merespons dalam ${Math.round(REQUEST_TIMEOUT_MS / 1000)} detik`;

      case 'rate-limit':
        return 'Jikan API membatasi permintaan (HTTP 429)';

      case 'server':
        return `Jikan API sedang gangguan (HTTP ${error.status})`;

      case 'client':
        return `permintaan ditolak Jikan API (HTTP ${error.status})`;

      case 'json':
        return 'respons Jikan API bukan JSON yang valid';

      case 'shape':
        return 'format data Jikan API tidak sesuai';

      default:
        return 'permintaan ke Jikan API gagal';
    }
  }

  // =========================================================
  // 5. DOM
  // =========================================================

  function collectElements() {
    const required = {
      status: 'status',
      grid: 'grid',
      resultCount: 'result-count',
      loadMoreButton: 'load-more-button',
      loadMoreNote: 'load-more-note',
      searchInput: 'search-input',
      searchReset: 'search-reset',
      searchHelp: 'search-help',
      dataSourceNotice: 'data-source-notice',
      dataSourceNoticeText: 'data-source-notice-text',
      dataSourceRetry: 'data-source-retry'
    };

    const templateIds = {
      loading: 'loading-template',
      error: 'error-template',
      empty: 'empty-template',
      card: 'anime-card-template'
    };

    const found = {};
    const missing = [];

    Object.keys(required).forEach((key) => {
      const element = document.getElementById(required[key]);

      if (element) found[key] = element;
      else missing.push(required[key]);
    });

    found.templates = {};

    Object.keys(templateIds).forEach((key) => {
      const element = document.getElementById(templateIds[key]);

      if (element) found.templates[key] = element;
      else missing.push(templateIds[key]);
    });

    found.auraButtons = {};

    AURA_BUTTONS.forEach((button) => {
      const element = document.getElementById(button.id);

      if (element) found.auraButtons[button.key] = element;
      else missing.push(button.id);
    });

    if (
      found.templates.error &&
      !found.templates.error.content.querySelector('#retry-button')
    ) {
      missing.push('#retry-button di dalam error-template');
    }

    if (missing.length > 0) {
      console.error(
        '[FlipPlay] Elemen HTML wajib tidak ditemukan:',
        missing
      );
      return null;
    }

    return found;
  }

  function setStatusContent(node) {
    els.status.textContent = '';
    els.status.appendChild(node);
  }

  function renderLoading() {
    setStatusContent(
      document.importNode(els.templates.loading.content, true)
    );
  }

  function renderError(message, context) {
    const fragment = document.importNode(
      els.templates.error.content,
      true
    );

    const messageElement = fragment.querySelector('[data-error-message]');

    if (messageElement) {
      const prefix = context ? `${context} ` : '';
      messageElement.textContent = `${prefix}${message}`;
    }

    const retryButton = fragment.querySelector('#retry-button');

    if (retryButton) {
      retryButton.addEventListener('click', () => {
        if (typeof retryAction === 'function') retryAction();
      });
    }

    setStatusContent(fragment);
  }

  function renderEmpty() {
    const fragment = document.importNode(
      els.templates.empty.content,
      true
    );
    const paragraphs = fragment.querySelectorAll('p');
    const noun = getCatalogNoun();

    if (paragraphs[0]) {
      paragraphs[0].textContent = `Belum ada ${noun} untuk ditampilkan`;
    }

    if (paragraphs[1]) {
      paragraphs[1].textContent = state.dataSource === 'api'
        ? 'Katalog media di API FlipPlay masih kosong. Tambahkan media melalui Creator Studio atau coba muat ulang nanti.'
        : 'Katalog kosong. Silakan coba memuat ulang beberapa saat lagi.';
    }

    setStatusContent(fragment);
  }

  function renderNoResults() {
    const fragment = document.importNode(
      els.templates.empty.content,
      true
    );
    const paragraphs = fragment.querySelectorAll('p');

    if (paragraphs[0]) {
      paragraphs[0].textContent = 'Tidak ada hasil yang cocok';
    }

    if (paragraphs[1]) {
      paragraphs[1].textContent =
        'Coba ubah kata kunci pencarian atau pilih aura yang lain.';
    }

    setStatusContent(fragment);
  }

  function renderLoadedInfo() {
    const panel = document.createElement('div');
    panel.className =
      'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white/60 px-5 py-4';

    const title = document.createElement('p');
    title.className = 'font-display text-base font-bold text-ink';

    const description = document.createElement('p');
    description.className = 'text-sm leading-relaxed text-ink/70';

    if (state.dataSource === 'api') {
      title.textContent = 'Katalog siap';
      description.textContent =
        `${state.animeList.length} media berhasil dimuat dari API FlipPlay.`;
    } else if (state.dataSource === 'jikan') {
      title.textContent = 'Katalog siap';
      description.textContent =
        `${state.animeList.length} anime berhasil dimuat dari Jikan API.`;
    } else {
      title.textContent = 'Katalog contoh lokal';
      description.textContent =
        `${state.animeList.length} anime contoh dimuat dari berkas lokal FlipPlay, bukan dari Jikan API.`;
    }

    panel.appendChild(title);
    panel.appendChild(description);

    setStatusContent(panel);
  }

  /**
   * Banner kejujuran sumber data.
   *
   * Banner ini hanya muncul ketika katalog memakai data contoh lokal, dan
   * selalu menyebutkan bahwa data tersebut BUKAN hasil live dari Jikan API.
   */
  function renderDataSourceNotice() {
    const notice = els.dataSourceNotice;
    const noticeText = els.dataSourceNoticeText;
    const retryButton = els.dataSourceRetry;

    if (!notice || !noticeText) return;

    if (state.dataSource === 'api' || state.dataSource === 'jikan') {
      notice.classList.add('hidden');
      noticeText.textContent = '';
      if (retryButton) retryButton.classList.add('hidden');
      return;
    }

    notice.classList.remove('hidden');

    if (state.liveStatus === 'pending') {
      noticeText.textContent =
        'Katalog contoh lokal sudah tampil selagi API FlipPlay dan Jikan API diperiksa. Data di bawah ini adalah data contoh lokal, bukan data live dari Jikan API.';
      if (retryButton) retryButton.classList.add('hidden');
      return;
    }

    const alasan = state.liveError
      ? describeError(state.liveError)
      : 'Permintaan ke Jikan API gagal.';

    const apiNote = state.apiError
      ? ` API FlipPlay juga tidak bisa dimuat (${describeApiErrorBriefly(state.apiError)}).`
      : '';

    noticeText.textContent =
      `Data live dari Jikan API tidak bisa dimuat. ${alasan}${apiNote} ` +
      'Katalog di bawah memakai data contoh lokal dari berkas FlipPlay, ' +
      'jadi datanya bukan data live dari Jikan API.';

    if (retryButton) {
      retryButton.classList.remove('hidden');
      retryButton.disabled = state.isLoading;
    }
  }

  // =========================================================
  // 6. POSTER DAN KARTU ANIME
  // =========================================================

  function isSafeHttpUrl(value) {
    if (typeof value !== 'string' || value.trim() === '') return false;

    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch (error) {
      return false;
    }
  }

  /**
   * Aset gambar lokal (relative path di dalam src/image) aman dipakai sebagai
   * poster. Path "../../" ditolak supaya tidak keluar dari folder proyek.
   */
  function isSafeLocalAssetPath(value) {
    if (typeof value !== 'string') return false;

    const trimmed = value.trim();
    if (trimmed === '' || trimmed.includes('..')) return false;

    return LOCAL_ASSET_PATTERN.test(trimmed);
  }

  /**
   * Menentukan sumber gambar poster untuk sebuah kartu.
   * Urutan: aset lokal (katalog contoh) -> URL CDN Jikan -> poster cadangan lokal.
   */
  function resolvePosterSrc(anime) {
    if (isSafeLocalAssetPath(anime.poster_url)) return anime.poster_url;
    if (isSafeHttpUrl(anime.poster_url)) return anime.poster_url;

    return LOCAL_POSTER_FALLBACK;
  }

  /** Alt text yang jujur: ilustrasi lokal tidak boleh seolah sebagai poster resmi. */
  function buildPosterAlt(anime) {
    if (anime.origin === 'fallback') {
      return `Ilustrasi lokal untuk ${anime.title}, bukan poster resmi`;
    }

    if (!anime.poster_url) {
      return `Ilustrasi cadangan untuk ${anime.title}, bukan poster resmi`;
    }

    return `Poster ${anime.title}`;
  }

  function normalizeName(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  }

  function hasName(list, name) {
    const target = normalizeName(name);

    return Array.isArray(list) && list.some(
      (item) => normalizeName(item) === target
    );
  }

  function getAuraLabel(key) {
    const rule = AURA_RULES.find((item) => item.key === key);
    return rule ? rule.label : key;
  }

  function getMatchingAuras(anime) {
    return AURA_RULES
      .filter((rule) => rule.key !== 'all' && rule.test(anime))
      .map((rule) => rule.key);
  }

  function applyAuraBadges(card, anime) {
    const originalBadge = card.querySelector('[data-aura-badge]');
    if (!originalBadge) return;

    const matching = getMatchingAuras(anime);

    if (matching.length === 0) {
      originalBadge.classList.add('hidden');
      originalBadge.textContent = '';
      return;
    }

    const wrapper = document.createElement('div');
    wrapper.className =
      'absolute top-3 left-3 right-3 flex flex-wrap gap-1.5';

    // Wrapper harus masuk ke DOM lebih dulu; badge lalu dipindahkan ke dalamnya.
    // Kalau badge dipindahkan lebih dulu, parentNode badge sudah berubah dan
    // penyisipan wrapper akan melempar HierarchyRequestError.
    const parent = originalBadge.parentNode;

    if (!parent) return;

    parent.insertBefore(wrapper, originalBadge);

    matching.forEach((key, index) => {
      const badge = index === 0
        ? originalBadge
        : originalBadge.cloneNode(false);

      badge.classList.remove('hidden');
      badge.className = index === 0
        ? 'rounded-full bg-primary px-3 py-1 text-xs font-bold text-white'
        : 'rounded-full bg-ink px-3 py-1 text-xs font-bold text-white';

      badge.textContent = getAuraLabel(key);
      wrapper.appendChild(badge);
    });
  }

  function truncateText(value, maxLength) {
    if (typeof value !== 'string') return '';

    const text = value.trim();
    if (text.length <= maxLength) return text;

    const cut = text.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(' ');
    const result = lastSpace > maxLength * 0.6
      ? cut.slice(0, lastSpace)
      : cut;

    return `${result.replace(/[\s,.;:!?…-]+$/, '')}…`;
  }

  function createAnimeCard(anime) {
    const fragment = document.importNode(
      els.templates.card.content,
      true
    );
    const card = fragment.querySelector('article');

    if (!card) return null;

    const poster = card.querySelector('[data-poster]');

    if (poster) {
      poster.setAttribute('alt', buildPosterAlt(anime));
      poster.setAttribute('src', resolvePosterSrc(anime));

      // Poster live yang gagal dimuat diganti ilustrasi lokal. Penanda
      // data-poster-fallback memastikan penggantian hanya terjadi sekali,
      // jadi handler tidak pernah memanggil dirinya sendiri tanpa akhir.
      poster.addEventListener('error', () => {
        if (poster.getAttribute('data-poster-fallback') === 'true') return;

        poster.setAttribute('data-poster-fallback', 'true');
        poster.setAttribute('src', LOCAL_POSTER_FALLBACK);
        poster.setAttribute(
          'alt',
          `Ilustrasi cadangan untuk ${anime.title}, bukan poster resmi`
        );
      }, { once: true });
    }

    const title = card.querySelector('[data-title]');
    if (title) title.textContent = anime.title;

    const subtitle = card.querySelector('[data-subtitle]');

    if (subtitle) {
      if (
        anime.title_english &&
        anime.title_english !== anime.title
      ) {
        subtitle.textContent = anime.title_english;
      } else {
        subtitle.remove();
      }
    }

    const score = card.querySelector('[data-score]');

    if (score) {
      score.textContent = anime.score === null
        ? 'Skor belum tersedia'
        : `Skor: ${anime.score.toLocaleString('id-ID')}`;
    }

    const meta = card.querySelector('[data-meta]');

    if (meta) {
      meta.textContent = anime.episodes === null
        ? 'Episode belum tersedia'
        : `Episode: ${anime.episodes}`;

      const statusLabel = anime.status
        ? STATUS_LABELS[anime.status] || anime.status
        : '';

      if (statusLabel && meta.parentNode) {
        const statusBadge = meta.cloneNode(false);
        statusBadge.removeAttribute('data-meta');
        statusBadge.textContent = statusLabel;
        meta.parentNode.insertBefore(statusBadge, meta.nextSibling);
      }
    }

    const genres = card.querySelector('[data-genres]');

    if (genres) {
      genres.textContent = '';

      const list = anime.genres.length
        ? anime.genres
        : ['Genre belum tersedia'];

      list.forEach((genre) => {
        const item = document.createElement('li');
        item.className = anime.genres.length
          ? 'rounded-full border border-ink/15 px-2 py-1 text-xs font-medium text-ink/80'
          : 'rounded-full border border-dashed border-ink/20 px-2 py-1 text-xs text-ink/60';

        item.textContent = genre;
        genres.appendChild(item);
      });
    }

    const synopsis = card.querySelector('[data-synopsis]');

    if (synopsis) {
      const text = truncateText(anime.synopsis, 160);

      synopsis.textContent = text;

      if (text) synopsis.classList.remove('hidden');
      else synopsis.classList.add('hidden');
    }

    const detailLink = card.querySelector('[data-detail-link]');

    if (detailLink) {
      if (anime.origin === 'api' && anime.api_id !== null) {
        detailLink.setAttribute('href', '#media-detail-dialog');
        detailLink.setAttribute('aria-haspopup', 'dialog');
        detailLink.textContent = 'Lihat detail';
        detailLink.addEventListener('click', (event) => {
          event.preventDefault();
          openMediaDetail(anime.api_id, detailLink);
        });
      } else if (isSafeHttpUrl(anime.url)) {
        detailLink.setAttribute('href', anime.url);
        detailLink.setAttribute('target', '_blank');
        detailLink.setAttribute('rel', 'noopener noreferrer');
        detailLink.textContent = 'Lihat detail';
      } else {
        // Data contoh lokal tidak punya tautan resmi yang bisa diverifikasi,
        // jadi tombol detail dihapus daripada menunjuk halaman yang salah.
        detailLink.remove();
      }
    }

    // Penanda sumber data per kartu: jujur soal mana yang data contoh lokal.
    const sourceBadge = card.querySelector('[data-source-badge]');

    if (sourceBadge) {
      if (anime.origin === 'fallback') {
        sourceBadge.classList.remove('hidden');
        sourceBadge.textContent = 'Data contoh lokal';
      } else if (anime.origin === 'api') {
        sourceBadge.classList.remove('hidden');
        sourceBadge.textContent = 'Katalog FlipPlay';
      } else {
        sourceBadge.remove();
      }
    }

    applyAuraBadges(card, anime);
    return card;
  }

  function renderAnimeGrid(list) {
    const fragment = document.createDocumentFragment();

    list.forEach((anime) => {
      const card = createAnimeCard(anime);
      if (card) fragment.appendChild(card);
    });

    els.grid.textContent = '';
    els.grid.appendChild(fragment);
  }

  // =========================================================
  // 7. PENCARIAN DAN AURA
  // =========================================================

  function matchesSearch(anime, query) {
    const needle = normalizeName(query);

    if (!needle) return true;

    return normalizeName(anime.title).includes(needle) ||
      normalizeName(anime.title_english).includes(needle);
  }

  function matchesActiveAura(anime) {
    if (state.activeAura === 'all') return true;

    const rule = AURA_RULES.find(
      (item) => item.key === state.activeAura
    );

    return rule ? rule.test(anime) : true;
  }

  function getVisibleAnime() {
    return state.animeList.filter((anime) =>
      matchesSearch(anime, state.searchQuery) &&
      matchesActiveAura(anime)
    );
  }

  function getCatalogNoun() {
    return state.dataSource === 'api' ? 'media' : 'anime';
  }

  function updateResultCount(visibleCount) {
    const loaded = state.animeList.length;
    const visible = typeof visibleCount === 'number'
      ? visibleCount
      : getVisibleAnime().length;
    const noun = getCatalogNoun();

    if (loaded === 0) {
      // Pesan "kosong" hanya boleh muncul setelah proses pemuatan selesai.
      els.resultCount.textContent = state.isLoading
        ? 'Memuat katalog…'
        : 'Katalog kosong';
    } else if (visible === loaded) {
      els.resultCount.textContent = `${loaded} ${noun} ditampilkan`;
    } else {
      els.resultCount.textContent =
        `Menampilkan ${visible} dari ${loaded} ${noun}`;
    }
  }

  function updateAuraButtons() {
    AURA_BUTTONS.forEach((button) => {
      const element = els.auraButtons[button.key];

      if (element) {
        element.setAttribute(
          'aria-pressed',
          state.activeAura === button.key ? 'true' : 'false'
        );
      }
    });
  }

  function updateSearchResetState() {
    els.searchReset.disabled = state.searchQuery.trim() === '';
  }

  function refreshStatus(visibleCount) {
    if (state.statusMode === 'error' || state.statusMode === 'loading') {
      return;
    }

    let desired = 'loaded';

    if (state.animeList.length === 0) desired = 'empty';
    else if (visibleCount === 0) desired = 'no-results';

    const stale = desired === 'loaded' &&
      state.statusRenderedCount !== state.animeList.length;

    if (desired === state.statusMode && !stale) return;

    state.statusMode = desired;
    state.statusRenderedCount = state.animeList.length;

    if (desired === 'empty') renderEmpty();
    else if (desired === 'no-results') renderNoResults();
    else renderLoadedInfo();
  }

  function applyFilters() {
    const visible = getVisibleAnime();

    renderAnimeGrid(visible);
    updateResultCount(visible.length);
    refreshStatus(visible.length);
    updateSearchResetState();
    updateAuraButtons();
    renderDataSourceNotice();
  }

  // =========================================================
  // 8. TOMBOL MUAT LEBIH BANYAK DAN STATUS LOADING
  // =========================================================

  function setBusy(isBusy) {
    const value = isBusy ? 'true' : 'false';

    els.status.setAttribute('aria-busy', value);
    els.grid.setAttribute('aria-busy', value);
  }

  function updateLoadMoreButton() {
    const bisaMuatLagi =
      state.dataSource === 'jikan' && state.hasNextPage && !state.isLoading;

    els.loadMoreButton.disabled = !bisaMuatLagi;
  }

  function updateLoadMoreNote() {
    if (state.dataSource === 'fallback') {
      els.loadMoreNote.textContent =
        'Katalog contoh lokal hanya berisi satu halaman. Muat lebih banyak aktif setelah Jikan API berhasil diakses.';
      return;
    }

    if (state.dataSource === 'api') {
      if (state.isLoading) {
        els.loadMoreNote.textContent =
          'Sedang memuat katalog media dari API FlipPlay…';
      } else if (state.animeList.length === 0) {
        els.loadMoreNote.textContent =
          'Belum ada media yang dapat dimuat dari API FlipPlay.';
      } else {
        els.loadMoreNote.textContent =
          `${state.animeList.length} media dimuat dari API FlipPlay. Semua media yang tersedia sudah ditampilkan.`;
      }
      return;
    }

    if (state.isLoading) {
      els.loadMoreNote.textContent =
        `Sedang mengambil halaman ${state.pendingPage} dari Jikan API…`;
    } else if (state.animeList.length === 0) {
      els.loadMoreNote.textContent =
        'Tombol ini aktif setelah katalog berhasil dimuat.';
    } else if (state.hasNextPage) {
      els.loadMoreNote.textContent =
        `${state.animeList.length} anime dimuat. Tekan tombol untuk mengambil halaman berikutnya.`;
    } else {
      els.loadMoreNote.textContent =
        `${state.animeList.length} anime dimuat. Semua halaman yang tersedia sudah dimuat.`;
    }
  }

  function mergeAnimeList(newItems) {
    const seen = new Set(
      state.animeList
        .map((anime) => anime.mal_id)
        .filter((id) => id !== null)
    );

    const additions = newItems.filter((anime) => {
      if (anime.mal_id === null) return true;
      if (seen.has(anime.mal_id)) return false;

      seen.add(anime.mal_id);
      return true;
    });

    state.animeList = state.animeList.concat(additions);
    return additions.length;
  }

  // =========================================================
  // 9. LOAD DATA
  // =========================================================

  /**
   * Membaca katalog contoh lokal dari berkas JSON di dalam proyek.
   *
   * Permintaan ini TIDAK menuju Jikan API: tujuannya file lokal
   * src/data/fallback-anime.json yang disajikan server statis.
   */
  async function loadFallbackCatalog() {
    const url = new URL(FALLBACK_DATA_URL, window.location.href).toString();
    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
      controller.abort();
    }, FALLBACK_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        throw new ApiError('fallback-http', response.status, null);
      }

      let payload;

      try {
        payload = await response.json();
      } catch (error) {
        throw new ApiError('fallback-json', response.status, error);
      }

      if (!payload || !Array.isArray(payload.data) || payload.data.length === 0) {
        throw new ApiError('fallback-shape', response.status, null);
      }

      return {
        items: payload.data.map((item) => normalizeAnime(item, 'fallback')),
        hasNextPage: false
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;

      if (error && error.name === 'AbortError') {
        throw new ApiError('fallback-timeout', null, null);
      }

      throw new ApiError('fallback-network', null, error);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /** Menampilkan katalog contoh lokal (dipakai saat data live tidak tersedia). */
  function applyFallbackCatalog(result) {
    state.animeList = result.items;
    state.currentPage = FIRST_PAGE;
    state.hasNextPage = false;
    state.dataSource = 'fallback';
    state.statusMode = 'idle';

    applyFilters();
    updateLoadMoreButton();
    updateLoadMoreNote();

    console.warn(
      '[FlipPlay] Menampilkan katalog contoh lokal (bukan data live Jikan API).'
    );
  }

  async function requestFlipplayCatalog() {
    const api = getFlipplayApiClient();

    if (!api) {
      throw new ApiError('api-unavailable', null, null);
    }

    let payload;

    try {
      payload = await api.get(MEDIA_ENDPOINT);
    } catch (error) {
      throw convertApiClientError(error);
    }

    if (!payload || !Array.isArray(payload.data)) {
      throw new ApiError('api-shape', null, null);
    }

    return {
      items: payload.data
        .filter((item) => item && typeof item === 'object')
        .map((item) => normalizeFlipplayMedia(item)),
      hasNextPage: false
    };
  }

  function appendApiErrorNote() {
    if (!state.apiError) return;

    const note = document.createElement('p');
    note.className =
      'mt-3 rounded-xl border border-ink/15 bg-white/70 px-4 py-3 text-sm text-ink/80';
    note.textContent =
      `API FlipPlay juga gagal dimuat (${describeApiErrorBriefly(state.apiError)}). ` +
      describeApiError(state.apiError);

    els.status.appendChild(note);
  }

  /**
   * Alur pemuatan awal:
   * 1. Katalog contoh lokal dimuat lebih dulu supaya kartu langsung terlihat.
   * 2. API FlipPlay (GET /media) diminta; kalau berhasil, data API menggantikan
   *    katalog contoh (termasuk ketika API mengembalikan daftar kosong).
   * 3. Kalau API FlipPlay tidak tersedia, Jikan API dicoba sebagai fallback.
   * 4. Kalau Jikan juga gagal, katalog contoh tetap dipakai dan banner jujur
   *    menjelaskan penyebabnya.
   */
  async function loadInitialPage() {
    if (state.isLoading) return;

    state.isLoading = true;
    state.pendingPage = FIRST_PAGE;
    state.liveStatus = 'pending';
    state.liveError = null;
    state.apiError = null;

    setBusy(true);
    state.statusMode = 'loading';
    renderLoading();
    updateResultCount();
    updateLoadMoreButton();
    updateLoadMoreNote();

    let fallbackResult = null;
    let fallbackError = null;

    try {
      try {
        fallbackResult = await loadFallbackCatalog();
      } catch (error) {
        fallbackError = error;
        console.error('[FlipPlay] Katalog contoh lokal gagal dimuat:', error);
      }

      if (fallbackResult) {
        applyFallbackCatalog(fallbackResult);
        state.statusMode = 'idle';
        renderDataSourceNotice();
      }

      let apiLoaded = false;

      try {
        const apiResult = await requestFlipplayCatalog();

        state.animeList = apiResult.items;
        state.currentPage = FIRST_PAGE;
        state.hasNextPage = false;
        state.dataSource = 'api';
        state.liveStatus = 'live';
        state.liveError = null;
        state.apiError = null;
        state.statusMode = 'idle';

        applyFilters();
        apiLoaded = true;

        console.info(
          `[FlipPlay] ${state.animeList.length} media berhasil dimuat dari API FlipPlay.`
        );
      } catch (error) {
        state.apiError = error;
        console.warn(
          '[FlipPlay] API FlipPlay tidak tersedia, mencoba Jikan API:',
          error
        );
      }

      if (!apiLoaded) {
        await waitForRequestGap();

        try {
          const result = await requestAnimePage(FIRST_PAGE);

          // Data live menggantikan katalog contoh; daftar tidak digabung supaya
          // kartu contoh dan kartu live tidak tercampur atau terduplikasi.
          state.animeList = result.items;
          state.currentPage = result.page;
          state.hasNextPage = result.hasNextPage;
          state.dataSource = 'jikan';
          state.liveStatus = 'live';
          state.liveError = null;
          state.statusMode = 'idle';

          applyFilters();

          console.info(
            `[FlipPlay] ${state.animeList.length} anime berhasil dimuat dari Jikan.`
          );
        } catch (jikanError) {
          if (jikanError instanceof ApiError && jikanError.kind === 'cancelled') {
            console.warn('[FlipPlay] Permintaan dibatalkan.');
            state.liveStatus = 'idle';
          } else {
            console.error('[FlipPlay] Gagal memuat Jikan API:', jikanError);

            state.liveError = jikanError;
            state.liveStatus = 'failed';

            retryAction = loadInitialPage;

            if (fallbackResult) {
              // Katalog contoh lokal tetap dipakai. Banner sumber data yang
              // menjelaskan kegagalan live (lengkap dengan tombol Coba lagi),
              // sehingga panel status tetap bisa menampilkan pesan "tidak ada
              // hasil yang cocok" ketika filter menyaring semua kartu.
              state.statusMode = 'idle';
              applyFilters();
            } else {
              // Tidak ada data sama sekali: tampilkan panel error apa adanya.
              state.statusMode = 'error';

              renderError(
                describeError(jikanError),
                'Katalog awal gagal dimuat.'
              );

              appendApiErrorNote();

              if (fallbackError) {
                const note = document.createElement('p');
                note.className =
                  'mt-3 rounded-xl border border-ink/15 bg-white/70 px-4 py-3 text-sm text-ink/80';
                note.textContent =
                  `Katalog contoh lokal juga gagal dimuat (${describeErrorBriefly(fallbackError)}). ` +
                  'Jalankan aplikasi lewat server lokal (npm start) agar berkas cadangan bisa dibaca.';

                els.status.appendChild(note);
              }
            }
          }
        }
      }
    } finally {
      state.isLoading = false;
      state.pendingPage = null;

      setBusy(false);
      updateResultCount();
      updateLoadMoreButton();
      updateLoadMoreNote();
      renderDataSourceNotice();

      if (pendingCatalogRefresh) {
        pendingCatalogRefresh = false;
        loadInitialPage();
      }
    }
  }

  function requestCatalogRefresh() {
    if (!els) return;

    if (state.isLoading) {
      pendingCatalogRefresh = true;
      return;
    }

    pendingCatalogRefresh = false;
    loadInitialPage();
  }

  async function loadNextPage() {
    if (
      state.isLoading ||
      !state.hasNextPage ||
      state.dataSource !== 'jikan'
    ) {
      return;
    }

    const nextPage = state.currentPage + 1;

    state.isLoading = true;
    state.pendingPage = nextPage;

    setBusy(true);
    updateLoadMoreButton();
    updateLoadMoreNote();

    try {
      await waitForRequestGap();

      const result = await requestAnimePage(nextPage);

      const added = mergeAnimeList(result.items);

      state.currentPage = result.page;
      state.hasNextPage = result.hasNextPage;
      state.statusMode = 'idle';

      applyFilters();

      console.info(
        `[FlipPlay] Halaman ${result.page} berhasil dimuat; ${added} anime baru ditambahkan.`
      );
    } catch (error) {
      if (error instanceof ApiError && error.kind === 'cancelled') {
        console.warn('[FlipPlay] Permintaan halaman berikutnya dibatalkan.');
      } else {
        console.error('[FlipPlay] Gagal memuat halaman berikutnya:', error);

        retryAction = loadNextPage;
        state.statusMode = 'error';

        renderError(
          describeError(error),
          `Halaman ${nextPage} gagal dimuat. Data yang sudah ada tetap tersedia.`
        );
      }
    } finally {
      state.isLoading = false;
      state.pendingPage = null;

      setBusy(false);
      updateLoadMoreButton();
      updateLoadMoreNote();
    }
  }

  // =========================================================
  // 10. NAVBAR MOBILE
  // =========================================================

  function initMobileMenu() {
    const toggle = document.getElementById('mobile-menu-toggle');
    const menu = document.getElementById('mobile-menu');

    if (!toggle || !menu) {
      console.warn('[FlipPlay] Elemen navbar mobile tidak ditemukan.');
      return;
    }

    function isDesktop() {
      return typeof window.matchMedia === 'function'
        ? window.matchMedia(DESKTOP_BREAKPOINT).matches
        : window.innerWidth >= 768;
    }

    function isOpen() {
      return toggle.getAttribute('aria-expanded') === 'true';
    }

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute(
        'aria-label',
        open ? 'Tutup menu navigasi' : 'Buka menu navigasi'
      );

      menu.classList.toggle('hidden', !open);
    }

    function closeMenu(restoreFocus) {
      const wasOpen = isOpen();

      setOpen(false);

      if (wasOpen && restoreFocus) toggle.focus();
    }

    setOpen(false);

    toggle.addEventListener('click', () => {
      if (isDesktop()) {
        setOpen(false);
        return;
      }

      setOpen(!isOpen());
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => closeMenu(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        closeMenu(true);
      }
    });

    if (typeof window.matchMedia === 'function') {
      const query = window.matchMedia(DESKTOP_BREAKPOINT);

      const handleChange = (event) => {
        if (event.matches) closeMenu(false);
      };

      if (typeof query.addEventListener === 'function') {
        query.addEventListener('change', handleChange);
      } else if (typeof query.addListener === 'function') {
        query.addListener(handleChange);
      }
    }

    window.addEventListener('resize', () => {
      if (isDesktop()) closeMenu(false);
    });
  }

  // =========================================================
  // 11. FORM KONTAK
  // =========================================================

  function initContactForm() {
    const form = document.getElementById('contact-form');
    const status = document.getElementById('contact-status');

    if (!form || !status) {
      console.warn('[FlipPlay] Form kontak tidak ditemukan.');
      return;
    }

    const rules = [
      {
        id: 'contact-name',
        errorId: 'contact-name-error',
        validate(value) {
          const text = value.trim();

          if (!text) return 'Nama wajib diisi.';
          if (text.length < 2) return 'Nama minimal 2 karakter.';

          return null;
        }
      },
      {
        id: 'contact-email',
        errorId: 'contact-email-error',
        validate(value) {
          const text = value.trim();

          if (!text) return 'Email wajib diisi.';

          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) {
            return 'Format email belum benar. Contoh: nama@email.com';
          }

          return null;
        }
      },
      {
        id: 'contact-message',
        errorId: 'contact-message-error',
        validate(value) {
          const text = value.trim();

          if (!text) return 'Pesan wajib diisi.';
          if (text.length < 10) return 'Pesan minimal 10 karakter.';

          return null;
        }
      }
    ];

    const fields = rules.map((rule) => ({
      rule,
      input: document.getElementById(rule.id),
      errorElement: document.getElementById(rule.errorId)
    })).filter((field) => field.input && field.errorElement);

    let currentStatusKind = null;

    function setStatus(kind, message) {
      currentStatusKind = kind;

      status.className = kind === 'error'
        ? 'mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700'
        : 'mt-4 rounded-xl border border-mint/40 bg-mint/15 px-4 py-3 text-sm font-semibold text-ink';

      status.textContent = message;
    }

    function clearFieldError(field) {
      field.errorElement.textContent = '';
      field.input.removeAttribute('aria-invalid');
    }

    function validateField(field) {
      const message = field.rule.validate(field.input.value);

      if (message) {
        field.errorElement.textContent = message;
        field.input.setAttribute('aria-invalid', 'true');
        return false;
      }

      clearFieldError(field);
      return true;
    }

    fields.forEach((field) => {
      field.input.addEventListener('input', () => {
        if (field.input.getAttribute('aria-invalid') === 'true') {
          validateField(field);
        }

        if (
          currentStatusKind === 'error' &&
          fields.every((item) =>
            item.rule.validate(item.input.value) === null
          )
        ) {
          setStatus(
            'info',
            'Isian sudah sesuai aturan. Tekan Kirim catatan untuk validasi.'
          );
        }
      });
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      let firstInvalid = null;

      fields.forEach((field) => {
        if (!validateField(field) && !firstInvalid) {
          firstInvalid = field;
        }
      });

      if (firstInvalid) {
        setStatus(
          'error',
          'Formulir belum valid. Periksa isian yang ditandai, lalu coba lagi.'
        );

        firstInvalid.input.focus();
        return;
      }

      form.reset();
      fields.forEach(clearFieldError);

      setStatus(
        'info',
        'Validasi selesai. Ini form demo; pesan tidak dikirim ke server dan tidak disimpan di peramban.'
      );
    });
  }

  // =========================================================
  // 12. DETAIL MEDIA API
  // =========================================================

  function emitWindowEvent(name, detail) {
    if (typeof window.dispatchEvent !== 'function') return;

    try {
      const event = typeof window.CustomEvent === 'function'
        ? new window.CustomEvent(name, { detail })
        : null;

      if (event) {
        window.dispatchEvent(event);
      } else if (document.createEvent) {
        const fallbackEvent = document.createEvent('CustomEvent');
        fallbackEvent.initCustomEvent(name, false, false, detail);
        window.dispatchEvent(fallbackEvent);
      }
    } catch (error) {
      // Event antarmodul bersifat pelengkap alur katalog/detail.
    }
  }

  function isDetailOpen() {
    return Boolean(detailModal) &&
      !detailModal.dialog.classList.contains('hidden');
  }

  function setDetailOpen(open) {
    if (!detailModal) return;

    detailModal.dialog.classList.toggle('hidden', !open);
    detailModal.dialog.classList.toggle('flex', open);
  }

  function renderDetailLoading() {
    if (!detailModal) return;

    detailModal.body.textContent = '';

    const text = document.createElement('p');
    text.className = 'text-sm leading-relaxed text-ink/70';
    text.textContent = 'Memuat detail media…';
    detailModal.body.appendChild(text);
  }

  function renderDetailError(message, mediaId) {
    if (!detailModal) return;

    detailModal.body.textContent = '';

    const panel = document.createElement('div');
    panel.className =
      'rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800';

    const text = document.createElement('p');
    text.textContent = message;
    panel.appendChild(text);

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className =
      'mt-3 rounded-xl bg-red-900 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900';
    retry.textContent = 'Coba lagi';
    retry.addEventListener('click', () => {
      openMediaDetail(mediaId);
    });
    panel.appendChild(retry);

    detailModal.body.appendChild(panel);
  }

  function renderDetailMedia(rawMedia, requestedMediaId) {
    if (!detailModal) return;

    const media = normalizeFlipplayMedia(rawMedia);
    const users = Array.isArray(rawMedia && rawMedia.users)
      ? rawMedia.users
          .map((user) => toTextOrNull(user && user.name))
          .filter((name) => name !== null)
      : [];

    detailModal.body.textContent = '';

    const title = document.createElement('h3');
    title.className = 'font-display text-lg font-bold text-ink';
    title.textContent = media.title;
    detailModal.body.appendChild(title);

    if (media.title_english) {
      const subtitle = document.createElement('p');
      subtitle.className = 'mt-1 text-sm text-ink/70';
      subtitle.textContent = media.title_english;
      detailModal.body.appendChild(subtitle);
    }

    const meta = document.createElement('p');
    meta.className = 'mt-3 text-sm leading-relaxed text-ink/80';

    const scoreText = media.score === null
      ? 'Skor belum tersedia'
      : `Skor: ${media.score.toLocaleString('id-ID')}`;
    const episodeText = media.episodes === null
      ? 'Episode belum tersedia'
      : `Episode: ${media.episodes}`;
    const statusText = media.status || 'Status belum tersedia';

    meta.textContent = `${scoreText} · ${episodeText} · ${statusText}`;
    detailModal.body.appendChild(meta);

    if (media.genres.length > 0) {
      const genres = document.createElement('ul');
      genres.className = 'mt-3 flex flex-wrap gap-1.5';

      media.genres.forEach((genre) => {
        const item = document.createElement('li');
        item.className =
          'rounded-full border border-ink/15 px-2 py-1 text-xs font-medium text-ink/80';
        item.textContent = genre;
        genres.appendChild(item);
      });

      detailModal.body.appendChild(genres);
    }

    const synopsis = document.createElement('p');
    synopsis.className = 'mt-4 text-sm leading-relaxed text-ink/80';
    synopsis.textContent = media.synopsis || 'Sinopsis belum tersedia.';
    detailModal.body.appendChild(synopsis);

    const collection = document.createElement('p');
    collection.className =
      'mt-4 rounded-xl border border-ink/15 bg-white/70 px-4 py-3 text-sm text-ink/80';

    if (users.length > 0) {
      collection.textContent =
        `Koleksi (${users.length}): ${users.join(', ')}`;
    } else {
      collection.textContent =
        'Belum ada pengguna yang menambahkan media ini ke koleksi.';
    }

    detailModal.body.appendChild(collection);

    const resolvedId = media.api_id !== null
      ? media.api_id
      : toNumberOrNull(requestedMediaId);
    emitWindowEvent('flipplay:detail-rendered', {
      mediaId: resolvedId,
      title: media.title
    });
  }

  async function openMediaDetail(mediaId, trigger) {
    if (!detailModal || mediaId === null || mediaId === undefined) return;

    if (trigger) detailTrigger = trigger;

    const requestSeq = ++detailRequestSeq;

    setDetailOpen(true);
    renderDetailLoading();
    emitWindowEvent('flipplay:detail-loading', {
      mediaId: toNumberOrNull(mediaId)
    });

    if (detailModal.close) detailModal.close.focus();

    try {
      const api = getFlipplayApiClient();

      if (!api) {
        throw new ApiError('api-unavailable', null, null);
      }

      let payload;

      try {
        payload = await api.get(
          `${MEDIA_ENDPOINT}/${encodeURIComponent(String(mediaId))}`
        );
      } catch (error) {
        throw convertApiClientError(error);
      }

      if (requestSeq !== detailRequestSeq || !isDetailOpen()) return;

      if (!payload || !payload.data || typeof payload.data !== 'object') {
        throw new ApiError('api-shape', null, null);
      }

      renderDetailMedia(payload.data, mediaId);
    } catch (error) {
      if (requestSeq !== detailRequestSeq) return;

      renderDetailError(describeApiError(error), mediaId);
    }
  }

  function closeMediaDetail() {
    if (!detailModal) return;

    detailRequestSeq += 1;
    setDetailOpen(false);
    emitWindowEvent('flipplay:detail-closed', { mediaId: null });

    if (detailTrigger && typeof detailTrigger.focus === 'function') {
      detailTrigger.focus();
    }
  }

  function initMediaDetail() {
    const dialog = document.getElementById('media-detail-dialog');
    const title = document.getElementById('media-detail-title');
    const body = document.getElementById('media-detail-body');
    const close = document.getElementById('media-detail-close');

    if (!dialog || !body) {
      console.warn('[FlipPlay] Dialog detail media tidak ditemukan.');
      return;
    }

    detailModal = { dialog, title, body, close };

    if (close) {
      close.addEventListener('click', closeMediaDetail);
    }

    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeMediaDetail();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isDetailOpen()) {
        closeMediaDetail();
      }
    });

    window.addEventListener('flipplay:open-media-detail', (event) => {
      const detail = event && event.detail && typeof event.detail === 'object'
        ? event.detail
        : {};
      const mediaId = toNumberOrNull(detail.mediaId);

      if (mediaId === null) return;
      openMediaDetail(mediaId, detail.trigger || null);
    });

    window.addEventListener('flipplay:catalog-refresh-requested', requestCatalogRefresh);
  }

  // =========================================================
  // 13. INISIALISASI
  // =========================================================

  function init() {
    els = collectElements();

    if (!els) return;

    els.loadMoreButton.addEventListener('click', loadNextPage);

    if (els.dataSourceRetry) {
      els.dataSourceRetry.addEventListener('click', () => {
        if (typeof retryAction === 'function') retryAction();
      });
    }

    els.searchInput.addEventListener('input', (event) => {
      state.searchQuery = event.target.value;
      applyFilters();
    });

    const searchForm = els.searchInput.closest('form');

    if (searchForm) {
      searchForm.addEventListener('submit', (event) => {
        event.preventDefault();
        state.searchQuery = els.searchInput.value;
        applyFilters();
      });
    }

    els.searchReset.addEventListener('click', () => {
      state.searchQuery = '';
      els.searchInput.value = '';
      applyFilters();
      els.searchInput.focus();
    });

    AURA_BUTTONS.forEach((button) => {
      const element = els.auraButtons[button.key];
      if (!element) return;

      element.addEventListener('click', () => {
        if (state.activeAura === button.key) return;

        state.activeAura = button.key;
        applyFilters();
      });
    });

    initMobileMenu();
    initContactForm();
    initMediaDetail();

    setBusy(false);
    updateSearchResetState();
    updateAuraButtons();
    updateLoadMoreButton();
    updateLoadMoreNote();
    renderDataSourceNotice();

    // loadInitialPage() mengatur state loading dan jumlah hasil.
    loadInitialPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
