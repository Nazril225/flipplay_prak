<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MediaResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'type' => $this->type,
            'genres' => $this->genres,
            'status' => $this->status,
            'release_year' => $this->release_year,
            'episodes' => $this->episodes,
            'studio' => $this->studio,
            'score' => $this->score,
            'synopsis' => $this->synopsis,
            'poster_url' => $this->poster_url,
            'file_path' => $this->file_path,
            'file_url' => $this->file_url,
            'users_count' => $this->whenCounted('users'),
            'users' => UserSummaryResource::collection($this->whenLoaded('users')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
