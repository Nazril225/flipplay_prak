<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class UserCollectionApiTest extends TestCase
{
    use RefreshDatabase;

    private function tokenFor(User $user): string
    {
        return JWTAuth::fromUser($user);
    }

    public function test_store_adds_media_to_user_collection(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();

        $response = $this->withToken($this->tokenFor($user))
            ->postJson("/api/users/{$user->id}/collection/{$media->id}");

        $response->assertCreated()
            ->assertJsonPath('data.id', $media->id);

        $this->assertDatabaseHas('media_user', [
            'user_id' => $user->id,
            'media_id' => $media->id,
        ]);
    }

    public function test_store_requires_authentication(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();

        $this->postJson("/api/users/{$user->id}/collection/{$media->id}")
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');

        $this->assertDatabaseCount('media_user', 0);
    }

    public function test_store_rejects_other_users_collection(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $media = Media::factory()->create();

        $this->withToken($this->tokenFor($user))
            ->postJson("/api/users/{$otherUser->id}/collection/{$media->id}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');

        $this->assertDatabaseMissing('media_user', [
            'user_id' => $otherUser->id,
            'media_id' => $media->id,
        ]);
    }

    public function test_store_returns_409_for_duplicate_collection_entry(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();
        $user->mediaCollection()->attach($media->id);

        $response = $this->withToken($this->tokenFor($user))
            ->postJson("/api/users/{$user->id}/collection/{$media->id}");

        $response->assertStatus(409)
            ->assertJsonPath('message', 'Media sudah ada dalam koleksi user.');

        $this->assertDatabaseCount('media_user', 1);
    }

    public function test_store_returns_404_for_unknown_user(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();

        $this->withToken($this->tokenFor($user))
            ->postJson("/api/users/999999/collection/{$media->id}")
            ->assertNotFound()
            ->assertJsonPath('message', 'Data tidak ditemukan.');
    }

    public function test_store_returns_404_for_unknown_media(): void
    {
        $user = User::factory()->create();

        $this->withToken($this->tokenFor($user))
            ->postJson("/api/users/{$user->id}/collection/999999")
            ->assertNotFound()
            ->assertJsonPath('message', 'Data tidak ditemukan.');
    }

    public function test_destroy_removes_media_from_collection(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();
        $user->mediaCollection()->attach($media->id);

        $response = $this->withToken($this->tokenFor($user))
            ->deleteJson("/api/users/{$user->id}/collection/{$media->id}");

        $response->assertNoContent();

        $this->assertDatabaseMissing('media_user', [
            'user_id' => $user->id,
            'media_id' => $media->id,
        ]);
    }

    public function test_destroy_requires_authentication(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();
        $user->mediaCollection()->attach($media->id);

        $this->deleteJson("/api/users/{$user->id}/collection/{$media->id}")
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');

        $this->assertDatabaseHas('media_user', [
            'user_id' => $user->id,
            'media_id' => $media->id,
        ]);
    }

    public function test_destroy_rejects_other_users_collection(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $media = Media::factory()->create();
        $otherUser->mediaCollection()->attach($media->id);

        $this->withToken($this->tokenFor($user))
            ->deleteJson("/api/users/{$otherUser->id}/collection/{$media->id}")
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');

        $this->assertDatabaseHas('media_user', [
            'user_id' => $otherUser->id,
            'media_id' => $media->id,
        ]);
    }

    public function test_destroy_returns_404_when_media_not_in_collection(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();

        $response = $this->withToken($this->tokenFor($user))
            ->deleteJson("/api/users/{$user->id}/collection/{$media->id}");

        $response->assertNotFound()
            ->assertJsonPath('message', 'Media tidak ditemukan dalam koleksi user.');
    }
}
