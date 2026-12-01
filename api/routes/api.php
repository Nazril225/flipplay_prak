<?php

use App\Http\Controllers\MediaController;
use App\Http\Controllers\UserCollectionController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::get('/media', [MediaController::class, 'index'])->name('media.index');
Route::get('/media/{media}', [MediaController::class, 'show'])->name('media.show');
Route::post('/media', [MediaController::class, 'store'])->name('media.store');
Route::patch('/media/{media}', [MediaController::class, 'update'])->name('media.update');
Route::delete('/media/{media}', [MediaController::class, 'destroy'])->name('media.destroy');

Route::get('/users', [UserController::class, 'index'])->name('users.index');
Route::get('/users/{user}', [UserController::class, 'show'])->name('users.show');

Route::post('/users/{user}/collection/{media}', [UserCollectionController::class, 'store'])
    ->name('users.collection.store');
Route::delete('/users/{user}/collection/{media}', [UserCollectionController::class, 'destroy'])
    ->name('users.collection.destroy');
