<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaRelationshipTest extends TestCase
{
    use RefreshDatabase;

    public function test_media_can_be_created(): void
    {
        $media = Media::factory()->create([
            'title' => 'Media Uji',
            'type' => 'anime',
            'genres' => ['Action'],
            'status' => 'Finished Airing',
            'release_year' => 2024,
        ]);

        $this->assertDatabaseHas('media', [
            'id' => $media->id,
            'title' => 'Media Uji',
            'type' => 'anime',
        ]);
    }

    public function test_media_stores_genres_as_array(): void
    {
        $genres = ['Action', 'Adventure', 'Drama'];
        $media = Media::factory()->create(['genres' => $genres]);
        $fresh = $media->fresh();

        $this->assertIsArray($fresh->genres);
        $this->assertSame($genres, $fresh->genres);
    }

    public function test_user_can_have_media_collection(): void
    {
        $user = User::factory()->create();
        $mediaA = Media::factory()->create();
        $mediaB = Media::factory()->create();

        $user->mediaCollection()->attach([$mediaA->id, $mediaB->id]);
        $user->load('mediaCollection');

        $this->assertCount(2, $user->mediaCollection);
        $this->assertTrue($user->mediaCollection->contains($mediaA));
        $this->assertTrue($user->mediaCollection->contains($mediaB));
    }

    public function test_media_can_have_many_users(): void
    {
        $media = Media::factory()->create();
        $userA = User::factory()->create();
        $userB = User::factory()->create();

        $media->users()->attach([$userA->id, $userB->id]);
        $media->load('users');

        $this->assertCount(2, $media->users);
        $this->assertTrue($media->users->contains($userA));
        $this->assertTrue($media->users->contains($userB));
    }

    public function test_duplicate_user_media_pair_is_rejected_by_database(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();

        $user->mediaCollection()->attach($media->id);

        $this->expectException(QueryException::class);
        $user->mediaCollection()->attach($media->id);
    }

    public function test_deleting_user_cascades_pivot_rows(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();
        $user->mediaCollection()->attach($media->id);

        $user->delete();

        $this->assertDatabaseMissing('media_user', [
            'user_id' => $user->id,
            'media_id' => $media->id,
        ]);
        $this->assertDatabaseHas('media', ['id' => $media->id]);
    }

    public function test_deleting_media_cascades_pivot_rows(): void
    {
        $user = User::factory()->create();
        $media = Media::factory()->create();
        $user->mediaCollection()->attach($media->id);

        $media->delete();

        $this->assertDatabaseMissing('media_user', [
            'user_id' => $user->id,
            'media_id' => $media->id,
        ]);
        $this->assertDatabaseHas('users', ['id' => $user->id]);
    }
}
