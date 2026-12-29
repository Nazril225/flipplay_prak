<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class RoleMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware(['auth:api', 'role:creator'])
            ->get('/api/testing/creator-only', function () {
                return response()->json([
                    'message' => 'creator-only-ok',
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

    public function test_request_without_token_returns_401_json(): void
    {
        $this->resetAuthState();

        $this->getJson('/api/testing/creator-only')
            ->assertUnauthorized()
            ->assertHeader('content-type', 'application/json')
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
    }

    public function test_request_with_invalid_token_returns_401_json(): void
    {
        $this->resetAuthState();

        $this->withToken('token-tidak-valid')
            ->getJson('/api/testing/creator-only')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
    }

    public function test_regular_user_cannot_access_creator_route(): void
    {
        $user = User::factory()->create();
        $token = $this->tokenFor($user);

        $this->resetAuthState();

        $this->withToken($token)
            ->getJson('/api/testing/creator-only')
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk mengakses resource ini.');
    }

    public function test_creator_can_access_creator_route(): void
    {
        $creator = User::factory()->creator()->create();
        $token = $this->tokenFor($creator);

        $this->resetAuthState();

        $this->withToken($token)
            ->getJson('/api/testing/creator-only')
            ->assertOk()
            ->assertJsonPath('message', 'creator-only-ok');
    }

    public function test_role_demotion_in_database_overrides_old_creator_token(): void
    {
        $creator = User::factory()->creator()->create();
        $oldToken = $this->tokenFor($creator);

        $this->assertSame(
            User::ROLE_CREATOR,
            JWTAuth::setToken($oldToken)->getPayload()->get('role')
        );

        $creator->update(['role' => User::ROLE_USER]);
        $this->resetAuthState();

        $this->withToken($oldToken)
            ->getJson('/api/testing/creator-only')
            ->assertForbidden()
            ->assertJsonPath('message', 'Anda tidak memiliki izin untuk mengakses resource ini.');
    }

    public function test_role_promotion_in_database_overrides_old_user_token(): void
    {
        $user = User::factory()->create();
        $oldToken = $this->tokenFor($user);

        $this->assertSame(
            User::ROLE_USER,
            JWTAuth::setToken($oldToken)->getPayload()->get('role')
        );

        $user->update(['role' => User::ROLE_CREATOR]);
        $this->resetAuthState();

        $this->withToken($oldToken)
            ->getJson('/api/testing/creator-only')
            ->assertOk()
            ->assertJsonPath('message', 'creator-only-ok');
    }

    public function test_creator_route_requires_creator_not_just_valid_token(): void
    {
        $user = User::factory()->create();
        $token = $this->tokenFor($user);

        $this->resetAuthState();

        $this->withToken($token)
            ->getJson('/api/testing/creator-only')
            ->assertStatus(403)
            ->assertJsonStructure(['message']);

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'role' => User::ROLE_USER,
        ]);
    }
}
