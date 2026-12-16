<?php

namespace App\Policies;

use App\Models\Media;
use App\Models\User;

class MediaPolicy
{
    /**
     * Determine whether the user can browse the creator media workspace.
     */
    public function viewAny(User $user): bool
    {
        return $user->isCreator();
    }

    /**
     * Determine whether the user can view the given media in Creator Studio.
     */
    public function view(User $user, Media $media): bool
    {
        return $this->ownsMedia($user, $media);
    }

    /**
     * Determine whether the user can create media.
     */
    public function create(User $user): bool
    {
        return $user->isCreator();
    }

    /**
     * Determine whether the user can update the given media.
     */
    public function update(User $user, Media $media): bool
    {
        return $this->ownsMedia($user, $media);
    }

    /**
     * Determine whether the user can delete the given media.
     */
    public function delete(User $user, Media $media): bool
    {
        return $this->ownsMedia($user, $media);
    }

    /**
     * A creator may only manage media that explicitly belongs to them.
     */
    private function ownsMedia(User $user, Media $media): bool
    {
        return $user->isCreator()
            && $media->user_id !== null
            && (int) $media->user_id === (int) $user->getKey();
    }
}
