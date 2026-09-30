<?php
require '../config/session_config.php';
require '../config/config_google.php';
require_once __DIR__ . '/google_oauth.php';
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

if (isset($_SESSION['user_id'])) {
    header('Location: ../views/index.php');
    exit;
}

// Generate the short-lived state only when the user starts authentication.
$loginUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
    'state' => axisOAuthStart($_SESSION),
    'client_id' => GOOGLE_CLIENT_ID,
    'redirect_uri' => GOOGLE_REDIRECT_URL,
    'response_type' => 'code',
    'scope' => 'email profile https://www.googleapis.com/auth/calendar.readonly',
    'access_type' => 'offline',
    'prompt' => 'select_account'
]);
session_write_close();
header('Location: ' . $loginUrl);
exit;
