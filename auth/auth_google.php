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
    echo <<<'HTML'
<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Login não concluído · Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../static/global.css">
    <link rel="stylesheet" href="../static/login.css">
</head>
<body class="auth-feedback-page">
    <main class="auth-feedback-card" aria-labelledby="auth-feedback-title">
        <a class="auth-brand" href="login.php" aria-label="Axis — voltar ao login">
            <img src="../assets/img/logo.svg" width="40" height="40" alt="">
            <span>Axis</span>
        </a>
        <h1 id="auth-feedback-title">Login não concluído</h1>
        <p>O acesso com o Google não foi concluído. Você pode voltar ao login e tentar novamente quando quiser.</p>
        <a class="auth-return-link" href="login.php">Voltar ao login</a>
        <p class="auth-feedback-caption">Sincronia em vez de caos.</p>
    </main>
</body>
</html>
HTML;
}
exit;
