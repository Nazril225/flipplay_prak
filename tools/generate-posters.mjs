/**
 * Pembuat aset katalog cadangan FlipPlay.
 *
 * Menjalankan:
 *   node tools/generate-posters.mjs
 *
 * Hasil:
 *   1. src/data/fallback-anime.json  -> katalog contoh lokal (bentuk mentah Jikan)
 *   2. src/image/poster/*.svg         -> poster ilustrasi orisinal untuk tiap judul
 *
 * CATATAN PENTING:
 * - Poster di sini adalah ILUSTRASI SVG ORISINAL yang dibuat proyek ini.
 *   Poster itu BUKAN poster resmi, bukan hasil unduhan dari MyAnimeList, dan
 *   tidak memakai URL gambar eksternal.
 * - Data di fallback-anime.json adalah CONTOH untuk demo, bukan hasil live
 *   dari Jikan API. Nilai skor/episode adalah pembulatan kasar untuk keperluan
 *   demonstrasi fitur pencarian dan filter aura.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DATA_DIR = path.join(SRC, 'data');
const POSTER_DIR = path.join(SRC, 'image', 'poster');

const GENERATED_AT = '2026-10-22';

/**
 * Katalog contoh lokal.
 * mal_id memakai rentang 90001+ (identIFIER contoh) supaya tidak pernah
 * disalahartikan sebagai record resmi MyAnimeList. url dibiarkan null
 * karena tautan detail hanya boleh menunjuk halaman yang benar-benar ada.
 */
const CATALOG = [
  {
    slug: 'one-piece',
    mal_id: 90001,
    title: 'One Piece',
    title_english: 'One Piece',
    year: 1999,
    status: 'Currently Airing',
    score: 8.7,
    episodes: null,
    genres: ['Action', 'Adventure', 'Fantasy'],
    themes: ['Big Journey'],
    synopsis:
      'Monkey D. Luffy berlayar dengan krunya untuk mencari harta besar yang disebut One Piece.',
    palette: ['#0b4f63', '#22d3ee'],
  },
  {
    slug: 'frieren',
    mal_id: 90002,
    title: 'Frieren: Beyond Journey’s End',
    title_english: 'Frieren',
    year: 2023,
    status: 'Finished Airing',
    score: 9.0,
    episodes: 28,
    genres: ['Action', 'Adventure', 'Drama'],
    themes: ['Fantasy', 'Iyashikei'],
    synopsis:
      'Elf yang sudah mengalahkan raja demon menelusuri perjalanan manusia yang ia nikmati.',
    palette: ['#1e3a8a', '#7c3aed'],
  },
  {
    slug: 'jujutsu-kaisen',
    mal_id: 90003,
    title: 'Jujutsu Kaisen',
    title_english: 'Jujutsu Kaisen',
    year: 2020,
    status: 'Finished Airing',
    score: 8.6,
    episodes: 24,
    genres: ['Action', 'Fantasy'],
    themes: ['School', 'Super Power'],
    synopsis:
      'Yuji Itadori menjadi wadah kutukan dan masuk dunia jurus kutukan bersama gurunya.',
    palette: ['#7f1d1d', '#f97316'],
  },
  {
    slug: 'kimi-no-iru-machi',
    mal_id: 90004,
    title: 'Kimi no Iru Machi',
    title_english: 'A Town Where You Live',
    year: 2013,
    status: 'Finished Airing',
    score: 8.4,
    episodes: 26,
    genres: ['Drama', 'Romance', 'Slice of Life'],
    themes: ['Tragedy', 'Iyashikei'],
    synopsis:
      'Yuzuki pindah ke kota kecil tempat dua remaja menemukan kehidupan baru.',
    palette: ['#9d174d', '#fb7185'],
  },
  {
    slug: 'hikaru-no-go',
    mal_id: 90005,
    title: 'Hikaru no Go',
    title_english: 'Hikaru no Go',
    year: 2002,
    status: 'Finished Airing',
    score: 7.9,
    episodes: 12,
    genres: ['Drama', 'Slice of Life'],
    themes: ['Psychological', 'School'],
    synopsis:
      'Hikaru menemukan papan Go di kelas dan tanpa sengaja memanggil hantu yang ingin bermain.',
    palette: ['#14532d', '#84cc16'],
  },
  {
    slug: 'kuroko-no-basket',
    mal_id: 90006,
    title: 'Kuroko no Basket',
    title_english: 'Kuroko’s Basketball',
    year: 2012,
    status: 'Currently Airing',
    score: 8.2,
    episodes: 10,
    genres: ['Sports'],
    themes: ['Team Sports'],
    synopsis:
      'Kuroko yang nyaris tak terlihat konsisten bermain basket untuk memancing tim lawan yang ingin menang.',
    palette: ['#7c2d12', '#fbbf24'],
  },
  {
    slug: 'hunter-x-hunter',
    mal_id: 90007,
    title: 'Hunter x Hunter',
    title_english: 'Hunter x Hunter',
    year: 2011,
    status: 'Finished Airing',
    score: 9.1,
    episodes: 148,
    genres: ['Action', 'Adventure'],
    themes: ['Dangerous', 'Game'],
    synopsis:
      'Gon mencari ayahnya dan bercita-cita menjadi Hunter termulia sepanjang perjalanan panjang.',
    palette: ['#064e3b', '#14b8a6'],
  },
  {
    slug: 'clannad',
    mal_id: 90008,
    title: 'Clannad',
    title_english: 'Clannad',
    year: 2007,
    status: 'Finished Airing',
    score: 8.3,
    episodes: 26,
    genres: ['Drama', 'Romance', 'Supernatural'],
    themes: ['School', 'Visual Arts'],
    synopsis:
      'Kehidupan sekolah SMA Kotobuki berubah karena seorang gadis misterius yang menghilang.',
    palette: ['#312e81', '#a5b4fc'],
  },
  {
    slug: 'steins-gate',
    mal_id: 90009,
    title: 'Steins;Gate',
    title_english: 'Steins;Gate',
    year: 2011,
    status: 'Finished Airing',
    score: 9.0,
    episodes: 24,
    genres: ['Sci-Fi', 'Thriller'],
    themes: ['Psychological', 'Time Travel'],
    synopsis:
      'Sekelompok teman menemukan cara mengirim pesan ke masa lalu dan tanpa sengaja mengubah sejarah.',

    palette: ['#111827', '#06b6d4'],
  },
  {
    slug: 'fullmetal-alchemist',
    mal_id: 90010,
    title: 'Fullmetal Alchemist: Brotherhood',
    title_english: 'Fullmetal Alchemist: Brotherhood',
    year: 2009,
    status: 'Finished Airing',
    score: 9.2,
    episodes: 64,
    genres: ['Action', 'Adventure', 'Fantasy'],
    themes: ['Military'],
    synopsis:
      'Dua kakak berakira mencari Batu Filsuf untuk kembali menjadi manusia utuh.',
    palette: ['#78350f', '#f59e0b'],
  },
  {
    slug: 'mushishi',
    mal_id: 90011,
    title: 'Mushishi',
    title_english: 'Mushishi',
    year: 2005,
    status: 'Finished Airing',
    score: 8.6,
    episodes: 26,
    genres: ['Drama', 'Slice of Life'],
    themes: ['Psychological', 'Iyashikei'],
    synopsis:
      'Ginko, yang kehilangan pengecapan, bekerja sebagai seorang mushi yang menyingkirkan makhluk aneh.',
    palette: ['#134e4a', '#5eead4'],
  },
  {
    slug: 'toradora',
    mal_id: 90012,
    title: 'Toradora!',
    title_english: 'Toradora!',
    year: 2008,
    status: 'Finished Airing',
    score: 8.2,
    episodes: 25,
    genres: ['Comedy', 'Romance', 'Slice of Life'],
    themes: ['School'],
    synopsis:
      'Taiga yang canggung dan Ryuuji yang hangat memproses hubungan yang berlawanan arah.',
    palette: ['#be123c', '#fb923c'],
  },
];

const FALLBACK_NOTE =
  'Data contoh lokal untuk demo FlipPlay. Bukan hasil live dari Jikan API: skor, ' +
  'jumlah episode, dan status tayang dibulatkan untuk keperluan demonstrasi ' +
  'pencarian serta filter aura.';

/** Mengubah teks menjadi daftar baris yang muat dalam lebar tertentu. */
function wrapText(text, maxChars, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  words.forEach((word) => {
    const candidate = current ? `${current} ${word}` : word;

    if (candidate.length <= maxChars) {
      current = candidate;
      return;
    }

    if (current) lines.push(current);
    current = word;
  });

  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s,.;:!?…-]+$/, '')}…`;
    return kept;
  }

  return lines;
}

/** MengEscapes karakter khusus XML agar aman di dalam <text>. */
function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Membuat poster SVG (ilustrasi orisinal) untuk satu judul. */
function buildPoster(entry) {
  const [from, to] = entry.palette;
  const lines = wrapText(entry.title, 16, 4);
  const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
  const titleSize = longest <= 11 ? 44 : longest <= 15 ? 36 : longest <= 19 ? 30 : 25;
  const lineHeight = Math.round(titleSize * 1.2);
  const blockHeight = lines.length * lineHeight;
  const titleTop = 300 - Math.round(blockHeight / 2) + Math.round(titleSize * 0.8);

  const titleNodes = lines
    .map(
      (line, index) =>
        `<text x="200" y="${titleTop + index * lineHeight}" text-anchor="middle" ` +
        `font-family="Verdana, Geneva, sans-serif" font-size="${titleSize}" font-weight="bold" ` +
        `fill="#ffffff">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  const genreText = entry.genres.slice(0, 3).join(' • ');
  const subtitle = entry.title_english !== entry.title ? entry.title_english : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600" role="img" aria-label="Ilustrasi lokal untuk ${escapeXml(entry.title)}">
  <title>Ilustrasi lokal — ${escapeXml(entry.title)}</title>
  <defs>
    <linearGradient id="latar" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
    <linearGradient id="geser" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.45"/>
    </linearGradient>
  </defs>

  <rect width="400" height="600" fill="url(#latar)"/>
  <circle cx="330" cy="86" r="120" fill="#ffffff" opacity="0.10"/>
  <circle cx="330" cy="86" r="74" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="3"/>
  <circle cx="66" cy="176" r="46" fill="#ffffff" opacity="0.08"/>
  <path d="M0 452 L400 372 L400 600 L0 600 Z" fill="#ffffff" opacity="0.06"/>
  <rect x="150" y="196" width="100" height="100" rx="24" fill="#000000" opacity="0.18"/>
  <path d="M190 222 L246 246 L190 270 Z" fill="#ffffff" opacity="0.85"/>

  <rect x="24" y="440" width="352" height="1" fill="#ffffff" opacity="0.28"/>
  <text x="200" y="470" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="15" font-weight="bold" fill="#ffffff" opacity="0.92">${escapeXml(genreText)}</text>
  <text x="200" y="494" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="13" fill="#ffffff" opacity="0.78">${escapeXml(`${entry.year} • ${entry.status === 'Finished Airing' ? 'Selesai tayang' : 'Sedang tayang'}`)}</text>
  ${
    subtitle
      ? `<text x="200" y="518" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="12" fill="#ffffff" opacity="0.66">${escapeXml(subtitle)}</text>`
      : ''
  }

  <text x="200" y="566" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="12" font-weight="bold" fill="#ffffff" opacity="0.9">ILUSTRASI LOKAL · BUKAN POSTER RESMI</text>
  <text x="200" y="584" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="10" fill="#ffffff" opacity="0.7">FlipPlay • The Vibe Grid</text>

  ${titleNodes}

  <rect width="400" height="600" fill="url(#geser)"/>
</svg>
`;
}

/** Poster generik untuk gambar live yang gagal dimuat. */
function buildPlaceholder() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600" role="img" aria-label="Poster tidak tersedia">
  <title>Poster tidak tersedia</title>
  <defs>
    <linearGradient id="latar" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b2a3a"/>
      <stop offset="100%" stop-color="#155e75"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#latar)"/>
  <circle cx="200" cy="230" r="120" fill="#ffffff" opacity="0.06"/>
  <circle cx="200" cy="230" r="78" fill="none" stroke="#7dd3c8" stroke-opacity="0.55" stroke-width="4"/>
  <path d="M180 196 L246 230 L180 264 Z" fill="#f4c97a"/>
  <text x="200" y="392" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="26" font-weight="bold" fill="#ffffff">Poster tidak</text>
  <text x="200" y="426" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="26" font-weight="bold" fill="#ffffff">tersedia</text>
  <text x="200" y="466" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="14" fill="#ffffff" opacity="0.75">Ilustrasi cadangan lokal FlipPlay</text>
  <text x="200" y="566" text-anchor="middle" font-family="Verdana, Geneva, sans-serif" font-size="12" font-weight="bold" fill="#ffffff" opacity="0.85">BUKAN POSTER RESMI</text>
</svg>
`;
}

function toJikanShape(entry) {
  const poster = `image/poster/${entry.slug}.svg`;

  return {
    mal_id: entry.mal_id,
    title: entry.title,
    title_english: entry.title_english,
    images: {
      jpg: {
        image_url: poster,
        large_image_url: poster,
        small_image_url: poster,
      },
    },
    type: 'TV',
    year: entry.year,
    status: entry.status,
    score: entry.score,
    episodes: entry.episodes,
    genres: entry.genres.map((name, index) => ({ mal_id: index + 1, name })),
    themes: entry.themes.map((name, index) => ({ mal_id: index + 1, name })),
    synopsis: entry.synopsis,
    url: null,
  };
}

mkdirSync(DATA_DIR, { recursive: true });
mkdirSync(POSTER_DIR, { recursive: true });

const payload = {
  meta: {
    source: 'fallback-lokal',
    description:
      'Katalog contoh lokal FlipPlay yang dipakai saat Jikan API tidak dapat dijangkau.',
    note: FALLBACK_NOTE,
    generated_at: GENERATED_AT,
    poster_credit:
      'Poster adalah ilustrasi SVG orisinal proyek FlipPlay, bukan poster resmi.',
  },
  pagination: {
    last_visible_page: 1,
    has_next_page: false,
    items: { count: CATALOG.length, total: CATALOG.length, per_page: 25 },
  },
  data: CATALOG.map(toJikanShape),
};

writeFileSync(
  path.join(DATA_DIR, 'fallback-anime.json'),
  `${JSON.stringify(payload, null, 2)}\n`,
  'utf8'
);

CATALOG.forEach((entry) => {
  writeFileSync(path.join(POSTER_DIR, `${entry.slug}.svg`), buildPoster(entry), 'utf8');
});

writeFileSync(path.join(POSTER_DIR, 'placeholder.svg'), buildPlaceholder(), 'utf8');

console.log(
  `Selesai: ${CATALOG.length} entri fallback + ${CATALOG.length + 1} poster SVG dibuat.`
);
