<?php

namespace App\Http\Controllers;

use App\Http\Resources\MediaResource;
use App\Models\Media;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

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
}
