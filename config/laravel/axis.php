<?php

return [
    'origin' => env('APP_ORIGIN'),
    'redmine_url' => rtrim((string) env('REDMINE_BASE_URL'), '/'),
    'author' => env('AXIS_AUTHOR') ?: 'Colaboradores do Axis',
    'feedback_email' => env('AXIS_FEEDBACK_EMAIL') ?: null,
    'google' => [
        'token_key' => env('AXIS_TOKEN_KEY'),
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URL') ?: env('GOOGLE_REDIRECT_URI', 'http://localhost:8081/auth/auth_google.php'),
    ],
];
