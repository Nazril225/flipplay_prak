<?php

namespace App\Providers;

use App\Models\Media;
use App\Policies\MediaPolicy;
use App\Support\Session\ArraySessionHandlerCompat;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Media::class, MediaPolicy::class);

        if (PHP_VERSION_ID >= 80600) {
            $this->app->make('session')->extend(
                'flipplay_array',
                static fn (): ArraySessionHandlerCompat => new ArraySessionHandlerCompat()
            );
            config(['session.driver' => 'flipplay_array']);
        }
    }
}
