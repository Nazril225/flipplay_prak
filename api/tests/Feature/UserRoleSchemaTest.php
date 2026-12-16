<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserRoleSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_users_role_defaults_to_user(): void
    {
        $user = User::factory()->create();

        $this->assertSame(User::ROLE_USER, $user->role);
        $this->assertTrue($user->isUser());
        $this->assertFalse($user->isCreator());

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'role' => User::ROLE_USER,
        ]);
    }

    public function test_factory_can_create_creator(): void
    {
        $creator = User::factory()->creator()->create();

        $this->assertSame(User::ROLE_CREATOR, $creator->role);
        $this->assertTrue($creator->isCreator());
        $this->assertFalse($creator->isUser());

        $this->assertDatabaseHas('users', [
            'id' => $creator->id,
            'role' => User::ROLE_CREATOR,
        ]);
    }

    public function test_creator_owns_media_and_relationship_works(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();

        $this->assertSame($creator->id, $media->user_id);
        $this->assertTrue($media->creator->is($creator));
        $this->assertSame(1, $creator->createdMedia()->count());
        $this->assertNull($media->file_path);
        $this->assertNull($media->file_url);
    }

    public function test_database_seeder_creates_creator_with_owned_media(): void
    {
        $this->seed();

        $creator = User::where('email', 'creator@flipplay.test')->firstOrFail();

        $this->assertTrue($creator->isCreator());
        $this->assertSame(2, Media::where('user_id', $creator->id)->count());
        $this->assertDatabaseHas('media', [
            'title' => 'Senja di Jakarta',
            'user_id' => $creator->id,
        ]);
        $this->assertDatabaseHas('media', [
            'title' => 'Mushoku Tensei',
            'user_id' => $creator->id,
        ]);
    }
}
