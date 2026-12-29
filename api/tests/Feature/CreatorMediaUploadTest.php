<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class CreatorMediaUploadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
    }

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

    public function test_creator_can_upload_cover(): void
    {
        $creator = User::factory()->creator()->create();
        $cover = UploadedFile::fake()->image('cover.jpg', 640, 480);

        $response = $this->withToken($this->tokenFor($creator))
            ->withHeader('Accept', 'application/json')
            ->post('/api/creator/media', $this->validPayload(['cover' => $cover]));

        $response->assertCreated()
            ->assertJsonPath('data.title', 'Karya Creator');

        $filePath = $response->json('data.file_path');
        $fileUrl = $response->json('data.file_url');

        $this->assertIsString($filePath);
        $this->assertStringStartsWith('covers/', $filePath);
        $this->assertSame(Storage::disk('public')->url($filePath), $fileUrl);
        $this->assertStringContainsString('/storage/covers/', $fileUrl);

        Storage::disk('public')->assertExists($filePath);

        $this->assertDatabaseHas('media', [
            'id' => $response->json('data.id'),
            'user_id' => $creator->id,
            'file_path' => $filePath,
        ]);

        $this->getJson("/api/media/{$response->json('data.id')}")
            ->assertOk()
            ->assertJsonPath('data.file_path', $filePath)
            ->assertJsonPath('data.file_url', $fileUrl);
    }

    public function test_creator_can_create_media_without_cover(): void
    {
        $creator = User::factory()->creator()->create();

        $response = $this->withToken($this->tokenFor($creator))
            ->postJson('/api/creator/media', $this->validPayload());

        $response->assertCreated()
            ->assertJsonPath('data.file_path', null)
            ->assertJsonPath('data.file_url', null);

        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_upload_rejects_non_image_file(): void
    {
        $creator = User::factory()->creator()->create();
        $file = UploadedFile::fake()->createWithContent('dokumen.pdf', 'ini bukan gambar');

        $response = $this->withToken($this->tokenFor($creator))
            ->withHeader('Accept', 'application/json')
            ->post('/api/creator/media', $this->validPayload(['cover' => $file]));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('cover');

        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertDatabaseCount('media', 0);
    }

    public function test_upload_rejects_cover_larger_than_four_megabytes(): void
    {
        $creator = User::factory()->creator()->create();
        $cover = UploadedFile::fake()->image('besar.jpg')->size(5000);

        $response = $this->withToken($this->tokenFor($creator))
            ->withHeader('Accept', 'application/json')
            ->post('/api/creator/media', $this->validPayload(['cover' => $cover]));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('cover');

        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertDatabaseCount('media', 0);
    }

    public function test_upload_requires_authentication(): void
    {
        $cover = UploadedFile::fake()->image('cover.jpg');

        $this->withHeader('Accept', 'application/json')
            ->post('/api/creator/media', $this->validPayload(['cover' => $cover]))
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');

        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertDatabaseCount('media', 0);
    }

    public function test_upload_rejects_regular_user(): void
    {
        $user = User::factory()->create();
        $cover = UploadedFile::fake()->image('cover.jpg');

        $this->withToken($this->tokenFor($user))
            ->withHeader('Accept', 'application/json')
            ->post('/api/creator/media', $this->validPayload(['cover' => $cover]))
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk mengakses resource ini.');

        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertDatabaseCount('media', 0);
    }

    public function test_update_replaces_cover_and_deletes_old_file(): void
    {
        $creator = User::factory()->creator()->create();
        Storage::disk('public')->put('covers/lama.jpg', 'cover lama');

        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Lama',
            'file_path' => 'covers/lama.jpg',
        ]);

        $newCover = UploadedFile::fake()->image('baru.png', 100, 100);

        $response = $this->withToken($this->tokenFor($creator))
            ->withHeader('Accept', 'application/json')
            ->post("/api/creator/media/{$media->id}", [
                '_method' => 'PATCH',
                'cover' => $newCover,
            ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Judul Lama');

        $newFilePath = $response->json('data.file_path');

        $this->assertIsString($newFilePath);
        $this->assertStringStartsWith('covers/', $newFilePath);
        $this->assertNotSame('covers/lama.jpg', $newFilePath);
        $this->assertSame(Storage::disk('public')->url($newFilePath), $response->json('data.file_url'));

        Storage::disk('public')->assertExists($newFilePath);
        Storage::disk('public')->assertMissing('covers/lama.jpg');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'file_path' => $newFilePath,
        ]);
    }

    public function test_update_without_cover_keeps_existing_cover(): void
    {
        $creator = User::factory()->creator()->create();
        Storage::disk('public')->put('covers/lama.jpg', 'cover lama');

        $media = Media::factory()->forCreator($creator)->create([
            'title' => 'Judul Lama',
            'file_path' => 'covers/lama.jpg',
        ]);

        $response = $this->withToken($this->tokenFor($creator))
            ->patchJson("/api/creator/media/{$media->id}", [
                'title' => 'Judul Baru',
            ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Judul Baru')
            ->assertJsonPath('data.file_path', 'covers/lama.jpg');

        Storage::disk('public')->assertExists('covers/lama.jpg');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Baru',
            'file_path' => 'covers/lama.jpg',
        ]);
    }

    public function test_update_rejects_other_creators_media_without_storing_file(): void
    {
        $creator = User::factory()->creator()->create();
        $otherCreator = User::factory()->creator()->create();
        Storage::disk('public')->put('covers/lama.jpg', 'cover lama');

        $media = Media::factory()->forCreator($otherCreator)->create([
            'title' => 'Judul Asli',
            'file_path' => 'covers/lama.jpg',
        ]);

        $newCover = UploadedFile::fake()->image('baru.jpg');

        $this->withToken($this->tokenFor($creator))
            ->withHeader('Accept', 'application/json')
            ->post("/api/creator/media/{$media->id}", [
                '_method' => 'PATCH',
                'title' => 'Percobaan Tidak Sah',
                'cover' => $newCover,
            ])
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');

        $this->assertSame(['covers/lama.jpg'], Storage::disk('public')->allFiles());
        Storage::disk('public')->assertExists('covers/lama.jpg');

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Judul Asli',
            'file_path' => 'covers/lama.jpg',
        ]);
    }

    public function test_destroy_deletes_media_and_cover_file(): void
    {
        $creator = User::factory()->creator()->create();
        Storage::disk('public')->put('covers/hapus.jpg', 'cover');

        $media = Media::factory()->forCreator($creator)->create([
            'file_path' => 'covers/hapus.jpg',
        ]);

        $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/creator/media/{$media->id}")
            ->assertNoContent();

        Storage::disk('public')->assertMissing('covers/hapus.jpg');
        $this->assertDatabaseMissing('media', ['id' => $media->id]);
    }

    public function test_destroy_media_without_cover_succeeds(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create(['file_path' => null]);

        $this->withToken($this->tokenFor($creator))
            ->deleteJson("/api/creator/media/{$media->id}")
            ->assertNoContent();

        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertDatabaseMissing('media', ['id' => $media->id]);
    }
}
