/**
 * Tes navbar mobile (interaksi Modul 1): buka/tutup menu, sinkronisasi
 * ARIA, tombol Escape, pemilihan tautan, dan penutupan otomatis saat
 * lebar layar melewati breakpoint md.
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

async function appMobile(t) {
  const fetchMock = createFetchMock(async () => jsonResponse(jikanPayload(sampleAnime())));
  const app = await createApp({ fetchImpl: fetchMock });
  t.after(() => app.close());
  await waitFor(() => app.resultCount() === '6 anime ditampilkan', {
    label: 'katalog live termuat',
  });
  return app;
}

function menu(app) {
  const toggle = app.document.getElementById('mobile-menu-toggle');
  const panel = app.document.getElementById('mobile-menu');
  return {
    toggle,
    panel,
    expanded: toggle.getAttribute('aria-expanded'),
    label: toggle.getAttribute('aria-label'),
    hidden: panel.classList.contains('hidden'),
  };
}

test('navbar: tombol menu membuka dan menutup panel navigasi', async (t) => {
  const app = await appMobile(t);

  assert.equal(menu(app).hidden, true, 'panel tersembunyi pada keadaan awal');
  assert.equal(menu(app).expanded, 'false');

  app.click('#mobile-menu-toggle');
  assert.equal(menu(app).hidden, false, 'panel terbuka setelah klik');
  assert.equal(menu(app).expanded, 'true');
  assert.equal(menu(app).label, 'Tutup menu navigasi');

  app.click('#mobile-menu-toggle');
  assert.equal(menu(app).hidden, true, 'panel tertutup setelah klik kedua');
  assert.equal(menu(app).expanded, 'false');
  assert.equal(menu(app).label, 'Buka menu navigasi');
});

test('navbar: Escape menutup menu dan mengembalikan fokus ke tombol', async (t) => {
  const app = await appMobile(t);

  app.click('#mobile-menu-toggle');
  app.document.dispatchEvent(
    new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  );

  assert.equal(menu(app).hidden, true);
  assert.equal(menu(app).expanded, 'false');
  assert.equal(
    app.document.activeElement,
    app.document.getElementById('mobile-menu-toggle'),
    'fokus kembali ke tombol toggle'
  );
});

test('navbar: memilih tautan navigasi menutup menu', async (t) => {
  const app = await appMobile(t);

  app.click('#mobile-menu-toggle');
  app.document.querySelector('#mobile-menu a[href="#contact"]').click();

  assert.equal(menu(app).hidden, true);
  assert.equal(menu(app).expanded, 'false');
});

test('navbar: berpindah ke lebar desktop menutup menu dan menyinkronkan ARIA', async (t) => {
  const app = await appMobile(t);

  app.click('#mobile-menu-toggle');
  assert.equal(menu(app).expanded, 'true');

  app.setViewport(1280);

  assert.equal(menu(app).hidden, true, 'menu tertutup otomatis di desktop');
  assert.equal(menu(app).expanded, 'false');
  assert.equal(menu(app).label, 'Buka menu navigasi');
});

test('navbar: tombol toggle tidak bisa membuka menu di lebar desktop', async (t) => {
  const app = await appMobile(t);

  app.setViewport(1280);
  app.click('#mobile-menu-toggle');

  assert.equal(menu(app).hidden, true);
  assert.equal(menu(app).expanded, 'false');
});
