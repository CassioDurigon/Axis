<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Login não concluído · Axis</title>
    <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon.png">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700;800&display=swap" rel="stylesheet">
    @vite(['resources/css/auth.css'])
</head>
<body class="auth-feedback-page">
    <main class="auth-feedback-card" aria-labelledby="auth-feedback-title">
        <a class="auth-brand" href="login.php" aria-label="Axis — voltar ao login">
            <img src="../assets/img/axis-icon.png" width="50" height="50" alt="">
            <span>Axis</span>
        </a>
        <h1 id="auth-feedback-title">Login não concluído</h1>
        <p>O acesso com o Google não foi concluído. Você pode voltar ao login e tentar novamente quando quiser.</p>
        <a class="auth-return-link" href="login.php">Voltar ao login</a>
        <p class="auth-feedback-caption">Sincronia em vez de caos.</p>
    </main>
</body>
</html>
