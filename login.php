<?php
require 'session_config.php';
require 'config_google.php';

if (isset($_SESSION['user_id'])) {
    header('Location: index.php');
    exit;
}

$loginUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
    'client_id' => GOOGLE_CLIENT_ID,
    'redirect_uri' => GOOGLE_REDIRECT_URL,
    'response_type' => 'code',
    'scope' => 'email profile',
    'access_type' => 'online'
]);
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>
    <link rel="icon" href="/assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="style.css?v=<?php echo time(); ?>">
</head>

<body class="login-mode">

    <div class="login-split-screen">

        <div class="login-left">
            <div class="login-bg-blur blob-1"></div>
            <div class="login-bg-blur blob-2"></div>

            <div class="login-story-container">

                <div
                    style="display: flex; align-items: center; gap: 15px; margin-bottom: 20px; animation: fadeUp 0.8s;">
                    <img src="/assets/img/logo.svg" width="42" height="42" alt="Logo Axis">
                    <span
                        style="color:white; font-family:'Poppins'; font-weight:700; font-size:24px; letter-spacing:1px;">AXIS</span>
                </div>

                <h1 class="hero-title">Melhore sua rotina no trabalho.</h1>
                <p class="hero-subtitle">Descubra como o Axis organiza sua rotina respeitando seus limites de tempo.</p>

                <div class="timeline">

                    <div class="step-item" style="animation-delay: 0.2s;">
                        <div class="step-marker"></div>
                        <div class="glass-card">
                            <h3 class="step-title">
                                <svg width="24" height="24" fill="none" stroke="#a5b4fc" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                </svg>
                                1. Defina seus Limites
                            </h3>
                            <p class="step-desc">Configure seus horários de trabalho e o sistema silenciará notificações
                                fora do expediente.</p>
                        </div>
                    </div>

                    <div class="step-item" style="animation-delay: 0.3s;">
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
                            <p class="step-desc">Organize prioridades, prazos e status em um painel unificado e limpo.
                            </p>
                        </div>
                    </div>

                    <div class="step-item" style="animation-delay: 0.4s;">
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
                            <p class="step-desc">Crie lembretes recorrentes ("Beber água") que só tocam quando você está
                                trabalhando.</p>
                        </div>
                    </div>

                    <div class="step-item" style="animation-delay: 0.5s;">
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
                            <p class="step-desc">Receba alertas direto na área de trabalho do Windows, Linux ou Mac, sem
                                precisar abrir o navegador.</p>
                        </div>
                    </div>

                    <div class="step-item" style="animation-delay: 0.6s;">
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
                <h2 style="font-family:'Poppins'; font-size:28px; margin-bottom:10px;">Bem-vindo</h2>
                <p style="color:#64748b; margin-bottom:40px;">Faça login para acessar sua conta.</p>

                <a href="<?php echo $loginUrl; ?>" class="btn-google-fixed">
                    <svg width="20" height="20" viewBox="0 0 24 24">
                        <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4" />
                        <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853" />
                        <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05" />
                        <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335" />
                    </svg>
                    Continuar com Google
                </a>

                <p style="margin-top: 30px; font-size: 12px; color: #94a3b8;">
                    Ao entrar, você concorda em colocar em ordem o seu dia a dia.
                </p>
            </div>
        </div>
    </div>

    <div id="toast-logout" class="toast-notification">
        <div class="toast-icon">
            <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
            </svg>
        </div>
        <span>Você saiu com segurança. Até logo!</span>
    </div>

    <script>
        window.addEventListener('DOMContentLoaded', () => {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.has('logout')) {
                const toast = document.getElementById('toast-logout');
                setTimeout(() => { toast.classList.add('show'); }, 100);
                setTimeout(() => {
                    toast.classList.remove('show');
                    window.history.replaceState({}, document.title, window.location.pathname);
                }, 4000);
            }
        });
    </script>
</body>

</html>