# Postman — FlipPlay Modul 4

Folder ini berisi artefak pengujian REST API FlipPlay:

- `FlipPlay-Modul-4.postman_collection.json` — koleksi 20 request (happy path + negative test).
- `FlipPlay-Local.postman_environment.json` — environment lokal tanpa credential.
- `README.md` — panduan ini.

## Prasyarat

- PHP 8.5.11 (disarankan; PHP 8.6 memunculkan warning deprecated dari framework).
- Composer dan ekstensi `pdo_sqlite`.
- Postman Desktop, atau Newman untuk menjalankan dari terminal.
- Database development sudah dimigrasi dan di-seed:

```bash
cd api
php artisan migrate
php artisan db:seed
```

Seeder bersifat idempotent, jadi aman dijalankan berulang.

## Menjalankan Laravel

Dari folder `api/`:

```bash
php artisan serve
```

Jika executable PHP 8.5.11 tidak berada di `PATH`:

```bash
/opt/homebrew/Cellar/php/8.5.11_1/bin/php artisan serve
```

Server berjalan di `http://127.0.0.1:8000`. Biarkan terminal ini tetap terbuka.

Cek cepat:

```bash
curl http://127.0.0.1:8000/api/media
```

## Import Collection

1. Buka Postman Desktop.
2. Klik **Import**.
3. Pilih file `postman/FlipPlay-Modul-4.postman_collection.json`.
4. Klik **Import**.

## Import Environment

1. Klik **Import** lagi.
2. Pilih file `postman/FlipPlay-Local.postman_environment.json`.
3. Klik **Import**.

## Memilih Environment

1. Di pojok kanan atas Postman, buka dropdown environment.
2. Pilih **FlipPlay Local**.
3. Pastikan `baseUrl` bernilai `http://127.0.0.1:8000`.

Jika port Laravel berbeda, ubah nilai `baseUrl` di environment. Jangan mengubah file collection.

## Menjalankan Request

1. Buka folder **Media**.
2. Klik request **GET Daftar Media**.
3. Klik **Send**.
4. Lihat tab **Test Results** di bagian bawah respons.

Jalankan request sesuai urutan folder:

1. **Media** — daftar, detail, tambah, dan ubah media.
2. **Users** — daftar dan detail user.
3. **User Collection** — tambah/hapus koleksi lalu cleanup media uji.
4. **Negative Tests** — skenario gagal.

## Penjelasan Happy Path

| Urutan | Request | Yang diuji |
|---|---|---|
| 1 | GET Daftar Media | Status 200, `data` array, field media lengkap. Menyimpan `mediaId` dan `collectionMediaId`. |
| 2 | GET Detail Media | Status 200, detail sesuai `mediaId`, relasi `users` dan `users_count`. |
| 3 | POST Media Baru | Status 201, media baru dibuat, `createdMediaId` disimpan. |
| 4 | PATCH Media Baru | Status 200, PATCH parsial hanya mengubah `status` dan `score`. |
| 5 | GET Daftar User | Status 200, minimal 2 user, tidak ada `password`/`remember_token`. Menyimpan `userId` dan `secondUserId`. |
| 6 | GET Detail User | Status 200, `media_collection` dimuat sebagai array. |
| 7 | POST Tambah Media ke Koleksi | Status 201, media uji masuk ke koleksi user kedua. |
| 8 | DELETE Media dari Koleksi | Status 204, media uji keluar dari koleksi. |
| 9 | DELETE Media Uji (Cleanup) | Status 204, media uji dihapus sehingga data development kembali seperti semula. |

Catatan: request cleanup diletakkan di akhir folder **User Collection** agar media uji tetap ada saat diuji sebagai koleksi, lalu dihapus paling akhir.

## Penjelasan Negative Test

| No | Skenario | Ekspektasi |
|---|---|---|
| 1 | POST media dengan title kosong | 422, `errors.title` |
| 2 | POST media tanpa field wajib | 422, error untuk `title`, `type`, `genres`, `status`, `release_year` |
| 3 | POST media dengan type tidak valid (`movie`) | 422, `errors.type` |
| 4 | GET media ID 999999 | 404, `message` = `Data tidak ditemukan.` |
| 5 | GET user ID 999999 | 404, `message` = `Data tidak ditemukan.` |
| 6 | POST koleksi dengan user 999999 | 404 |
| 7 | POST koleksi dengan media 999999 | 404 |
| 8 | POST media yang sama dua kali ke koleksi user yang sama | Pertama 201, kedua 409 dengan pesan `Media sudah ada dalam koleksi user.` |
| 9 | DELETE media yang belum ada di koleksi user | 404 dengan pesan `Media tidak ditemukan dalam koleksi user.` |

Skenario duplikasi memakai pasangan `userId` + `collectionMediaId` yang belum ada di database. Setelah request duplikat, ada request **DELETE Koleksi Duplikat (Cleanup 204)** agar pivot kembali bersih.

## Daftar Status HTTP yang Diharapkan

| Status | Arti | Contoh |
|---|---|---|
| 200 | OK | GET list/detail, PATCH berhasil |
| 201 | Created | POST media, POST koleksi |
| 204 | No Content | DELETE media, DELETE koleksi |
| 404 | Not Found | ID tidak ditemukan, media bukan koleksi |
| 409 | Conflict | Media sudah ada di koleksi user |
| 422 | Unprocessable Content | Validasi gagal |

## Menjalankan Collection Runner

1. Klik kanan collection **FlipPlay Modul 4**.
2. Pilih **Run collection**.
3. Pastikan environment **FlipPlay Local** dipilih.
4. Pastikan urutan folder: Media → Users → User Collection → Negative Tests.
5. Klik **Run FlipPlay Modul 4**.

Semua request harus berstatus **PASS**. Jika ada yang gagal, periksa:

- Laravel sudah berjalan di `http://127.0.0.1:8000`.
- Environment **FlipPlay Local** dipilih.
- Database sudah dimigrasi dan di-seed.
- Tidak ada sisa data uji dari run yang gagal (lihat bagian di bawah).

## Melihat Hasil Test

- Setelah **Send**, buka tab **Test Results** pada panel respons.
- Setelah **Run collection**, Postman menampilkan ringkasan jumlah test lulus/gagal per request.
- Untuk melihat nilai variabel, buka **Environment** lalu pilih **FlipPlay Local**.

## Menjalankan dengan Newman (Opsional)

Jika Newman tersedia:

```bash
npx --yes newman run postman/FlipPlay-Modul-4.postman_collection.json \
  -e postman/FlipPlay-Local.postman_environment.json
```

Jalankan dari root project saat Laravel aktif di port 8000.

## Variabel Environment

| Variabel | Diisi oleh | Kegunaan |
|---|---|---|
| `baseUrl` | Environment | Alamat Laravel, default `http://127.0.0.1:8000` |
| `mediaId` | GET Daftar Media | ID media pertama untuk GET detail |
| `userId` | GET Daftar User | ID user pertama untuk detail dan skenario duplikasi |
| `secondUserId` | GET Daftar User | ID user kedua untuk koleksi happy path |
| `collectionMediaId` | GET Daftar Media | Media yang belum ada di koleksi user untuk skenario duplikasi |
| `createdMediaId` | POST Media Baru | ID media uji untuk PATCH, koleksi, dan cleanup |

Tidak ada APP_KEY, password, token, atau credential lain di collection maupun environment.

## Jika Run Gagal di Tengah Jalan

Data uji bisa tertinggal. Bersihkan dengan salah satu cara:

1. Cari media berjudul **Media Uji Postman** lewat `GET /api/media`, lalu `DELETE /api/media/{id}`.
2. Atau jalankan ulang seeder (idempotent) untuk memastikan 10 media dan 2 user tetap ada:

```bash
cd api
php artisan db:seed
```

Seeder tidak menghapus media uji yang tertinggal, jadi cara pertama lebih disarankan untuk membersihkan sisa run yang gagal.
