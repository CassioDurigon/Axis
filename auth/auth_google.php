<?php
// O callback nunca imprime parâmetros ou detalhes retornados pelo provedor.
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

require '../config/session_config.php';
require_once '../config/db_connect.php';
require '../config/config_google.php';
require_once __DIR__ . '/google_oauth.php';

try {
    $destination = axisGoogleLogin($pdo, $_GET);
    header('Location: ' . $destination);
} catch (Throwable $e) {
    $_SESSION = [];
    http_response_code(400);
    header('Content-Type: text/html; charset=utf-8');
    // Texto estático: não refletir error_description, código, token ou mensagem de exceção.
    echo '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Entrar no Axis</title><body><main style="max-width:32rem;margin:10vh auto;padding:24px;font:16px/1.6 sans-serif"><p>Não foi possível entrar. Inicie uma nova tentativa de login.</p><a href="login.php">Voltar ao login</a></main></body></html>';
}
exit;
