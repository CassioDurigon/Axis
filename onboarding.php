<?php
require 'session_config.php';
require 'db_connect.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: login.php');
    exit;
}
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Configuração Inicial - Axis</title>
    <link rel="icon" href="/assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="app.css?v=<?php echo time(); ?>">
</head>

<body class="no-sidebar onboarding-page">

    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <main>
        <div class="onboarding-card">
            <div class="text-center mb-30">
                <div class="logo-container">
                    <img src="/assets/img/logo.svg" width="42" height="42" alt="Logo Axis">
                </div>
                <h2 class="mb-10" style="font-family: 'Poppins', sans-serif; font-size: 26px;">Defina seu Horário Padrão
                </h2>
                <p class="mb-0 font-sm">
                    Para simplificar, escolha seu horário principal e marque os dias em que ele se aplica.
                </p>
            </div>

            <form id="form-onboarding">
                <label class="text-center mb-10" style="color:#64748b;">Qual seu horário de trabalho?</label>

                <div class="time-inputs-wrapper">
                    <div class="text-center">
                        <label class="form-section-label">Manhã</label>
                        <div class="time-group-large">
                            <input type="time" id="ob-inicio" value="08:00" required>
                            <span style="color:#94a3b8; font-size: 14px;">até</span>
                            <input type="time" id="ob-almoco-inicio" value="12:00" required>
                        </div>
                    </div>

                    <div class="text-center">
                        <label class="form-section-label">Tarde</label>
                        <div class="time-group-large">
                            <input type="time" id="ob-almoco-fim" value="13:30" required>
                            <span style="color:#94a3b8; font-size: 14px;">até</span>
                            <input type="time" id="ob-fim" value="18:00" required>
                        </div>
                    </div>
                </div>

                <div class="mt-30">
                    <label class="text-center mb-10" style="color:#64748b;">Em quais dias?</label>
                    <div class="days-wrapper">
                        <div class="day-option selected" onclick="toggleDay(this, 1)">S</div>
                        <div class="day-option selected" onclick="toggleDay(this, 2)">T</div>
                        <div class="day-option selected" onclick="toggleDay(this, 3)">Q</div>
                        <div class="day-option selected" onclick="toggleDay(this, 4)">Q</div>
                        <div class="day-option selected" onclick="toggleDay(this, 5)">S</div>
                        <div class="day-option" onclick="toggleDay(this, 6)">S</div>
                        <div class="day-option" onclick="toggleDay(this, 0)">D</div>
                    </div>
                </div>

                <div class="alert-info mt-20">
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                        style="min-width: 20px;">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    <div style="font-size: 13px;">
                        Não se preocupe, você poderá customizar dias individuais depois no seu Perfil.
                    </div>
                </div>

                <div class="mt-30">
                    <button type="submit" class="btn-new w-100 flex-center" style="padding: 16px;">
                        Salvar e Começar
                    </button>
                </div>
            </form>
        </div>
    </main>

    <script src="onboarding.js"></script>
</body>

</html>