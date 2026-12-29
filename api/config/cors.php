<?php

$defaultOrigins = 'http://localhost:8080,http://127.0.0.1:8080';
$configuredOrigins = env('FRONTEND_URL', $defaultOrigins);
$originList = is_string($configuredOrigins) && trim($configuredOrigins) !== ''
    ? $configuredOrigins
    : $defaultOrigins;

$allowedOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => trim($origin),
    explode(',', $originList)
)));

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | FlipPlay memakai autentikasi JWT melalui header Authorization: Bearer,
    | bukan cookie lintas origin. Origin frontend diatur lewat FRONTEND_URL
    | (dipisahkan koma) agar lingkungan development dan production eksplisit.
    |
    */

    'paths' => ['api/*'],

    'allowed_methods' => ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => [],

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'X-Requested-With',
    ],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
