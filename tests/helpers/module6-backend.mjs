/**
 * Backend tiruan Modul 6 Tahap 2 untuk pengujian jsdom.
 *
 * Meniru kontrak REST API Laravel aktual: auth, koleksi pengguna, dan
 * Creator Studio (termasuk multipart FormData + _method=PATCH). Semua
 * pemanggilan dicatat di `backend.calls` sehingga tes dapat memeriksa
 * method, URL, header, dan body yang dikirim frontend.
 */

import { jsonResponse } from './app-harness.mjs';

export function makeAccount(overrides = {}) {
  return {
    id: 7,
    name: 'Pengguna Demo',
    email: 'demo@flipplay.test',
    password: 'password',
    role: 'user',
    ...overrides,
  };
}

export function makeMedia(overrides = {}) {
  const stamp = '2026-12-29T09:00:00+00:00';
  return {
    id: 1,
    title: 'Media Contoh',
    type: 'anime',
    genres: ['Drama'],
    status: 'Finished Airing',
    release_year: 2024,
    episodes: 12,
    studio: 'Studio Contoh',
    score: 8.1,
    synopsis: 'Sinopsis media contoh untuk pengujian.',
    poster_url: null,
    file_path: null,
    file_url: null,
    created_at: stamp,
    updated_at: stamp,
    ...overrides,
  };
}

function normalizeHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return null;
  const target = name.toLowerCase();
  const key = Object.keys(headers).find((item) => item.toLowerCase() === target);
  return key ? headers[key] : null;
}

function isFormDataBody(body) {
  return Boolean(body) &&
    typeof body === 'object' &&
    typeof body.entries === 'function' &&
    typeof body.get === 'function' &&
    Object.prototype.toString.call(body) === '[object FormData]';
}

function parseJsonBody(body) {
  if (typeof body !== 'string' || body.trim() === '') return {};
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return null;
  }
}

function parseFormData(body) {
  const data = {};

  for (const [key, value] of body.entries()) {
    if (typeof value === 'object' && value !== null && 'name' in value && 'size' in value) {
      data[key] = {
        name: value.name,
        type: value.type,
        size: value.size,
      };
      continue;
    }

    if (key.endsWith('[]')) {
      const base = key.slice(0, -2);
      if (!Array.isArray(data[base])) data[base] = [];
      data[base].push(value);
      continue;
    }

    data[key] = value;
  }

  return data;
}

function isFileEntry(value) {
  return Boolean(value) && typeof value === 'object' && 'name' in value && 'size' in value;
}

export function createMockBackend(options = {}) {
  const stamp = '2026-12-29T09:00:00+00:00';
  const state = {
    accounts: [],
    catalog: [],
    owners: new Map(),
    collections: new Map(),
    sessions: new Map(),
    tokenCounter: 0,
    nextMediaId: 100,
    nextAccountId: 50,
    calls: [],
  };

  const initialAccounts = options.accounts || [
    makeAccount({ id: 7, name: 'Pengguna Demo', email: 'demo@flipplay.test', role: 'user' }),
    makeAccount({ id: 8, name: 'Creator Demo', email: 'creator@flipplay.test', role: 'creator' }),
  ];

  initialAccounts.forEach((account) => {
    const copy = { ...account };
    state.accounts.push(copy);
    if (copy.id >= state.nextAccountId) state.nextAccountId = copy.id + 1;
  });

  const initialCatalog = options.catalog || [
    makeMedia({ id: 1, title: 'Katalog Awal' }),
  ];

  initialCatalog.forEach((media) => {
    const copy = { ...media };
    state.catalog.push(copy);
    if (copy.id >= state.nextMediaId) state.nextMediaId = copy.id + 1;
  });

  if (options.owners) {
    Object.keys(options.owners).forEach((mediaId) => {
      state.owners.set(Number(mediaId), Number(options.owners[mediaId]));
    });
  }

  const initialCollections = options.collections || {};
  Object.keys(initialCollections).forEach((userId) => {
    const ids = Array.isArray(initialCollections[userId])
      ? initialCollections[userId].map(Number)
      : [];
    state.collections.set(Number(userId), [...ids]);
  });

  function findAccountByEmail(email) {
    const target = String(email || '').trim().toLowerCase();
    return state.accounts.find((account) => account.email.toLowerCase() === target) || null;
  }

  function findAccountById(id) {
    return state.accounts.find((account) => account.id === Number(id)) || null;
  }

  function findMediaById(id) {
    return state.catalog.find((media) => media.id === Number(id)) || null;
  }

  function publicAccount(account) {
    return {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      media_collection_count: (state.collections.get(account.id) || []).length,
      created_at: stamp,
      updated_at: stamp,
    };
  }

  function mediaResource(media, optionsForResource = {}) {
    const collectionCount = state.collections.size === 0
      ? 0
      : Array.from(state.collections.values())
          .filter((ids) => ids.includes(media.id)).length;

    const resource = {
      id: media.id,
      title: media.title,
      type: media.type,
      genres: [...(media.genres || [])],
      status: media.status,
      release_year: media.release_year,
      episodes: media.episodes,
      studio: media.studio,
      score: media.score,
      synopsis: media.synopsis,
      poster_url: media.poster_url,
      file_path: media.file_path,
      file_url: media.file_url,
      users_count: collectionCount,
      created_at: media.created_at || stamp,
      updated_at: media.updated_at || stamp,
    };

    if (optionsForResource.includeUsers) {
      resource.users = state.accounts
        .filter((account) => (state.collections.get(account.id) || []).includes(media.id))
        .map((account) => ({ id: account.id, name: account.name, role: account.role }));
    }

    return resource;
  }

  function issueToken(account) {
    state.tokenCounter += 1;
    const token = `jwt-rahasia-${state.tokenCounter}-${account.id}`;
    state.sessions.set(token, account.id);
    return token;
  }

  function currentAccountFromRequest(headers) {
    const raw = normalizeHeader(headers, 'Authorization');
    if (typeof raw !== 'string') return null;
    const match = raw.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;
    const accountId = state.sessions.get(match[1].trim());
    if (!accountId) return null;
    return findAccountById(accountId);
  }

  function validationResponse(errors, message = 'Data yang dikirim tidak valid.') {
    return jsonResponse({ message, errors }, { status: 422 });
  }

  function validateMediaPayload(payload, optionsForValidation = {}) {
    const errors = {};
    const isUpdate = Boolean(optionsForValidation.isUpdate);
    const existing = optionsForValidation.existing || null;
    const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);

    const shouldCheck = (key) => !isUpdate || has(key);

    if (shouldCheck('title')) {
      const title = payload.title;
      if (typeof title !== 'string' || title.trim() === '') {
        errors.title = ['Judul wajib diisi.'];
      } else if (title.trim().length > 255) {
        errors.title = ['Judul maksimal 255 karakter.'];
      } else {
        const duplicate = state.catalog.find((media) =>
          media.title.toLowerCase() === title.trim().toLowerCase() &&
          (!existing || media.id !== existing.id)
        );
        if (duplicate) errors.title = ['Judul sudah digunakan.'];
      }
    }

    if (shouldCheck('type')) {
      if (!['anime', 'manga', 'drama', 'light_novel'].includes(payload.type)) {
        errors.type = ['Tipe media tidak valid.'];
      }
    }

    if (shouldCheck('genres')) {
      if (!Array.isArray(payload.genres) || payload.genres.length === 0) {
        errors.genres = ['Minimal satu genre wajib diisi.'];
      } else {
        const invalid = payload.genres.find((genre) =>
          typeof genre !== 'string' || genre.trim() === '' || genre.length > 50
        );
        if (invalid !== undefined) errors.genres = ['Setiap genre maksimal 50 karakter.'];
      }
    }

    if (shouldCheck('status')) {
      if (typeof payload.status !== 'string' || payload.status.trim() === '') {
        errors.status = ['Status wajib diisi.'];
      } else if (payload.status.length > 50) {
        errors.status = ['Status maksimal 50 karakter.'];
      }
    }

    if (shouldCheck('release_year')) {
      const year = Number(payload.release_year);
      const maxYear = new Date().getFullYear() + 1;
      if (!Number.isInteger(year) || year < 1900 || year > maxYear) {
        errors.release_year = ['Tahun rilis tidak valid.'];
      }
    }

    ['episodes', 'score'].forEach((key) => {
      if (!shouldCheck(key)) return;
      const value = payload[key];
      if (value === null || value === undefined || value === '') return;
      const number = Number(value);
      if (!Number.isFinite(number)) {
        errors[key] = ['Nilai harus berupa angka.'];
        return;
      }
      if (key === 'episodes' && (!Number.isInteger(number) || number < 1 || number > 10000)) {
        errors.episodes = ['Episode harus di antara 1 dan 10000.'];
      }
      if (key === 'score' && (number < 0 || number > 10)) {
        errors.score = ['Skor harus di antara 0 dan 10.'];
      }
    });

    if (shouldCheck('cover') && payload.cover !== undefined && payload.cover !== null) {
      const cover = payload.cover;
      if (isFileEntry(cover)) {
        const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        const allowedExtension = /\.(jpe?g|png|webp)$/i.test(cover.name || '');
        if (!allowedMime.includes(String(cover.type).toLowerCase()) || !allowedExtension) {
          errors.cover = ['Cover harus berupa gambar JPG, JPEG, PNG, atau WEBP.'];
        } else if (Number(cover.size) > 4 * 1024 * 1024) {
          errors.cover = ['Ukuran cover maksimal 4 MB.'];
        }
      } else {
        errors.cover = ['Cover tidak valid.'];
      }
    }

    return errors;
  }

  function emptyStringToNull(payload) {
    const result = {};
    Object.keys(payload).forEach((key) => {
      if (key === '_method' || key === 'title' || key === 'type' || key === 'status') {
        result[key] = payload[key];
      } else if (payload[key] === '') {
        result[key] = null;
      } else {
        result[key] = payload[key];
      }
    });
    return result;
  }

  async function handle(url, opts = {}) {
    const methodOriginal = String(opts.method || 'GET').toUpperCase();
    const parsed = new URL(String(url));
    const path = parsed.pathname.replace(/^\/api/, '');

    const call = {
      url: String(url),
      path,
      method: methodOriginal,
      options: opts,
      headers: opts.headers || {},
      body: opts.body,
    };
    state.calls.push(call);

    if (typeof options.override === 'function') {
      const custom = await options.override(call, { state, handle });
      if (custom !== undefined && custom !== null) return custom;
    }

    const authAccount = currentAccountFromRequest(call.headers);
    const rawBody = opts.body;
    const isFormData = isFormDataBody(rawBody);
    let payload = null;

    if (isFormData) {
      payload = parseFormData(rawBody);
    } else if (rawBody !== undefined && rawBody !== null) {
      payload = parseJsonBody(rawBody);
      if (payload === null) return validationResponse({ body: ['Body JSON tidak valid.'] });
    }

    let method = methodOriginal;
    if (
      methodOriginal === 'POST' &&
      payload &&
      typeof payload._method === 'string' &&
      payload._method.trim() !== ''
    ) {
      method = payload._method.trim().toUpperCase();
    }

    // ------------------------------ auth ------------------------------
    if (path === '/auth/register' && method === 'POST') {
      const data = payload || {};
      const errors = {};
      if (Object.prototype.hasOwnProperty.call(data, 'role')) {
        errors.role = ['Field role tidak diizinkan.'];
      }
      if (typeof data.name !== 'string' || data.name.trim() === '') {
        errors.name = ['Nama wajib diisi.'];
      }
      if (typeof data.email !== 'string' || !data.email.includes('@')) {
        errors.email = ['Format email tidak valid.'];
      } else if (findAccountByEmail(data.email)) {
        errors.email = ['Email sudah terdaftar.'];
      }
      if (typeof data.password !== 'string' || data.password.length < 8) {
        errors.password = ['Password minimal 8 karakter.'];
      } else if (data.password !== data.password_confirmation) {
        errors.password = ['Konfirmasi password tidak cocok.'];
      }
      if (Object.keys(errors).length > 0) return validationResponse(errors);

      const account = {
        id: state.nextAccountId,
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        password: data.password,
        role: 'user',
      };
      state.nextAccountId += 1;
      state.accounts.push(account);
      const token = issueToken(account);

      return jsonResponse({
        message: 'Registrasi berhasil.',
        data: {
          access_token: token,
          token_type: 'Bearer',
          expires_in: options.expiresIn === undefined ? 3600 : options.expiresIn,
          user: {
            id: account.id,
            name: account.name,
            email: account.email,
            role: account.role,
            media_collection_count: 0,
            created_at: stamp,
            updated_at: stamp,
          },
        },
      }, { status: 201 });
    }

    if (path === '/auth/login' && method === 'POST') {
      const data = payload || {};
      const account = findAccountByEmail(data.email);
      if (!account || account.password !== data.password) {
        return jsonResponse({ message: 'Email atau password salah.' }, { status: 401 });
      }
      const token = issueToken(account);
      const responseUser = options.loginUserResponse
        ? options.loginUserResponse(account)
        : {
            id: account.id,
            name: account.name,
            email: account.email,
            role: options.loginRoleOverride || account.role,
            media_collection_count: 0,
            created_at: stamp,
            updated_at: stamp,
          };

      return jsonResponse({
        message: 'Login berhasil.',
        data: {
          access_token: token,
          token_type: 'Bearer',
          expires_in: options.expiresIn === undefined ? 3600 : options.expiresIn,
          user: responseUser,
        },
      });
    }

    if (path === '/auth/me' && method === 'GET') {
      if (!authAccount) {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }
      return jsonResponse({ data: publicAccount(authAccount) });
    }

    if (path === '/auth/logout' && method === 'POST') {
      const raw = normalizeHeader(call.headers, 'Authorization');
      const match = typeof raw === 'string' ? raw.match(/^Bearer\s+(.+)$/i) : null;
      if (!match || !state.sessions.has(match[1].trim())) {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }
      state.sessions.delete(match[1].trim());
      return jsonResponse({ message: 'Logout berhasil.' });
    }

    // ------------------------------ media publik ------------------------------
    if (path === '/media' && method === 'GET') {
      return jsonResponse({
        data: state.catalog.map((media) => mediaResource(media)),
      });
    }

    const publicMediaMatch = path.match(/^\/media\/(\d+)$/);
    if (publicMediaMatch && method === 'GET') {
      const media = findMediaById(publicMediaMatch[1]);
      if (!media) return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
      return jsonResponse({ data: mediaResource(media, { includeUsers: true }) });
    }

    // ------------------------------ koleksi pengguna ------------------------------
    const userMatch = path.match(/^\/users\/(\d+)$/);
    if (userMatch && method === 'GET') {
      const account = findAccountById(userMatch[1]);
      if (!account) return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
      const ids = state.collections.get(account.id) || [];
      const items = ids
        .map((id) => findMediaById(id))
        .filter(Boolean)
        .map((media) => mediaResource(media));

      return jsonResponse({
        data: {
          id: account.id,
          name: account.name,
          role: account.role,
          media_collection: items,
          media_collection_count: items.length,
          created_at: stamp,
          updated_at: stamp,
        },
      });
    }

    const collectionMatch = path.match(/^\/users\/(\d+)\/collection\/(\d+)$/);
    if (collectionMatch) {
      if (!authAccount) {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }

      const targetUserId = Number(collectionMatch[1]);
      const mediaId = Number(collectionMatch[2]);

      if (authAccount.id !== targetUserId) {
        return jsonResponse(
          { message: 'Anda tidak memiliki izin untuk melakukan aksi ini.' },
          { status: 403 }
        );
      }

      const media = findMediaById(mediaId);
      if (method === 'POST') {
        if (!media) return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
        const ids = state.collections.get(targetUserId) || [];
        if (ids.includes(mediaId)) {
          return jsonResponse(
            { message: 'Media sudah ada dalam koleksi user.' },
            { status: 409 }
          );
        }
        ids.push(mediaId);
        state.collections.set(targetUserId, ids);
        return jsonResponse({ data: mediaResource(media) }, { status: 201 });
      }

      if (method === 'DELETE') {
        const ids = state.collections.get(targetUserId) || [];
        if (!media) return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
        if (!ids.includes(mediaId)) {
          return jsonResponse(
            { message: 'Media tidak ditemukan dalam koleksi user.' },
            { status: 404 }
          );
        }
        state.collections.set(
          targetUserId,
          ids.filter((id) => id !== mediaId)
        );
        return jsonResponse(null, { status: 204 });
      }
    }

    // ------------------------------ creator media ------------------------------
    if (path === '/creator/media' || path.startsWith('/creator/media/')) {
      if (!authAccount) {
        return jsonResponse({ message: 'Silakan login terlebih dahulu.' }, { status: 401 });
      }
      if (authAccount.role !== 'creator') {
        return jsonResponse(
          { message: 'Anda tidak memiliki izin untuk mengakses resource ini.' },
          { status: 403 }
        );
      }

      if (path === '/creator/media' && method === 'GET') {
        const items = state.catalog
          .filter((media) => state.owners.get(media.id) === authAccount.id)
          .slice()
          .reverse()
          .map((media) => mediaResource(media));
        return jsonResponse({ data: items });
      }

      if (path === '/creator/media' && method === 'POST') {
        let data = payload || {};
        if (isFormData) data = emptyStringToNull(data);
        const errors = validateMediaPayload(data, { isUpdate: false });
        if (Object.keys(errors).length > 0) return validationResponse(errors);

        const coverFile = isFileEntry(data.cover) ? data.cover : null;
        const media = {
          id: state.nextMediaId,
          title: data.title.trim(),
          type: data.type,
          genres: data.genres.map((genre) => String(genre).trim()),
          status: data.status.trim(),
          release_year: Number(data.release_year),
          episodes: data.episodes === null || data.episodes === undefined || data.episodes === ''
            ? null
            : Number(data.episodes),
          studio: data.studio === null || data.studio === undefined || data.studio === ''
            ? null
            : String(data.studio).trim(),
          score: data.score === null || data.score === undefined || data.score === ''
            ? null
            : Number(data.score),
          synopsis: data.synopsis === null || data.synopsis === undefined || data.synopsis === ''
            ? null
            : String(data.synopsis),
          poster_url: data.poster_url === null || data.poster_url === undefined || data.poster_url === ''
            ? null
            : String(data.poster_url),
          file_path: coverFile ? `covers/${coverFile.name}` : null,
          file_url: coverFile ? `http://127.0.0.1:8000/storage/covers/${coverFile.name}` : null,
          created_at: stamp,
          updated_at: stamp,
        };
        state.nextMediaId += 1;
        state.catalog.push(media);
        state.owners.set(media.id, authAccount.id);
        return jsonResponse({ data: mediaResource(media) }, { status: 201 });
      }

      const creatorMediaMatch = path.match(/^\/creator\/media\/(\d+)$/);
      if (creatorMediaMatch) {
        const mediaId = Number(creatorMediaMatch[1]);
        const media = findMediaById(mediaId);

        if (!media) {
          return jsonResponse({ message: 'Data tidak ditemukan.' }, { status: 404 });
        }
        if (state.owners.get(media.id) !== authAccount.id) {
          return jsonResponse(
            { message: 'Anda tidak memiliki izin untuk melakukan aksi ini.' },
            { status: 403 }
          );
        }

        if (method === 'GET') {
          return jsonResponse({ data: mediaResource(media, { includeUsers: true }) });
        }

        if (method === 'PATCH') {
          let data = payload || {};
          if (isFormData) data = emptyStringToNull(data);
          const errors = validateMediaPayload(data, { isUpdate: true, existing: media });
          if (Object.keys(errors).length > 0) return validationResponse(errors);

          Object.keys(data).forEach((key) => {
            if (key === '_method' || key === 'cover' || key === 'id') return;
            if (key === 'title' || key === 'type' || key === 'status') {
              media[key] = String(data[key]).trim();
            } else if (key === 'genres') {
              media.genres = data.genres.map((genre) => String(genre).trim());
            } else if (key === 'release_year') {
              media.release_year = Number(data.release_year);
            } else if (key === 'episodes' || key === 'score') {
              media[key] = data[key] === null || data[key] === '' ? null : Number(data[key]);
            } else if (key === 'studio' || key === 'synopsis' || key === 'poster_url') {
              media[key] = data[key] === null || data[key] === '' ? null : String(data[key]);
            }
          });

          if (isFileEntry(data.cover)) {
            media.file_path = `covers/${data.cover.name}`;
            media.file_url = `http://127.0.0.1:8000/storage/covers/${data.cover.name}`;
          }
          media.updated_at = stamp;
          return jsonResponse({ data: mediaResource(media) });
        }

        if (method === 'DELETE') {
          state.catalog = state.catalog.filter((item) => item.id !== media.id);
          state.owners.delete(media.id);
          state.collections.forEach((ids, userId) => {
            state.collections.set(
              userId,
              ids.filter((id) => id !== media.id)
            );
          });
          return jsonResponse(null, { status: 204 });
        }
      }
    }

    return jsonResponse({ message: 'Endpoint tidak ditemukan.' }, { status: 404 });
  }

  handle.calls = state.calls;
  handle.state = state;
  handle.findAccountByEmail = findAccountByEmail;
  handle.findAccountById = findAccountById;
  handle.findMediaById = findMediaById;
  handle.mediaResource = mediaResource;
  handle.publicAccount = publicAccount;
  return handle;
}
