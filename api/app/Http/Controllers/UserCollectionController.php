<?php

namespace App\Http\Controllers;

use App\Http\Resources\MediaResource;
use App\Models\Media;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class UserCollectionController extends Controller
{
    /**
     * Add a media to the user's collection.
     */
    public function store(User $user, Media $media): JsonResponse
    {
        if ($user->mediaCollection()->whereKey($media->getKey())->exists()) {
            return $this->duplicateResponse();
        }

        try {
            $user->mediaCollection()->attach($media->getKey());
        } catch (QueryException $exception) {
            if ($this->isUniqueConstraintViolation($exception)) {
                return $this->duplicateResponse();
            }

            throw $exception;
        }

        $media->loadCount('users');

        return (new MediaResource($media))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Remove a media from the user's collection.
     */
    public function destroy(User $user, Media $media): Response|JsonResponse
    {
        $detached = $user->mediaCollection()->detach($media->getKey());

        if ($detached === 0) {
            return response()->json([
                'message' => 'Media tidak ditemukan dalam koleksi user.',
            ], Response::HTTP_NOT_FOUND);
        }

        return response()->noContent();
    }

    /**
     * Build the response for an already existing collection entry.
     */
    private function duplicateResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'Media sudah ada dalam koleksi user.',
        ], Response::HTTP_CONFLICT);
    }

    /**
     * Determine whether the query exception was caused by a unique constraint.
     */
    private function isUniqueConstraintViolation(QueryException $exception): bool
    {
        $sqlState = $exception->errorInfo[0] ?? null;
        $driverCode = $exception->errorInfo[1] ?? null;

        return $sqlState === '23000'
            || $sqlState === '23505'
            || $driverCode === 1062
            || str_contains(strtolower($exception->getMessage()), 'unique constraint');
    }
}
