/**
 * FlipPlay — Koleksi pengguna (Modul 6 Tahap 2).
 *
 * Endpoint yang dipakai (tanpa membuat endpoint baru):
 * - GET    /users/{userId}                         (publik, media_collection)
 * - POST   /users/{userId}/collection/{mediaId}    (Bearer, milik sendiri)
 * - DELETE /users/{userId}/collection/{mediaId}    (Bearer, milik sendiri)
 *
 * Modul ini tidak menyimpan token; semua request terproteksi memakai
 * window.FlipPlaySession.
 */

(function (global) {
  'use strict';

  const config = global.FlipPlayConfig || {};
  const endpoints = config.endpoints || {};
  const USERS_ENDPOINT = endpoints.users || '/users';
  const LOCAL_POSTER_FALLBACK = 'image/poster/placeholder.svg';

  const MEDIA_TYPE_LABELS = {
    anime: 'Anime',
    manga: 'Manga',
    drama: 'Drama',
    light_novel: 'Light Novel'
  };

  let session = null;
  let els = null;

  const state = {
    status: 'guest',
    user: null,
    items: [],
    idSet: new Set(),
    pending: new Set(),
    error: null,
    feedback: null,
    loadSeq: 0,
    lastUserId: null,
    detailMediaId: null,
    detailFeedback: null
  };

  let detailActionEl = null;

  function byId(id) {
    return global.document.getElementById(id);
  }

  function showElement(element, show, displayClass) {
    if (!element) return;

    if (show) {
      element.classList.remove('hidden');
      if (displayClass) element.classList.add(displayClass);
    } else {
      element.classList.add('hidden');
      if (displayClass) element.classList.remove(displayClass);
    }
  }

  function emitWindowEvent(name, detail) {
    if (typeof global.dispatchEvent !== 'function') return;

    try {
      const event = typeof global.CustomEvent === 'function'
        ? new global.CustomEvent(name, { detail })
        : null;

      if (event) {
        global.dispatchEvent(event);
      } else if (global.document && global.document.createEvent) {
        const fallbackEvent = global.document.createEvent('CustomEvent');
        fallbackEvent.initCustomEvent(name, false, false, detail);
        global.dispatchEvent(fallbackEvent);
      }
    } catch (error) {
      // Event antarmodul bersifat pelengkap; jangan memutus alur koleksi.
    }
  }

  function errorMessage(error, fallback) {
    if (error && typeof error.message === 'string' && error.message.trim() !== '') {
      return error.message.trim();
    }
    return fallback;
  }

  function isSafeHttpUrl(value) {
    if (typeof value !== 'string' || value.trim() === '') return false;

    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch (error) {
      return false;
    }
  }

  function resolveMediaImage(media) {
    if (media && isSafeHttpUrl(media.file_url)) return media.file_url;
    if (media && isSafeHttpUrl(media.poster_url)) return media.poster_url;
    return LOCAL_POSTER_FALLBACK;
  }

  function normalizeMediaItem(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const id = Number(raw.id);
    if (!Number.isInteger(id) || id <= 0) return null;

    return {
      id,
      title: typeof raw.title === 'string' && raw.title.trim() !== ''
        ? raw.title.trim()
        : 'Judul tidak tersedia',
      type: typeof raw.type === 'string' ? raw.type.trim() : '',
      genres: Array.isArray(raw.genres)
        ? raw.genres.filter((genre) => typeof genre === 'string' && genre.trim() !== '')
        : [],
      status: typeof raw.status === 'string' ? raw.status.trim() : '',
      release_year: Number.isFinite(Number(raw.release_year)) && raw.release_year !== null
        ? Number(raw.release_year)
        : null,
      episodes: Number.isFinite(Number(raw.episodes)) && raw.episodes !== null
        ? Number(raw.episodes)
        : null,
      studio: typeof raw.studio === 'string' ? raw.studio.trim() : '',
      score: Number.isFinite(Number(raw.score)) && raw.score !== null ? Number(raw.score) : null,
      synopsis: typeof raw.synopsis === 'string' ? raw.synopsis : '',
      poster_url: typeof raw.poster_url === 'string' ? raw.poster_url : null,
      file_url: typeof raw.file_url === 'string' ? raw.file_url : null,
      users_count: Number.isFinite(Number(raw.users_count)) ? Number(raw.users_count) : null
    };
  }

  function buildSubtitle(media) {
    const parts = [];
    const typeLabel = MEDIA_TYPE_LABELS[media.type] || media.type;
    if (typeLabel) parts.push(typeLabel);
    if (media.release_year !== null) parts.push(String(media.release_year));
    if (media.studio) parts.push(media.studio);
    return parts.length > 0 ? parts.join(' · ') : 'Media FlipPlay';
  }

  function collectElements() {
    const ids = [
      'collection-guest',
      'collection-panel',
      'collection-summary',
      'collection-retry',
      'collection-feedback',
      'collection-status',
      'collection-grid'
    ];

    const elements = {};
    const missing = [];

    ids.forEach((id) => {
      const element = byId(id);
      if (element) elements[id] = element;
      else missing.push(id);
    });

    if (missing.length > 0) {
      console.warn('[FlipPlay] Elemen koleksi tidak ditemukan:', missing);
      return null;
    }

    return elements;
  }

  function dispatchCollectionChanged() {
    emitWindowEvent('flipplay:collection-changed', {
      mediaIds: Array.from(state.idSet),
      count: state.idSet.size,
      userId: state.user ? state.user.id : null
    });
  }

  function renderCollectionFeedback() {
    if (!els) return;

    const node = els['collection-feedback'];
    const feedback = state.feedback;

    if (!feedback || !feedback.message) {
      showElement(node, false, 'block');
      node.textContent = '';
      return;
    }

    if (feedback.kind === 'success') {
      node.className =
        'mt-3 rounded-xl border border-mint/60 bg-mint/20 px-4 py-3 text-sm font-semibold text-ink';
    } else if (feedback.kind === 'error') {
      node.className =
        'mt-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
    } else {
      node.className =
        'mt-3 rounded-xl border border-ink/15 bg-white/70 px-4 py-3 text-sm font-semibold text-ink/80';
    }

    node.classList.remove('hidden');
    node.textContent = feedback.message;
  }

  function setCollectionFeedback(kind, message) {
    const text = typeof message === 'string' ? message.trim() : '';
    state.feedback = text ? { kind: kind || 'info', message: text } : null;
    renderCollectionFeedback();
  }

  function renderLoadingState() {
    showElement(els['collection-guest'], false, 'block');
    showElement(els['collection-panel'], true, 'block');
    showElement(els['collection-grid'], false, 'grid');
    showElement(els['collection-retry'], false, null);

    els['collection-summary'].textContent = 'Memuat koleksi…';
    els['collection-status'].className = 'mt-4 text-sm leading-relaxed text-ink/75';
    els['collection-status'].textContent = 'Sedang mengambil daftar koleksi dari server…';
    els['collection-panel'].setAttribute('aria-busy', 'true');
    renderCollectionFeedback();
  }

  function renderErrorState(error) {
    showElement(els['collection-guest'], false, 'block');
    showElement(els['collection-panel'], true, 'block');
    showElement(els['collection-grid'], false, 'grid');
    showElement(els['collection-retry'], true, null);

    els['collection-summary'].textContent = 'Koleksi belum dapat dimuat.';
    els['collection-status'].className =
      'mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
    els['collection-status'].textContent = errorMessage(
      error,
      'Gagal memuat koleksi. Periksa koneksi lalu coba lagi.'
    );
    els['collection-grid'].textContent = '';
    els['collection-panel'].setAttribute('aria-busy', 'false');
    renderCollectionFeedback();
  }

  function createCollectionCard(media) {
    const article = global.document.createElement('article');
    article.className =
      'flex h-full flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm';

    const mediaId = media.id;
    const isPending = state.pending.has(mediaId);

    const mediaBox = global.document.createElement('div');
    mediaBox.className = 'relative aspect-[16/9] w-full overflow-hidden bg-ink/10';

    const image = global.document.createElement('img');
    image.className = 'h-full w-full object-cover';
    image.setAttribute('src', resolveMediaImage(media));
    image.setAttribute('alt', `Cover ${media.title}`);
    image.setAttribute('width', '640');
    image.setAttribute('height', '360');
    image.setAttribute('loading', 'lazy');
    image.setAttribute('decoding', 'async');
    image.addEventListener('error', () => {
      if (image.getAttribute('data-image-fallback') === 'true') return;
      image.setAttribute('data-image-fallback', 'true');
      image.setAttribute('src', LOCAL_POSTER_FALLBACK);
      image.setAttribute('alt', `Ilustrasi cadangan untuk ${media.title}, bukan cover resmi`);
    }, { once: true });
    mediaBox.appendChild(image);

    const body = global.document.createElement('div');
    body.className = 'flex flex-1 flex-col gap-2 p-4';

    const title = global.document.createElement('h3');
    title.className = 'font-display text-base leading-tight font-bold text-ink';
    title.textContent = media.title;
    body.appendChild(title);

    const subtitle = global.document.createElement('p');
    subtitle.className = 'text-xs text-ink/70';
    subtitle.textContent = buildSubtitle(media);
    body.appendChild(subtitle);

    const actions = global.document.createElement('div');
    actions.className = 'mt-auto flex flex-wrap gap-2 pt-2';

    const detailButton = global.document.createElement('button');
    detailButton.type = 'button';
    detailButton.className =
      'rounded-xl border border-ink/20 bg-white px-3 py-2 text-xs font-bold text-ink transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
    detailButton.textContent = 'Lihat detail';
    detailButton.addEventListener('click', () => {
      emitWindowEvent('flipplay:open-media-detail', {
        mediaId,
        trigger: detailButton
      });
    });
    actions.appendChild(detailButton);

    const removeButton = global.document.createElement('button');
    removeButton.type = 'button';
    removeButton.disabled = isPending;
    removeButton.className =
      'rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 transition-colors hover:border-red-400 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50';
    removeButton.textContent = isPending ? 'Menghapus…' : 'Hapus dari koleksi';
    removeButton.addEventListener('click', () => {
      removeFromCollection(mediaId);
    });
    actions.appendChild(removeButton);

    body.appendChild(actions);
    article.appendChild(mediaBox);
    article.appendChild(body);
    article.setAttribute('data-collection-media-id', String(mediaId));
    return article;
  }

  function renderGrid() {
    const grid = els['collection-grid'];
    grid.textContent = '';
    const fragment = global.document.createDocumentFragment();

    state.items.forEach((media) => {
      const card = createCollectionCard(media);
      if (card) fragment.appendChild(card);
    });

    grid.appendChild(fragment);
  }

  function renderReadyState() {
    showElement(els['collection-guest'], false, 'block');
    showElement(els['collection-panel'], true, 'block');
    showElement(els['collection-retry'], false, null);

    const userName = state.user && state.user.name ? state.user.name : 'pengguna';
    els['collection-summary'].textContent =
      `${state.items.length} media tersimpan di koleksi ${userName}.`;

    if (state.items.length === 0) {
      showElement(els['collection-grid'], false, 'grid');
      els['collection-grid'].textContent = '';
      els['collection-status'].className = 'mt-4 text-sm leading-relaxed text-ink/75';
      els['collection-status'].textContent =
        'Koleksi masih kosong. Buka detail media di katalog, lalu tekan "Tambah ke koleksi".';
    } else {
      els['collection-status'].className = 'mt-4 text-sm leading-relaxed text-ink/75';
      els['collection-status'].textContent = '';
      showElement(els['collection-grid'], true, 'grid');
      renderGrid();
    }

    els['collection-panel'].setAttribute('aria-busy', 'false');
    renderCollectionFeedback();
  }

  function renderCollectionView() {
    if (!els) return;

    if (state.status === 'loading') {
      renderLoadingState();
    } else if (state.status === 'error') {
      renderErrorState(state.error);
    } else if (state.status === 'ready') {
      renderReadyState();
    }
  }

  function resetGuest(options = {}) {
    const shouldEmit = options.emit !== false;
    state.loadSeq += 1;
    state.status = 'guest';
    state.user = null;
    state.items = [];
    state.idSet = new Set();
    state.pending = new Set();
    state.error = null;
    state.feedback = null;
    state.lastUserId = null;
    state.detailFeedback = null;

    if (els) {
      showElement(els['collection-guest'], true, 'block');
      showElement(els['collection-panel'], false, 'block');
      showElement(els['collection-grid'], false, 'grid');
      showElement(els['collection-retry'], false, null);
      showElement(els['collection-feedback'], false, 'block');
      els['collection-grid'].textContent = '';
      els['collection-summary'].textContent = '';
      els['collection-status'].textContent = '';
      els['collection-feedback'].textContent = '';
      els['collection-panel'].setAttribute('aria-busy', 'false');
    }

    renderDetailAction();

    if (shouldEmit) dispatchCollectionChanged();
  }

  async function loadCollection(options = {}) {
    if (!session || !session.isAuthenticated()) {
      resetGuest();
      return;
    }

    const snapshot = session.getSnapshot();
    const user = snapshot.authenticated ? snapshot.user : null;
    if (!user) {
      resetGuest();
      return;
    }

    const quiet = Boolean(options.quiet) && state.status === 'ready' &&
      state.user && state.user.id === user.id;

    state.loadSeq += 1;
    const requestSeq = state.loadSeq;
    state.user = user;
    state.error = null;

    if (!quiet) {
      state.status = 'loading';
      state.items = [];
      state.idSet = new Set();
      state.pending = new Set();
      state.feedback = null;
      state.detailFeedback = null;
      renderLoadingState();
      renderDetailAction();
    } else {
      els['collection-panel'].setAttribute('aria-busy', 'true');
    }

    try {
      const payload = await session.publicGet(
        `${USERS_ENDPOINT}/${encodeURIComponent(String(user.id))}`
      );

      if (requestSeq !== state.loadSeq) return;

      const current = session.getSnapshot();
      if (!current.authenticated || !current.user || current.user.id !== user.id) return;

      const data = payload && payload.data && typeof payload.data === 'object'
        ? payload.data
        : null;

      if (!data || !Array.isArray(data.media_collection)) {
        const shapeError = new Error(
          'Format data koleksi dari server tidak sesuai yang diharapkan.'
        );
        throw shapeError;
      }

      const items = data.media_collection
        .map(normalizeMediaItem)
        .filter((item) => item !== null);

      state.items = items;
      state.idSet = new Set(items.map((item) => item.id));
      state.status = 'ready';
      state.error = null;
      state.user = current.user;
      state.lastUserId = current.user.id;

      renderReadyState();
      renderDetailAction();
      dispatchCollectionChanged();
    } catch (error) {
      if (requestSeq !== state.loadSeq) return;
      if (!session.isAuthenticated()) return;

      state.status = 'error';
      state.error = error;
      state.items = [];
      state.idSet = new Set();
      renderErrorState(error);
      renderDetailAction();
      dispatchCollectionChanged();
    } finally {
      if (requestSeq === state.loadSeq && els) {
        els['collection-panel'].setAttribute('aria-busy', 'false');
      }
    }
  }

  function renderDetailFeedback(parent) {
    if (!state.detailFeedback || !state.detailFeedback.message) return;

    const node = global.document.createElement('p');
    node.className = state.detailFeedback.kind === 'success'
      ? 'mt-3 rounded-xl border border-mint/60 bg-mint/20 px-3 py-2 text-xs font-semibold text-ink'
      : 'mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800';
    node.setAttribute('role', 'status');
    node.textContent = state.detailFeedback.message;
    parent.appendChild(node);
  }

  function renderDetailAction() {
    if (!els) return;

    const body = byId('media-detail-body');
    if (!body || state.detailMediaId === null) return;

    let container = detailActionEl;
    if (!container || container.parentNode !== body) {
      container = global.document.createElement('div');
      container.id = 'detail-collection-action';
      container.className = 'mt-4 rounded-2xl border border-ink/10 bg-white/80 p-4';
      body.appendChild(container);
      detailActionEl = container;
    } else {
      container.textContent = '';
    }

    const snapshot = session ? session.getSnapshot() : { authenticated: false };
    const mediaId = state.detailMediaId;

    if (!snapshot.authenticated || !snapshot.user) {
      const text = global.document.createElement('p');
      text.className = 'text-sm leading-relaxed text-ink/75';
      text.textContent = 'Masuk untuk menambah media ini ke koleksi.';
      container.appendChild(text);

      const loginButton = global.document.createElement('button');
      loginButton.type = 'button';
      loginButton.className =
        'mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
      loginButton.textContent = 'Masuk untuk menambah koleksi';
      loginButton.addEventListener('click', () => {
        emitWindowEvent('flipplay:open-auth-dialog', {
          mode: 'login',
          trigger: loginButton
        });
      });
      container.appendChild(loginButton);
      return;
    }

    const userId = snapshot.user.id;
    const userMatches = state.user && state.user.id === userId;
    const isPending = state.pending.has(mediaId);

    if (!userMatches || state.status === 'loading' || state.status === 'guest') {
      const loadingText = global.document.createElement('p');
      loadingText.className = 'text-sm leading-relaxed text-ink/75';
      loadingText.textContent = 'Memuat status koleksi…';
      container.appendChild(loadingText);

      const loadingButton = global.document.createElement('button');
      loadingButton.type = 'button';
      loadingButton.disabled = true;
      loadingButton.className =
        'mt-3 rounded-xl border border-ink/20 bg-white px-4 py-2 text-xs font-bold text-ink/70 disabled:opacity-50';
      loadingButton.textContent = 'Memuat…';
      container.appendChild(loadingButton);
      return;
    }

    if (state.status === 'error') {
      const errorText = global.document.createElement('p');
      errorText.className = 'text-sm leading-relaxed text-ink/75';
      errorText.textContent = 'Status koleksi belum dapat dimuat.';
      container.appendChild(errorText);

      const retryButton = global.document.createElement('button');
      retryButton.type = 'button';
      retryButton.className =
        'mt-3 rounded-xl border border-ink/20 bg-white px-4 py-2 text-xs font-bold text-ink transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
      retryButton.textContent = 'Coba lagi';
      retryButton.addEventListener('click', () => {
        loadCollection();
      });
      container.appendChild(retryButton);
      renderDetailFeedback(container);
      return;
    }

    const inCollection = state.idSet.has(mediaId);

    const statusText = global.document.createElement('p');
    statusText.className = 'text-sm font-semibold text-ink';
    statusText.textContent = inCollection
      ? 'Sudah ada di koleksi.'
      : 'Belum ada di koleksi.';
    container.appendChild(statusText);

    const actionButton = global.document.createElement('button');
    actionButton.type = 'button';
    actionButton.disabled = isPending;
    actionButton.className = inCollection
      ? 'mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-800 transition-colors hover:border-red-400 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50'
      : 'mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';

    if (isPending) {
      actionButton.textContent = inCollection ? 'Menghapus…' : 'Menambah…';
    } else {
      actionButton.textContent = inCollection ? 'Hapus dari koleksi' : 'Tambah ke koleksi';
    }

    actionButton.addEventListener('click', () => {
      if (inCollection) removeFromCollection(mediaId);
      else addToCollection(mediaId);
    });
    container.appendChild(actionButton);

    renderDetailFeedback(container);
  }

  async function addToCollection(mediaId) {
    if (!session || !session.isAuthenticated()) return;

    const id = Number(mediaId);
    if (!Number.isInteger(id) || id <= 0) {
      state.detailFeedback = { kind: 'error', message: 'ID media tidak valid.' };
      renderDetailAction();
      return;
    }
    if (state.pending.has(id)) return;

    const snapshot = session.getSnapshot();
    const user = snapshot.authenticated ? snapshot.user : null;
    if (!user) return;

    state.pending.add(id);
    state.detailFeedback = null;
    renderCollectionView();
    renderDetailAction();

    let changed = false;

    try {
      const payload = await session.post(
        `${USERS_ENDPOINT}/${encodeURIComponent(String(user.id))}/collection/${encodeURIComponent(String(id))}`,
        undefined
      );

      const normalized = normalizeMediaItem(payload && payload.data);
      if (!normalized) {
        throw new Error('Respons koleksi dari server tidak sesuai format yang diharapkan.');
      }

      state.items = state.items
        .filter((item) => item.id !== normalized.id)
        .concat([normalized]);
      state.idSet.add(normalized.id);
      state.status = 'ready';
      state.error = null;
      state.feedback = {
        kind: 'success',
        message: 'Media berhasil ditambahkan ke koleksi.'
      };
      state.detailFeedback = {
        kind: 'success',
        message: 'Media berhasil ditambahkan ke koleksi.'
      };
      changed = true;
    } catch (error) {
      const message = errorMessage(error, 'Gagal menambahkan media ke koleksi.');
      state.feedback = { kind: 'error', message };
      state.detailFeedback = { kind: 'error', message };

      if (error && error.status === 409 && session.isAuthenticated()) {
        await loadCollection({ quiet: true });
      }
    } finally {
      state.pending.delete(id);

      if (session.isAuthenticated() && state.status !== 'guest') {
        renderCollectionView();
        renderDetailAction();
      }

      if (changed) dispatchCollectionChanged();
    }
  }

  async function removeFromCollection(mediaId) {
    if (!session || !session.isAuthenticated()) return;

    const id = Number(mediaId);
    if (!Number.isInteger(id) || id <= 0) {
      state.detailFeedback = { kind: 'error', message: 'ID media tidak valid.' };
      renderDetailAction();
      return;
    }
    if (state.pending.has(id)) return;

    const snapshot = session.getSnapshot();
    const user = snapshot.authenticated ? snapshot.user : null;
    if (!user) return;

    state.pending.add(id);
    state.detailFeedback = null;
    renderCollectionView();
    renderDetailAction();

    let changed = false;

    try {
      await session.delete(
        `${USERS_ENDPOINT}/${encodeURIComponent(String(user.id))}/collection/${encodeURIComponent(String(id))}`
      );

      state.items = state.items.filter((item) => item.id !== id);
      state.idSet.delete(id);
      state.status = 'ready';
      state.error = null;
      state.feedback = {
        kind: 'success',
        message: 'Media berhasil dihapus dari koleksi.'
      };
      state.detailFeedback = {
        kind: 'success',
        message: 'Media berhasil dihapus dari koleksi.'
      };
      changed = true;
    } catch (error) {
      const message = errorMessage(error, 'Gagal menghapus media dari koleksi.');
      state.feedback = { kind: 'error', message };
      state.detailFeedback = { kind: 'error', message };

      if (error && error.status === 404 && session.isAuthenticated()) {
        await loadCollection({ quiet: true });
      }
    } finally {
      state.pending.delete(id);

      if (session.isAuthenticated() && state.status !== 'guest') {
        renderCollectionView();
        renderDetailAction();
      }

      if (changed) dispatchCollectionChanged();
    }
  }

  function handleSessionChanged(event) {
    const detail = event && event.detail && typeof event.detail === 'object'
      ? event.detail
      : {};

    if (!detail.authenticated || !detail.user) {
      resetGuest();
      return;
    }

    if (
      detail.reason === 'profile' &&
      state.user &&
      state.user.id === detail.user.id &&
      state.status === 'ready'
    ) {
      state.user = detail.user;
      renderReadyState();
      renderDetailAction();
      return;
    }

    loadCollection();
  }

  function handleDetailRendered(event) {
    const detail = event && event.detail && typeof event.detail === 'object'
      ? event.detail
      : {};
    const mediaId = Number(detail.mediaId);

    if (!Number.isInteger(mediaId) || mediaId <= 0) return;

    state.detailMediaId = mediaId;
    state.detailFeedback = null;
    detailActionEl = null;
    renderDetailAction();
  }

  function clearDetailContext() {
    state.detailMediaId = null;
    state.detailFeedback = null;
    detailActionEl = null;
  }

  function bindEvents() {
    els['collection-retry'].addEventListener('click', () => {
      loadCollection();
    });

    global.addEventListener('flipplay:session-changed', handleSessionChanged);
    global.addEventListener('flipplay:detail-rendered', handleDetailRendered);
    global.addEventListener('flipplay:detail-loading', clearDetailContext);
    global.addEventListener('flipplay:detail-closed', clearDetailContext);
    global.addEventListener('flipplay:catalog-refresh-requested', () => {
      if (session && session.isAuthenticated() && state.status === 'ready') {
        loadCollection({ quiet: true });
      }
    });
  }

  function init() {
    if (!global.FlipPlaySession) {
      console.warn('[FlipPlay] Modul sesi tidak tersedia; koleksi tidak dijalankan.');
      return;
    }

    session = global.FlipPlaySession;
    els = collectElements();
    if (!els) return;

    bindEvents();

    const snapshot = session.getSnapshot();
    if (snapshot.authenticated) {
      loadCollection();
    } else {
      resetGuest({ emit: false });
    }
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  global.FlipPlayCollection = Object.freeze({
    refresh: () => loadCollection(),
    add: (mediaId) => addToCollection(mediaId),
    remove: (mediaId) => removeFromCollection(mediaId),
    getSnapshot: () => Object.freeze({
      status: state.status,
      mediaIds: Array.from(state.idSet),
      userId: state.user ? state.user.id : null
    })
  });
})(typeof window !== 'undefined' ? window : globalThis);
