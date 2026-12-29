<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_creates_user_and_returns_jwt(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Pengguna Baru',
            'email' => 'Baru@Example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Registrasi berhasil.')
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.email', 'baru@example.com')
            ->assertJsonPath('data.user.role', User::ROLE_USER)
            ->assertJsonStructure([
                'message',
                'data' => [
                    'access_token',
                    'token_type',
                    'expires_in',
                    'user' => ['id', 'name', 'email', 'role'],
                ],
            ]);

        $this->assertNotEmpty($response->json('data.access_token'));
        $this->assertGreaterThan(0, $response->json('data.expires_in'));

        $user = User::where('email', 'baru@example.com')->firstOrFail();

        $this->assertSame(User::ROLE_USER, $user->role);
        $this->assertTrue(Hash::check('password123', $user->password));
        $this->assertDatabaseMissing('users', [
            'email' => 'baru@example.com',
            'role' => User::ROLE_CREATOR,
        ]);
    }

    public function test_register_rejects_duplicate_email(): void
    {
        User::factory()->create(['email' => 'duplikat@example.com']);

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Pengguna Kedua',
            'email' => 'duplikat@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_register_rejects_empty_payload(): void
    {
        $response = $this->postJson('/api/auth/register', []);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password']);
    }

    public function test_register_rejects_invalid_email_and_short_password(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Pengguna Salah',
            'email' => 'bukan-email',
            'password' => 'pendek',
            'password_confirmation' => 'pendek',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_register_cannot_set_creator_role(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Calon Creator',
            'email' => 'calon-creator@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'role' => User::ROLE_CREATOR,
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['role']);

        $this->assertDatabaseMissing('users', [
            'email' => 'calon-creator@example.com',
        ]);
    }

    public function test_login_returns_jwt_and_user_data(): void
    {
        $user = User::factory()->create([
            'email' => 'login@example.com',
            'password' => 'password123',
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'login@example.com',
            'password' => 'password123',
        ]);

        $response->assertOk()
            ->assertJsonPath('message', 'Login berhasil.')
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.id', $user->id)
            ->assertJsonPath('data.user.role', User::ROLE_USER)
            ->assertJsonStructure([
                'message',
                'data' => [
                    'access_token',
                    'token_type',
                    'expires_in',
                    'user' => ['id', 'name', 'email', 'role'],
                ],
            ]);

        $this->assertNotEmpty($response->json('data.access_token'));
    }

    public function test_login_rejects_wrong_password(): void
    {
        User::factory()->create([
            'email' => 'login@example.com',
            'password' => 'password123',
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'login@example.com',
            'password' => 'password-salah',
        ]);

        $response->assertUnauthorized()
            ->assertJsonPath('message', 'Email atau password salah.');
    }

    public function test_login_rejects_unknown_email(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'email' => 'tidak-ada@example.com',
            'password' => 'password123',
        ]);

        $response->assertUnauthorized();
    }

    public function test_login_rejects_empty_payload(): void
    {
        $response = $this->postJson('/api/auth/login', []);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_me_returns_authenticated_user(): void
    {
        $user = User::factory()->create([
            'email' => 'me@example.com',
            'password' => 'password123',
        ]);

        $token = $this->postJson('/api/auth/login', [
            'email' => 'me@example.com',
            'password' => 'password123',
        ])->json('data.access_token');

        $response = $this->withToken($token)->getJson('/api/auth/me');

        $response->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', 'me@example.com')
            ->assertJsonPath('data.role', User::ROLE_USER)
            ->assertJsonStructure([
                'data' => ['id', 'name', 'email', 'role', 'media_collection_count'],
            ]);
    }

    public function test_me_rejects_invalid_token(): void
    {
        $this->withToken('token-tidak-valid')
            ->getJson('/api/auth/me')
            ->assertUnauthorized();
    }

    public function test_me_alias_returns_authenticated_user(): void
    {
        $user = User::factory()->create([
            'email' => 'me-alias@example.com',
            'password' => 'password123',
        ]);

        $response = $this->withToken(JWTAuth::fromUser($user))
            ->getJson('/api/me');

        $response->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', 'me-alias@example.com')
            ->assertJsonPath('data.role', User::ROLE_USER)
            ->assertJsonStructure([
                'data' => ['id', 'name', 'email', 'role', 'media_collection_count'],
            ]);
    }

    public function test_me_alias_requires_authentication(): void
    {
        $this->getJson('/api/me')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
    }

    public function test_me_rejects_expired_token(): void
    {
        $user = User::factory()->create();
        $token = JWTAuth::fromUser($user);

        $this->travel(61)->minutes();

        try {
            $this->withToken($token)
                ->getJson('/api/auth/me')
                ->assertUnauthorized()
                ->assertJsonPath('message', 'Silakan login terlebih dahulu.');
        } finally {
            $this->travelBack();
        }
    }

    public function test_logout_invalidates_token(): void
    {
        $user = User::factory()->create([
            'email' => 'logout@example.com',
            'password' => 'password123',
        ]);

        $token = $this->postJson('/api/auth/login', [
            'email' => 'logout@example.com',
            'password' => 'password123',
        ])->json('data.access_token');

        $this->withToken($token)
            ->postJson('/api/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Logout berhasil.');

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertUnauthorized();
    }

    public function test_logout_requires_authentication(): void
    {
        $this->postJson('/api/auth/logout')->assertUnauthorized();
    }

    public function test_me_works_for_creator_account(): void
    {
        $creator = User::factory()->creator()->create([
            'email' => 'creator-me@example.com',
            'password' => 'password123',
        ]);

        $token = $this->postJson('/api/auth/login', [
            'email' => 'creator-me@example.com',
            'password' => 'password123',
        ])->json('data.access_token');

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $creator->id)
            ->assertJsonPath('data.role', User::ROLE_CREATOR);
    }
}
