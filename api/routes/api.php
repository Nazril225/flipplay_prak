<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CreatorMediaController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\UserCollectionController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->name('auth.')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->name('register');
    Route::post('/login', [AuthController::class, 'login'])->name('login');

    Route::middleware('auth:api')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
        Route::get('/me', [AuthController::class, 'me'])->name('me');
    });
});

Route::get('/me', [AuthController::class, 'me'])
    ->middleware('auth:api')
    ->name('me');

Route::get('/media', [MediaController::class, 'index'])->name('media.index');
Route::get('/media/{media}', [MediaController::class, 'show'])->name('media.show');

Route::middleware(['auth:api', 'role:creator'])
    ->prefix('creator')
    ->name('creator.')
    ->group(function () {
        Route::get('/media', [CreatorMediaController::class, 'index'])->name('media.index');
        Route::post('/media', [CreatorMediaController::class, 'store'])->name('media.store');
        Route::get('/media/{media}', [CreatorMediaController::class, 'show'])->name('media.show');
        Route::patch('/media/{media}', [CreatorMediaController::class, 'update'])->name('media.update');
        Route::delete('/media/{media}', [CreatorMediaController::class, 'destroy'])->name('media.destroy');
    });

Route::middleware(['auth:api', 'role:creator'])->group(function () {
    Route::post('/media', [CreatorMediaController::class, 'store'])->name('media.store');
    Route::patch('/media/{media}', [CreatorMediaController::class, 'update'])->name('media.update');
    Route::delete('/media/{media}', [CreatorMediaController::class, 'destroy'])->name('media.destroy');
});

Route::get('/users', [UserController::class, 'index'])->name('users.index');
Route::get('/users/{user}', [UserController::class, 'show'])->name('users.show');

Route::middleware('auth:api')->group(function () {
    Route::post('/users/{user}/collection/{media}', [UserCollectionController::class, 'store'])
        ->name('users.collection.store');
    Route::delete('/users/{user}/collection/{media}', [UserCollectionController::class, 'destroy'])
        ->name('users.collection.destroy');
});
