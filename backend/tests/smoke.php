<?php

declare(strict_types=1);

use FlipPlay\Models\Anime;
use FlipPlay\Models\Media;
use FlipPlay\Models\User;
use FlipPlay\Services\Library;

require_once __DIR__ . '/../src/Models/Media.php';
require_once __DIR__ . '/../src/Models/Anime.php';
require_once __DIR__ . '/../src/Models/User.php';
require_once __DIR__ . '/../src/Services/Library.php';

/**
 * Runner sederhana tanpa PHPUnit.
 *
 * Setiap closure dianggap satu pengujian. Jika closure melempar exception
 * atau assertion gagal, pengujian ditandai FAIL. Exit code menjadi 1 bila
 * ada satu saja pengujian yang gagal.
 */
final class SmokeRunner
{
    private int $total = 0;
    private int $passed = 0;
    private int $failed = 0;

    /** @var list<string> */
    private array $failures = [];

    public function run(string $name, callable $test): void
    {
        $this->total++;

        try {
            $test();
            $this->passed++;
            echo 'PASS  ' . $name . PHP_EOL;
        } catch (Throwable $exception) {
            $this->failed++;
            $this->failures[] = $name . ': ' . $exception->getMessage();
            echo 'FAIL  ' . $name . PHP_EOL;
            echo '      ' . $exception->getMessage() . PHP_EOL;
        }
    }

    public function finish(): int
    {
        echo PHP_EOL . str_repeat('=', 72) . PHP_EOL;
        printf(
            "TOTAL: %d | PASS: %d | FAIL: %d\n",
            $this->total,
            $this->passed,
            $this->failed
        );

        if ($this->failed > 0) {
            echo PHP_EOL . 'Detail kegagalan:' . PHP_EOL;

            foreach ($this->failures as $failure) {
                echo '  - ' . $failure . PHP_EOL;
            }

            return 1;
        }

        echo 'Semua smoke test lulus.' . PHP_EOL;

        return 0;
    }
}

function describeValue(mixed $value): string
{
    if (is_object($value)) {
        return get_class($value);
    }

    if (is_array($value)) {
        $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return $encoded === false ? 'array' : $encoded;
    }

    if (is_bool($value)) {
        return $value ? 'true' : 'false';
    }

    if ($value === null) {
        return 'null';
    }

    return var_export($value, true);
}

function assertTrue(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function assertSameValue(mixed $expected, mixed $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException(
            $message
            . ' Diharapkan: ' . describeValue($expected)
            . '; diterima: ' . describeValue($actual) . '.'
        );
    }
}

function assertNullValue(mixed $actual, string $message): void
{
    if ($actual !== null) {
        throw new RuntimeException(
            $message . ' Diharapkan null; diterima: ' . describeValue($actual) . '.'
        );
    }
}

function assertInstanceOfClass(string $expectedClass, object $actual, string $message): void
{
    if (!$actual instanceof $expectedClass) {
        throw new RuntimeException(
            $message
            . ' Diharapkan instance ' . $expectedClass
            . '; diterima: ' . get_class($actual) . '.'
        );
    }
}

function assertStringContains(string $needle, string $haystack, string $message): void
{
    if (!str_contains($haystack, $needle)) {
        throw new RuntimeException(
            $message . ' Teks "' . $needle . '" tidak ditemukan pada: ' . $haystack
        );
    }
}

function assertParameterType(string $expectedType, ReflectionParameter $parameter, string $message): void
{
    $type = $parameter->getType();

    if (!$type instanceof ReflectionNamedType) {
        throw new RuntimeException($message . ' Parameter harus memiliki tipe bernama.');
    }

    if ($expectedType !== $type->getName()) {
        throw new RuntimeException(
            $message
            . ' Diharapkan: ' . $expectedType
            . '; diterima: ' . $type->getName() . '.'
        );
    }

    if ($parameter->allowsNull()) {
        throw new RuntimeException($message . ' Parameter tidak boleh nullable.');
    }
}

function assertReturnType(
    string $expectedType,
    bool $expectedNullable,
    ReflectionMethod $method,
    string $message
): void {
    $type = $method->getReturnType();

    if (!$type instanceof ReflectionNamedType) {
        throw new RuntimeException($message . ' Method harus memiliki return type bernama.');
    }

    if ($expectedType !== $type->getName()) {
        throw new RuntimeException(
            $message
            . ' Diharapkan: ' . $expectedType
            . '; diterima: ' . $type->getName() . '.'
        );
    }

    if ($expectedNullable !== $type->allowsNull()) {
        throw new RuntimeException(
            $message
            . ' Nullable diharapkan: ' . ($expectedNullable ? 'true' : 'false')
            . '; diterima: ' . ($type->allowsNull() ? 'true' : 'false') . '.'
        );
    }
}

$runner = new SmokeRunner();

// -------------------------------------------------------------------------
// Fixture
// -------------------------------------------------------------------------
$frieren = new Anime(
    1,
    "Frieren: Beyond Journey's End",
    ['Adventure', 'Drama'],
    'Finished Airing',
    2023,
    28,
    'Madhouse'
);

$onePiece = new Anime(
    2,
    'One Piece',
    ['Action', 'Adventure', 'Fantasy'],
    'Currently Airing',
    1999,
    null,
    'Toei Animation'
);

$haikyuu = new Anime(
    5,
    'Haikyuu!!',
    ['Sports', 'Comedy'],
    'Finished Airing',
    2014,
    25,
    'Production I.G'
);

// -------------------------------------------------------------------------
// Media dan Anime
// -------------------------------------------------------------------------
$runner->run('1. Anime dapat dibuat', static function () use ($frieren): void {
    assertInstanceOfClass(Anime::class, $frieren, 'Object gagal dibuat sebagai Anime.');
    assertSameValue(
        "Frieren: Beyond Journey's End",
        $frieren->getTitle(),
        'Judul Anime tidak sesuai.'
    );
});

$runner->run('2. Anime merupakan instance dari Media', static function () use ($frieren): void {
    assertInstanceOfClass(Media::class, $frieren, 'Anime harus merupakan turunan Media.');
    assertTrue($frieren instanceof Media, 'Operator instanceof Media harus bernilai true.');
});

$runner->run('3. getType() menghasilkan jenis media yang benar', static function () use ($frieren): void {
    assertSameValue('Anime', $frieren->getType(), 'getType() harus mengembalikan "Anime".');
});

$runner->run('4. Getter Media mengembalikan data yang benar', static function () use ($frieren): void {
    assertSameValue(1, $frieren->getId(), 'getId() tidak sesuai.');
    assertSameValue(
        "Frieren: Beyond Journey's End",
        $frieren->getTitle(),
        'getTitle() tidak sesuai.'
    );
    assertSameValue(
        ['Adventure', 'Drama'],
        $frieren->getGenres(),
        'getGenres() tidak sesuai.'
    );
    assertSameValue('Finished Airing', $frieren->getStatus(), 'getStatus() tidak sesuai.');
    assertSameValue(2023, $frieren->getReleaseYear(), 'getReleaseYear() tidak sesuai.');
});

$runner->run('5. Getter Anime mengembalikan episode dan studio', static function () use ($frieren, $onePiece): void {
    assertSameValue(28, $frieren->getEpisodes(), 'getEpisodes() Frieren tidak sesuai.');
    assertSameValue('Madhouse', $frieren->getStudio(), 'getStudio() Frieren tidak sesuai.');
    assertNullValue($onePiece->getEpisodes(), 'Episode One Piece yang belum diketahui harus null.');
    assertSameValue('Toei Animation', $onePiece->getStudio(), 'getStudio() One Piece tidak sesuai.');
});

$runner->run('6. getDetail() memuat informasi dasar dan khusus Anime', static function () use ($frieren): void {
    $detail = $frieren->getDetail();

    foreach ([
        'Anime',
        "Frieren: Beyond Journey's End",
        'Adventure, Drama',
        'Finished Airing',
        '2023',
        'Episode: 28',
        'Studio: Madhouse'
    ] as $expected) {
        assertStringContains($expected, $detail, 'Detail Anime tidak lengkap.');
    }
});

// -------------------------------------------------------------------------
// Library
// -------------------------------------------------------------------------
$runner->run('7. Library menerima media lewat constructor variadic', static function () use ($frieren, $onePiece): void {
    $library = new Library($frieren, $onePiece);
    $ids = array_map(
        static fn (Media $media): int => $media->getId(),
        $library->listMedia()
    );

    assertSameValue(2, $library->count(), 'Constructor variadic harus menerima dua media.');
    assertSameValue([1, 2], $ids, 'Media dari constructor variadic tidak sesuai.');
});

$runner->run('8. addMedia() menambahkan media', static function () use ($frieren): void {
    $library = new Library();
    $library->addMedia($frieren);

    assertSameValue(1, $library->count(), 'addMedia() tidak menambah jumlah media.');
    assertSameValue(
        $frieren,
        $library->getMediaDetail(1),
        'Media yang ditambahkan harus dapat diambil kembali.'
    );
});

$runner->run('9. listMedia() mengembalikan daftar media', static function () use ($frieren, $onePiece): void {
    $library = new Library($frieren, $onePiece);
    $titles = array_map(
        static fn (Media $media): string => $media->getTitle(),
        $library->listMedia()
    );

    assertSameValue(
        ["Frieren: Beyond Journey's End", 'One Piece'],
        $titles,
        'listMedia() tidak mengembalikan daftar yang sesuai.'
    );
});

$runner->run('10. count() mengembalikan jumlah media', static function () use ($frieren, $onePiece, $haikyuu): void {
    $library = new Library($frieren, $onePiece, $haikyuu);

    assertSameValue(3, $library->count(), 'count() tidak sesuai jumlah media.');
});

$runner->run('11. findMedia() mencari judul parsial', static function () use ($frieren, $onePiece): void {
    $library = new Library($frieren, $onePiece);
    $results = $library->findMedia('rier');

    assertSameValue(1, count($results), 'Pencarian parsial "rier" harus menemukan satu media.');
    assertSameValue(
        $frieren,
        $results[0],
        'Pencarian parsial harus menemukan Frieren.'
    );
});

$runner->run('12. findMedia() tidak membedakan huruf besar dan kecil', static function () use ($frieren, $onePiece): void {
    $library = new Library($frieren, $onePiece);

    assertSameValue(1, count($library->findMedia('FRIEREN')), 'Pencarian huruf besar harus berhasil.');
    assertSameValue(1, count($library->findMedia('oNe')), 'Pencarian campuran huruf harus berhasil.');
});

$runner->run('13. findMedia() mengembalikan array kosong jika tidak ditemukan', static function () use ($frieren): void {
    $library = new Library($frieren);

    assertSameValue([], $library->findMedia('Naruto'), 'Pencarian tanpa hasil harus mengembalikan array kosong.');
});

$runner->run('14. findMedia() menangani string kosong', static function () use ($frieren): void {
    $library = new Library($frieren);

    assertSameValue([], $library->findMedia(''), 'String kosong harus mengembalikan array kosong.');
    assertSameValue([], $library->findMedia('   '), 'String spasi saja harus mengembalikan array kosong.');
});

$runner->run('15. getMediaDetail() menemukan media berdasarkan ID', static function () use ($frieren): void {
    $library = new Library($frieren);
    $media = $library->getMediaDetail(1);

    assertInstanceOfClass(Media::class, $media, 'Detail harus berupa Media.');
    assertSameValue($frieren, $media, 'Detail ID 1 harus Frieren.');
    assertSameValue('Anime', $media->getType(), 'Detail harus mempertahankan tipe Anime.');
});

$runner->run('16. getMediaDetail() mengembalikan null jika ID tidak ditemukan', static function () use ($frieren): void {
    $library = new Library($frieren);

    assertNullValue(
        $library->getMediaDetail(999),
        'ID yang tidak ada harus mengembalikan null.'
    );
});

$runner->run('17. Library menolak ID duplikat menggunakan InvalidArgumentException', static function () use ($frieren): void {
    $library = new Library($frieren);
    $caught = false;

    try {
        $library->addMedia($frieren);
    } catch (InvalidArgumentException $exception) {
        $caught = true;
        assertStringContains(
            'sudah ada',
            $exception->getMessage(),
            'Pesan exception duplikat tidak menjelaskan masalah.'
        );
    }

    assertTrue($caught, 'ID duplikat harus melempar InvalidArgumentException.');
});

$runner->run('18. Jumlah Library tidak bertambah setelah penolakan duplikat', static function () use ($frieren, $onePiece): void {
    $library = new Library($frieren, $onePiece);
    $before = $library->count();
    $caught = false;

    try {
        $library->addMedia($frieren);
    } catch (InvalidArgumentException $exception) {
        $caught = true;
    }

    assertTrue($caught, 'Duplikat harus ditolak sebelum pengecekan jumlah.');
    assertSameValue($before, $library->count(), 'Jumlah media tidak boleh bertambah setelah duplikat.');
});

// -------------------------------------------------------------------------
// User
// -------------------------------------------------------------------------
$runner->run('19. User dapat dibuat melalui constructor', static function (): void {
    $user = new User(7, 'Pengguna Demo', 'demo@flipplay.test');

    assertSameValue(7, $user->getId(), 'ID user tidak sesuai.');
    assertSameValue('Pengguna Demo', $user->getName(), 'Nama user tidak sesuai.');
    assertSameValue('demo@flipplay.test', $user->getEmail(), 'Email user tidak sesuai.');
    assertSameValue(0, $user->getCollectionCount(), 'Koleksi user baru harus kosong.');
});

$runner->run('20. User dapat menambahkan media ke koleksi', static function () use ($frieren): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
    $user->addToCollection($frieren);

    $collection = $user->getCollection();

    assertSameValue(1, count($collection), 'Koleksi harus berisi satu media.');
    assertSameValue($frieren, $collection[0], 'Media yang ditambahkan tidak sesuai.');
});

$runner->run('21. User tidak menambahkan ID media yang sama dua kali', static function () use ($frieren, $haikyuu): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
    $user->addToCollection($frieren);
    $user->addToCollection($haikyuu);
    $user->addToCollection($frieren);

    assertSameValue(2, $user->getCollectionCount(), 'Duplikat media user harus diabaikan.');
});

$runner->run('22. getCollection() mengembalikan koleksi', static function () use ($frieren, $haikyuu): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
    $user->addToCollection($frieren);
    $user->addToCollection($haikyuu);

    $titles = array_map(
        static fn (Media $media): string => $media->getTitle(),
        $user->getCollection()
    );

    assertSameValue(
        ["Frieren: Beyond Journey's End", 'Haikyuu!!'],
        $titles,
        'getCollection() tidak mengembalikan koleksi yang sesuai.'
    );
});

$runner->run('23. getCollectionCount() menghitung koleksi', static function () use ($frieren, $haikyuu): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');

    assertSameValue(0, $user->getCollectionCount(), 'Koleksi awal harus berjumlah 0.');

    $user->addToCollection($frieren);
    $user->addToCollection($haikyuu);

    assertSameValue(2, $user->getCollectionCount(), 'Jumlah koleksi harus 2.');
});

$runner->run('24. hasMedia() mengidentifikasi media yang dimiliki pengguna', static function () use ($frieren, $haikyuu): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
    $user->addToCollection($frieren);
    $user->addToCollection($haikyuu);

    assertTrue($user->hasMedia(1), 'hasMedia(1) harus true.');
    assertTrue($user->hasMedia(5), 'hasMedia(5) harus true.');
});

$runner->run('25. hasMedia() mengembalikan false untuk ID yang tidak dimiliki', static function () use ($frieren): void {
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
    $user->addToCollection($frieren);

    assertTrue(!$user->hasMedia(999), 'hasMedia(999) harus false untuk media yang tidak dimiliki.');
});

// -------------------------------------------------------------------------
// Encapsulation
// -------------------------------------------------------------------------
$runner->run('26. Property utama Media private', static function (): void {
    foreach (['id', 'title', 'genres', 'status', 'releaseYear'] as $propertyName) {
        $property = new ReflectionProperty(Media::class, $propertyName);
        assertTrue(
            $property->isPrivate(),
            'Property Media::$' . $propertyName . ' harus private.'
        );
    }
});

$runner->run('27. Property tambahan Anime private', static function (): void {
    foreach (['episodes', 'studio'] as $propertyName) {
        $property = new ReflectionProperty(Anime::class, $propertyName);
        assertTrue(
            $property->isPrivate(),
            'Property Anime::$' . $propertyName . ' harus private.'
        );
    }
});

$runner->run('28. Property User private', static function (): void {
    foreach (['id', 'name', 'email', 'collection'] as $propertyName) {
        $property = new ReflectionProperty(User::class, $propertyName);
        assertTrue(
            $property->isPrivate(),
            'Property User::$' . $propertyName . ' harus private.'
        );
    }
});

$runner->run('29. Property Library private', static function (): void {
    $property = new ReflectionProperty(Library::class, 'media');
    assertTrue($property->isPrivate(), 'Property Library::$media harus private.');
});

// -------------------------------------------------------------------------
// Struktur class, namespace, dan method
// -------------------------------------------------------------------------
$runner->run('30. Media adalah abstract class', static function (): void {
    $reflection = new ReflectionClass(Media::class);
    $getType = new ReflectionMethod(Media::class, 'getType');

    assertTrue($reflection->isAbstract(), 'Media harus abstract.');
    assertTrue($getType->isAbstract(), 'Media::getType() harus abstract.');
});

$runner->run('31. Namespace dan FQCN sesuai rancangan', static function () use ($frieren): void {
    $library = new Library();
    $user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');

    assertSameValue(Anime::class, get_class($frieren), 'FQCN Anime tidak sesuai.');
    assertSameValue(User::class, get_class($user), 'FQCN User tidak sesuai.');
    assertSameValue(Library::class, get_class($library), 'FQCN Library tidak sesuai.');
    assertTrue(
        str_starts_with(get_class($frieren), 'FlipPlay\\Models\\'),
        'Anime harus berada di namespace FlipPlay\\Models.'
    );
    assertTrue(
        str_starts_with(get_class($library), 'FlipPlay\\Services\\'),
        'Library harus berada di namespace FlipPlay\\Services.'
    );
});

$runner->run('32. Method penting tersedia', static function (): void {
    $publicMethods = [
        Media::class => [
            'getId',
            'getTitle',
            'getGenres',
            'getStatus',
            'getReleaseYear',
            'getType',
            'getDetail'
        ],
        Anime::class => [
            'getEpisodes',
            'getStudio',
            'getType',
            'getDetail'
        ],
        User::class => [
            'getId',
            'getName',
            'getEmail',
            'addToCollection',
            'getCollection',
            'getCollectionCount',
            'hasMedia'
        ],
        Library::class => [
            'addMedia',
            'listMedia',
            'findMedia',
            'getMediaDetail',
            'count'
        ]
    ];

    foreach ($publicMethods as $class => $methods) {
        foreach ($methods as $method) {
            assertTrue(
                method_exists($class, $method),
                'Method ' . $class . '::' . $method . '() tidak ditemukan.'
            );
            assertTrue(
                (new ReflectionMethod($class, $method))->isPublic(),
                'Method ' . $class . '::' . $method . '() harus public.'
            );
        }
    }

    $normalizeTitle = new ReflectionMethod(Library::class, 'normalizeTitle');
    assertTrue(
        $normalizeTitle->isPrivate(),
        'Library::normalizeTitle() harus private.'
    );
});

// -------------------------------------------------------------------------
// Type hinting, return type, dan strict_types
// -------------------------------------------------------------------------
$runner->run('33. Type hinting parameter method utama sesuai', static function (): void {
    $addMedia = new ReflectionMethod(Library::class, 'addMedia');
    assertParameterType(
        Media::class,
        $addMedia->getParameters()[0],
        'Library::addMedia() harus menerima parameter Media.'
    );

    $findMedia = new ReflectionMethod(Library::class, 'findMedia');
    assertParameterType(
        'string',
        $findMedia->getParameters()[0],
        'Library::findMedia() harus menerima parameter string.'
    );

    $addToCollection = new ReflectionMethod(User::class, 'addToCollection');
    assertParameterType(
        Media::class,
        $addToCollection->getParameters()[0],
        'User::addToCollection() harus menerima parameter Media.'
    );
});

$runner->run('34. Return type method utama sesuai dan nullable tepat', static function (): void {
    assertReturnType(
        Media::class,
        true,
        new ReflectionMethod(Library::class, 'getMediaDetail'),
        'Library::getMediaDetail() harus mengembalikan ?Media.'
    );
    assertReturnType(
        'int',
        false,
        new ReflectionMethod(Library::class, 'count'),
        'Library::count() harus mengembalikan int.'
    );
    assertReturnType(
        'array',
        false,
        new ReflectionMethod(Library::class, 'findMedia'),
        'Library::findMedia() harus mengembalikan array.'
    );
    assertReturnType(
        'bool',
        false,
        new ReflectionMethod(User::class, 'hasMedia'),
        'User::hasMedia() harus mengembalikan bool.'
    );
    assertReturnType(
        'int',
        true,
        new ReflectionMethod(Anime::class, 'getEpisodes'),
        'Anime::getEpisodes() harus mengembalikan ?int.'
    );
});

$runner->run('35. strict_types menolak tipe parameter yang salah', static function () use ($frieren): void {
    $library = new Library($frieren);
    $caught = false;

    try {
        // File ini memakai declare(strict_types=1), jadi int tidak dikonversi ke string.
        $library->findMedia(123);
    } catch (TypeError $exception) {
        $caught = true;
    }

    assertTrue($caught, 'findMedia(123) harus menghasilkan TypeError karena strict types.');
});

// -------------------------------------------------------------------------
// Access modifier dan polymorphism
// -------------------------------------------------------------------------
$runner->run('36. formatGenres() protected dan tidak ada property public', static function (): void {
    $formatGenres = new ReflectionMethod(Media::class, 'formatGenres');

    assertTrue($formatGenres->isProtected(), 'Media::formatGenres() harus protected.');
    assertTrue(
        !$formatGenres->isPublic(),
        'Media::formatGenres() tidak boleh dapat dipanggil langsung dari luar class.'
    );

    foreach ([Media::class, Anime::class, User::class, Library::class] as $class) {
        $publicProperties = (new ReflectionClass($class))
            ->getProperties(ReflectionProperty::IS_PUBLIC);

        assertSameValue(
            0,
            count($publicProperties),
            $class . ' tidak boleh memiliki property public.'
        );
    }
});

$runner->run('37. Polymorphism melalui Media memakai implementasi Anime', static function () use ($frieren): void {
    $library = new Library($frieren);
    $media = $library->getMediaDetail(1);

    assertTrue($media !== null, 'Media ID 1 harus ditemukan untuk menguji polymorphism.');
    assertInstanceOfClass(Media::class, $media, 'Object harus diperlakukan sebagai Media.');
    assertSameValue(Anime::class, get_class($media), 'Object konkret tetap harus Anime.');

    // Dipanggil dari variabel bertipe Media, tetapi implementasi Anime yang berjalan.
    assertSameValue('Anime', $media->getType(), 'getType() harus memakai override Anime.');

    $detail = $media->getDetail();

    assertStringContains(
        'Episode: 28',
        $detail,
        'getDetail() melalui Media harus memakai override Anime.'
    );
    assertStringContains(
        'Studio: Madhouse',
        $detail,
        'getDetail() melalui Media harus memuat data khusus Anime.'
    );
});

// -------------------------------------------------------------------------
// Edge case
// -------------------------------------------------------------------------
$runner->run('38. Media tidak dapat diinstansiasi langsung', static function (): void {
    $caught = false;

    try {
        new Media(99, 'Media Generik', [], 'Unknown', 2026);
    } catch (Error $exception) {
        $caught = true;
        assertStringContains(
            'abstract',
            strtolower($exception->getMessage()),
            'Error harus menjelaskan bahwa Media abstract.'
        );
    }

    assertTrue($caught, 'new Media() harus gagal karena Media adalah abstract class.');
});

$runner->run('39. Constructor variadic menolak ID duplikat', static function () use ($frieren): void {
    $caught = false;

    try {
        new Library($frieren, $frieren);
    } catch (InvalidArgumentException $exception) {
        $caught = true;
        assertStringContains(
            'sudah ada',
            $exception->getMessage(),
            'Pesan exception duplikat constructor tidak menjelaskan masalah.'
        );
    }

    assertTrue($caught, 'Constructor variadic harus menolak media dengan ID duplikat.');
});

$runner->run('40. findMedia() mengembalikan semua judul yang cocok', static function () use ($onePiece): void {
    $onePunchMan = new Anime(
        3,
        'One Punch Man',
        ['Action', 'Comedy'],
        'Finished Airing',
        2015,
        12,
        'Madhouse'
    );

    $library = new Library($onePiece, $onePunchMan);
    $results = $library->findMedia('one');
    $titles = array_map(
        static fn (Media $media): string => $media->getTitle(),
        $results
    );

    assertSameValue(2, count($results), 'Pencarian "one" harus menemukan dua media.');
    assertSameValue(
        ['One Piece', 'One Punch Man'],
        $titles,
        'findMedia() harus mengembalikan semua judul yang cocok.'
    );
});

exit($runner->finish());
