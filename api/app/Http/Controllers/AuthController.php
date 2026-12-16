<?php

namespace App\Http\Controllers;

use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthController extends Controller
{
    /**
     * Register a new user and issue a JWT.
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::create([
            ...$request->validated(),
            'role' => User::ROLE_USER,
        ]);

        $token = auth('api')->login($user);

        return $this->tokenResponse(
            $token,
            $user,
            'Registrasi berhasil.',
            Response::HTTP_CREATED
        );
    }

    /**
     * Authenticate a user and issue a JWT.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $token = auth('api')->attempt($request->validated());

        if ($token === false) {
            return response()->json([
                'message' => 'Email atau password salah.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        /** @var User $user */
        $user = auth('api')->user();

        return $this->tokenResponse(
            $token,
            $user,
            'Login berhasil.',
            Response::HTTP_OK
        );
    }

    /**
     * Invalidate the current JWT.
     */
    public function logout(): JsonResponse
    {
        auth('api')->logout();

        return response()->json([
            'message' => 'Logout berhasil.',
        ], Response::HTTP_OK);
    }

    /**
     * Return the currently authenticated user.
     */
    public function me(Request $request): UserResource
    {
        /** @var User $user */
        $user = $request->user('api');
        $user->loadCount('mediaCollection');

        return new UserResource($user);
    }

    /**
     * Build the JSON response containing the JWT and user data.
     */
    private function tokenResponse(
        string $token,
        User $user,
        string $message,
        int $status
    ): JsonResponse {
        return response()->json([
            'message' => $message,
            'data' => [
                'access_token' => $token,
                'token_type' => 'Bearer',
                'expires_in' => auth('api')->factory()->getTTL() * 60,
                'user' => (new UserResource($user))->resolve(request()),
            ],
        ], $status);
    }
}
