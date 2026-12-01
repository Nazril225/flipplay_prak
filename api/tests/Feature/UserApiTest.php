<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_index_returns_users_without_sensitive_fields(): void
    {
        User::factory()->count(2)->create();

        $response = $this->getJson('/api/users');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'name',
                        'email',
                        'media_collection_count',
                        'created_at',
                        'updated_at',
                    ],
                ],
            ]);

        $first = $response->json('data.0');
        $this->assertArrayNotHasKey('password', $first);
        $this->assertArrayNotHasKey('remember_token', $first);
        $this->assertArrayNotHasKey('media_collection', $first);
    }

    public function test_show_returns_user_with_media_collection(): void
    {
        $user = User::factory()->create(['name' => 'Pengguna Uji']);
        $media = Media::factory()->create(['title' => 'Media Koleksi']);
        $user->mediaCollection()->attach($media->id);

        $response = $this->getJson("/api/users/{$user->id}");

        $response->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.name', 'Pengguna Uji')
            ->assertJsonPath('data.media_collection_count', 1)
            ->assertJsonCount(1, 'data.media_collection')
            ->assertJsonPath('data.media_collection.0.title', 'Media Koleksi');

        $payload = $response->json('data');
        $this->assertArrayNotHasKey('password', $payload);
        $this->assertArrayNotHasKey('remember_token', $payload);
    }

    public function test_show_returns_404_for_unknown_user(): void
    {
        $this->getJson('/api/users/999999')
            ->assertNotFound()
            ->assertJsonPath('message', 'Data tidak ditemukan.');
    }
}
