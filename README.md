# FlipPlay — The Vibe Grid

Katalog penemuan anime yang bisa disaring berdasarkan **aura** (suasana), bukan hanya
genre. Data diambil dari **Jikan API v4** ([jikan.moe](https://jikan.moe)), API publik
untuk data anime dari MyAnimeList. Bila Jikan API tidak dapat dijangkau, FlipPlay
menampilkan **katalog contoh lokal** (disimpan di proyek sebagai JSON + aset poster
Sendiri) dan selalu menyatakan dengan jujur bahwa data tersebut bukan data live.

FlipPlay adalah tugas Praktikum **Modul 2 — JavaScript Fundamentals & DOM Manipulation**.
Seluruh antarmuka dibuat dari HTML, Tailwind CSS v4, dan JavaScript murni (tanpa framework).

---

## 1. Instalasi

Prasyarat:

| Kebutuhan | Versi | Catatan |
| --- | --- | --- |
| Node.js | 20 atau lebih baru | `node --test` dan jsdom butuh Node modern |
| npm | ikut Node.js | dipakai untuk build dan tes |

Langkah:

```bash
cd flipplay
npm install
```

`npm install` memasang dua hal:

- **dependency** — `tailwindcss` + `@tailwindcss/cli` (kompilasi CSS).
- **devDependency** — `jsdom` (dipakai hanya oleh `npm test`, tidak ikut ke hasil build).

## 2. Cara menjalankan

```bash
# 1. Kompilasi CSS (sekali, atau setiap kali kelas Tailwind berubah)
npm run build

# 2. Jalankan server statis tanpa dependensi
npm start
```

Lalu buka **<http://localhost:8080>**.

> Penting: halaman **tidak boleh** dibuka langsung lewat `file://`
> (double-klik `src/index.html`). Pada origin `file://` permintaan ke
> `https://api.jikan.moe` ditolak kebijakan CORS, dan berkas katalog cadangan
> lokal (`src/data/fallback-anime.json`) juga tidak bisa dibaca — sehingga katalog
> benar-benar kosong. Selalu pakai `npm start` atau server statis lain
> (mis. `python3 -m http.server -d src 8080`).

Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm run build` | Menghasilkan `src/output.css` dari `src/main.css` + `src/index.html` + `src/script.js` |
| `npm run dev` | Same as build, tetapi memantau perubahan file dan mengompilasi ulang otomatis |
| `npm start` | Server statis untuk `src/` di `http://localhost:8080` (ubah port dengan `PORT=3000 npm start`) |
| `npm test` | Menjalankan seluruh tes otomatis (63 pemeriksaan, tanpa akses jaringan) |

## 3. Struktur file

```
flipplay/
├── package.json            # skrip npm + dependency
├── package-lock.json
├── README.md               # dokumen ini
├── src/
│   ├── index.html          # struktur halaman + <template> untuk card/status
│   ├── script.js           # seluruh logika aplikasi (IIFE, tanpa global liar)
│   ├── main.css            # sumber Tailwind + token tema + aturan khusus
│   ├── output.css          # hasil kompilasi Tailwind (hasil dari npm run build)
│   ├── data/
│   │   └── fallback-anime.json # katalog contoh lokal (12 entri, bentuk data Jikan)
│   └── image/              # ilustrasi kategori (SVG lokal)
│       ├── anime.svg       # aura High Energy (hero)
│       ├── drama.svg       # aura Melancholy (hero)
│       ├── manga.svg       # aura Binge Mode (hero)
│       ├── light-novel.svg # ilustrasi dekoratif footer
│       ├── favicon.svg     # ikon halaman
│       └── poster/         # poster ilustrasi lokal untuk katalog contoh
│           ├── placeholder.svg  # poster cadangan saat gambar live gagal
│           └── <12 judul>.svg    # satu ilustrasi per entri katalog contoh
├── tests/
│   ├── helpers/
│   │   └── app-harness.mjs # harness jsdom: memuat index.html + script.js, fetch tiruan
│   ├── static.test.mjs     # pemeriksaan struktur, aset, keamanan, rubrik
│   ├── katalog.test.mjs    # fetch, render, loading, error, 429, retry, load more
│   ├── fallback.test.mjs   # katalog cadangan lokal, poster lokal, honesty banner
│   ├── filter.test.mjs     # Unified Search + Aura-Based Discovery
│   ├── formulir.test.mjs   # validasi form kontak
│   └── navbar.test.mjs     # navbar mobile
└── tools/
    ├── serve.mjs           # server statis tanpa dependensi (dipakai npm start)
    └── generate-posters.mjs # pembuat src/data/fallback-anime.json + poster SVG
```

Catatan aset gambar: ilustrasi di `src/image/` **hanya** dipakai sebagai gambar kategori
di bagian hero. Poster anime pada kartu katalog **tidak** memakai aset hero tersebut:
- pada data **live**, poster diambil dari `cdn.myanimelist.net`, dan bila gagal dimuat
  diganti `src/image/poster/placeholder.svg` (pengecualian ini hanya terjadi sekali,
  jadi tidak ada loop handler `error`);
- pada data **contoh lokal**, poster memakai ilustrasi SVG di `src/image/poster/`
  yang dibuat khusus untuk proyek ini.

Poster lokal itu adalah **ilustrasi orisinal, bukan poster resmi**, dan setiap
ilustrasi mencantumkan keterangan "ILUSTRASI LOKAL · BUKAN POSTER RESMI" di dalamnya.
Berkas `src/data/fallback-anime.json` dan seluruh poster dapat dibuat ulang dengan:

```bash
node tools/generate-posters.mjs
```

## 4. Fitur

1. **Katalog dari Jikan API** — `fetch` ke `GET /v4/anime` dengan `sfw=true`,
   `order_by=members`, `sort=desc`, `limit=25`, `page=1`. Data dinormalisasi
   sebelum ditampilkan.
2. **Katalog cadangan lokal** — bila Jikan API tidak dapat dijangkau, katalog
   contoh lokal (`src/data/fallback-anime.json`) langsung dipakai. Pencarian,
   filter aura, dan badge tetap bekerja pada data contoh.
3. **Indikator sumber data yang jujur** — banner amber muncul selama katalog
   memakai data contoh lokal dan selalu menyatakan bahwa data itu **bukan** data
   live dari Jikan API, beserta penyebab gagalnya dan tombol **Coba lagi**.
   Saat data live berhasil masuk, banner disembunyikan dan tiap kartu contoh
   lokal diberi label "Data contoh lokal".
4. **Loading state** — kerangka kartu (skeleton) tampil hanya selama pemuatan
   benar-benar berjalan, dan hilang begitu ada data (live maupun contoh lokal).
5. **Error state** — pesan error berbahasa Indonesia, per jenis kegagalan
   (jaringan, timeout, HTTP 429, HTTP 5xx, JSON rusak, bentuk data salah), plus tombol
   **Coba lagi**. Tidak ada retry otomatis: pengguna yang memutuskan kapan mencoba lagi.
   Panel error ini hanya muncul bila **tidak ada data sama sekali** (live dan
   cadangan lokal sama-sama gagal).
6. **Muat lebih banyak** — mengambil halaman berikutnya dan menggabungkannya tanpa
   menggandakan `mal_id` yang sama. Nonaktif saat katalog memakai data contoh lokal.
7. **Unified Search** — memfilter judul (dan judul Inggris) secara *real-time* saat
   mengetik. Tidak pernah memicu request baru.
8. **Aura-Based Discovery** — tombol filter aura yang menyaring katalog yang sudah dimuat.
9. **Badge aura pada kartu** — memakai aturan yang sama persis dengan filter, jadi
   badge tidak pernah menampilkan aura yang tidak didukung data.
10. **Navbar mobile** — tombol hamburger pada layar kecil: buka/tutup, tombol Escape
    menutup dan mengembalikan fokus, memilih tautan menutup, dan menu menutup otomatis
    saat lebar layar melewati 768 px.
11. **Form kontak** — validasi *per-field* (Modul 2) dengan pesan error per input,
    `aria-invalid`, `aria-describedby`, dan ringkasan status. **Form ini simulasi.**
12. **Aksesibilitas** — skip link, `aria-pressed` pada tombol aura, live region
    (`role="status"`, `aria-live="polite"`), fokus yang terlihat, dan penghormatan
    `prefers-reduced-motion`.

### Alur pemuatan katalog

```
                 ┌─ (1) baca src/data/fallback-anime.json  ← request lokal terpisah
                 │        └─ gagal? → lanjut ke (2)
                 │
mulai ──────────┤
                 └─ (2) request Jikan API page 1 (timeout 8 detik)
                          ├─ sukses → katalog contoh DITUKAR dengan data live
                          │           (bukan digabung → tidak ada kartu dobel),
                          │           banner sumber data disembunyikan,
                          │           tombol "Muat lebih banyak" aktif
                          └─ gagal  → katalog contoh lokal tetap dipakai,
                                      banner menjelaskan penyebabnya + tombol
                                      "Coba lagi"
```

Berkas katalog cadangan dibaca lewat **permintaan sendiri** ke
`data/fallback-anime.json` di server statis — bukan ke `api.jikan.moe` — sehingga
katalog contoh tetap bisa dipakai walau jaringan ke luar sepenuhnya mati
(asal aplikasi dijalankan lewat `npm start`, bukan `file://`).

### Aturan aura

Aura ditentukan dari data anime yang benar-benar ada. Nilai `null` (mis. skor belum
diketahui) **tidak pernah** dianggap memenuhi syarat numerik, dan pencocokan
genre/theme bersifat persis (bukan *substring*) agar tidak terjadi false positive.

| Aura | Syarat (semua harus terpenuhi) |
| --- | --- |
| **Semua** | Selalu lolos; tidak ada penyaringan. |
| **High Energy** | `score >= 8` **dan** genre termasuk `Action`, `Adventure`, atau `Sports`. |
| **Melancholy** | Tema `Tragedy`, **atau** genre `Drama` **dan** tema `Psychological`, `School`, atau `Realistic`. |
| **Binge Mode** | `episodes >= 24` **dan** status `Finished Airing`. |

Tata letak katalog memakai `grid` responsif (1 / 2 / 3 kolom) dan ilustrasi kategori
memakai `aspect-ratio` + `width`/`height` sehingga tidak ada pergeseran layout saat
gambar dimuat.

### Perilaku form kontak (form demo)

Formulir di bagian **Kontak** adalah **simulasi tampilan**, bukan formulir nyata:

- Tidak ada request jaringan saat form dikirim (`event.preventDefault()`).
- Tidak ada `localStorage` / `sessionStorage`; isi formulir tidak disimpan.
- Isi nama/email/pesan tidak dicetak ke konsol.
- Validasi per field: nama minimal 2 karakter, email harus berbentuk
  `nama@email.com`, pesan minimal 10 karakter (semua setelah `trim`).
- Pesan error per field muncul saat submit, hilang otomatis ketika isian diperbaiki,
  dan fokus diarahkan ke field pertama yang tidak valid.
- Jika valid, form dikosongkan dan muncul status jujur: *"Validasi selesai. Ini form
  demo: pesan tidak dikirim ke server dan tidak disimpan di peramban."*

### Keterbatasan API

- **Rate limit.** Jikan membatasi **3 request/detik** dan **60 request/menit**.
  FlipPlay memberi jeda **1 detik** antar request dan **tidak pernah** melakukan retry
  otomatis, sehingga satu klik “Muat lebih banyak” tidak akan melewati batas tersebut.
  Saat server membalas **HTTP 429**, aplikasi menampilkan pesan rate limit (besertikan
  saran `Retry-After` bila header itu dikirim) dan menunggu pengguna menekan
  “Coba lagi”.
- **Timeout.** Setiap request ke Jikan dibatasi **8 detik** oleh `AbortController`;
  lewat dari itu dianggap gagal dengan pesan timeout. Permintaan ke berkas katalog
  cadangan lokal dibatasi 5 detik.
- **CORS & origin.** Permintaan hanya boleh berjalan dari origin HTTP(S), bukan
  `file://`. Buka halaman lewat `npm start`.
- **Tanpa autentikasi.** Jikan tidak memakai API key, tetapi juga tidak menyediakan
  data privat. Parameter `sfw=true` dipakai agar hanya judul yang aman untuk далеh
  yang muncul.
- **Data bisa berubah.** Skor, jumlah episode, dan status tayang berasal dari
  MyAnimeList lewat Jikan, sehingga bisa berbeda dari satu waktu ke waktu lain.
- **Poster dari pihak ketiga.** URL poster live adalah `cdn.myanimelist.net`; bila
  gagal dimuat, kartu otomatis memakai `src/image/poster/placeholder.svg`
  (bukan gambar rusak), dan penggantian itu hanya terjadi sekali.
- **Katalog contoh lokal bukan data MyAnimeList.** `src/data/fallback-anime.json`
  berisi 12 entri contoh dengan `mal_id` fiktif (90001–90012) dan `url: null`
  (tidak ada tautan detail yang dikarang), serta skor/episode/status yang dibulatkan
  untuk keperluan demonstrasi filter aura. Aplikasi selalu menyatakan hal ini lewat
  banner sumber data.
- **Verifikasi API asli belum dilakukan dari lingkungan build.** Saat proyek ini
  diselesaikan, `curl https://api.jikan.moe/v4/anime?limit=1` dari lingkungan tersebut
  **timeout** (tidak ada akses keluar ke domain itu). Karena itu jalur **live**
  diverifikasi di browser sungguhan memakai respons tiruan (CDP `Fetch`), sedangkan
  jalur **fallback lokal** diverifikasi penuh di browser nyata. Keandalan kode
  terhadap *respons* Jikan sudah diuji, tetapi keberhasilan koneksi ke Jikan
  **belum pernah diverifikasi langsung** dan harus dicoba manual saat demo.

## 5. Pengujian

```bash
npm test
```

Tes memakai runner bawaan Node (`node --test`) dan **jsdom**: `src/index.html` dimuat
sungguhan, `src/script.js` dievaluasi di dalam DOM, dan `fetch` diganti fetch tiruan
sehingga tidak ada dependensi pada jaringan.

Cakupan tes:

| Berkas | Cakupan |
| --- | --- |
| `tests/static.test.mjs` | ID, `data-*`, target ARIA, `label[for]`, anchor internal, aset gambar, ketersediaan kelas Tailwind di `output.css`, larangan `innerHTML`/`eval`, dan syarat rubrik (template literal + array method). |
| `tests/katalog.test.mjs` | Render kartu, loading state, katalog contoh lokal saat Jikan gagal, panel error + “Coba lagi” ketika live **dan** cadangan gagal, HTTP 429 tanpa retry otomatis, JSON rusak, bentuk data salah, “Muat lebih banyak” + deduplikasi, jeda antar request, penolakan URL tidak aman. |
| `tests/fallback.test.mjs` | Katalog cadangan lokal (isi, poster lokal, banner kejujuran), file fallback dibaca dari URL lokal, keberadaan berkas poster di disk, penggantian poster rusak **sekali saja** (tanpa loop), pencarian + aura pada data fallback, skeleton hilang setelah muat, pesan “katalog kosong” hanya setelah pemuatan selesai, dan bebas exception di jalur live maupun fallback. |
| `tests/filter.test.mjs` | Pencarian real-time, pencocokan judul Inggris, tombol reset, kombinasi dengan aura, badge aura, empty state. |
| `tests/formulir.test.mjs` | Validasi per field, pesan error, fokus field pertama, isi form dikosongkan, tidak ada request/penyimpanan/bocoran ke konsol. |
| `tests/navbar.test.mjs` | Buka/tutup menu, sinkronisasi ARIA, Escape + fokus, pemilihan tautan, breakpoint desktop. |

Hasil terakhir pada lingkungan build: **63 pemeriksaan, 63 lulus, 0 gagal**.

Yang **tidak** diuji otomatis: jalur *timeout* (butuh 8 detik nyata), perilaku visual
(tautan layar, kontras, animasi), dan integrasi nyata dengan Jikan API.

Pemeriksaan di browser sungguhan (Chrome via CDP) yang sudah dijalankan pada
lingkungan build ini:

| Yang diperiksa | Hasil |
| --- | --- |
| Kartu ter-render saat Jikan tidak terjangkau | 12 kartu muncul (bukan skeleton) |
| Poster fallback benar-benar dimuat | 12/12 poster punya `naturalWidth > 0` setelah halaman digulir |
| Banner kejujuran sumber data | tampil, menyebut “bukan data live dari Jikan API” + penyebab |
| Jalur live (respons tiruan via CDP `Fetch`) | 6 kartu live, banner hilang, label “Data contoh lokal” hilang, tautan detail aktif |
| Poster live gagal dimuat (CDN diblokir) | diganti `image/poster/placeholder.svg`, tanpa loop handler |
| Pencarian + aura di browser | 12 → 1 (cari) → 12 (reset) → 6 (aura) → 12 (semua) |
| Exception / error konsol | tidak ada (setelah favicon ditambahkan) |
| Responsif 320 / 375 / 768 / 1024 / 1440 px | kolom 1/1/2/3/3, **tanpa overflow horizontal**, poster tetap termuat |

## 6. Checklist demo

1. `npm install` → `npm run build` → `npm start` → buka <http://localhost:8080>.
2. Cek cepat koneksi API: buka <https://api.jikan.moe/v4/anime?limit=1> di tab lain.
   Bila gagal/429, siapkan tangkapan layar mock dan jelaskan apa yang terjadi.
3. Hero: tunjukkan tiga ilustrasi kategori (High Energy, Melancholy, Binge Mode).
4. Unified Search: ketik judul → kartu tersaring real-time, hitungan berubah,
   tidak ada request baru (buka DevTools → Network).
5. Aura-Based Discovery: klik tiap aura → badge pada kartu konsisten, `aria-pressed` berubah.
6. Offline: aktifkan Offline di DevTools → muat ulang → katalog **tetap tampil** dari
   data contoh lokal + banner kejujuran + tombol “Coba lagi” → online-kan → klik
   “Coba lagi” → katalog berganti ke data live dan banner hilang.
7. Navbar mobile: perkecil jendela < 768 px → buka menu → Escape (fokus kembali) →
   pilih tautan (menu tertutup).
8. Form kontak: submit kosong → tiga pesan error + fokus ke Nama → isi tidak valid →
   perbaiki → submit valid → pesan jujur + form kosong.
9. “Muat lebih banyak”: kartu bertambah, tidak ada duplikat (butuh data live).
10. Tunjukkan `src/script.js`: `fetch`, `addEventListener`, `map`/`filter`, state
    loading/error, validasi per field, dan template literal.

## 7. Lisensi dan kredit

Kode proyek ini dibuat khusus untuk Praktikum Modul 2. Data anime yang tampil saat
Jikan API dapat dijangkau berasal dari Jikan API (MyAnimeList) dan tetap milik
pemiliknya. Poster pada `src/image/poster/` adalah **ilustrasi SVG orisinal** yang
dibuat khusus untuk proyek ini — bukan poster resmi. `src/data/fallback-anime.json`
adalah data contoh buatan proyek, bukan hasil unduhan dari MyAnimeList.
