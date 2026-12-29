/**
 * FlipPlay — Creator Studio (Modul 6 Tahap 2).
 *
 * Hanya aktif untuk pengguna dengan role creator. Semua request memakai
 * window.FlipPlaySession (Bearer token in-memory, tanpa penyimpanan browser).
 *
 * Endpoint:
 * - GET    /creator/media
 * - GET    /creator/media/{id}
 * - POST   /creator/media
 * - PATCH  /creator/media/{id}
 * - DELETE /creator/media/{id}
 *
 * Aturan multipart:
 * - Create dengan cover: POST FormData (tanpa Content-Type manual).
 * - Edit tanpa cover: PATCH JSON.
 * - Edit dengan cover: POST FormData berisi _method=PATCH.
 */

(function (global) {
  'use strict';

  const config = global.FlipPlayConfig || {};
  const endpoints = config.endpoints || {};
  const CREATOR_ENDPOINT = endpoints.creatorMedia || '/creator/media';
  const LOCAL_POSTER_FALLBACK = 'image/poster/placeholder.svg';

  const MEDIA_TYPES = ['anime', 'manga', 'drama', 'light_novel'];
  const MEDIA_TYPE_LABELS = {
    anime: 'Anime',
    manga: 'Manga',
    drama: 'Drama',
    light_novel: 'Light Novel'
  };

  const COVER_MAX_BYTES = 4 * 1024 * 1024;
  const COVER_MIME_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
  ];
  const COVER_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

  const FIELDS = [
    { name: 'title', inputId: 'creator-title', errorId: 'creator-title-error' },
    { name: 'type', inputId: 'creator-type', errorId: 'creator-type-error' },
    { name: 'genres', inputId: 'creator-genres', errorId: 'creator-genres-error' },
    {
      name: 'status',
      inputId: 'creator-field-status',
      errorId: 'creator-field-status-error'
    },
    {
      name: 'release_year',
      inputId: 'creator-release-year',
      errorId: 'creator-release-year-error'
    },
    {
      name: 'episodes',
      inputId: 'creator-episodes',
      errorId: 'creator-episodes-error'
    },
    {
      name: 'studio',
      inputId: 'creator-field-studio',
      errorId: 'creator-field-studio-error'
    },
    { name: 'score', inputId: 'creator-score', errorId: 'creator-score-error' },
    { name: 'synopsis', inputId: 'creator-synopsis', errorId: 'creator-synopsis-error' },
    {
      name: 'poster_url',
      inputId: 'creator-poster-url',
      errorId: 'creator-poster-url-error'
    },
    { name: 'cover', inputId: 'creator-cover', errorId: 'creator-cover-error' }
  ];

  let session = null;
  let els = null;
  let fieldMap = {};
  let previewPlaceholderSrc = '';
  let deleteTrigger = null;

  const state = {
    mode: 'guest',
    user: null,
    items: [],
    error: null,
    feedback: null,
    formError: null,
    editingId: null,
    detailLoadingId: null,
    detailSeq: 0,
    loadSeq: 0,
    coverFile: null,
    coverError: '',
    coverPreviewUrl: null,
    formBusy: false,
    deleteId: null,
    deleteBusy: false
  };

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
      // Event antarmodul bersifat pelengkap.
    }
  }

  function errorMessage(error, fallback) {
    if (error && typeof error.message === 'string' && error.message.trim() !== '') {
      return error.message.trim();
    }
    return fallback;
  }

  function firstMessage(value) {
    if (Array.isArray(value)) {
      const found = value.find((item) => typeof item === 'string' && item.trim() !== '');
      return found ? found.trim() : '';
    }
    return typeof value === 'string' ? value.trim() : '';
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

  function normalizeMedia(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const id = Number(raw.id);
    if (!Number.isInteger(id) || id <= 0) return null;

    const toNullableNumber = (value) => {
      if (value === null || value === undefined || value === '') return null;
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    };

    return {
      id,
      title: typeof raw.title === 'string' && raw.title.trim() !== ''
        ? raw.title.trim()
        : 'Judul tidak tersedia',
      type: typeof raw.type === 'string' ? raw.type.trim() : '',
      genres: Array.isArray(raw.genres)
        ? raw.genres
            .filter((genre) => typeof genre === 'string' && genre.trim() !== '')
            .map((genre) => genre.trim())
        : [],
      status: typeof raw.status === 'string' ? raw.status.trim() : '',
      release_year: toNullableNumber(raw.release_year),
      episodes: toNullableNumber(raw.episodes),
      studio: typeof raw.studio === 'string' ? raw.studio.trim() : '',
      score: toNullableNumber(raw.score),
      synopsis: typeof raw.synopsis === 'string' ? raw.synopsis : '',
      poster_url: typeof raw.poster_url === 'string' ? raw.poster_url : '',
      file_url: typeof raw.file_url === 'string' ? raw.file_url : '',
      users_count: toNullableNumber(raw.users_count)
    };
  }

  function collectElements() {
    const ids = [
      'creator-guest',
      'creator-locked',
      'creator-locked-message',
      'creator-panel',
      'creator-summary',
      'creator-add-button',
      'creator-feedback',
      'creator-list-status',
      'creator-retry',
      'creator-media-list',
      'creator-form-panel',
      'creator-form-heading',
      'creator-form-error',
      'creator-media-form',
      'creator-cover-preview-wrap',
      'creator-cover-preview',
      'creator-cover-info',
      'creator-cover-clear',
      'creator-submit',
      'creator-cancel',
      'creator-delete-dialog',
      'creator-delete-message',
      'creator-delete-error',
      'creator-delete-cancel',
      'creator-delete-confirm'
    ];

    const elements = {};
    const missing = [];

    ids.forEach((id) => {
      const element = byId(id);
      if (element) elements[id] = element;
      else missing.push(id);
    });

    FIELDS.forEach((field) => {
      const input = typeof field.inputId === 'string' ? byId(field.inputId) : field.input;
      const errorElement = typeof field.errorId === 'string'
        ? byId(field.errorId)
        : field.error;

      if (!input) missing.push(field.inputId || field.name);
      else fieldMap[field.name] = { input, errorElement };

      if (!errorElement) missing.push(field.errorId || `${field.name}-error`);
    });

    if (missing.length > 0) {
      console.warn('[FlipPlay] Elemen Creator Studio tidak ditemukan:', missing);
      return null;
    }

    return elements;
  }

  function setFieldError(name, message) {
    const field = fieldMap[name];
    if (!field || !field.input || !field.errorElement) return;

    field.errorElement.textContent = message;
    field.input.setAttribute('aria-invalid', 'true');
  }

  function clearFieldError(name) {
    const field = fieldMap[name];
    if (!field || !field.input || !field.errorElement) return;

    field.errorElement.textContent = '';
    field.input.removeAttribute('aria-invalid');
  }

  function clearAllFieldErrors() {
    FIELDS.forEach((field) => clearFieldError(field.name));
  }

  function focusField(name) {
    const field = fieldMap[name];
    if (field && field.input && typeof field.input.focus === 'function') {
      field.input.focus();
    }
  }

  function setListFeedback(kind, message) {
    const text = typeof message === 'string' ? message.trim() : '';
    state.feedback = text ? { kind: kind || 'info', message: text } : null;
    renderListFeedback();
  }

  function renderListFeedback() {
    if (!els) return;

    const node = els['creator-feedback'];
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

  function showFormError(message) {
    state.formError = message || '';
    if (!els) return;

    const node = els['creator-form-error'];

    if (!state.formError) {
      showElement(node, false, 'block');
      node.textContent = '';
      return;
    }

    node.className =
      'mt-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
    node.classList.remove('hidden');
    node.textContent = state.formError;
  }

  function showDeleteError(message) {
    if (!els) return;

    const node = els['creator-delete-error'];
    const text = typeof message === 'string' ? message.trim() : '';

    if (!text) {
      showElement(node, false, 'block');
      node.textContent = '';
      return;
    }

    node.classList.remove('hidden');
    node.textContent = text;
  }

  function renderSection() {
    if (!els) return;

    const isGuest = state.mode === 'guest';
    const isLocked = state.mode === 'locked';
    const showPanel = !isGuest && !isLocked;

    showElement(els['creator-guest'], isGuest, 'block');
    showElement(els['creator-locked'], isLocked, 'block');
    showElement(els['creator-panel'], showPanel, 'block');

    if (isLocked) {
      const role = state.user && state.user.role ? state.user.role : 'user';
      els['creator-locked-message'].textContent =
        `Creator Studio hanya tersedia untuk akun dengan role creator. Akun Anda saat ini terdaftar sebagai ${role}.`;
    }
  }

  function buildMediaMeta(media) {
    const parts = [];
    const typeLabel = MEDIA_TYPE_LABELS[media.type] || media.type;
    if (typeLabel) parts.push(typeLabel);
    if (media.release_year !== null) parts.push(String(media.release_year));
    if (media.status) parts.push(media.status);
    return parts.join(' · ') || 'Media FlipPlay';
  }

  function createMediaCard(media) {
    const article = global.document.createElement('article');
    article.className =
      'flex h-full flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm';

    const editing = state.editingId === media.id;
    if (editing) {
      article.className =
        'flex h-full flex-col overflow-hidden rounded-2xl border-2 border-primary bg-white shadow-sm';
    }

    const mediaBox = global.document.createElement('div');
    mediaBox.className = 'relative aspect-video w-full overflow-hidden bg-ink/10';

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

    const meta = global.document.createElement('p');
    meta.className = 'text-xs text-ink/70';
    meta.textContent = buildMediaMeta(media);
    body.appendChild(meta);

    if (media.users_count !== null) {
      const users = global.document.createElement('p');
      users.className = 'text-xs font-semibold text-primary';
      users.textContent = `${media.users_count} pengguna menyimpan media ini.`;
      body.appendChild(users);
    }

    const actions = global.document.createElement('div');
    actions.className = 'mt-auto flex flex-wrap gap-2 pt-2';

    const editButton = global.document.createElement('button');
    editButton.type = 'button';
    const loadingDetail = state.detailLoadingId === media.id;
    editButton.disabled = state.formBusy || state.deleteBusy || loadingDetail;
    editButton.className =
      'rounded-xl border border-ink/20 bg-white px-3 py-2 text-xs font-bold text-ink transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
    editButton.textContent = loadingDetail ? 'Memuat…' : 'Edit';
    editButton.addEventListener('click', () => {
      startEdit(media.id);
    });
    actions.appendChild(editButton);

    const deleteButton = global.document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.disabled = state.formBusy || state.deleteBusy || loadingDetail;
    deleteButton.className =
      'rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 transition-colors hover:border-red-400 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50';
    deleteButton.textContent = 'Hapus';
    deleteButton.addEventListener('click', () => {
      openDeleteDialog(media, deleteButton);
    });
    actions.appendChild(deleteButton);

    body.appendChild(actions);
    article.appendChild(mediaBox);
    article.appendChild(body);
    article.setAttribute('data-creator-media-id', String(media.id));
    return article;
  }

  function renderMediaList() {
    if (!els) return;

    const list = els['creator-media-list'];
    const fragment = global.document.createDocumentFragment();

    state.items.forEach((media) => {
      fragment.appendChild(createMediaCard(media));
    });

    list.textContent = '';
    list.appendChild(fragment);
  }

  function renderListState() {
    if (!els) return;

    const status = els['creator-list-status'];
    const list = els['creator-media-list'];
    const retry = els['creator-retry'];
    const panel = els['creator-panel'];

    if (state.mode === 'loading') {
      els['creator-summary'].textContent = 'Memuat media milik saya…';
      status.className = 'mt-3 text-sm leading-relaxed text-ink/75';
      status.textContent = 'Sedang mengambil daftar media creator dari server…';
      showElement(retry, false, null);
      showElement(list, false, 'grid');
      list.textContent = '';
      panel.setAttribute('aria-busy', 'true');
      return;
    }

    if (state.mode === 'error') {
      els['creator-summary'].textContent = 'Media belum dapat dimuat.';
      status.className =
        'mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800';
      status.textContent = errorMessage(
        state.error,
        'Gagal memuat media creator. Periksa koneksi lalu coba lagi.'
      );
      showElement(retry, true, null);
      showElement(list, false, 'grid');
      list.textContent = '';
      panel.setAttribute('aria-busy', 'false');
      return;
    }

    els['creator-summary'].textContent =
      `${state.items.length} media dikelola di Creator Studio.`;
    showElement(retry, false, null);
    panel.setAttribute('aria-busy', 'false');

    if (state.items.length === 0) {
      status.className = 'mt-3 text-sm leading-relaxed text-ink/75';
      status.textContent =
        'Belum ada media milik akun ini. Gunakan formulir di samping untuk menambahkan media pertama.';
      showElement(list, false, 'grid');
      list.textContent = '';
      return;
    }

    status.className = 'mt-3 text-sm leading-relaxed text-ink/75';
    status.textContent = '';
    showElement(list, true, 'grid');
    renderMediaList();
  }

  function renderFormMode() {
    if (!els) return;

    const editing = state.editingId !== null;
    els['creator-form-heading'].textContent = editing
      ? 'Edit media'
      : 'Tambah media baru';

    if (!state.formBusy) {
      els['creator-submit'].textContent = editing ? 'Simpan perubahan' : 'Simpan media';
      els['creator-cancel'].textContent = editing ? 'Batal edit / Reset' : 'Batal / Reset';
    }

    els['creator-add-button'].disabled = state.formBusy || state.deleteBusy;
    if (!state.formBusy) {
      els['creator-add-button'].textContent = editing ? 'Tambah media baru' : 'Tambah media';
    }
  }

  function renderAll() {
    renderSection();
    renderListState();
    renderListFeedback();
    renderFormMode();
  }

  function readFormValues() {
    const valueOf = (name) => {
      const field = fieldMap[name];
      return field && field.input ? field.input.value : '';
    };

    return {
      title: valueOf('title').trim(),
      type: valueOf('type').trim(),
      genres: valueOf('genres').trim(),
      status: valueOf('status').trim(),
      release_year: valueOf('release_year').trim(),
      episodes: valueOf('episodes').trim(),
      studio: valueOf('studio').trim(),
      score: valueOf('score').trim(),
      synopsis: valueOf('synopsis').trim(),
      poster_url: valueOf('poster_url').trim()
    };
  }

  function parseGenres(raw) {
    const unique = [];
    String(raw || '')
      .split(',')
      .map((genre) => genre.trim())
      .filter((genre) => genre !== '')
      .forEach((genre) => {
        if (!unique.includes(genre)) unique.push(genre);
      });
    return unique;
  }

  function validateCoverFile(file) {
    if (!file) return '';

    const name = typeof file.name === 'string' ? file.name.trim() : '';
    const lower = name.toLowerCase();
    const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
    const hasExtension = /\.[a-z0-9]+$/.test(lower);
    const extensionAllowed = COVER_EXTENSIONS.some((extension) => lower.endsWith(extension));
    const mimeAllowed = COVER_MIME_TYPES.includes(mime);

    if ((mime !== '' && !mimeAllowed) || (hasExtension && !extensionAllowed)) {
      return 'Cover harus berupa gambar JPG, JPEG, PNG, atau WEBP.';
    }

    if (mime === '' && !extensionAllowed) {
      return 'Cover harus berupa gambar JPG, JPEG, PNG, atau WEBP.';
    }

    const size = Number(file.size);
    if (!Number.isFinite(size) || size <= 0) {
      return 'File cover kosong atau tidak valid.';
    }

    if (size > COVER_MAX_BYTES) {
      return 'Ukuran cover maksimal 4 MB.';
    }

    return '';
  }

  function validateForm(values) {
    const errors = {};
    const maxYear = new Date().getFullYear() + 1;

    if (!values.title) {
      errors.title = 'Judul wajib diisi.';
    } else if (values.title.length > 255) {
      errors.title = 'Judul maksimal 255 karakter.';
    }

    if (!MEDIA_TYPES.includes(values.type)) {
      errors.type = 'Tipe media tidak valid.';
    }

    const genres = parseGenres(values.genres);
    if (genres.length === 0) {
      errors.genres = 'Minimal satu genre wajib diisi.';
    } else if (genres.some((genre) => genre.length > 50)) {
      errors.genres = 'Setiap genre maksimal 50 karakter.';
    }

    if (!values.status) {
      errors.status = 'Status wajib diisi.';
    } else if (values.status.length > 50) {
      errors.status = 'Status maksimal 50 karakter.';
    }

    if (!values.release_year) {
      errors.release_year = 'Tahun rilis wajib diisi.';
    } else if (!/^\d+$/.test(values.release_year)) {
      errors.release_year = 'Tahun rilis harus berupa angka bulat.';
    } else {
      const year = Number(values.release_year);
      if (year < 1900 || year > maxYear) {
        errors.release_year = `Tahun rilis harus di antara 1900 dan ${maxYear}.`;
      }
    }

    if (values.episodes !== '') {
      if (!/^\d+$/.test(values.episodes)) {
        errors.episodes = 'Episode harus berupa angka bulat.';
      } else {
        const episodes = Number(values.episodes);
        if (episodes < 1 || episodes > 10000) {
          errors.episodes = 'Episode harus di antara 1 dan 10000.';
        }
      }
    }

    if (values.studio.length > 255) {
      errors.studio = 'Studio maksimal 255 karakter.';
    }

    if (values.score !== '') {
      const score = Number(values.score);
      if (!/^-?\d+(\.\d+)?$/.test(values.score) || !Number.isFinite(score)) {
        errors.score = 'Skor harus berupa angka.';
      } else if (score < 0 || score > 10) {
        errors.score = 'Skor harus di antara 0 dan 10.';
      }
    }

    if (values.poster_url.length > 2048) {
      errors.poster_url = 'URL poster maksimal 2048 karakter.';
    }

    if (state.coverError) {
      errors.cover = state.coverError;
    } else if (state.coverFile) {
      const coverError = validateCoverFile(state.coverFile);
      if (coverError) errors.cover = coverError;
    }

    return errors;
  }

  function applyValidationErrors(errors) {
    clearAllFieldErrors();
    let firstInvalid = null;

    FIELDS.forEach((field) => {
      if (errors[field.name]) {
        setFieldError(field.name, errors[field.name]);
        if (!firstInvalid) firstInvalid = field.name;
      }
    });

    return firstInvalid;
  }

  function applyServerErrors(error) {
    clearAllFieldErrors();
    let firstInvalid = null;
    const unmapped = [];

    if (!error || !error.errors || typeof error.errors !== 'object') {
      return firstInvalid;
    }

    Object.keys(error.errors).forEach((key) => {
      const rootName = key.split('.')[0];
      const message = firstMessage(error.errors[key]);
      if (!message) return;

      const field = fieldMap[rootName];
      if (field) {
        if (!firstInvalid) firstInvalid = rootName;
        const current = field.errorElement.textContent;
        if (!current) setFieldError(rootName, message);
      } else {
        unmapped.push(message);
      }
    });

    if (unmapped.length > 0) {
      showFormError(unmapped.join(' '));
    }

    return firstInvalid;
  }

  function buildJsonPayload(values) {
    const genres = parseGenres(values.genres);

    return {
      title: values.title,
      type: values.type,
      genres,
      status: values.status,
      release_year: Number(values.release_year),
      episodes: values.episodes === '' ? null : Number(values.episodes),
      studio: values.studio === '' ? null : values.studio,
      score: values.score === '' ? null : Number(values.score),
      synopsis: values.synopsis === '' ? null : values.synopsis,
      poster_url: values.poster_url === '' ? null : values.poster_url
    };
  }

  function buildFormData(values, coverFile, isEdit) {
    const formData = new global.FormData();
    const genres = parseGenres(values.genres);

    if (isEdit) formData.append('_method', 'PATCH');

    formData.append('title', values.title);
    formData.append('type', values.type);
    genres.forEach((genre) => formData.append('genres[]', genre));
    formData.append('status', values.status);
    formData.append('release_year', String(Number(values.release_year)));

    const optionalFields = {
      episodes: values.episodes,
      studio: values.studio,
      score: values.score,
      synopsis: values.synopsis,
      poster_url: values.poster_url
    };

    Object.keys(optionalFields).forEach((name) => {
      const value = optionalFields[name];
      // Saat edit, field opsional kosong tetap dikirim agar dapat dikosongkan.
      if (isEdit || value !== '') {
        formData.append(name, value);
      }
    });

    if (coverFile) {
      formData.append('cover', coverFile, coverFile.name || 'cover');
    }

    return formData;
  }

  function revokeCoverPreview() {
    if (!state.coverPreviewUrl) return;

    const urlApi = global.URL;
    if (urlApi && typeof urlApi.revokeObjectURL === 'function') {
      try {
        urlApi.revokeObjectURL(state.coverPreviewUrl);
      } catch (error) {
        // Abaikan kegagalan revoke; URL hanya referensi memori sementara.
      }
    }
    state.coverPreviewUrl = null;
  }

  function clearCoverSelection(clearError) {
    revokeCoverPreview();
    state.coverFile = null;
    state.coverError = '';

    const field = fieldMap.cover;
    if (field && field.input) {
      try {
        field.input.value = '';
      } catch (error) {
        // Beberapa lingkungan uji membatasi pengosongan value file input.
      }
    }

    if (els) {
      els['creator-cover-preview'].setAttribute('src', previewPlaceholderSrc);
      els['creator-cover-preview'].setAttribute('alt', 'Pratinjau cover media');
      els['creator-cover-info'].textContent = '';
      showElement(els['creator-cover-preview-wrap'], false, null);
    }

    if (clearError) clearFieldError('cover');
  }

  function updateCoverPreview(file) {
    if (!els) return;

    revokeCoverPreview();

    const urlApi = global.URL;
    if (urlApi && typeof urlApi.createObjectURL === 'function') {
      try {
        state.coverPreviewUrl = urlApi.createObjectURL(file);
        els['creator-cover-preview'].setAttribute('src', state.coverPreviewUrl);
      } catch (error) {
        state.coverPreviewUrl = null;
        els['creator-cover-preview'].setAttribute('src', previewPlaceholderSrc);
      }
    } else {
      els['creator-cover-preview'].setAttribute('src', previewPlaceholderSrc);
    }

    const name = typeof file.name === 'string' && file.name.trim() !== ''
      ? file.name.trim()
      : 'cover';
    const sizeKb = Number(file.size) / 1024;

    els['creator-cover-preview'].setAttribute('alt', `Pratinjau cover ${name}`);
    els['creator-cover-info'].textContent =
      `${name} · ${sizeKb.toLocaleString('id-ID', { maximumFractionDigits: 1 })} KB`;
    showElement(els['creator-cover-preview-wrap'], true, null);
  }

  function handleCoverChange() {
    const field = fieldMap.cover;
    const file = field && field.input && field.input.files && field.input.files[0]
      ? field.input.files[0]
      : null;

    clearFieldError('cover');
    state.coverError = '';

    if (!file) {
      clearCoverSelection(false);
      return;
    }

    const validationError = validateCoverFile(file);
    if (validationError) {
      clearCoverSelection(false);
      state.coverError = validationError;
      setFieldError('cover', validationError);
      return;
    }

    state.coverFile = file;
    state.coverError = '';
    updateCoverPreview(file);
  }

  function resetForm(options = {}) {
    if (!els) return;

    state.editingId = null;
    state.formError = null;
    const form = els['creator-media-form'];
    form.reset();

    if (options.blur === true) {
      const activeElement = global.document.activeElement;
      if (
        activeElement &&
        form.contains(activeElement) &&
        typeof activeElement.blur === 'function'
      ) {
        activeElement.blur();
      }
    }

    clearAllFieldErrors();
    showFormError('');
    clearCoverSelection(true);

    if (options.keepFeedback !== true) {
      // Feedback aksi terakhir tetap ditampilkan terpisah dari form.
    }

    renderFormMode();
    renderListState();
  }

  function fillForm(media) {
    if (!els) return;

    resetForm();
    state.editingId = media.id;

    const valueOf = (name) => fieldMap[name].input;
    valueOf('title').value = media.title || '';
    valueOf('type').value = MEDIA_TYPES.includes(media.type) ? media.type : 'anime';
    valueOf('genres').value = media.genres.join(', ');
    valueOf('status').value = media.status || '';
    valueOf('release_year').value = media.release_year !== null
      ? String(media.release_year)
      : '';
    valueOf('episodes').value = media.episodes !== null ? String(media.episodes) : '';
    valueOf('studio').value = media.studio || '';
    valueOf('score').value = media.score !== null ? String(media.score) : '';
    valueOf('synopsis').value = media.synopsis || '';
    valueOf('poster_url').value = media.poster_url || '';

    renderFormMode();
    renderListState();
    focusField('title');
  }

  function setFormBusy(busy) {
    state.formBusy = busy;
    if (!els) return;

    const form = els['creator-media-form'];
    Array.from(form.elements).forEach((control) => {
      control.disabled = busy;
    });

    els['creator-submit'].textContent = busy
      ? 'Menyimpan…'
      : (state.editingId !== null ? 'Simpan perubahan' : 'Simpan media');

    els['creator-cancel'].disabled = busy;
    els['creator-add-button'].disabled = busy || state.deleteBusy;
    els['creator-cover-clear'].disabled = busy;

    if (busy) {
      els['creator-add-button'].textContent = 'Menyimpan…';
    } else {
      els['creator-add-button'].textContent = state.editingId !== null
        ? 'Tambah media baru'
        : 'Tambah media';
    }

    renderListState();
  }

  function setDeleteBusy(busy) {
    state.deleteBusy = busy;
    if (!els) return;

    const dialog = els['creator-delete-dialog'];
    dialog.setAttribute('aria-busy', busy ? 'true' : 'false');
    els['creator-delete-cancel'].disabled = busy;
    els['creator-delete-confirm'].disabled = busy;
    els['creator-delete-confirm'].textContent = busy ? 'Menghapus…' : 'Ya, hapus';
    els['creator-add-button'].disabled = busy || state.formBusy;
  }

  function emitCatalogRefresh(reason, mediaId) {
    emitWindowEvent('flipplay:catalog-refresh-requested', {
      reason,
      mediaId: mediaId === undefined ? null : mediaId
    });
  }

  async function loadList(options = {}) {
    if (!session || !session.isCreator()) {
      renderAll();
      return;
    }

    const snapshot = session.getSnapshot();
    const user = snapshot.authenticated ? snapshot.user : null;
    if (!user || user.role !== 'creator') {
      renderAll();
      return;
    }

    const quiet = Boolean(options.quiet) && state.mode === 'ready' &&
      state.user && state.user.id === user.id;

    state.loadSeq += 1;
    const requestSeq = state.loadSeq;
    state.user = user;
    state.error = null;

    if (!quiet) {
      state.mode = 'loading';
      state.items = [];
      state.feedback = null;
      renderAll();
    } else {
      els['creator-panel'].setAttribute('aria-busy', 'true');
    }

    try {
      const payload = await session.get(CREATOR_ENDPOINT);

      if (requestSeq !== state.loadSeq) return;

      const current = session.getSnapshot();
      if (!current.authenticated || !current.user || current.user.role !== 'creator') return;
      if (current.user.id !== user.id) return;

      if (!payload || !Array.isArray(payload.data)) {
        throw new Error('Format data media creator dari server tidak sesuai yang diharapkan.');
      }

      const items = payload.data
        .map(normalizeMedia)
        .filter((item) => item !== null);

      state.items = items;
      state.mode = 'ready';
      state.error = null;
      state.user = current.user;
      renderAll();
    } catch (error) {
      if (requestSeq !== state.loadSeq) return;
      if (error && error.status === 401) return;
      if (!session.isAuthenticated() || !session.isCreator()) return;

      state.mode = 'error';
      state.error = error;
      state.items = [];
      renderAll();
    } finally {
      if (requestSeq === state.loadSeq && els) {
        els['creator-panel'].setAttribute('aria-busy', 'false');
      }
    }
  }

  async function startEdit(mediaId) {
    if (!session || !session.isCreator()) return;
    if (state.formBusy || state.deleteBusy || state.detailLoadingId !== null) return;

    const id = Number(mediaId);
    if (!Number.isInteger(id) || id <= 0) return;

    state.detailSeq += 1;
    const requestSeq = state.detailSeq;
    state.detailLoadingId = id;
    renderListState();

    try {
      const payload = await session.get(
        `${CREATOR_ENDPOINT}/${encodeURIComponent(String(id))}`
      );

      if (requestSeq !== state.detailSeq) return;
      if (!session.isAuthenticated() || !session.isCreator()) return;

      const media = normalizeMedia(payload && payload.data);
      if (!media) {
        throw new Error('Format detail media creator dari server tidak sesuai yang diharapkan.');
      }

      fillForm(media);
      setListFeedback('info', `Detail "${media.title}" dimuat ke formulir edit.`);
    } catch (error) {
      if (requestSeq !== state.detailSeq) return;
      if (error && error.status === 401) return;
      if (!session.isAuthenticated() || !session.isCreator()) return;

      const message = errorMessage(error, 'Gagal memuat detail media creator.');
      setListFeedback('error', message);

      if (error && (error.status === 404 || error.status === 403)) {
        await loadList({ quiet: true });
      }
    } finally {
      if (requestSeq === state.detailSeq) {
        state.detailLoadingId = null;
        renderListState();
        renderListFeedback();
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!session || !session.isCreator() || state.formBusy) return;

    const values = readFormValues();
    const errors = validateForm(values);
    const firstClientInvalid = applyValidationErrors(errors);

    showFormError('');

    if (firstClientInvalid) {
      focusField(firstClientInvalid);
      return;
    }

    const isEdit = state.editingId !== null;
    const editingId = state.editingId;
    const hasCover = Boolean(state.coverFile);
    const coverFile = state.coverFile;

    setFormBusy(true);
    setListFeedback('', '');

    let reason = 'created';
    let changedMediaId = null;
    let pendingFocusField = null;

    try {
      let payload;

      if (isEdit) {
        if (hasCover) {
          const formData = buildFormData(values, coverFile, true);
          payload = await session.post(
            `${CREATOR_ENDPOINT}/${encodeURIComponent(String(editingId))}`,
            formData
          );
        } else {
          payload = await session.patch(
            `${CREATOR_ENDPOINT}/${encodeURIComponent(String(editingId))}`,
            buildJsonPayload(values)
          );
        }

        const updated = normalizeMedia(payload && payload.data);
        if (!updated) {
          throw new Error('Format respons pembaruan media tidak sesuai yang diharapkan.');
        }

        state.items = state.items.map((item) => (
          item.id === updated.id ? updated : item
        ));
        reason = 'updated';
        changedMediaId = updated.id;
        resetForm({ blur: true });
        setListFeedback('success', `Media "${updated.title}" berhasil diperbarui.`);
      } else {
        if (hasCover) {
          const formData = buildFormData(values, coverFile, false);
          payload = await session.post(CREATOR_ENDPOINT, formData);
        } else {
          payload = await session.post(CREATOR_ENDPOINT, buildJsonPayload(values));
        }

        const created = normalizeMedia(payload && payload.data);
        if (!created) {
          throw new Error('Format respons media baru tidak sesuai yang diharapkan.');
        }

        state.items = [created, ...state.items.filter((item) => item.id !== created.id)];
        reason = 'created';
        changedMediaId = created.id;
        resetForm({ blur: true });
        setListFeedback('success', `Media "${created.title}" berhasil ditambahkan.`);
      }

      state.mode = 'ready';
      state.error = null;
      renderListState();
      renderListFeedback();
    } catch (error) {
      if (error && error.status === 401) return;
      if (!session.isAuthenticated()) return;

      if (error && error.status === 422) {
        const firstServerInvalid = applyServerErrors(error);
        const message = errorMessage(
          error,
          'Data yang dikirim tidak valid. Periksa kembali isian Anda.'
        );
        showFormError(state.formError || message);
        if (firstServerInvalid) pendingFocusField = firstServerInvalid;
      } else {
        showFormError(errorMessage(error, 'Gagal menyimpan media. Silakan coba lagi.'));
        if (error && error.status === 404 && isEdit) {
          await loadList({ quiet: true });
        }
      }
    } finally {
      if (state.formBusy) setFormBusy(false);

      if (pendingFocusField) {
        focusField(pendingFocusField);
      } else if (changedMediaId !== null) {
        const activeElement = global.document.activeElement;
        if (activeElement && typeof activeElement.blur === 'function') {
          activeElement.blur();
        }
      }
    }

    if (changedMediaId !== null) {
      emitCatalogRefresh(reason, changedMediaId);
    }
  }

  function openDeleteDialog(media, trigger) {
    if (!els || !media || state.formBusy || state.deleteBusy) return;

    state.deleteId = media.id;
    deleteTrigger = trigger || global.document.activeElement;
    showDeleteError('');
    els['creator-delete-message'].textContent =
      `Media "${media.title}" akan dihapus permanen dari katalog. Tindakan ini tidak dapat dibatalkan.`;
    showElement(els['creator-delete-dialog'], true, 'flex');
    els['creator-delete-dialog'].setAttribute('aria-busy', 'false');

    if (typeof els['creator-delete-cancel'].focus === 'function') {
      els['creator-delete-cancel'].focus();
    }
  }

  function closeDeleteDialog(restoreFocus) {
    if (!els) return;
    if (els['creator-delete-dialog'].classList.contains('hidden')) return;

    showElement(els['creator-delete-dialog'], false, 'flex');
    showDeleteError('');
    state.deleteId = null;

    const trigger = deleteTrigger;
    deleteTrigger = null;

    if (
      restoreFocus &&
      trigger &&
      global.document.contains(trigger) &&
      !(trigger.closest && trigger.closest('.hidden'))
    ) {
      if (typeof trigger.focus === 'function') trigger.focus();
    }
  }

  async function handleDeleteConfirm() {
    if (!session || !session.isCreator() || state.deleteId === null || state.deleteBusy) return;

    const id = state.deleteId;

    setDeleteBusy(true);
    showDeleteError('');

    try {
      await session.delete(
        `${CREATOR_ENDPOINT}/${encodeURIComponent(String(id))}`
      );

      if (!session.isAuthenticated() || !session.isCreator()) return;

      state.items = state.items.filter((item) => item.id !== id);
      if (state.editingId === id) resetForm();
      state.mode = 'ready';
      state.error = null;
      closeDeleteDialog(false);
      setListFeedback('success', 'Media berhasil dihapus.');
      renderListState();
      renderListFeedback();
      emitCatalogRefresh('deleted', id);
    } catch (error) {
      if (error && error.status === 401) return;
      if (!session.isAuthenticated()) return;

      showDeleteError(errorMessage(error, 'Gagal menghapus media. Silakan coba lagi.'));

      if (error && (error.status === 404 || error.status === 403)) {
        await loadList({ quiet: true });
      }
    } finally {
      if (state.deleteBusy) setDeleteBusy(false);
    }
  }

  function handleSessionChanged(event) {
    const detail = event && event.detail && typeof event.detail === 'object'
      ? event.detail
      : {};
    const authenticated = Boolean(detail.authenticated && detail.user);

    state.loadSeq += 1;
    state.detailSeq += 1;
    state.detailLoadingId = null;

    if (!authenticated) {
      state.user = null;
      state.mode = 'guest';
      state.items = [];
      state.error = null;
      state.feedback = null;
      closeDeleteDialog(false);
      resetForm();
      renderAll();
      return;
    }

    const user = detail.user;

    if (user.role !== 'creator') {
      state.user = user;
      state.mode = 'locked';
      state.items = [];
      state.error = null;
      state.feedback = null;
      closeDeleteDialog(false);
      resetForm();
      renderAll();
      return;
    }

    if (
      detail.reason === 'profile' &&
      state.user &&
      state.user.id === user.id &&
      state.mode === 'ready'
    ) {
      state.user = user;
      renderAll();
      return;
    }

    state.user = user;
    state.items = [];
    state.error = null;
    state.feedback = null;
    closeDeleteDialog(false);
    resetForm();
    loadList();
  }

  function trapDeleteDialogFocus(event) {
    if (!els || els['creator-delete-dialog'].classList.contains('hidden')) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!state.deleteBusy) closeDeleteDialog(true);
      return;
    }

    if (event.key !== 'Tab') return;

    const focusable = [els['creator-delete-cancel'], els['creator-delete-confirm']]
      .filter((element) => element && !element.disabled);

    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = global.document.activeElement;

    if (event.shiftKey && (active === first || !els['creator-delete-dialog'].contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !els['creator-delete-dialog'].contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleFormFieldInput(name) {
    clearFieldError(name);
    if (state.formError) showFormError('');
  }

  function bindEvents() {
    els['creator-retry'].addEventListener('click', () => {
      loadList();
    });

    els['creator-add-button'].addEventListener('click', () => {
      if (state.formBusy || state.deleteBusy) return;
      resetForm();
      setListFeedback('', '');
      focusField('title');
    });

    els['creator-cancel'].addEventListener('click', () => {
      if (state.formBusy) return;
      resetForm();
      focusField('title');
    });

    els['creator-media-form'].addEventListener('submit', handleSubmit);

    FIELDS.forEach((field) => {
      const entry = fieldMap[field.name];
      if (!entry || !entry.input) return;

      if (field.name === 'cover') {
        entry.input.addEventListener('change', handleCoverChange);
      } else {
        entry.input.addEventListener('input', () => handleFormFieldInput(field.name));
        entry.input.addEventListener('change', () => handleFormFieldInput(field.name));
      }
    });

    els['creator-cover-clear'].addEventListener('click', () => {
      if (state.formBusy) return;
      clearCoverSelection(true);
    });

    els['creator-delete-cancel'].addEventListener('click', () => {
      if (!state.deleteBusy) closeDeleteDialog(true);
    });

    els['creator-delete-confirm'].addEventListener('click', handleDeleteConfirm);

    els['creator-delete-dialog'].addEventListener('click', (event) => {
      if (event.target === els['creator-delete-dialog'] && !state.deleteBusy) {
        closeDeleteDialog(true);
      }
    });

    global.addEventListener('flipplay:session-changed', handleSessionChanged);
    global.document.addEventListener('keydown', trapDeleteDialogFocus);
    global.addEventListener('pagehide', () => {
      revokeCoverPreview();
    });
  }

  function init() {
    if (!global.FlipPlaySession) {
      console.warn('[FlipPlay] Modul sesi tidak tersedia; Creator Studio tidak dijalankan.');
      return;
    }

    session = global.FlipPlaySession;
    els = collectElements();
    if (!els) return;

    previewPlaceholderSrc = els['creator-cover-preview'].getAttribute('src') || '';
    bindEvents();

    const snapshot = session.getSnapshot();
    const user = snapshot.authenticated ? snapshot.user : null;

    if (!user) {
      state.mode = 'guest';
      renderAll();
      return;
    }

    if (user.role !== 'creator') {
      state.user = user;
      state.mode = 'locked';
      renderAll();
      return;
    }

    state.user = user;
    loadList();
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  global.FlipPlayCreator = Object.freeze({
    refresh: () => loadList(),
    getSnapshot: () => Object.freeze({
      mode: state.mode,
      editingId: state.editingId,
      itemIds: state.items.map((item) => item.id)
    })
  });
})(typeof window !== 'undefined' ? window : globalThis);
