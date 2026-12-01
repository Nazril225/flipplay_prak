<?php

namespace Database\Seeders;

use App\Models\Media;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $demo = User::updateOrCreate(
            ['email' => 'demo@flipplay.test'],
            [
                'name' => 'Pengguna Demo',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $second = User::updateOrCreate(
            ['email' => 'kedua@flipplay.test'],
            [
                'name' => 'Pengguna Kedua',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $demoCollection = Media::whereIn('title', [
            "Frieren: Beyond Journey's End",
            'One Piece',
            'Berserk',
        ])->pluck('id');

        $demo->mediaCollection()->syncWithoutDetaching($demoCollection);

        $sharedMedia = Media::where('title', "Frieren: Beyond Journey's End")->first();

        if ($sharedMedia !== null) {
            $second->mediaCollection()->syncWithoutDetaching([$sharedMedia->id]);
        }
    }
}
