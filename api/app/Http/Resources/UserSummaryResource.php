<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserSummaryResource extends JsonResource
{
    /**
     * Transform the user into a public, non-sensitive summary.
     *
     * Email is intentionally omitted here and only exposed by authenticated
     * resources such as /api/auth/me, /api/me, login, and register.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'role' => $this->role,
            'media_collection' => MediaResource::collection($this->whenLoaded('mediaCollection')),
            'media_collection_count' => $this->whenCounted('mediaCollection'),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
