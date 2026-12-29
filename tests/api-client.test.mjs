/**
 * Tes API client FlipPlay (Modul 6 Tahap 1):
 * - konfigurasi API terpusat,
 * - method GET/POST/PATCH/DELETE,
 * - request/response JSON,
 * - multipart FormData tanpa Content-Type manual,
 * - Authorization Bearer opsional,
 * - timeout, network error, JSON tidak valid,
 * - HTTP error 401/403/404/409/422.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

import { ROOT_DIR } from './helpers/app-harness.mjs';

const require = createRequire(import.meta.url);
const config = require('../src/config.js');
const apiModule = require('../src/api-client.js');
const { ApiError, createApiClient } = apiModule;

const BASE_URL = 'http://api.test/api';

function makeResponse(options = {}) {
  const status = options.status === undefined ? 200 : options.status;
  const headers = options.headers || {};
  const rawText = options.rawText;

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        const key = String(name).toLowerCase();
        return Object.prototype.hasOwnProperty.call(headers, key) ? headers[key] : null;
      }
    },
    async text() {
      if (rawText !== undefined) return rawText;
      if (options.body === undefined) return '';
      return JSON.stringify(options.body);
    },
    async json() {
      if (options.invalidJson) throw new SyntaxError('Unexpected token');
      return options.body === undefined ? null : options.body;
    }
  };
}

function createRecordingFetch(responseOrFactory) {
  const calls = [];

  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const result = typeof responseOrFactory === 'function'
      ? responseOrFactory(url, init, calls.length)
      : responseOrFactory;
    if (result instanceof Error) throw result;
    return result;
  };

  fetchImpl.calls = calls;
  return fetchImpl;
}

function headerValue(headers, name) {
  const target = name.toLowerCase();
  const key = Object.keys(headers || {}).find((item) => item.toLowerCase() === target);
  return key ? headers[key] : undefined;
}

test('config: base URL default terpusat dan dapat di-override tanpa kredensial', () => {
  assert.equal(config.apiBaseUrl, 'http://127.0.0.1:8000/api');
  assert.equal(config.endpoints.media, '/media');
  assert.ok(config.requestTimeoutMs > 0);

  const serialized = JSON.stringify(config).toLowerCase();
  assert.ok(!serialized.includes('token'));
  assert.ok(!serialized.includes('password'));
  assert.ok(!serialized.includes('secret'));

  const source = readFileSync(path.join(ROOT_DIR, 'src', 'config.js'), 'utf8');
  const sandbox = { FLIPPLAY_API_BASE_URL: 'https://api.flipplay.example/api/' };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox);
  assert.equal(sandbox.FlipPlayConfig.apiBaseUrl, 'https://api.flipplay.example/api');

  const script = readFileSync(path.join(ROOT_DIR, 'src', 'script.js'), 'utf8');
  assert.ok(!script.includes('127.0.0.1:8000'), 'URL API tidak boleh di-hardcode di script.js');
});

test('api client: GET menyusun URL, query, header Accept, dan mengembalikan JSON', async () => {
  const fetchImpl = createRecordingFetch(
    makeResponse({ body: { data: [{ id: 1, title: 'Frieren' }] } })
  );
  const client = createApiClient({ baseUrl: BASE_URL, fetchImpl });

  const payload = await client.get('/media', { query: { page: 2, search: 'frieren' } });

  assert.deepEqual(payload, { data: [{ id: 1, title: 'Frieren' }] });
  assert.equal(fetchImpl.calls.length, 1);
  assert.equal(fetchImpl.calls[0].url, `${BASE_URL}/media?page=2&search=frieren`);
  assert.equal(fetchImpl.calls[0].init.method, 'GET');
  assert.equal(headerValue(fetchImpl.calls[0].init.headers, 'Accept'), 'application/json');
  assert.equal(headerValue(fetchImpl.calls[0].init.headers, 'Content-Type'), undefined);
  assert.equal(fetchImpl.calls[0].init.body, undefined);
});

test('api client: POST dan PATCH mengirim JSON, DELETE menangani 204', async () => {
  const fetchImpl = createRecordingFetch((url, init) => {
    if (init.method === 'DELETE') return makeResponse({ status: 204 });
    return makeResponse({ status: init.method === 'POST' ? 201 : 200, body: { ok: true } });
  });
  const client = createApiClient({ baseUrl: BASE_URL, fetchImpl });

  const created = await client.post('/media', { title: 'Baru', genres: ['Action'] });
  assert.deepEqual(created, { ok: true });

  await client.patch('/media/1', { title: 'Ubah' });

  const removed = await client.delete('/media/1');
  assert.equal(removed, null);

  assert.deepEqual(
    fetchImpl.calls.map((call) => call.init.method),
    ['POST', 'PATCH', 'DELETE']
  );

  const postInit = fetchImpl.calls[0].init;
  assert.equal(headerValue(postInit.headers, 'Content-Type'), 'application/json');
  assert.equal(postInit.body, JSON.stringify({ title: 'Baru', genres: ['Action'] }));

  const patchInit = fetchImpl.calls[1].init;
  assert.equal(headerValue(patchInit.headers, 'Content-Type'), 'application/json');
  assert.equal(patchInit.body, JSON.stringify({ title: 'Ubah' }));
});

test('api client: Authorization Bearer hanya dikirim bila token tersedia', async () => {
  const fetchImpl = createRecordingFetch(makeResponse({ body: { data: [] } }));
  const client = createApiClient({ baseUrl: BASE_URL, fetchImpl });

  await client.get('/media');
  assert.equal(headerValue(fetchImpl.calls[0].init.headers, 'Authorization'), undefined);

  await client.get('/media', { token: 'token-per-request' });
  assert.equal(
    headerValue(fetchImpl.calls[1].init.headers, 'Authorization'),
    'Bearer token-per-request'
  );

  const clientWithProvider = createApiClient({
    baseUrl: BASE_URL,
    fetchImpl,
    getToken: () => 'token-dari-provider'
  });
  await clientWithProvider.get('/media');
  assert.equal(
    headerValue(fetchImpl.calls[2].init.headers, 'Authorization'),
    'Bearer token-dari-provider'
  );
});

test('api client: FormData dikirim apa adanya tanpa Content-Type manual', async () => {
  const fetchImpl = createRecordingFetch(makeResponse({ status: 201, body: { data: { id: 9 } } }));
  const client = createApiClient({ baseUrl: BASE_URL, fetchImpl });
  const form = new FormData();
  form.append('title', 'Karya Creator');
  form.append('cover', new Blob(['gambar'], { type: 'image/png' }), 'cover.png');

  await client.post('/creator/media', form, {
    token: 'creator-token',
    headers: { 'Content-Type': 'multipart/form-data' }
  });

  const init = fetchImpl.calls[0].init;
  assert.equal(init.body, form, 'body FormData tidak boleh diubah menjadi JSON');
  assert.equal(
    headerValue(init.headers, 'Content-Type'),
    undefined,
    'Content-Type FormData tidak boleh diatur manual (boundary ditentukan fetch)'
  );
  assert.equal(headerValue(init.headers, 'Authorization'), 'Bearer creator-token');
});

test('api client: timeout membatalkan request dan menghasilkan ApiError timeout', async () => {
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    });
  });
  const client = createApiClient({ baseUrl: BASE_URL, fetchImpl, timeoutMs: 20 });

  await assert.rejects(
    () => client.get('/media'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.kind, 'timeout');
      assert.equal(error.status, null);
      return true;
    }
  );
});

test('api client: network error dan JSON tidak valid dibedakan', async () => {
  const networkClient = createApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    }
  });

  await assert.rejects(
    () => networkClient.get('/media'),
    (error) => error instanceof ApiError && error.kind === 'network'
  );

  const invalidJsonClient = createApiClient({
    baseUrl: BASE_URL,
    fetchImpl: createRecordingFetch(makeResponse({ status: 200, rawText: '<html>bukan json</html>' }))
  });

  await assert.rejects(
    () => invalidJsonClient.get('/media'),
    (error) => error instanceof ApiError && error.kind === 'invalid-json' && error.status === 200
  );
});

test('api client: status 401/403/404/409/422 menghasilkan ApiError terklasifikasi', async () => {
  const expected = [
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [422, 'validation']
  ];

  for (const [status, code] of expected) {
    const body = {
      message: `Pesan server ${status}`,
      errors: status === 422 ? { title: ['Judul wajib diisi.'] } : undefined
    };
    const client = createApiClient({
      baseUrl: BASE_URL,
      fetchImpl: createRecordingFetch(makeResponse({ status, body }))
    });

    await assert.rejects(
      () => client.get('/media'),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.kind, 'http');
        assert.equal(error.status, status);
        assert.equal(error.code, code);
        assert.equal(error.message, `Pesan server ${status}`);
        if (status === 422) {
          assert.deepEqual(error.errors, { title: ['Judul wajib diisi.'] });
        }
        return true;
      }
    );
  }
});

test('api client: status HTTP tanpa body memakai pesan default berbahasa Indonesia', async () => {
  const client = createApiClient({
    baseUrl: BASE_URL,
    fetchImpl: createRecordingFetch(makeResponse({ status: 403, rawText: '' }))
  });

  await assert.rejects(
    () => client.get('/media'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 403);
      assert.match(error.message, /tidak memiliki izin/i);
      return true;
    }
  );
});
