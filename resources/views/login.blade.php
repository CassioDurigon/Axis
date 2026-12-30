<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>
    <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon.png">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700;800&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    @vite(['resources/css/auth.css', 'resources/js/login.js'])
</head>

<body class="login-mode">

    <main class="login-split-screen">
        <div class="login-box">
            <div class="auth-brand">
                <img src="../assets/img/axis-icon.png" width="48" height="48" alt="">
                Axis
            </div>
            <div class="login-content">
                <h1>Boas-vindas ao Axis</h1>
                <p>Entre para acessar suas tarefas e sua agenda.</p>
                @if (request()->has('conta_excluida'))
                    <div class="auth-success-message" role="status">
                        <strong>Conta excluída com sucesso.</strong>
                        <p>Um novo login criará uma nova conta no Axis.</p>
                    </div>
                @endif

                <a href="{{ $loginUrl }}" class="btn-google-fixed">
                    <img src="https://www.gstatic.com/images/branding/searchlogo/ico/favicon.ico" width="22" height="22" alt="">
                    Continuar com Google
                </a>
                <p class="ui-login-terms">
                    Ao continuar, você concorda com nossa
                    <a href="../views/politica.php" target="_blank" rel="noopener">Política de Privacidade</a>.
                </p>
            </div>
        </div>
        <div class="login-landscape">
            <img src="../assets/img/horizonte.svg" alt="">
            <div>
                <h2>Seu dia,<br>no seu ritmo.</h2>
                <p>Organize suas prioridades e receba lembretes dentro do seu horário de trabalho.</p>
            </div>
        </div>
    </main>

    <div id="toast-logout" class="toast-notification" role="status" aria-live="polite" aria-atomic="true">
        <div class="toast-icon" aria-hidden="true">
            <i class="fa-solid fa-circle-check icon-success-lg"></i>
        </div>
        <span id="toast-auth-message"></span>
    </div>

</body>

</html>
