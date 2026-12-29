<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserSummaryResource;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class UserController extends Controller
{
    /**
     * Display a listing of the users.
     */
    public function index(): AnonymousResourceCollection
    {
        $users = User::query()
            ->withCount('mediaCollection')
            ->orderBy('name')
            ->get();

        return UserSummaryResource::collection($users);
    }

    /**
     * Display the specified user with their media collection.
     */
    public function show(User $user): UserSummaryResource
    {
        $user->load('mediaCollection')->loadCount('mediaCollection');

        return new UserSummaryResource($user);
    }
}
