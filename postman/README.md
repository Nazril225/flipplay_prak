# Postman — FlipPlay Modul 4 & 5

Folder ini berisi artefak pengujian REST API FlipPlay:

- `FlipPlay-Modul-4.postman_collection.json` — alur login creator, CRUD media, users, koleksi user, dan negative test (termasuk 401/403 koleksi).
- `FlipPlay-Modul-5.postman_collection.json` — register, login, logout, `/api/auth/me`, `/api/me`, role & otorisasi, Creator Studio CRUD, upload cover `multipart/form-data`.
- `FlipPlay-Local.postman_environment.json` — environment lokal bersama kedua collection.
- `fixtures/cover.png` — contoh gambar PNG valid untuk upload cover.
- `fixtures/not-image.txt` — contoh file non-gambar untuk menguji validasi `422`.
- `README.md` — panduan ini.

Gunakan file JSON di atas sebagai sumber utama artefak Postman.

## Prasyarat

- PHP 8.2+ dan ekstensi `pdo_sqlite`. Lingkungan audit memakai PHP 8.6.0; kompatibilitas session handler PHP 8.6 sudah ditangani di backend (lihat `api/README.md` bagian Kompatibilitas PHP 8.6).
- Composer.
- Postman Desktop, atau Newman untuk menjalankan dari terminal.
- Database development sudah dimigrasi dan di-seed (lihat bagian berikut).

## Base URL dan Menjalankan Backend

Base URL default: **`http://127.0.0.1:8000`**. Semua endpoint API memakai prefix `/api`.

Dari folder `api/`:

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
touch database/database.sqlite
php artisan migrate
php artisan db:seed
php artisan storage:link
php artisan serve
```

- `php artisan db:seed` bersifat idempotent; aman dijalankan berulang.
- `php artisan storage:link` wajib dijalankan agar URL publik cover (`.../storage/covers/...`) dapat dibuka.
- Jika port Laravel berbeda, ubah variabel environment `baseUrl`, bukan file collection.
- Jangan meng-commit `.env`; hanya `api/.env.example` yang tersedia di repositori.

## Akun Demo (dari Seeder)

Kredensial berikut berasal dari `api/database/seeders/UserSeeder.php` dan hanya untuk lingkungan lokal/demo. Tidak ada kredensial pribadi atau produksi di collection/environment ini.

| Email | Password | Role |
|---|---|---|
| `demo@flipplay.test` | `password` | `user` |
| `kedua@flipplay.test` | `password` | `user` |
| `creator@flipplay.test` | `password` | `creator` |

Environment **FlipPlay Local** menyimpan `creatorEmail`, `creatorPassword`, `userEmail`, dan `userPassword` dengan nilai default dari seeder di atas. Ubah nilai environment jika akun demo di database lokal berbeda. Token JWT tidak ditulis permanen di file environment; token disimpan otomatis saat request login dijalankan.

## Import Collection dan Environment

1. Buka Postman Desktop.
2. Klik **Import**.
3. Pilih `postman/FlipPlay-Modul-4.postman_collection.json`, `postman/FlipPlay-Modul-5.postman_collection.json`, dan `postman/FlipPlay-Local.postman_environment.json`.
4. Klik **Import**.
5. Pilih environment **FlipPlay Local** di pojok kanan atas.
6. Pastikan `baseUrl` bernilai `http://127.0.0.1:8000` (atau port Laravel yang sedang berjalan).

## Alur JWT di Postman

- Collection **Modul 4** dimulai dengan folder **Auth → Login Creator (200)**. Request ini login memakai akun creator demo dan menyimpan `access_token` serta `creatorUserId` ke environment secara otomatis.
- Request publik (`GET /api/media`, `GET /api/media/{id}`, `GET /api/users`, `GET /api/users/{id}`) memakai auth **No Auth** secara eksplisit sehingga tidak mengirim Bearer token.
- Request yang dilindungi memakai **Bearer Token** dengan variabel environment:
  - Modul 4: `{{access_token}}`
  - Modul 5: `{{creatorToken}}`, `{{userToken}}`, `{{registeredToken}}`
- Collection **Modul 5** memiliki folder **Auth** untuk register, login user demo, login creator, `/api/auth/me`, dan `/api/me`.
- Logout di Modul 5 memakai token hasil register (`registeredToken`) agar token creator/user tetap aktif; setelah logout, `GET /api/auth/me` dengan token tersebut diharapkan `401`.

## Collection Modul 4

Jalankan folder sesuai urutan:

1. **Auth** — Login Creator (200), menyimpan `access_token`.
2. **Media** — daftar, detail, tambah, ubah media.
3. **Users** — daftar dan detail user (email tidak boleh tampil).
4. **User Collection** — tambah/hapus koleksi milik creator yang login, lalu cleanup media uji.
5. **Negative Tests** — validasi 422, 404, 409, 401, dan 403.

| Urutan | Request | Auth | Ekspektasi |
|---|---|---|---|
| 1 | POST Login Creator | No Auth | 200, `data.access_token` tersimpan |
| 2 | GET Daftar Media | No Auth | 200, menyimpan `mediaId` dan `collectionMediaId` |
| 3 | GET Detail Media | No Auth | 200, relasi `users` dimuat |
| 4 | POST Media Baru | Bearer `access_token` | 201, judul unik `mediaTestTitle` dibuat otomatis, menyimpan `createdMediaId` |
| 5 | PATCH Media Baru | Bearer `access_token` | 200, PATCH parsial, judul tetap |
| 6 | GET Daftar User | No Auth | 200, tanpa `email`/`password`; menyimpan `userId` creator dan `secondUserId` |
| 7 | GET Detail User | No Auth | 200, `media_collection` array, tanpa `email` |
| 8 | POST Tambah Media ke Koleksi | Bearer `access_token` | 201, media uji masuk koleksi creator |
| 9 | DELETE Media dari Koleksi | Bearer `access_token` | 204 |
| 10 | DELETE Media Uji (Cleanup) | Bearer `access_token` | 204 |
| 11 | POST media title kosong / tanpa field / type salah | Bearer `access_token` | 422 dengan `errors` sesuai field |
| 12 | GET media/user ID 999999 | No Auth | 404 `Data tidak ditemukan.` |
| 13 | POST koleksi user/media tidak ditemukan | Bearer `access_token` | 404 `Data tidak ditemukan.` |
| 14 | POST koleksi pertama lalu duplikat | Bearer `access_token` | 201 lalu 409 `Media sudah ada dalam koleksi user.` |
| 15 | DELETE koleksi duplikat (cleanup) | Bearer `access_token` | 204 |
| 16 | DELETE media bukan koleksi | Bearer `access_token` | 404 `Media tidak ditemukan dalam koleksi user.` |
| 17 | POST koleksi tanpa token | No Auth | 401 `Silakan login terlebih dahulu.` |
| 18 | POST koleksi user lain | Bearer `access_token` | 403 `Anda tidak memiliki izin untuk melakukan aksi ini.` |

Catatan: request `POST Media Baru` membuat judul unik `Media Uji Postman <timestamp>-<acak>` lewat pre-request script (`mediaTestTitle`), sehingga tidak bentrok dengan validasi judul unik maupun sisa run lama. Jika run gagal di tengah dan media tertinggal, hapus media uji tersebut sebelum menjalankan ulang (lihat bagian Troubleshooting).

## Collection Modul 5

Jalankan folder sesuai urutan:

1. **Publik** — media dan user publik tanpa token; menyimpan `mediaId`, `collectionMediaId`, `userId`, `secondUserId`.
2. **Auth** — register (email acak), login user demo, login creator, `/api/auth/me`, `/api/me`, `/api/me` tanpa token.
3. **Role & Otorisasi** — Creator Studio tanpa token (401), user biasa (403), koleksi user lain (403), koleksi tanpa token (401).
4. **Creator Studio CRUD** — daftar media creator, tambah, detail, ubah, cek publik, hapus cleanup.
5. **Upload Cover** — upload multipart dengan `fixtures/cover.png` (201), detail publik, akses URL cover (200), upload file non-gambar `fixtures/not-image.txt` (422), hapus cleanup (204).
6. **Logout** — logout memakai `registeredToken` (200), cek token blacklist (401), logout tanpa token (401).

| Urutan | Request | Auth | Ekspektasi |
|---|---|---|---|
| 1 | GET Daftar Media Publik | No Auth | 200, menyimpan `mediaId` & `collectionMediaId` |
| 2 | GET Detail Media Publik | No Auth | 200, `users` tanpa email |
| 3 | GET Daftar User Publik | No Auth | 200, tanpa email/password |
| 4 | GET Detail User Publik | No Auth | 200, tanpa email |
| 5 | POST Register | No Auth | 201, `registeredToken` & `registeredUserId` tersimpan |
| 6 | POST Login User Demo | No Auth | 200, `userToken` tersimpan |
| 7 | POST Login Creator | No Auth | 200, `creatorToken`, `access_token`, `creatorUserId` tersimpan |
| 8 | GET `/api/auth/me` | Bearer `creatorToken` | 200, data creator lengkap termasuk email |
| 9 | GET `/api/me` | Bearer `creatorToken` | 200, konsisten dengan `/api/auth/me` |
| 10 | GET `/api/me` tanpa token | No Auth | 401 |
| 11 | GET Creator Media tanpa token | No Auth | 401 |
| 12 | GET Creator Media sebagai user biasa | Bearer `userToken` | 403 |
| 13 | POST Creator Media sebagai user biasa | Bearer `userToken` | 403 |
| 14 | POST Koleksi User Lain | Bearer `userToken` | 403 |
| 15 | POST Koleksi Tanpa Token | No Auth | 401 |
| 16 | GET Creator Media (creator) | Bearer `creatorToken` | 200, array media milik creator |
| 17 | POST Creator Media Baru | Bearer `creatorToken` | 201, menyimpan `createdMediaId` |
| 18 | GET Detail Creator Media | Bearer `creatorToken` | 200, `users` tanpa email |
| 19 | PATCH Creator Media | Bearer `creatorToken` | 200, status/score berubah |
| 20 | GET Media Publik Setelah Update | No Auth | 200, perubahan terlihat |
| 21 | DELETE Creator Media (cleanup) | Bearer `creatorToken` | 204 |
| 22 | POST Creator Media dengan Cover | Bearer `creatorToken` | 201, `file_path` & `file_url` tersimpan |
| 23 | GET Detail Media dengan Cover | No Auth | 200, `file_path`/`file_url` sama |
| 24 | GET URL Cover Publik | No Auth | 200, `Content-Type: image/...` |
| 25 | POST Upload Cover Bukan Gambar | Bearer `creatorToken` | 422, `errors.cover` |
| 26 | DELETE Media Upload (cleanup) | Bearer `creatorToken` | 204 |
| 27 | POST Logout | Bearer `registeredToken` | 200 |
| 28 | GET `/api/auth/me` setelah logout | Bearer `registeredToken` | 401 (token blacklist) |
| 29 | POST Logout tanpa token | No Auth | 401 |

### Catatan Upload Multipart

- Request upload memakai `form-data` dengan field `cover` bertipe **File** dan path relatif `postman/fixtures/cover.png`.
- Jika Postman Desktop tidak membaca path relatif, pilih manual file `postman/fixtures/cover.png` pada field `cover` (dan `postman/fixtures/not-image.txt` untuk skenario 422).
- Folder upload membutuhkan `php artisan storage:link` dan `APP_URL` yang sesuai dengan `baseUrl` agar request **GET URL Cover Publik** berhasil.

## Menjalankan Collection Runner

1. Klik kanan collection **FlipPlay Modul 4** atau **FlipPlay Modul 5**.
2. Pilih **Run collection**.
3. Pastikan environment **FlipPlay Local** dipilih.
4. Untuk Modul 4, pastikan urutan folder: Auth → Media → Users → User Collection → Negative Tests.
5. Untuk Modul 5, pastikan urutan folder: Publik → Auth → Role & Otorisasi → Creator Studio CRUD → Upload Cover → Logout.
6. Klik **Run**.

Semua request diharapkan **PASS**. Hasil validasi terakhir dengan Newman: Modul 4 (23 request, 58 assertion) dan Modul 5 (29 request, 71 assertion) lulus tanpa kegagalan. Jika ada yang gagal, periksa Laravel aktif di port yang sesuai, environment dipilih, database sudah dimigrasi/seeder, dan `storage:link` sudah dibuat.

## Menjalankan dengan Newman

Jalankan dari root project saat Laravel aktif di port 8000:

```bash
npx --yes newman run postman/FlipPlay-Modul-4.postman_collection.json \
  -e postman/FlipPlay-Local.postman_environment.json

npx --yes newman run postman/FlipPlay-Modul-5.postman_collection.json \
  -e postman/FlipPlay-Local.postman_environment.json
```

Jalankan collection secara terpisah. Jika port Laravel berbeda, tambahkan `--env-var "baseUrl=http://127.0.0.1:PORT"` dan sesuaikan `APP_URL` di `api/.env` agar URL cover publik juga memakai port yang sama.

## Variabel Environment

| Variabel | Diisi oleh | Kegunaan |
|---|---|---|
| `baseUrl` | Environment | Alamat Laravel, default `http://127.0.0.1:8000` |
| `mediaId` | GET Daftar Media | ID media untuk detail/uji |
| `userId` | GET Daftar User | ID user untuk detail/uji |
| `secondUserId` | GET Daftar User | ID user lain untuk uji kepemilikan koleksi |
| `collectionMediaId` | GET Daftar Media | Media untuk uji koleksi (mis. Jujutsu Kaisen) |
| `createdMediaId` | POST Media / Creator Media | ID media uji untuk PATCH, koleksi, cleanup |
| `mediaTestTitle` | Pre-request POST Media Baru (Modul 4) | Judul unik media uji Modul 4 |
| `access_token` | Login Creator Modul 4/5 | Bearer token creator aktif |
| `creatorToken` | Login Creator Modul 5 | Bearer token creator untuk collection Modul 5 |
| `userToken` | Login User Demo Modul 5 | Bearer token role user untuk uji 403 |
| `registeredToken` | POST Register Modul 5 | Bearer token user baru untuk uji logout/blacklist |
| `creatorEmail`, `creatorPassword` | Environment (dari seeder) | Kredensial login creator demo |
| `userEmail`, `userPassword` | Environment (dari seeder) | Kredensial login user demo |
| `creatorUserId` | Login Creator | ID creator untuk uji koleksi user lain |
| `demoUserId` | Login User Demo | ID user demo untuk uji koleksi tanpa token |
| `registeredUserId` | POST Register | ID user hasil register |
| `registeredEmail` | Pre-request Register | Email acak user baru |
| `studioMediaTitle` | Pre-request Creator Studio | Judul unik media uji Creator Studio |
| `uploadMediaTitle` | Pre-request Upload | Judul unik media upload |
| `invalidUploadTitle` | Pre-request Upload | Judul untuk uji file non-gambar |
| `uploadedMediaId`, `uploadedFilePath`, `uploadedFileUrl` | POST Upload Cover | Data media/hasil upload untuk verifikasi & cleanup |

Token, password demo, dan email acak tidak ditulis ke file collection; nilai token diisi otomatis saat runtime oleh script test. Kredensial demo di environment berasal dari seeder lokal dan bukan kredensial produksi.

## Daftar Status HTTP yang Diharapkan

| Status | Arti | Contoh |
|---|---|---|
| 200 | OK | GET list/detail, PATCH, login, me, logout |
| 201 | Created | Register, POST media, POST koleksi, POST creator media |
| 204 | No Content | DELETE media/koleksi/creator media |
| 401 | Unauthorized | Tanpa token, token salah/kedaluwarsa, token sudah logout |
| 403 | Forbidden | Role user mengakses Creator Studio, koleksi user lain |
| 404 | Not Found | ID tidak ditemukan, media bukan koleksi |
| 409 | Conflict | Media sudah ada di koleksi user |
| 422 | Unprocessable Content | Validasi gagal, judul duplikat, cover bukan gambar/>4 MB |

## Troubleshooting dan Cleanup

- **401 pada request yang dilindungi**: jalankan ulang folder **Auth → Login Creator** (Modul 4) atau request login terkait (Modul 5). Token bisa kedaluwarsa atau sudah di-logout.
- **403 pada koleksi**: pastikan `userId` di URL sama dengan user pemilik token; collection Modul 4 memakai akun creator dan `userId` yang disimpan dari login/daftar user.
- **404 pada GET URL Cover Publik**: jalankan `php artisan storage:link` di folder `api/` dan pastikan `APP_URL` cocok dengan `baseUrl`.
- **422 judul duplikat**: judul media uji harus unik. Hapus media uji yang tertinggal atau jalankan ulang seeder (seeder tidak menghapus media uji, jadi hapus lewat API lebih disarankan).
- **Register di Modul 5**: setiap run membuat satu user uji dengan email acak `postman-...@example.com`; untuk membersihkan database lokal, reset database development sesuai kebutuhan (jangan lakukan di database produksi).
- Jika run gagal di tengah jalan, cari media berjudul `Media Uji Postman ...`, `Karya Studio Postman ...`, atau `Karya Upload Postman ...` lewat `GET /api/media`, lalu hapus dengan Bearer token creator melalui `DELETE /api/creator/media/{id}` atau `DELETE /api/media/{id}`. Data lama dengan judul persis `Media Uji Postman` dari sebelum judul dinamis juga dapat dibersihkan dengan cara yang sama.
