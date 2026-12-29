<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class CreatorMediaApiTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function validPayload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Karya Creator',
            'type' => 'anime',
            'genres' => ['Fantasy', 'Adventure'],
            'status' => 'Currently Airing',
            'release_year' => 2026,
            'episodes' => 12,
            'studio' => 'Studio Creator',
            'score' => 8.5,
            'synopsis' => 'Karya milik creator.',
            'poster_url' => 'https://example.com/poster.jpg',
        ], $overrides);
    }

    private function tokenFor(User $user): string
    {
        return JWTAuth::fromUser($user);
    }

    public function test_index_returns_only_media_owned_by_authenticated_creator(): void
    {
        $creator = User::factory()->creator()->create();
        $otherCreator = User::factory()->creator()->create();

        $ownMedia = Media::factory()->forCreator($creator)->create(['title' => 'Media Sendiri']);
        Media::factory()->forCreator($otherCreator)->create(['title' => 'Media Creator Lain']);

        $response = $this->withToken($this->tokenFor($creator))
            ->getJson('/api/creator/media');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownMedia->id)
            ->assertJsonPath('data.0.title', 'Media Sendiri')
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'title',
                        'type',
                        'genres',
                        'status',
                        'release_year',
                        'users_count',
                    ],
                ],
            ]);
    }

    public function test_index_requires_authentication(): void
    {
        $this->getJson('/api/creator/media')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
    }

    public function test_index_rejects_regular_user(): void
    {
        $user = User::factory()->create();

        $this->withToken($this->tokenFor($user))
            ->getJson('/api/creator/media')
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk mengakses resource ini.');
    }

    public function test_store_creates_media_owned_by_creator(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/creator/media', $this->validPayload());

        $response->assertCreated()
            ->assertJsonPath('data.title', 'Karya Creator')
            ->assertJsonPath('data.type', 'anime');

        $this->assertDatabaseHas('media', [
            'title' => 'Karya Creator',
            'user_id' => $creator->id,
        ]);
    }

    public function test_store_rejects_duplicate_title(): void
    {
        $creator = User::factory()->creator()->create();
        Media::factory()->create(['title' => 'Karya Creator']);

        $this->withToken($this->tokenFor($creator))
            ->postJson('/api/creator/media', $this->validPayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('title');

        $this->assertDatabaseCount('media', 1);
    }

    public function test_store_rejects_regular_user(): void
    {
        $user = User::factory()->create();

        $this->withToken($this->tokenFor($user))
            ->postJson('/api/creator/media', $this->validPayload())
            ->assertForbidden();

        $this->assertDatabaseMissing('media', [
            'title' => 'Karya Creator',
        ]);
    }

    public function test_show_returns_own_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create(['title' => 'Media Sendiri']);

        $this->withToken($this->tokenFor($creator))
            ->getJson("/api/creator/media/{$media->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $media->id)
            ->assertJsonPath('data.title', 'Media Sendiri');
    }

    public function test_show_rejects_other_creators_media(): void
    {
        $creator = User::factory()->creator()->create();
        $otherCreator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($otherCreator)->create();

        $this->withToken($this->tokenFor($creator))
            ->getJson("/api/creator/media/{$media->id}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');
    }

    public function test_update_updates_own_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Lama',
            'status' => 'Currently Airing',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/creator/media/{$media->id}", [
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

    public function test_update_rejects_other_creators_media_without_changing_it(): void
    {
        $creator = User::factory()->creator()->create();
        $otherCreator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($otherCreator)->create(['title' => 'Judul Asli']);

        $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/creator/media/{$media->id}", [
                'title' => 'Percobaan Tidak Sah',
            ])
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Asli',
        ]);
    }

    public function test_update_rejects_unowned_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->create(['user_id' => null, 'title' => 'Tanpa Pemilik']);

        $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/creator/media/{$media->id}", [
                'title' => 'Percobaan Tidak Sah',
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Tanpa Pemilik',
        ]);
    }

    public function test_destroy_deletes_own_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();

        $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/creator/media/{$media->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('media', ['id' => $media->id]);
    }

    public function test_destroy_rejects_other_creators_media(): void
    {
        $creator = User::factory()->creator()->create();
        $otherCreator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($otherCreator)->create();

        $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/creator/media/{$media->id}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');

        $this->assertDatabaseHas('media', ['id' => $media->id]);
    }

    public function test_destroy_rejects_unowned_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->create(['user_id' => null]);

        $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/creator/media/{$media->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('media', ['id' => $media->id]);
    }

    public function test_legacy_mutation_routes_are_creator_only(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create(['user_id' => null]);

        $this->withToken($this->tokenFor($user))
            ->postJson('/api/media', $this->validPayload())
            ->assertForbidden();

        $this->withToken($this->tokenFor($user))
            ->patchJson("/api/media/{$media->id}", ['title' => 'Tidak Sah'])
            ->assertForbidden();

        $this->withToken($this->tokenFor($user))
            ->deleteJson("/api/media/{$media->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('media', ['id' => $media->id]);
    }
}
