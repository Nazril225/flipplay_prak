<?php

namespace Database\Factories;

use App\Models\Media;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Media>
 */
class MediaFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $genres = [
            'Action',
            'Adventure',
            'Comedy',
            'Drama',
            'Fantasy',
            'Romance',
            'Sci-Fi',
            'Slice of Life',
            'Sports',
            'Thriller',
        ];

        return [
            'user_id' => null,
            'title' => fake()->unique()->words(3, true),
            'type' => fake()->randomElement(['anime', 'manga', 'drama', 'light_novel']),
            'genres' => array_values(fake()->randomElements($genres, fake()->numberBetween(1, 3))),
            'status' => fake()->randomElement(['Finished Airing', 'Currently Airing', 'Not yet aired']),
            'release_year' => fake()->numberBetween(1990, (int) now()->year),
            'episodes' => fake()->optional(0.7)->numberBetween(1, 200),
            'studio' => fake()->optional(0.7)->company(),
            'score' => fake()->optional(0.8)->randomFloat(1, 1, 10),
            'synopsis' => fake()->optional(0.8)->paragraph(),
            'poster_url' => null,
            'file_path' => null,
        ];
    }

    /**
     * Indicate that the media belongs to the given creator.
     */
    public function forCreator(User $creator): static
    {
        return $this->state(fn (array $attributes) => [
            'user_id' => $creator->getKey(),
        ]);
    }
}
