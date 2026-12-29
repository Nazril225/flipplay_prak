<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class MediaApiTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function validPayload(array $overrides = []): array
    {
        return array_merge([
            'title' => "Frieren: Beyond Journey's End",
            'type' => 'anime',
            'genres' => ['Adventure', 'Drama'],
            'status' => 'Finished Airing',
            'release_year' => 2023,
            'episodes' => 28,
            'studio' => 'Madhouse',
            'score' => 9.0,
            'synopsis' => 'Perjalanan penyihir elf mengenang sahabat-sahabatnya.',
            'poster_url' => 'https://example.com/frieren.jpg',
        ], $overrides);
    }

    private function tokenFor(User $user): string
    {
        return JWTAuth::fromUser($user);
    }

    public function test_index_returns_media_list(): void
    {
        Media::factory()->count(3)->create();

        $response = $this->getJson('/api/media');

        $response->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'title',
                        'type',
                        'genres',
                        'status',
                        'release_year',
                        'episodes',
                        'studio',
                        'score',
                        'synopsis',
                        'poster_url',
                        'users_count',
                        'created_at',
                        'updated_at',
                    ],
                ],
            ]);
    }

    public function test_show_returns_media_detail(): void
    {
        $media = Media::factory()->create(['title' => 'One Piece']);
        $user = User::factory()->create();
        $media->users()->attach($user->id);

        $response = $this->getJson("/api/media/{$media->id}");

        $response->assertOk()
            ->assertJsonPath('data.id', $media->id)
            ->assertJsonPath('data.title', 'One Piece')
            ->assertJsonPath('data.users_count', 1)
            ->assertJsonCount(1, 'data.users')
            ->assertJsonPath('data.users.0.id', $user->id);
    }

    public function test_show_media_does_not_expose_users_email(): void
    {
        $media = Media::factory()->create(['title' => 'Media Publik']);
        $user = User::factory()->create([
            'name' => 'Kolektor Publik',
            'email' => 'rahasia@example.com',
        ]);
        $media->users()->attach($user->id);

        $response = $this->getJson("/api/media/{$media->id}");

        $response->assertOk()
            ->assertJsonPath('data.users.0.id', $user->id)
            ->assertJsonPath('data.users.0.name', 'Kolektor Publik');

        $publicUser = $response->json('data.users.0');
        $this->assertArrayNotHasKey('email', $publicUser);
        $this->assertArrayNotHasKey('password', $publicUser);
        $this->assertArrayNotHasKey('remember_token', $publicUser);
    }

    public function test_store_creates_media(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', $this->validPayload());

        $response->assertCreated()
            ->assertJsonPath('data.title', "Frieren: Beyond Journey's End")
            ->assertJsonPath('data.type', 'anime')
            ->assertJsonPath('data.genres', ['Adventure', 'Drama']);

        $this->assertDatabaseHas('media', [
            'title' => "Frieren: Beyond Journey's End",
            'type' => 'anime',
            'user_id' => $creator->id,
        ]);
    }

    public function test_store_rejects_empty_title(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', $this->validPayload(['title' => '']));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('title');
    }

    public function test_store_rejects_duplicate_title(): void
    {
        $creator = User::factory()->creator()->create();
        Media::factory()->create(['title' => 'Judul Duplikat']);

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', $this->validPayload(['title' => 'Judul Duplikat']));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('title');

        $this->assertDatabaseCount('media', 1);
    }

    public function test_store_rejects_missing_required_fields(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', []);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors([
                'title',
                'type',
                'genres',
                'status',
                'release_year',
            ]);
    }

    public function test_store_rejects_invalid_type(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', $this->validPayload(['type' => 'movie']));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('type');
    }

    public function test_store_ignores_protected_fields(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/media', $this->validPayload([
                'id' => 999,
                'user_id' => 123,
                'created_at' => '2000-01-01 00:00:00',
                'updated_at' => '2000-01-01 00:00:00',
            ]));

        $response->assertCreated();

        $this->assertDatabaseMissing('media', ['id' => 999]);
        $this->assertDatabaseHas('media', [
            'title' => "Frieren: Beyond Journey's End",
            'user_id' => $creator->id,
        ]);
    }

    public function test_update_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Lama',
            'status' => 'Currently Airing',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/media/{$media->id}", [
                'title' => 'Judul Baru',
                'status' => 'Finished Airing',
            ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Judul Baru')
            ->assertJsonPath('data.status', 'Finished Airing');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Baru',
            'status' => 'Finished Airing',
        ]);
    }

    public function test_update_rejects_duplicate_title(): void
    {
        $creator = User::factory()->creator()->create();
        Media::factory()->create(['title' => 'Judul Sudah Ada']);
        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Sendiri',
            'status' => 'Currently Airing',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/media/{$media->id}", [
                'title' => 'Judul Sudah Ada',
                'status' => 'Finished Airing',
            ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('title');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Sendiri',
            'status' => 'Currently Airing',
        ]);
    }

    public function test_update_allows_keeping_its_own_title(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Tetap',
            'status' => 'Currently Airing',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/media/{$media->id}", [
                'title' => 'Judul Tetap',
                'status' => 'Finished Airing',
            ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Judul Tetap')
            ->assertJsonPath('data.status', 'Finished Airing');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Tetap',
            'status' => 'Finished Airing',
        ]);
    }

    public function test_patch_partial_only_updates_given_field(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Tetap',
            'status' => 'Currently Airing',
            'studio' => 'Studio Lama',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/media/{$media->id}", [
                'status' => 'Finished Airing',
            ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Judul Tetap')
            ->assertJsonPath('data.status', 'Finished Airing')
            ->assertJsonPath('data.studio', 'Studio Lama');
    }

    public function test_destroy_deletes_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/media/{$media->id}");

        $response->assertNoContent();
        $this->assertDatabaseMissing('media', ['id' => $media->id]);
    }

    public function test_show_returns_404_for_unknown_media(): void
    {
        $this->getJson('/api/media/999999')
            ->assertNotFound()
            ->assertJsonPath('message', 'Data tidak ditemukan.');
    }
}
