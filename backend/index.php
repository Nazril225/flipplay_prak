<?php

declare(strict_types=1);

use FlipPlay\Models\Anime;
use FlipPlay\Models\Media;
use FlipPlay\Models\User;
use FlipPlay\Services\Library;

require_once __DIR__ . '/src/Models/Media.php';
require_once __DIR__ . '/src/Models/Anime.php';
require_once __DIR__ . '/src/Models/User.php';
require_once __DIR__ . '/src/Services/Library.php';

function printSection(string $number, string $title): void
{
    echo PHP_EOL . '[' . $number . '] ' . $title . PHP_EOL;
    echo str_repeat('-', 72) . PHP_EOL;
}

/**
 * @param array<int, Media> $mediaList
 */
function printMediaList(array $mediaList): void
{
    foreach ($mediaList as $index => $media) {
        printf("  %d. %s\n", $index + 1, $media->getDetail());
    }
}

echo '=== FlipPlay — Modul 3: PHP OOP ===' . PHP_EOL;

// -------------------------------------------------------------------------
// Data contoh anime FlipPlay
// -------------------------------------------------------------------------
$frieren = new Anime(
    1,
    'Frieren: Beyond Journey\'s End',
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

$jujutsuKaisen = new Anime(
    3,
    'Jujutsu Kaisen',
    ['Action', 'Supernatural'],
    'Finished Airing',
    2020,
    24,
    'MAPPA'
);

$yourName = new Anime(
    4,
    'Your Name',
    ['Drama', 'Romance'],
    'Finished Airing',
    2016,
    1,
    'CoMix Wave Films'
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

$spyFamily = new Anime(
    6,
    'Spy x Family',
    ['Action', 'Comedy'],
    'Finished Airing',
    2022,
    12,
    'Wit Studio / CloverWorks'
);

// -------------------------------------------------------------------------
// [1] Membuat dan menambahkan media ke library
// -------------------------------------------------------------------------
printSection('1', 'Membuat dan menambahkan media ke library.');

$library = new Library($frieren, $onePiece);

printf(
    "  + [%d] %s (%s) ditambahkan lewat constructor Library.\n",
    $frieren->getId(),
    $frieren->getTitle(),
    $frieren->getType()
);
printf(
    "  + [%d] %s (%s) ditambahkan lewat constructor Library.\n",
    $onePiece->getId(),
    $onePiece->getTitle(),
    $onePiece->getType()
);

$additionalMedia = [
    $jujutsuKaisen,
    $yourName,
    $haikyuu,
    $spyFamily
];

foreach ($additionalMedia as $media) {
    $library->addMedia($media);
    printf(
        "  + [%d] %s (%s) ditambahkan lewat addMedia().\n",
        $media->getId(),
        $media->getTitle(),
        $media->getType()
    );
}

printf("  Total media di library: %d\n", $library->count());

// -------------------------------------------------------------------------
// [2] Menampilkan daftar seluruh media
// -------------------------------------------------------------------------
printSection('2', sprintf('Menampilkan daftar seluruh media (%d).', $library->count()));
printMediaList($library->listMedia());

// -------------------------------------------------------------------------
// [3] Mencari anime berdasarkan judul
// -------------------------------------------------------------------------
printSection('3', 'Mencari anime berdasarkan judul.');

$keywords = [
    'frieren',
    'ONE',
    'judul yang tidak ditemukan'
];

foreach ($keywords as $keyword) {
    $results = $library->findMedia($keyword);

    printf(
        "  Pencarian \"%s\" -> %d hasil\n",
        $keyword,
        count($results)
    );

    if ($results === []) {
        echo '    Tidak ada media yang cocok.' . PHP_EOL;
        continue;
    }

    printMediaList($results);
}

// -------------------------------------------------------------------------
// [4] Detail media ID 1
// -------------------------------------------------------------------------
printSection('4', 'Menampilkan detail media ID 1.');

$mediaDetail = $library->getMediaDetail(1);

if ($mediaDetail === null) {
    echo '  Media tidak ditemukan.' . PHP_EOL;
} else {
    echo '  ' . $mediaDetail->getDetail() . PHP_EOL;
}

// -------------------------------------------------------------------------
// [5] Detail media ID 999 (tidak ditemukan)
// -------------------------------------------------------------------------
printSection('5', 'Menampilkan detail media ID 999.');

$missingDetail = $library->getMediaDetail(999);

if ($missingDetail === null) {
    echo '  Hasil: null' . PHP_EOL;
    echo '  Media dengan ID 999 tidak ditemukan.' . PHP_EOL;
} else {
    echo '  ' . $missingDetail->getDetail() . PHP_EOL;
}

// -------------------------------------------------------------------------
// [6] Membuat user demo dan menambahkan dua anime
// -------------------------------------------------------------------------
printSection('6', 'Membuat User demo dan menambahkan dua anime ke koleksinya.');

$user = new User(1, 'Pengguna Demo', 'demo@flipplay.test');
$collectionIds = [1, 5];

foreach ($collectionIds as $mediaId) {
    $media = $library->getMediaDetail($mediaId);

    if ($media === null) {
        continue;
    }

    $user->addToCollection($media);
    printf(
        "  + [%d] %s ditambahkan ke koleksi.\n",
        $media->getId(),
        $media->getTitle()
    );
}

// Menguji pencegahan duplikat pada koleksi user.
$user->addToCollection($frieren);
printf(
    "  Percobaan menambahkan Frieren lagi diabaikan; koleksi tetap %d media.\n",
    $user->getCollectionCount()
);

// -------------------------------------------------------------------------
// [7] Informasi user dan koleksinya
// -------------------------------------------------------------------------
printSection('7', 'Menampilkan informasi user dan koleksinya.');

printf("  ID    : %d\n", $user->getId());
printf("  Nama  : %s\n", $user->getName());
printf("  Email : %s\n", $user->getEmail());
printf("  Koleksi (%d media):\n", $user->getCollectionCount());
printMediaList($user->getCollection());

// -------------------------------------------------------------------------
// [8] Penolakan ID duplikat pada library
// -------------------------------------------------------------------------
printSection('8', 'Menguji penolakan ID duplikat dengan try-catch.');

try {
    $library->addMedia($frieren);
    echo '  GAGAL: media duplikat seharusnya ditolak.' . PHP_EOL;
} catch (InvalidArgumentException $exception) {
    printf("  Duplikat ditolak: %s\n", $exception->getMessage());
    printf("  Total media di library tetap: %d\n", $library->count());
}

// -------------------------------------------------------------------------
// [9] Ringkasan
// -------------------------------------------------------------------------
printSection('9', 'Ringkasan.');

printf("  Total media di library : %d\n", $library->count());
printf("  Total koleksi user     : %d\n", $user->getCollectionCount());
printf(
    "  User memiliki Frieren? : %s\n",
    $user->hasMedia(1) ? 'ya' : 'tidak'
);

echo PHP_EOL . 'Simulasi Modul 3 selesai.' . PHP_EOL;
