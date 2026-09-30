<?php
require '../config/session_config.php';
require '../config/config_google.php';
require_once __DIR__ . '/google_oauth.php';
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

if (isset($_SESSION['user_id'])) {
    header('Location: /views/index.php');
    exit;
}

// Use the callback origin to keep the session cookie on the same host.
$loginUrl = substr(GOOGLE_REDIRECT_URL, 0, strrpos(GOOGLE_REDIRECT_URL, '/') + 1) . 'start_google.php';
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="../static/login.css?v=<?php echo time(); ?>">
</head>

<body class="login-mode">

    <div class="login-split-screen">

        <div class="login-left">
            <div class="login-bg-blur blob-1"></div>
            <div class="login-bg-blur blob-2"></div>

            <div class="login-story-container">

                <div class="hero-header">
                    <img src="../assets/img/logo.svg" width="48" height="48" alt="Logo Axis">
                    <span
                        style="color:white; font-family:'Poppins'; font-weight:700; font-size:28px; letter-spacing:1px;">AXIS</span>
                </div>

                <h1 class="hero-title">Sincronia em vez de caos.</h1>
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
                            <p class="step-desc">O sistema precisa saber quando você está disponível. Configure seus
                                horários de trabalho e o Axis silenciará o resto.</p>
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
                            <p class="step-desc">Chega de post-its perdidos. Organize prioridades, prazos e status em um
                                painel unificado e limpo.</p>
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
                            <p class="step-desc">"Beber água", "Alongar". Crie lembretes recorrentes que só tocam quando
                                você está trabalhando.</p>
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
                <h2 style="font-family:'Poppins'; font-size:32px; margin-bottom:15px; font-weight: 700;">Bem-vindo</h2>
                <?php if (isset($_GET['conta_excluida'])): ?>
                    <div class="auth-success-message" role="status">
                        <strong>Conta excluída com sucesso.</strong>
                        <p>Um novo login criará uma nova conta no Axis.</p>
                    </div>
                <?php endif; ?>
                <p style="color:#64748b; margin-bottom:40px; font-size: 16px;">Faça login para acessar sua conta.</p>

                <a href="<?php echo htmlspecialchars($loginUrl, ENT_QUOTES, 'UTF-8'); ?>" class="btn-google-fixed">
                    <img src="https://www.gstatic.com/images/branding/searchlogo/ico/favicon.ico">
                    Continuar com Google
                </a>

                <p style="margin-top: 30px; font-size: 12px; color: #94a3b8; line-height: 1.6;">
                    Ao continuar, você concorda com nossa <br>
                    
                    <a href="../views/politica.php" target="_blank"
                        style="color: #6366f1; text-decoration: none; font-weight: 500;">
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

    <script>
        window.addEventListener('DOMContentLoaded', () => {
            const urlParams = new URLSearchParams(window.location.search);
            const contaExcluida = urlParams.has('conta_excluida');
            if (contaExcluida || urlParams.has('logout')) {
                const toast = document.getElementById('toast-logout');
                document.getElementById('toast-auth-message').textContent = contaExcluida
                    ? 'Sua conta foi excluída com sucesso.'
                    : 'Você saiu com segurança. Até logo!';
                setTimeout(() => { toast.classList.add('show'); }, 100);
                setTimeout(() => {
                    toast.classList.remove('show');
                    window.history.replaceState({}, document.title, window.location.pathname);
                }, contaExcluida ? 6000 : 4000);
            }
        });
    </script>
</body>

</html>
