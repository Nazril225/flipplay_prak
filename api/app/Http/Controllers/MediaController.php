<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreMediaRequest;
use App\Http\Requests\UpdateMediaRequest;
use App\Http\Resources\MediaResource;
use App\Models\Media;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class MediaController extends Controller
{
    /**
     * Display a listing of the media.
     */
    public function index(): AnonymousResourceCollection
    {
        $media = Media::query()
            ->withCount('users')
            ->orderBy('title')
            ->get();

        return MediaResource::collection($media);
    }

    /**
     * Display the specified media.
     */
    public function show(Media $media): MediaResource
    {
        $media->loadCount('users')->load('users');

        return new MediaResource($media);
    }

    /**
     * Store a newly created media.
     */
    public function store(StoreMediaRequest $request): JsonResponse
    {
        $media = Media::create($request->validated());
        $media->loadCount('users');

        return (new MediaResource($media))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Update the specified media.
     */
    public function update(UpdateMediaRequest $request, Media $media): MediaResource
    {
        $media->update($request->validated());
        $media->loadCount('users');

        return new MediaResource($media);
    }

    /**
     * Remove the specified media.
     */
    public function destroy(Media $media): Response
    {
        $media->delete();

        return response()->noContent();
    }
}
