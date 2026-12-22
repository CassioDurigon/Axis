<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    @vite(['resources/css/auth.css', 'resources/js/login.js'])
</head>

<body class="login-mode">

    <div class="login-split-screen">

        <div class="login-left">
            <div class="login-bg-blur blob-1"></div>
            <div class="login-bg-blur blob-2"></div>

            <div class="login-story-container">

                <div class="hero-header">
                    <img src="../assets/img/logo.svg" width="48" height="48" alt="Logo Axis">
                    <span class="ui-login-brand">AXIS</span>
                </div>

                <h1 class="hero-title">Sincronia em vez de caos.</h1>
                <p class="hero-subtitle">Descubra como o Axis organiza sua rotina respeitando seus limites de tempo.</p>

                <div class="timeline">

                    <div class="ui-delay-2 step-item">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                </svg>
                                1. Defina seus Limites
                            </h3>
                            <p class="step-desc">O sistema precisa saber quando você está disponível. Configure seus
                                horários de trabalho e o Axis silenciará o resto.</p>
                        </div>
                    </div>

                    <div class="ui-delay-3 step-item">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2">
                                    </path>
                                </svg>
                                2. Centralize Tarefas
                            </h3>
                            <p class="step-desc">Chega de post-its perdidos. Organize prioridades, prazos e status em um
                                painel unificado e limpo.</p>
                        </div>
                    </div>

                    <div class="ui-delay-4 step-item">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9">
                                    </path>
                                </svg>
                                3. Lembretes Inteligentes
                            </h3>
                            <p class="step-desc">"Beber água", "Alongar". Crie lembretes recorrentes que só tocam quando
                                você está trabalhando.</p>
                        </div>
                    </div>

                    <div class="ui-delay-5 step-item">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z">
                                    </path>
                                </svg>
                                4. Notificações Nativas
                            </h3>
                            <p class="step-desc">Receba alertas direto na área de trabalho do Windows, Linux ou Mac, enquanto
                                o Axis estiver aberto no navegador.</p>
                        </div>
                    </div>

                    <div class="ui-delay-6 step-item">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z">
                                    </path>
                                </svg>
                                5. Liberdade Total
                            </h3>
                            <p class="step-desc">100% Web. Acesse de qualquer lugar sem instalar nada.</p>
                        </div>
                    </div>

                </div>
            </div>
        </div>

        <div class="login-right">
            <div class="login-box">
                <h2 class="ui-login-title">Bem-vindo</h2>
                @if (request()->has('conta_excluida'))
                    <div class="auth-success-message" role="status">
                        <strong>Conta excluída com sucesso.</strong>
                        <p>Um novo login criará uma nova conta no Axis.</p>
                    </div>
                @endif
                <p class="ui-login-subtitle">Faça login para acessar sua conta.</p>

                <a href="{{ $loginUrl }}" class="btn-google-fixed">
                    <img src="https://www.gstatic.com/images/branding/searchlogo/ico/favicon.ico">
                    Continuar com Google
                </a>

                <p class="ui-login-terms">
                    Ao continuar, você concorda com nossa <br>

                    <a class="ui-privacy-link" href="../views/politica.php" target="_blank">
                        <i class="fa-solid fa-shield-halved"></i>
                        Política de Privacidade</a>.
                </p>
            </div>
        </div>
    </div>

    <div id="toast-logout" class="toast-notification" role="status" aria-live="polite" aria-atomic="true">
        <div class="toast-icon" aria-hidden="true">
            <i class="fa-solid fa-circle-check icon-success-lg"></i>
        </div>
        <span id="toast-auth-message"></span>
    </div>

</body>

</html>
