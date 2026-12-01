<?php

namespace Database\Seeders;

use App\Models\Media;
use Illuminate\Database\Seeder;

class MediaSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $media = [
            [
                'title' => "Frieren: Beyond Journey's End",
                'type' => 'anime',
                'genres' => ['Adventure', 'Drama'],
                'status' => 'Finished Airing',
                'release_year' => 2023,
                'episodes' => 28,
                'studio' => 'Madhouse',
                'score' => 9.0,
                'synopsis' => 'Perjalanan Frieren, penyihir elf, mengenang sahabat-sahabatnya dan memahami arti waktu.',
            ],
            [
                'title' => 'One Piece',
                'type' => 'anime',
                'genres' => ['Action', 'Adventure', 'Fantasy'],
                'status' => 'Currently Airing',
                'release_year' => 1999,
                'episodes' => null,
                'studio' => 'Toei Animation',
                'score' => 8.7,
                'synopsis' => 'Monkey D. Luffy dan krunya berlayar mencari harta karun legendaris One Piece.',
            ],
            [
                'title' => 'Jujutsu Kaisen',
                'type' => 'anime',
                'genres' => ['Action', 'Supernatural'],
                'status' => 'Finished Airing',
                'release_year' => 2020,
                'episodes' => 24,
                'studio' => 'MAPPA',
                'score' => 8.6,
                'synopsis' => 'Yuji Itadori masuk ke dunia kutukan setelah menelan jari Sukuna.',
            ],
            [
                'title' => 'Haikyuu!!',
                'type' => 'anime',
                'genres' => ['Sports', 'Comedy'],
                'status' => 'Finished Airing',
                'release_year' => 2014,
                'episodes' => 25,
                'studio' => 'Production I.G',
                'score' => 8.8,
                'synopsis' => 'Shoyo Hinata mengejar mimpi menjadi pemain voli hebat bersama tim Karasuno.',
            ],
            [
                'title' => 'Berserk',
                'type' => 'manga',
                'genres' => ['Action', 'Dark Fantasy', 'Adventure'],
                'status' => 'Finished Airing',
                'release_year' => 1989,
                'episodes' => null,
                'studio' => null,
                'score' => 9.4,
                'synopsis' => 'Guts, seorang pendekar bayaran, berjuang di dunia gelap penuh pertempuran dan pengkhianatan.',
            ],
            [
                'title' => 'Vinland Saga',
                'type' => 'manga',
                'genres' => ['Action', 'Adventure', 'Historical'],
                'status' => 'Finished Airing',
                'release_year' => 2005,
                'episodes' => null,
                'studio' => null,
                'score' => 9.0,
                'synopsis' => 'Thorfinn mencari arti hidup dan balas dendam di tengah konflik Viking.',
            ],
            [
                'title' => 'Oshi no Ko',
                'type' => 'manga',
                'genres' => ['Drama', 'Supernatural'],
                'status' => 'Currently Airing',
                'release_year' => 2020,
                'episodes' => null,
                'studio' => null,
                'score' => 8.7,
                'synopsis' => 'Kisah dunia industri hiburan Jepang melalui sudut pandang kembaran Aqua dan Ruby.',
            ],
            [
                'title' => 'Senja di Jakarta',
                'type' => 'drama',
                'genres' => ['Drama', 'Romance'],
                'status' => 'Finished Airing',
                'release_year' => 2024,
                'episodes' => 8,
                'studio' => 'Studio Cahaya',
                'score' => 8.2,
                'synopsis' => 'Kisah dua sahabat yang kembali bertemu di Jakarta dan menghadapi pilihan hidup masing-masing.',
            ],
            [
                'title' => 'Mushoku Tensei',
                'type' => 'light_novel',
                'genres' => ['Fantasy', 'Adventure', 'Isekai'],
                'status' => 'Finished Airing',
                'release_year' => 2014,
                'episodes' => null,
                'studio' => null,
                'score' => 8.9,
                'synopsis' => 'Seorang pria bereinkarnasi ke dunia fantasi dan memulai hidup baru sebagai Rudeus.',
            ],
            [
                'title' => 'The Faraway Paladin',
                'type' => 'light_novel',
                'genres' => ['Fantasy', 'Adventure'],
                'status' => 'Finished Airing',
                'release_year' => 2018,
                'episodes' => null,
                'studio' => null,
                'score' => 8.0,
                'synopsis' => 'Will, seorang pemuda yang dibesarkan oleh tiga orang tua luar biasa, memulai perjalanan sebagai paladin.',
            ],
        ];

        foreach ($media as $item) {
            Media::updateOrCreate(
                [
                    'title' => $item['title'],
                    'type' => $item['type'],
                ],
                $item + ['poster_url' => null]
            );
        }
    }
}
