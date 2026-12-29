<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreMediaRequest;
use App\Http\Requests\UpdateMediaRequest;
use App\Http\Resources\MediaResource;
use App\Models\Media;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

class CreatorMediaController extends Controller
{
    /**
     * Display media owned by the authenticated creator.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Media::class);

        $media = Media::query()
            ->where('user_id', $request->user('api')->getKey())
            ->withCount('users')
            ->orderByDesc('created_at')
            ->get();

        return MediaResource::collection($media);
    }

    /**
     * Store newly created media for the authenticated creator.
     */
    public function store(StoreMediaRequest $request): JsonResponse
    {
        Gate::authorize('create', Media::class);

        $data = $request->validated();
        unset($data['cover']);

        $filePath = null;

        if ($request->hasFile('cover')) {
            $filePath = $request->file('cover')->store('covers', 'public');

            if ($filePath === false) {
                throw new RuntimeException('Gagal menyimpan cover media.');
            }

            $data['file_path'] = $filePath;
        }

        try {
            $media = Media::create([
                ...$data,
                'user_id' => $request->user('api')->getKey(),
            ]);
        } catch (Throwable $exception) {
            if ($filePath !== null) {
                Storage::disk('public')->delete($filePath);
            }

            throw $exception;
        }

        $media->loadCount('users');

        return (new MediaResource($media))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Display media owned by the authenticated creator.
     */
    public function show(Media $media): MediaResource
    {
        Gate::authorize('view', $media);

        $media->loadCount('users')->load('users');

        return new MediaResource($media);
    }

    /**
     * Update media owned by the authenticated creator.
     */
    public function update(UpdateMediaRequest $request, Media $media): MediaResource
    {
        Gate::authorize('update', $media);

        $data = $request->validated();
        unset($data['cover']);

        $oldFilePath = $media->file_path;
        $newFilePath = null;

        if ($request->hasFile('cover')) {
            $newFilePath = $request->file('cover')->store('covers', 'public');

            if ($newFilePath === false) {
                throw new RuntimeException('Gagal menyimpan cover media.');
            }

            $data['file_path'] = $newFilePath;
        }

        try {
            $media->update($data);
        } catch (Throwable $exception) {
            if ($newFilePath !== null) {
                Storage::disk('public')->delete($newFilePath);
            }

            throw $exception;
        }

        if (
            $newFilePath !== null
            && $oldFilePath !== null
            && $oldFilePath !== ''
            && $oldFilePath !== $newFilePath
        ) {
            Storage::disk('public')->delete($oldFilePath);
        }

        $media->loadCount('users');

        return new MediaResource($media);
    }

    /**
     * Remove media owned by the authenticated creator.
     */
    public function destroy(Media $media): Response
    {
        Gate::authorize('delete', $media);

        $filePath = $media->file_path;

        $media->delete();

        if ($filePath !== null && $filePath !== '') {
            Storage::disk('public')->delete($filePath);
        }

        return response()->noContent();
    }
}
