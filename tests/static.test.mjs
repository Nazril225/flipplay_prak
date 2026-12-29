/**
 * Pemeriksaan statis: konsistensi antara src/index.html, src/script.js,
 * src/output.css, dan aset gambar di src/image/.
 *
 * TUJUAN: menangkap kesalahan struktur yang tidak terlihat saat demo,
 * misalnya ID yang dirujuk JavaScript tetapi tidak ada di HTML, atribut
 * ARIA yang menunjuk target yang tidak ada, atau kelas Tailwind yang
 * belum terkompilasi ke output.css.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

import { SRC_DIR, readSrc } from './helpers/app-harness.mjs';

const html = readSrc('index.html');
const MODULE_FILES = [
  'config.js',
  'api-client.js',
  'session.js',
  'account-ui.js',
  'collection.js',
  'creator.js',
  'script.js',
];
const modules = Object.fromEntries(
  MODULE_FILES.map((name) => [name, readSrc(name)])
);
const script = modules['script.js'];
const allModuleSource = MODULE_FILES.map((name) => modules[name]).join('\n');
const css = readFileSync(path.join(SRC_DIR, 'output.css'), 'utf8');
const dom = new JSDOM(html);
const doc = dom.window.document;

/** Semua id di dokumen, termasuk id yang berada di dalam <template>. */
const allIds = new Set();
doc.querySelectorAll('[id]').forEach((el) => allIds.add(el.id));
doc.querySelectorAll('template').forEach((template) => {
  template.content.querySelectorAll('[id]').forEach((el) => allIds.add(el.id));
});

/** Semua atribut data-* di dokumen dan di dalam template. */
const allDataAttrs = new Set();
doc.querySelectorAll('*').forEach((el) => {
  Array.from(el.attributes).forEach((attr) => {
    if (attr.name.startsWith('data-')) allDataAttrs.add(attr.name);
  });
});
doc.querySelectorAll('template').forEach((template) => {
  template.content.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      if (attr.name.startsWith('data-')) allDataAttrs.add(attr.name);
    });
  });
});

/** Kumpulan nama kelas yang benar-benar ada di output.css. */
function collectCssClasses(cssText) {
  const classes = new Set();
  const selectorPattern = /([^{}]+)\{/g;
  let match = selectorPattern.exec(cssText);

  while (match) {
    const selectorPart = match[1];
    for (const selector of selectorPart.split(',')) {
      for (const token of selector.split(/\s+/)) {
        if (!token.startsWith('.')) continue;
        // Ambil nama kelas, hentikan pada ':' / '.' / '[' yang tidak di-escape.
        let name = '';
        for (let i = 1; i < token.length; i += 1) {
          const char = token[i];
          if (char === '\\') {
            name += token[i + 1] || '';
            i += 1;
            continue;
          }
          if (char === ':' || char === '.' || char === '[') break;
          name += char;
        }
        if (name) classes.add(name);
      }
    }
    match = selectorPattern.exec(cssText);
  }

  return classes;
}

const cssClasses = collectCssClasses(css);

/** Menghapus komentar blok dan baris supaya hanya kode nyata yang diperiksa. */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const scriptTanpaKomentar = stripComments(script);
const allModulesTanpaKomentar = stripComments(allModuleSource);

test('struktur: setiap ID yang dirujuk modul JS tersedia di index.html', () => {
  const referenced = new Set();

  // 1. Panggilan langsung document.getElementById('...') / byId('...')
  const polaGetId = /(?:getElementById|byId)\(['"]([^'"]+)['"]\)/g;
  let match = polaGetId.exec(allModuleSource);
  while (match) {
    referenced.add(match[1]);
    match = polaGetId.exec(allModuleSource);
  }

  // 2. Daftar id di collectElements() tiap modul: const ids = [...]
  const polaIds = /const\s+ids\s*=\s*\[([\s\S]*?)\];/g;
  match = polaIds.exec(allModuleSource);
  while (match) {
    const nilai = match[1].match(/['"]([^'"]+)['"]/g) || [];
    nilai.forEach((item) => referenced.add(item.slice(1, -1)));
    match = polaIds.exec(allModuleSource);
  }

  // 3. Definisi field: inputId / errorId
  const polaField = /(?:inputId|errorId):\s*['"]([^'"]+)['"]/g;
  match = polaField.exec(allModuleSource);
  while (match) {
    referenced.add(match[1]);
    match = polaField.exec(allModuleSource);
  }

  // 4. Peta id wajib script.js (required / templateIds)
  const polaPeta = /const\s+(?:required|templateIds)\s*=\s*\{([\s\S]*?)\n\s*\};/g;
  match = polaPeta.exec(script);
  while (match) {
    const nilai = match[1].match(/'([^']+)'/g) || [];
    nilai.forEach((item) => referenced.add(item.replace(/'/g, '')));
    match = polaPeta.exec(script);
  }

  // 5. Daftar tombol aura: { key: '...', id: '...' }
  const polaAura = /id:\s*'([a-z-]+)'/g;
  match = polaAura.exec(script);
  while (match) {
    referenced.add(match[1]);
    match = polaAura.exec(script);
  }

  // 6. Aturan form kontak: id field dan id elemen pesan error
  const polaForm = /id:\s*'([a-z-]+)',\s*errorId:\s*'([a-z-]+)'/g;
  match = polaForm.exec(script);
  while (match) {
    referenced.add(match[1]);
    referenced.add(match[2]);
    match = polaForm.exec(script);
  }

  assert.ok(referenced.size >= 60, `hanya ${referenced.size} ID dirujuk, cek regex`);
  const hilang = [...referenced].filter((id) => !allIds.has(id));
  assert.deepEqual(hilang, [], `ID hilang di index.html: ${hilang.join(', ')}`);
});

test('struktur: tidak ada ID ganda di index.html', () => {
  const seen = new Map();
  doc.querySelectorAll('[id]').forEach((el) => {
    seen.set(el.id, (seen.get(el.id) || 0) + 1);
  });
  const ganda = [...seen.entries()].filter(([, count]) => count > 1).map(([id]) => id);
  assert.deepEqual(ganda, [], `ID ganda: ${ganda.join(', ')}`);
});

test('struktur: setiap atribut data-* yang dipakai modul JS ada di markup', () => {
  const pattern = /\[data-([a-z-]+)\]/g;
  const used = new Set();
  let match = pattern.exec(allModuleSource);
  while (match) {
    used.add(`data-${match[1]}`);
    match = pattern.exec(allModuleSource);
  }

  // data-aura-badges dibuat dinamis oleh script.js (wrapper badge).
  used.delete('data-aura-badges');

  const hilang = [...used].filter((attr) => !allDataAttrs.has(attr));
  assert.deepEqual(hilang, [], `atribut data-* hilang: ${hilang.join(', ')}`);
});

test('struktur: target aria-labelledby dan aria-describedby selalu ada', () => {
  const hilang = [];
  doc.querySelectorAll('[aria-labelledby], [aria-describedby]').forEach((el) => {
    ['aria-labelledby', 'aria-describedby'].forEach((attr) => {
      const value = el.getAttribute(attr);
      if (!value) return;
      value
        .split(/\s+/)
        .filter(Boolean)
        .forEach((target) => {
          if (!allIds.has(target)) hilang.push(`${attr}="${target}"`);
        });
    });
  });
  assert.deepEqual(hilang, [], `target ARIA hilang: ${hilang.join(', ')}`);
});

test('struktur: setiap <label for> menunjuk field yang ada', () => {
  const hilang = [];
  doc.querySelectorAll('label[for]').forEach((label) => {
    const target = label.getAttribute('for');
    if (!doc.getElementById(target)) hilang.push(target);
  });
  assert.deepEqual(hilang, [], `field yang tidak ada: ${hilang.join(', ')}`);
});

test('struktur: tautan internal (#anchor) selalu menuju elemen yang ada', () => {
  const hilang = [];
  doc.querySelectorAll('a[href^="#"]').forEach((link) => {
    const target = link.getAttribute('href').slice(1);
    if (target && !doc.getElementById(target)) hilang.push(target);
  });
  assert.deepEqual(hilang, [], `anchor hilang: ${hilang.join(', ')}`);
});

test('struktur: template yang dibutuhkan script.js tersedia', () => {
  ['loading-template', 'error-template', 'empty-template', 'anime-card-template'].forEach((id) => {
    assert.ok(doc.getElementById(id), `template #${id} tidak ditemukan`);
  });
});

test('aset: setiap gambar lokal di index.html menunjuk berkas yang ada', () => {
  const gambarLokal = [...doc.querySelectorAll('img[src]')].filter((img) =>
    img.getAttribute('src').startsWith('image/')
  );

  assert.ok(gambarLokal.length >= 3, 'harus ada minimal tiga ilustrasi kategori');

  gambarLokal.forEach((img) => {
    const target = path.join(SRC_DIR, img.getAttribute('src'));
    assert.ok(existsSync(target), `berkas ilustrasi tidak ada: ${img.getAttribute('src')}`);
  });
});

test('aset: ilustrasi kategori punya dimensi dan alt agar tidak menggeser layout', () => {
  const gambarLokal = [...doc.querySelectorAll('img[src]')].filter((img) =>
    img.getAttribute('src').startsWith('image/')
  );

  gambarLokal.forEach((img) => {
    assert.ok(img.getAttribute('alt') !== null, `alt wajib ada pada ${img.getAttribute('src')}`);
    assert.ok(img.getAttribute('width'), `width wajib ada pada ${img.getAttribute('src')}`);
    assert.ok(img.getAttribute('height'), `height wajib ada pada ${img.getAttribute('src')}`);
    assert.ok(
      /aspect-\[/.test(img.getAttribute('class') || ''),
      `gambar lokal harus memakai aspect ratio responsif: ${img.getAttribute('src')}`
    );
  });
});

test('aset: ilustrasi lokal tidak menggantikan poster anime dari API', () => {
  const templateKartu = doc.getElementById('anime-card-template');
  const poster = templateKartu.content.querySelector('[data-poster]');

  assert.ok(poster, 'poster anime harus tetap memakai [data-poster] di template kartu');
  assert.ok(
    !poster.getAttribute('src').startsWith('image/'),
    'poster anime bukan aset ilustrasi lokal'
  );
  assert.ok(
    templateKartu.content.querySelectorAll('img[src^="image/"]').length === 0,
    'template kartu tidak boleh memuat ilustrasi kategori'
  );
});

test('aset: seluruh berkas di src/image adalah SVG yang valid', () => {
  const folder = path.join(SRC_DIR, 'image');
  const files = [];

  // Poster katalog cadangan berada di subfolder src/image/poster/.
  const collect = (dir) => {
    readdirSync(dir)
      .filter((name) => !name.startsWith('.'))
      .forEach((name) => {
        const target = path.join(dir, name);
        if (statSync(target).isDirectory()) {
          collect(target);
          return;
        }
        files.push(target);
      });
  };

  collect(folder);

  assert.ok(files.length >= 4, `hanya ${files.length} aset gambar`);
  files.forEach((target) => {
    const isi = readFileSync(target, 'utf8');
    assert.ok(
      isi.includes('<svg') && isi.includes('viewBox'),
      `${path.basename(target)} bukan SVG dengan viewBox yang valid`
    );
  });
});

test('keamanan: tidak ada DOM API berbahaya di seluruh modul JS', () => {
  const dilarang = [
    'innerHTML',
    'outerHTML',
    'insertAdjacentHTML',
    'document.write',
    'eval(',
    'new Function',
  ];
  const ditemukan = [];
  dilarang.forEach((api) => {
    if (allModulesTanpaKomentar.includes(api)) ditemukan.push(api);
  });
  assert.deepEqual(ditemukan, [], `DOM API berbahaya dipakai: ${ditemukan.join(', ')}`);
});

test('keamanan: tidak ada event handler inline atau URL javascript: di index.html', () => {
  const inline = [...doc.querySelectorAll('*')].filter((el) =>
    Array.from(el.attributes).some((attr) => /^on[a-z]+$/i.test(attr.name))
  );
  assert.equal(inline.length, 0, 'event handler inline ditemukan');

  const javascriptUrls = [...doc.querySelectorAll('[href], [src]')].filter((el) => {
    const value = el.getAttribute('href') || el.getAttribute('src') || '';
    return value.trim().toLowerCase().startsWith('javascript:');
  });
  assert.equal(javascriptUrls.length, 0, 'URL javascript: ditemukan');
});

test('keamanan: modul JS tidak menyimpan data di peramban', () => {
  assert.ok(
    !allModulesTanpaKomentar.includes('localStorage'),
    'localStorage tidak boleh dipakai'
  );
  assert.ok(
    !allModulesTanpaKomentar.includes('sessionStorage'),
    'sessionStorage tidak boleh dipakai'
  );
});

test('kode: seluruh kelas literal di modul JS sudah terkompilasi ke output.css', () => {
  const classLiterals = [];

  // Semua string literal pada sisi kanan .className = ...; termasuk ternary.
  const polaClassName = /\.className\s*=\s*([\s\S]*?);/g;
  let match = polaClassName.exec(allModuleSource);
  while (match) {
    const literals = match[1].match(/'([^']*)'/g) || [];
    literals.forEach((literal) => {
      const value = literal.slice(1, -1);
      // RHS ternary bisa memuat string kondisi seperti 'success'/'error';
      // hanya ambil literal yang berbentuk daftar kelas.
      if (/\s/.test(value) || value.includes('-') || value.includes(':')) {
        classLiterals.push(value);
      }
    });
    match = polaClassName.exec(allModuleSource);
  }

  const polaClassList = /classList\.(?:add|remove|toggle)\('([^']+)'\)/g;
  match = polaClassList.exec(allModuleSource);
  while (match) {
    if (/^[a-z0-9:\/\[\]\.%#-]+$/i.test(match[1])) classLiterals.push(match[1]);
    match = polaClassList.exec(allModuleSource);
  }

  const polaKonstanta = /const\s+[A-Z_]+\s*=\s*\n?\s*'([^']+)'/g;
  match = polaKonstanta.exec(script);
  while (match) {
    const nilai = match[1];
    // Nilai yang bukan kelas utility, misalnya path berkas lokal.
    if (/\.(json|svg|png|jpe?g|webp|css|js|html)$/i.test(nilai)) {
      match = polaKonstanta.exec(script);
      continue;
    }
    if (/^[a-z0-9\s:\/\[\]\.\-%#()-]+$/i.test(nilai) && nilai.includes('-')) {
      classLiterals.push(nilai);
    }
    match = polaKonstanta.exec(script);
  }

  assert.ok(classLiterals.length >= 5, `hanya ${classLiterals.length} literal kelas ditemukan`);

  const hilang = new Set();
  classLiterals.forEach((literal) => {
    literal
      .split(/\s+/)
      .filter(Boolean)
      .forEach((token) => {
        if (!/^[a-z0-9:\/\[\]\.%!#-]+$/i.test(token)) return;
        if (!cssClasses.has(token)) hilang.add(token);
      });
  });

  assert.deepEqual([...hilang], [], `kelas belum terkompilasi: ${[...hilang].join(', ')}`);
});

test('rubrik: script.js memakai template literal untuk menyusun tampilan dinamis', () => {
  const templateLiterals = script.match(/`[^`]*\$\{[^`]*`/g) || [];

  assert.ok(
    templateLiterals.length >= 10,
    `hanya ${templateLiterals.length} template literal; minimal satu sudah diwajibkan rubrik`
  );

  // Template literal harus menyisipkan nilai, bukan sekadar string statis.
  const dinamis = templateLiterals.filter((literal) => /\$\{[^}]+\}/.test(literal));
  assert.ok(dinamis.length >= 10, 'template literal harus menyisipkan nilai dinamis');
});

test('rubrik: script.js memakai minimal satu array method dari daftar rubrik', () => {
  const methods = ['forEach(', '.map(', '.filter(', '.find(', '.reduce('];
  const dipakai = methods.filter((method) => script.includes(method));

  assert.ok(dipakai.length >= 1, 'minimal satu array method wajib dipakai');
  assert.ok(dipakai.includes('.map('), 'pemetaan data Jikan memakai array method map');
  assert.ok(dipakai.includes('.filter('), 'penyaringan katalog memakai array method filter');
});

test('kode: fetch hanya menuju endpoint Jikan yang ditentukan', () => {
  const urls = script.match(/https?:\/\/[^'"`\s)]+/g) || [];
  const asing = urls.filter((url) => !url.startsWith('https://api.jikan.moe/'));

  assert.deepEqual(
    asing,
    [],
    `URL asing ditemukan: ${asing.join(', ')}`
  );
});

test('struktur: urutan script index.html memuat modul sesuai kontrak', () => {
  const sources = [...doc.querySelectorAll('script[src]')].map((el) =>
    el.getAttribute('src')
  );

  assert.deepEqual(sources, [
    'config.js',
    'api-client.js',
    'session.js',
    'account-ui.js',
    'collection.js',
    'creator.js',
    'script.js',
  ]);
});
