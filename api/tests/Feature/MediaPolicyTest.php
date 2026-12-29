<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\User;
use App\Policies\MediaPolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class MediaPolicyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['auth:api', SubstituteBindings::class])
            ->patch('/api/testing/policy-media/{media}', function (Media $media) {
                Gate::authorize('update', $media);

                return response()->json([
                    'message' => 'policy-allowed',
                ]);
            });
    }

    private function tokenFor(User $user): string
    {
        return JWTAuth::fromUser($user);
    }

    private function resetAuthState(): void
    {
        $this->app['auth']->forgetGuards();
    }

    public function test_media_policy_is_registered(): void
    {
        $this->assertInstanceOf(
            MediaPolicy::class,
            Gate::getPolicyFor(Media::class)
        );
    }

    public function test_creator_can_update_and_delete_own_media(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();

        $this->assertTrue(Gate::forUser($creator)->allows('update', $media));
        $this->assertTrue(Gate::forUser($creator)->allows('delete', $media));
        $this->assertTrue(Gate::forUser($creator)->allows('view', $media));
    }

    public function test_creator_cannot_update_or_delete_another_creators_media(): void
    {
        $creatorA = User::factory()->creator()->create();
        $creatorB = User::factory()->creator()->create();
        $mediaB = Media::factory()->forCreator($creatorB)->create();

        $this->assertFalse(Gate::forUser($creatorA)->allows('update', $mediaB));
        $this->assertFalse(Gate::forUser($creatorA)->allows('delete', $mediaB));
        $this->assertFalse(Gate::forUser($creatorA)->allows('view', $mediaB));
    }

    public function test_creator_cannot_update_or_delete_media_without_owner(): void
    {
        $creator = User::factory()->creator()->create();
        $unownedMedia = Media::factory()->create(['user_id' => null]);

        $this->assertFalse(Gate::forUser($creator)->allows('update', $unownedMedia));
        $this->assertFalse(Gate::forUser($creator)->allows('delete', $unownedMedia));
        $this->assertFalse(Gate::forUser($creator)->allows('view', $unownedMedia));
    }

    public function test_regular_user_cannot_manage_any_media(): void
    {
        $user = User::factory()->create();
        $creatorMedia = Media::factory()->forCreator(User::factory()->creator()->create())->create();

        $this->assertFalse(Gate::forUser($user)->allows('update', $creatorMedia));
        $this->assertFalse(Gate::forUser($user)->allows('delete', $creatorMedia));
        $this->assertFalse(Gate::forUser($user)->allows('create', Media::class));
        $this->assertFalse(Gate::forUser($user)->allows('viewAny', Media::class));
    }

    public function test_only_creators_can_create_and_browse_creator_media(): void
    {
        $creator = User::factory()->creator()->create();

        $this->assertTrue(Gate::forUser($creator)->allows('create', Media::class));
        $this->assertTrue(Gate::forUser($creator)->allows('viewAny', Media::class));
    }

    public function test_owner_can_update_media_via_http(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();
        $token = $this->tokenFor($creator);

        $this->resetAuthState();

        $this->withToken($token)
            ->patchJson("/api/testing/policy-media/{$media->id}", [
                'title' => 'Judul Baru',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'policy-allowed');
    }

    public function test_other_creator_gets_403_json_when_updating_media(): void
    {
        $creatorA = User::factory()->creator()->create();
        $creatorB = User::factory()->creator()->create();
        $mediaB = Media::factory()->forCreator($creatorB)->create();
        $token = $this->tokenFor($creatorA);

        $this->resetAuthState();

        $this->withToken($token)
            ->patchJson("/api/testing/policy-media/{$mediaB->id}", [
                'title' => 'Percobaan Tidak Sah',
            ])
            ->assertForbidden()
            ->assertHeader('content-type', 'application/json')
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');
    }

    public function test_regular_user_gets_403_json_when_updating_media(): void
    {
        $user = User::factory()->create();
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->forCreator($creator)->create();
        $token = $this->tokenFor($user);

        $this->resetAuthState();

        $this->withToken($token)
            ->patchJson("/api/testing/policy-media/{$media->id}", [
                'title' => 'Percobaan Tidak Sah',
            ])
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');
    }

    public function test_unowned_media_update_returns_403_json(): void
    {
        $creator = User::factory()->creator()->create();
        $media = Media::factory()->create(['user_id' => null]);
        $token = $this->tokenFor($creator);

        $this->resetAuthState();

        $this->withToken($token)
            ->patchJson("/api/testing/policy-media/{$media->id}", [
                'title' => 'Percobaan Tidak Sah',
            ])
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk melakukan aksi ini.');
    }

    public function test_unauthenticated_policy_route_returns_401_json(): void
    {
        $media = Media::factory()->create();

        $this->resetAuthState();

        $this->patchJson("/api/testing/policy-media/{$media->id}", [
            'title' => 'Percobaan Tidak Sah',
        ])
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
    }
}
