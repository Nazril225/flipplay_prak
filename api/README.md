# FlipPlay API — REST API Laravel (Modul 4 & 5)

Backend REST API FlipPlay untuk katalog media, koleksi user, autentikasi JWT, role `user`/`creator`, Creator Studio, dan upload cover media.

- Base URL lokal: **`http://127.0.0.1:8000`**
- Prefix endpoint API: **`/api`**
- Database development: SQLite (`api/database/database.sqlite`)
- Autentikasi: JWT Bearer token (`tymon/jwt-auth`)

## Prasyarat

- PHP 8.2+ dan ekstensi `pdo_sqlite`. Lingkungan audit memakai PHP 8.6.0 dan seluruh feature test lulus.
- Composer.
- Postman Desktop atau Newman (opsional) untuk menjalankan collection di folder `postman/`.

## Menjalankan Backend

Dari folder `api/`:

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
```

Pastikan file database SQLite ada (buat jika belum ada):

```bash
touch database/database.sqlite
```

Jalankan migration dan seeder:

```bash
php artisan migrate
php artisan db:seed
```

Seeder bersifat idempotent sehingga aman dijalankan ulang. Untuk membuat symlink storage publik (wajib agar `file_url` cover dapat dibuka lewat HTTP):

```bash
php artisan storage:link
```

Jalankan server:

```bash
php artisan serve
```

Server berjalan di `http://127.0.0.1:8000`. Cek cepat:

```bash
curl http://127.0.0.1:8000/api/media
```

> Catatan: `public/storage` adalah symlink dan tidak ikut ter-commit ke Git. Setiap fresh clone wajib menjalankan `php artisan storage:link`.

## Konfigurasi Environment

Salin `api/.env.example` menjadi `api/.env` lalu sesuaikan minimal:

| Variabel | Keterangan |
|---|---|
| `APP_URL` | URL API, default `http://127.0.0.1:8000`. Dipakai untuk membentuk `file_url`. |
| `JWT_SECRET` | Secret JWT; buat dengan `php artisan jwt:secret`, jangan di-commit. |
| `JWT_TTL` | Lama token berlaku dalam menit (default 60). |
| `FRONTEND_URL` | Origin frontend yang diizinkan CORS, pisahkan dengan koma. Development default: `http://localhost:8080,http://127.0.0.1:8080`. Production: isi hanya origin resmi, misalnya `https://flipplay.example.com`. |
| `APP_DEBUG` | Untuk production ubah menjadi `false`. |

Jangan pernah meng-commit file `.env`; hanya `.env.example` yang boleh masuk repositori.

### Kompatibilitas PHP 8.6

Laravel 12.74 belum menambahkan `create_sid()` pada session handler bawaannya, sehingga di PHP 8.6 pemuatan session store memunculkan warning yang oleh Laravel diubah menjadi error. Karena FlipPlay memakai JWT dan tidak membutuhkan session server-side, `AppServiceProvider` mendaftarkan `App\Support\Session\ArraySessionHandlerCompat` sebagai driver `flipplay_array` khusus saat `PHP_VERSION_ID >= 80600`. Di PHP 8.2–8.5 perilaku tetap memakai konfigurasi bawaan.

Selain itu `public/index.php` mematikan `display_errors` agar notice/deprecation PHP (termasuk yang muncul sebelum error handler Laravel aktif) tidak merusak body JSON; pesan tetap tercatat di log server.

## Akun Demo

Akun berikut dibuat oleh `api/database/seeders/UserSeeder.php` dan hanya untuk pengembangan/demo lokal:

| Email | Password | Role | Nama |
|---|---|---|---|
| `demo@flipplay.test` | `password` | `user` | Pengguna Demo |
| `kedua@flipplay.test` | `password` | `user` | Pengguna Kedua |
| `creator@flipplay.test` | `password` | `creator` | Creator Demo |

Ganti kredensial demo sebelum digunakan di lingkungan produksi.

## Autentikasi JWT

1. **Register** `POST /api/auth/register` — role selalu dipaksa `user`; field `role` ditolak.
2. **Login** `POST /api/auth/login` — kirim `email` dan `password`, simpan `data.access_token`.
3. **Gunakan token** di header:

```http
Authorization: Bearer <access_token>
Accept: application/json
```

Contoh respons login (kontrak aktual):

```json
{
  "message": "Login berhasil.",
  "data": {
    "access_token": "<jwt>",
    "token_type": "Bearer",
    "expires_in": 3600,
    "user": {
      "id": 1,
      "name": "Creator Demo",
      "email": "creator@flipplay.test",
      "role": "creator"
    }
  }
}
```

4. **Logout** `POST /api/auth/logout` — token yang dipakai masuk blacklist.
5. **Cek identitas** `GET /api/auth/me` dan alias `GET /api/me` — keduanya memakai `auth:api` dan format respons yang sama.

Token kedaluwarsa atau token yang sudah logout akan mendapat `401` dengan pesan `Silakan login terlebih dahulu.`.

## Daftar Endpoint Penting

| Method | Endpoint | Auth | Role | Deskripsi |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Publik | — | Registrasi user baru, mengembalikan JWT |
| `POST` | `/api/auth/login` | Publik | — | Login, mengembalikan JWT |
| `POST` | `/api/auth/logout` | Bearer | Semua | Logout dan blacklist token |
| `GET` | `/api/auth/me` | Bearer | Semua | Data user terautentikasi |
| `GET` | `/api/me` | Bearer | Semua | Alias `/api/auth/me` |
| `GET` | `/api/media` | Publik | — | Daftar seluruh media |
| `GET` | `/api/media/{media}` | Publik | — | Detail media beserta kolektor (tanpa email) |
| `POST` | `/api/media` | Bearer | `creator` | Tambah media (alias legacy Creator Studio) |
| `PATCH` | `/api/media/{media}` | Bearer | `creator` pemilik | Ubah media milik sendiri |
| `DELETE` | `/api/media/{media}` | Bearer | `creator` pemilik | Hapus media milik sendiri |
| `GET` | `/api/users` | Publik | — | Daftar user tanpa email |
| `GET` | `/api/users/{user}` | Publik | — | Detail user + koleksi media, tanpa email |
| `POST` | `/api/users/{user}/collection/{media}` | Bearer | Pemilik koleksi | Tambah media ke koleksi sendiri |
| `DELETE` | `/api/users/{user}/collection/{media}` | Bearer | Pemilik koleksi | Hapus media dari koleksi sendiri |
| `GET` | `/api/creator/media` | Bearer | `creator` | Daftar media milik creator |
| `POST` | `/api/creator/media` | Bearer | `creator` | Tambah media + upload cover (multipart) |
| `GET` | `/api/creator/media/{media}` | Bearer | `creator` pemilik | Detail media milik creator |
| `PATCH` | `/api/creator/media/{media}` | Bearer | `creator` pemilik | Ubah media milik creator |
| `DELETE` | `/api/creator/media/{media}` | Bearer | `creator` pemilik | Hapus media milik creator |

Catatan keamanan:

- Endpoint koleksi user sekarang wajib `auth:api`; mengubah koleksi user lain menghasilkan `403`.
- `GET /api/users`, `GET /api/users/{user}`, dan relasi `users` pada media publik tidak mengekspos `email`. Email hanya dikembalikan oleh endpoint autentikasi (`register`, `login`, `/api/auth/me`, `/api/me`).
- Judul media unik; duplikat menghasilkan `422` pada field `title`. Saat update, media yang sedang diubah diabaikan dari pengecekan unik.

## Upload Cover Media

Endpoint `POST /api/creator/media` dan `PATCH /api/creator/media/{media}` menerima file `cover` dengan `multipart/form-data`:

- Format: `jpg`, `jpeg`, `png`, `webp`
- Ukuran maksimal: `4096 KB` (4 MB)
- Disimpan di disk `public` pada folder `covers/`
- Respons memuat `file_path` dan `file_url` (contoh: `http://127.0.0.1:8000/storage/covers/namafile.png`)
- Saat cover diganti, file lama dihapus; saat media dihapus, file cover ikut dihapus
- `php artisan storage:link` wajib sudah dijalankan agar `file_url` dapat diakses

## CORS

Konfigurasi eksplisit ada di `api/config/cors.php`:

- `paths`: `api/*`
- `allowed_origins`: daftar origin dari `FRONTEND_URL` (dipisah koma)
- `allowed_methods`: `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`
- `allowed_headers`: `Accept`, `Authorization`, `Content-Type`, `X-Requested-With`
- `supports_credentials`: `false` (autentikasi memakai Bearer token, bukan cookie)

### Development

Default tanpa mengubah `.env`:

```env
FRONTEND_URL=http://localhost:8080,http://127.0.0.1:8080
```

Sesuaikan jika frontend dijalankan di port lain, misalnya `PORT=3000 npm start` di root project:

```env
FRONTEND_URL=http://localhost:3000,http://127.0.0.1:3000
```

### Production

Isi hanya origin frontend resmi, pisahkan dengan koma bila lebih dari satu, misalnya:

```env
FRONTEND_URL=https://flipplay.example.com
```

Jika config di-cache di server, jalankan ulang `php artisan config:cache` setelah mengubah `.env`. Preflight `OPTIONS` dengan header `Authorization` diuji lewat feature test PHPUnit; pengujian CORS melalui browser nyata belum dilakukan pada tahap ini.

## Pengujian

```bash
cd api
php artisan test
php artisan route:list
```

Feature test mencakup autentikasi JWT, role, Media Policy, CRUD media, upload cover, validasi judul unik, `/api/me`, proteksi koleksi user (401/403), privasi email user publik, dan preflight CORS.

Hasil pengujian terakhir di lingkungan audit (PHP 8.6.0, SQLite in-memory): **105 tes, 460 assertion, 0 gagal** (1 deprecation dari vendor `spl_object_hash`). Newman juga lulus untuk kedua collection: Modul 4 (23 request, 58 assertion) dan Modul 5 (29 request, 71 assertion) menggunakan database SQLite sementara.

## Dokumentasi Postman

Collection dan environment Postman ada di folder `postman/`:

- `postman/FlipPlay-Modul-4.postman_collection.json` — alur login creator + CRUD media + koleksi + negative test.
- `postman/FlipPlay-Modul-5.postman_collection.json` — register/login/logout/me, role & otorisasi, Creator Studio CRUD, upload cover multipart.
- `postman/FlipPlay-Local.postman_environment.json` — environment lokal bersama.
- `postman/README.md` — langkah import, menjalankan collection, variabel, dan troubleshooting.

Langkah import singkat:

1. Jalankan backend di `http://127.0.0.1:8000`.
2. Buka Postman → **Import** → pilih kedua file collection dan file environment di folder `postman/`.
3. Pilih environment **FlipPlay Local** di pojok kanan atas.
4. Jalankan collection sesuai urutan folder (lihat `postman/README.md`).
