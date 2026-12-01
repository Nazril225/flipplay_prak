# Backend FlipPlay — Modul 3 PHP OOP

Dokumentasi ini menjelaskan **backend engine FlipPlay** yang dibuat untuk Praktikum
Modul 3: PHP Prosedural dan PHP OOP. Backend ini adalah **prototype CLI** (command
line) yang berdiri sendiri dan **belum terhubung** dengan frontend FlipPlay, API
Jikan, atau database.

Frontend Modul 1 dan Modul 2 tetap berada di folder `src/` dan tidak diubah oleh
pekerjaan backend ini.

---

## 1. Apa Itu Backend Engine FlipPlay?

Backend engine FlipPlay adalah simulasi pengelolaan katalog media menggunakan PHP
OOP. Program dapat:

- membuat object media dan anime;
- menambahkan media ke library;
- menampilkan seluruh media;
- mencari media berdasarkan potongan judul;
- menampilkan detail media berdasarkan ID;
- menyimpan media ke koleksi seorang user;
- menolak media dengan ID duplikat.

Semua data disimpan **di dalam memori** selama program berjalan. Tidak ada
database, session, cookie, API, atau penyimpanan permanen.

---

## 2. Tujuan Implementasi Modul 3

Implementasi ini melatih konsep PHP OOP berikut:

| Konsep | Penerapan |
| --- | --- |
| Class dan object | `Media`, `Anime`, `User`, dan `Library` |
| Constructor | Setiap class memiliki `__construct()` |
| Property dan method | Data media, user, dan library dikelola lewat property/method |
| Access modifier | `private`, `protected`, dan `public` |
| Inheritance | `Anime extends Media` |
| Abstraction | `Media` adalah abstract class dengan abstract method `getType()` |
| Encapsulation | Property private, akses lewat getter/method |
| Polymorphism | `Library` dan `User` menerima parameter bertipe `Media`, sehingga `Anime` dapat digunakan |
| Type hinting dan return type | Parameter dan nilai balik method diberi tipe |
| Namespace | `FlipPlay\Models` dan `FlipPlay\Services` |
| Strict types | Semua file PHP memakai `declare(strict_types=1)` |
| Entry point | `backend/index.php` |

---

## 3. Istilah OOP Penting

Penjelasan singkat agar mudah dipahami saat demo:

| Istilah | Arti sederhana | Contoh di proyek ini |
| --- | --- | --- |
| **Class** | Cetak biru atau template untuk membuat object | `Media`, `Anime`, `User`, `Library` |
| **Object** | Hasil nyata yang dibuat dari class | `new Anime(...)` |
| **Inheritance** | Class anak mewarisi data dan perilaku class induk | `Anime extends Media` |
| **Encapsulation** | Data disembunyikan, akses hanya lewat method | Property `private` + getter |
| **Abstraction** | Class induk hanya mendefinisikan kontrak, detail diisi class anak | `Media` abstract, `getType()` abstract |
| **Polymorphism** | Object anak dapat dipakai di tempat tipe induk | `Anime` dimasukkan ke parameter `Media` |
| **Namespace** | Folder logis untuk mencegah bentrok nama class | `FlipPlay\Models`, `FlipPlay\Services` |
| **Type hinting** | Menentukan tipe parameter method | `addMedia(Media $media)` |
| **Return type** | Menentukan tipe nilai yang dikembalikan method | `count(): int` |
| **Strict types** | Tipe yang salah ditolak, bukan dikonversi diam-diam | `findMedia(123)` menghasilkan `TypeError` |
| **Access modifier** | Mengatur siapa yang boleh mengakses property/method | `private`, `protected`, `public` |

---

## 4. Struktur Folder Backend

```text
backend/
├── index.php                   # entry point simulasi CLI
├── README.md                   # dokumentasi ini
├── src/
│   ├── Models/
│   │   ├── Media.php           # abstract base class media
│   │   ├── Anime.php           # class konkret turunan Media
│   │   └── User.php            # user dan koleksi media
│   └── Services/
│       └── Library.php         # service pengelola kumpulan media
└── tests/
    └── smoke.php               # smoke test PHP murni
```

Semua file backend berada di dalam folder `backend/`. Folder `src/`, `tests/`,
`tools/`, `package.json`, dan `README.md` utama **tidak diubah oleh pekerjaan
backend ini**. Working tree repository dapat tetap berisi perubahan Modul 1/2
yang sudah ada sebelumnya.

---

## 5. Cara Menjalankan

Prasyarat: **PHP 8.0 atau lebih baru**. Implementasi ini diuji dengan PHP 8.5.11.
Tidak diperlukan Composer, PHPUnit, Node.js, atau dependency tambahan.

Jalankan dari **root repository**:

```bash
php backend/index.php
```

Dengan pemeriksaan error yang lebih ketat:

```bash
php -d error_reporting=E_ALL -d display_errors=1 backend/index.php
```

Menjalankan smoke test:

```bash
php backend/tests/smoke.php
```

Atau dengan pemeriksaan error yang lebih ketat:

```bash
php -d error_reporting=E_ALL -d display_errors=1 backend/tests/smoke.php
```

Program yang berhasil akan selesai dengan exit code `0` dan tanpa `Warning`,
`Notice`, `Deprecated`, atau `Fatal Error`.

Perintah `php backend/...` diasumsikan dijalankan dari root repository. Jika
terminal sudah berada di dalam folder `backend/`, gunakan `php index.php` atau
`php tests/smoke.php`.

---

## 6. Penjelasan Class

### 6.1 `FlipPlay\Models\Media` — Abstract Class

`Media` adalah **abstract class** yang menjadi dasar semua media FlipPlay.
Abstract class adalah class yang **tidak dapat dibuat object-nya secara langsung**.
Percobaan `new Media(...)` akan menghasilkan `Error` karena `Media` hanya
menyediakan kerangka umum, bukan media konkret.

`Media` juga memiliki **abstract method** `getType()`. Artinya, setiap class anak
wajib mengimplementasikan method tersebut. Di proyek ini, class anaknya adalah
`Anime`.

Property:

| Property | Tipe | Access | Keterangan |
| --- | --- | --- | --- |
| `$id` | `int` | `private` | ID unik media |
| `$title` | `string` | `private` | Judul media |
| `$genres` | `array` | `private` | Daftar genre |
| `$status` | `string` | `private` | Status penayangan |
| `$releaseYear` | `int` | `private` | Tahun rilis |

Method utama:

- `__construct(int $id, string $title, array $genres, string $status, int $releaseYear)`
- `getId(): int`
- `getTitle(): string`
- `getGenres(): array`
- `getStatus(): string`
- `getReleaseYear(): int`
- `getType(): string` — abstract, wajib diimplementasikan class anak
- `getDetail(): string` — menyusun informasi dasar media dalam bentuk teks
- `formatGenres(): string` — `protected` helper untuk menggabungkan genre

Bagian dasar yang dihasilkan `Media::getDetail()` berbentuk:

```text
<tipe media> | <judul> | Genre: <genre> | Status: <status> | Tahun: <tahun>
```

Karena `Media` abstract, output di atas belum memuat episode atau studio.
Informasi khusus anime ditambahkan oleh override `Anime::getDetail()`, yang
dijelaskan pada bagian berikutnya.

### 6.2 `FlipPlay\Models\Anime` — Class Konkret

`Anime` adalah **class konkret**, yaitu class yang dapat dibuat object-nya dengan
`new Anime(...)`. `Anime` **mewarisi** `Media`, sehingga otomatis memiliki semua
property dan method dasar `Media`, lalu menambahkan data khusus anime.

Perbedaan utamanya:

| Aspek | `Media` | `Anime` |
| --- | --- | --- |
| Jenis class | Abstract | Konkret |
| Dapat diinstansiasi | Tidak | Ya |
| `getType()` | Abstract, belum punya isi | Diimplementasikan, mengembalikan `Anime` |
| Data episode/studio | Tidak ada | Ada |
| `getDetail()` | Hanya informasi dasar | Informasi dasar + episode + studio |

Property tambahan:

| Property | Tipe | Access | Keterangan |
| --- | --- | --- | --- |
| `$episodes` | `?int` | `private` | Jumlah episode; `null` jika belum diketahui |
| `$studio` | `string` | `private` | Studio produksi |

Method tambahan:

- `getEpisodes(): ?int`
- `getStudio(): string`
- `getType(): string` — override, mengembalikan `Anime`
- `getDetail(): string` — override, memanggil detail dasar lalu menambahkan episode dan studio

Contoh hasil `Anime::getDetail()`:

```text
Anime | Frieren: Beyond Journey's End | Genre: Adventure, Drama | Status: Finished Airing | Tahun: 2023 | Episode: 28 | Studio: Madhouse
```

Jika `$episodes` bernilai `null`, detail menampilkan `Episode: belum diketahui`.
Ini membuat data anime ongoing seperti One Piece tetap dapat ditampilkan tanpa
mengarang jumlah episode.

### 6.3 `FlipPlay\Models\User`

`User` menyimpan identitas pengguna dan koleksi media pribadinya. `User` bukan
turunan `Media`; hubungannya dengan media adalah **composition**, yaitu User
memiliki kumpulan object Media.

Property:

| Property | Tipe | Access | Keterangan |
| --- | --- | --- | --- |
| `$id` | `int` | `private` | ID user |
| `$name` | `string` | `private` | Nama user |
| `$email` | `string` | `private` | Email user |
| `$collection` | `array` | `private` | Media yang dimiliki user |

Method utama:

- `getId(): int`
- `getName(): string`
- `getEmail(): string`
- `addToCollection(Media $media): void`
- `getCollection(): array`
- `getCollectionCount(): int`
- `hasMedia(int $mediaId): bool`

`addToCollection()` menerima tipe `Media`, sehingga object `Anime` dapat
ditambahkan karena `Anime` adalah turunan `Media`. Jika media dengan ID yang sama
sudah ada di koleksi, media tidak ditambahkan lagi. Dengan demikian jumlah
koleksi tidak bertambah dan tidak terjadi duplikasi.

### 6.4 `FlipPlay\Services\Library`

`Library` adalah service yang mengelola kumpulan media. Class ini tidak mengurus
tampilan CLI; `backend/index.php` yang bertugas mencetak output.

Property:

| Property | Tipe | Access | Keterangan |
| --- | --- | --- | --- |
| `$media` | `array` | `private` | Media yang disimpan berdasarkan ID |

Method utama:

- `__construct(Media ...$initialMedia)` — menerima nol atau lebih media
- `addMedia(Media $media): void` — menambah media; melempar `InvalidArgumentException` jika ID duplikat
- `listMedia(): array` — mengembalikan semua media
- `findMedia(string $title): array` — mencari judul secara parsial dan case-insensitive
- `getMediaDetail(int $id): ?Media` — mengembalikan media atau `null`
- `count(): int` — jumlah media
- `normalizeTitle(string $title): string` — private helper untuk menormalkan judul

Perilaku penting:

- ID media harus unik, termasuk saat media dimasukkan lewat constructor variadic.
- `findMedia()` mengembalikan **semua** media yang judulnya mengandung kata kunci.
- Pencarian `"one"` dapat menemukan `"One Piece"` dan `"One Punch Man"`.
- Pencarian string kosong atau hanya spasi mengembalikan array kosong.
- ID yang tidak ditemukan menghasilkan `null`, bukan exception.

---

## 7. Hubungan Inheritance `Anime` terhadap `Media`

```text
Media (abstract)
  └── Anime (extends Media)
        ├── mewarisi id, title, genres, status, releaseYear
        ├── menambahkan episodes dan studio
        └── meng-override getType() dan getDetail()
```

`Anime` memanggil constructor parent:

```php
parent::__construct($id, $title, $genres, $status, $releaseYear);
```

Karena itu, data dasar tidak perlu ditulis ulang di `Anime`. Pewarisan juga
memungkinkan object `Anime` diperlakukan sebagai `Media`:

```php
$library->addMedia($anime);          // parameter bertipe Media
$user->addToCollection($anime);      // parameter bertipe Media
$anime instanceof Media;             // true
```

Inilah inti **polymorphism**: kode yang bekerja dengan `Media` tetap dapat
menjalankan method yang di-override oleh `Anime`, seperti `getType()` dan
`getDetail()`.

---

## 8. Encapsulation dan Access Modifier

Semua property state bersifat `private`. Kode di luar class tidak dapat mengubah
data secara langsung.

Contoh dari `Media`:

```php
abstract class Media
{
    private int $id;
    private string $title;

    public function getId(): int
    {
        return $this->id;
    }

    public function getTitle(): string
    {
        return $this->title;
    }
}
```

Access modifier yang digunakan:

| Modifier | Penggunaan |
| --- | --- |
| `private` | Seluruh property dan helper internal seperti `Library::normalizeTitle()` |
| `protected` | `Media::formatGenres()` agar dapat dipakai class turunan |
| `public` | Constructor, getter, dan operasi utama yang boleh dipanggil dari luar |

Tidak ada property `public` pada `Media`, `Anime`, `User`, maupun `Library`.
Perubahan data dilakukan melalui method, misalnya `addMedia()` dan
`addToCollection()`.

---

## 9. Constructor

Setiap class memiliki constructor:

- `Media::__construct()` menginisialisasi ID, judul, genre, status, dan tahun.
- `Anime::__construct()` memanggil `parent::__construct()` lalu menginisialisasi
  episode dan studio.
- `User::__construct()` menginisialisasi ID, nama, dan email; koleksi dimulai
  sebagai array kosong.
- `Library::__construct(Media ...$initialMedia)` menerima media awal secara
  variadic dan memasukkannya lewat `addMedia()`.

Contoh `Anime`:

```php
public function __construct(
    int $id,
    string $title,
    array $genres,
    string $status,
    int $releaseYear,
    ?int $episodes,
    string $studio
) {
    parent::__construct($id, $title, $genres, $status, $releaseYear);
    $this->episodes = $episodes;
    $this->studio = $studio;
}
```

Constructor variadic `Library` juga tetap menjalankan validasi duplikat karena
setiap media dimasukkan melalui `addMedia()`.

---

## 10. Namespace dan `require_once`

| File (dari root repository) | Namespace |
| --- | --- |
| `backend/src/Models/Media.php` | `FlipPlay\Models` |
| `backend/src/Models/Anime.php` | `FlipPlay\Models` |
| `backend/src/Models/User.php` | `FlipPlay\Models` |
| `backend/src/Services/Library.php` | `FlipPlay\Services` |
| `backend/index.php` | global, memakai `use` |

Setiap file class memakai:

```php
declare(strict_types=1);
```

Pemuatan class dilakukan eksplisit. Di `backend/index.php`, path ditulis relatif
terhadap lokasi file tersebut:

```php
use FlipPlay\Models\Anime;
use FlipPlay\Models\Media;
use FlipPlay\Models\User;
use FlipPlay\Services\Library;

require_once __DIR__ . '/src/Models/Media.php';
require_once __DIR__ . '/src/Models/Anime.php';
require_once __DIR__ . '/src/Models/User.php';
require_once __DIR__ . '/src/Services/Library.php';
```

`backend/tests/smoke.php` memakai pola yang sama dengan `__DIR__ . '/../src/...'`.

Urutan penting karena `Anime` membutuhkan `Media`. Proyek ini **tidak memakai
Composer atau autoloader eksternal**; dengan hanya empat file class, `require_once`
eksplisit lebih mudah dipahami dan dilacak.

---

## 11. Type Hinting, Return Type, dan `strict_types`

Contoh dari `Library`:

```php
public function addMedia(Media $media): void
public function listMedia(): array
public function findMedia(string $title): array
public function getMediaDetail(int $id): ?Media
public function count(): int
```

Penjelasan:

- `Media $media` — parameter harus object `Media` atau turunannya, termasuk `Anime`.
- `: void` — method tidak mengembalikan nilai.
- `: array` — method mengembalikan array.
- `: ?Media` — method mengembalikan object `Media` atau `null`.
- `: int` — method mengembalikan bilangan bulat.

Contoh dari `User` dan `Anime`:

```php
public function addToCollection(Media $media): void
public function getCollection(): array
public function getCollectionCount(): int
public function hasMedia(int $mediaId): bool
public function getEpisodes(): ?int
```

Dengan `declare(strict_types=1)`, tipe yang salah tidak dikonversi secara diam-diam.
Misalnya, memanggil `findMedia(123)` dari file yang juga memakai strict types akan
menghasilkan `TypeError`, bukan diam-diam mengubah `123` menjadi `"123"`.

---

## 12. Alur Simulasi CLI

`backend/index.php` menampilkan sembilan bagian:

| Bagian | Isi |
| --- | --- |
| `[1]` | Membuat enam anime dan menambahkannya ke library |
| `[2]` | Menampilkan daftar seluruh media |
| `[3]` | Mencari `frieren`, `ONE`, dan judul yang tidak ditemukan |
| `[4]` | Menampilkan detail media ID 1 |
| `[5]` | Menampilkan detail media ID 999 dan pesan tidak ditemukan |
| `[6]` | Membuat user demo dan menambahkan dua anime ke koleksi |
| `[7]` | Menampilkan informasi user dan koleksinya |
| `[8]` | Menguji penolakan ID duplikat dengan `try-catch` |
| `[9]` | Menampilkan ringkasan library dan koleksi |

Enam anime contoh:

1. Frieren: Beyond Journey's End
2. One Piece
3. Jujutsu Kaisen
4. Your Name
5. Haikyuu!!
6. Spy x Family

---

## 13. Smoke Test

Smoke test permanen berada di:

```text
backend/tests/smoke.php
```

Jalankan dari root repository:

```bash
php backend/tests/smoke.php
```

Atau dengan pemeriksaan error yang lebih ketat:

```bash
php -d error_reporting=E_ALL -d display_errors=1 backend/tests/smoke.php
```

Smoke test memakai PHP murni, bukan PHPUnit, dan tidak memakai fungsi `assert()`
PHP. Assertion dibuat sendiri agar tidak bergantung pada konfigurasi
`zend.assertions`.

Cakupan 40 pengujian:

- pembuatan object dan inheritance;
- getter serta detail media;
- constructor variadic `Library`;
- tambah, daftar, hitung, cari, dan detail media;
- penolakan ID duplikat melalui `addMedia()` dan constructor variadic;
- pembuatan user, koleksi, deduplikasi, dan `hasMedia()`;
- encapsulation lewat Reflection;
- abstract class, namespace, FQCN, dan method penting;
- **type hinting** parameter `Media` dan `string` lewat `ReflectionParameter`;
- **return type** `?Media`, `int`, `array`, `bool`, dan `?int` lewat `ReflectionMethod`;
- **strict types** dengan memastikan `findMedia(123)` menghasilkan `TypeError`;
- **access modifier** `protected` pada `formatGenres()` dan tidak ada property public;
- **polymorphism** dengan memanggil `getType()` serta `getDetail()` melalui `Media`;
- **edge case**: `Media` abstract, duplikat lewat constructor, dan pencarian multi-hasil.

Jumlah pengujian saat ini: **40**. Hasil yang diharapkan:

```text
TOTAL: 40 | PASS: 40 | FAIL: 0
Semua smoke test lulus.
```

Exit code `0` berarti semua lulus. Jika ada yang gagal, program menampilkan detail
kegagalan dan mengembalikan exit code `1`.

---

## 14. Contoh Hasil yang Diharapkan

### 14.1 Simulasi CLI

```text
=== FlipPlay — Modul 3: PHP OOP ===

[3] Mencari anime berdasarkan judul.
------------------------------------------------------------------------
  Pencarian "frieren" -> 1 hasil
  1. Anime | Frieren: Beyond Journey's End | Genre: Adventure, Drama | Status: Finished Airing | Tahun: 2023 | Episode: 28 | Studio: Madhouse
  Pencarian "ONE" -> 1 hasil
  1. Anime | One Piece | Genre: Action, Adventure, Fantasy | Status: Currently Airing | Tahun: 1999 | Episode: belum diketahui | Studio: Toei Animation
  Pencarian "judul yang tidak ditemukan" -> 0 hasil
    Tidak ada media yang cocok.

[5] Menampilkan detail media ID 999.
------------------------------------------------------------------------
  Hasil: null
  Media dengan ID 999 tidak ditemukan.

[8] Menguji penolakan ID duplikat dengan try-catch.
------------------------------------------------------------------------
  Duplikat ditolak: Media dengan ID 1 sudah ada di library.
  Total media di library tetap: 6

[9] Ringkasan.
------------------------------------------------------------------------
  Total media di library : 6
  Total koleksi user     : 2
  User memiliki Frieren? : ya
```

### 14.2 Smoke Test

```text
PASS  1. Anime dapat dibuat
PASS  2. Anime merupakan instance dari Media
...
PASS  40. findMedia() mengembalikan semua judul yang cocok

========================================================================
TOTAL: 40 | PASS: 40 | FAIL: 0
Semua smoke test lulus.
```

---

## 15. Batasan Prototype

Backend ini sengaja dibatasi agar fokus pada materi PHP OOP:

- **Data hanya disimpan di memori.** Data hilang saat program selesai.
- **Belum menggunakan database.** Tidak ada MySQL, SQLite, PDO, atau ORM.
- **Belum terhubung ke frontend FlipPlay.** Folder `src/` tidak memanggil backend ini.
- **Belum terhubung ke API Jikan.** Tidak ada request jaringan.
- **Bukan aplikasi web.** Tidak ada routing, session, login, atau halaman HTML dari PHP.
- **Tidak ada penyimpanan permanen.** Tidak ada file data, cookie, atau localStorage.
- **Tidak ada validasi email lanjutan.** Email user hanya disimpan sebagai string.
- **Tidak ada autentikasi atau hak akses.** Ini simulasi object, bukan sistem produksi.
- **Tidak ada Composer/PHPUnit.** Semua pengujian memakai PHP murni.

Dengan kata lain, backend ini adalah **prototype engine CLI** untuk mendemonstrasikan
class, object, inheritance, encapsulation, abstraction, polymorphism, namespace,
type hinting, return type, dan strict types. Integrasi dengan frontend, API, atau
database berada di luar scope Modul 3.

---

## 16. Checklist Demo Singkat

1. Tampilkan struktur folder `backend/`.
2. Buka `backend/src/Models/Media.php` dan jelaskan abstract class, property private, abstract method `getType()`, serta `formatGenres()` yang `protected`.
3. Buka `backend/src/Models/Anime.php` dan tunjukkan `extends Media`, `parent::__construct()`, serta override `getType()` dan `getDetail()`.
4. Buka `backend/src/Models/User.php` dan jelaskan encapsulation, koleksi, serta pencegahan duplikat.
5. Buka `backend/src/Services/Library.php` dan jelaskan constructor variadic, `addMedia()`, `findMedia()`, serta penolakan duplikat.
6. Jalankan `php backend/index.php`.
7. Tunjukkan pencarian parsial/case-insensitive, detail media, koleksi user, dan penolakan duplikat.
8. Jalankan `php backend/tests/smoke.php` dan tunjukkan **40 PASS, 0 FAIL**.
9. Tegaskan bahwa frontend, API Jikan, dan database **tidak** digunakan pada modul ini.
