<?php

return [
    'driver' => 'file',
    'files' => env('AXIS_SESSION_PATH') ?: storage_path('framework/sessions'),
    'lifetime' => 7 * 24 * 60,
    'cookie' => 'axis_session',
    'secure' => env('APP_ENV') !== 'local' || env('SESSION_COOKIE_SECURE', true) !== false,
    'http_only' => true,
    'same_site' => 'lax',
    'block' => true,
    'block_store' => 'file',
    'block_lock_seconds' => 60,
    'block_wait_seconds' => 50,
];
