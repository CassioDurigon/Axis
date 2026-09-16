<?php
require '../config/session_config.php';
require '../config/db_connect.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="<?php echo htmlspecialchars(axisCsrfToken(), ENT_QUOTES, 'UTF-8'); ?>">
    <script src="../static/api-client.js"></script>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Configuração Inicial - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?php echo time(); ?>">
</head>

<body class="no-sidebar onboarding-page">

    <script>
        (function () {
            try {
                var t = localStorage.getItem('axis_theme') || 'light';
                document.documentElement.setAttribute('data-theme', t);
                document.body.setAttribute('data-theme', t);
            } catch (e) { }
        })();
    </script>

    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <main>
        <div class="onboarding-card">
            <div class="text-center mb-30">
                <div class="logo-container">
                    <img src="../assets/img/logo.svg" width="42" height="42" alt="Logo Axis">
                </div>
                <h2 class="mb-10" style="font-family: 'Poppins', sans-serif; font-size: 26px;">Defina seu Horário Padrão
                </h2>
                <p class="mb-0 font-sm">
                    Para simplificar, escolha seu horário principal e marque os dias em que ele se aplica.
                </p>
            </div>

            <form id="form-onboarding">
                <label class="text-center mb-10" style="color: var(--text-muted);">Qual seu horário de trabalho?</label>

                <div class="time-inputs-wrapper">
                    <div class="text-center">
                        <label class="form-section-label">Manhã</label>
                        <div class="time-group-large">
                            <input type="time" id="ob-inicio" value="08:00" required>
                            <span style="color: var(--text-muted); font-size: 14px;">até</span>
                            <input type="time" id="ob-almoco-inicio" value="12:00" required>
                        </div>
                    </div>

                    <div class="text-center">
                        <label class="form-section-label">Tarde</label>
                        <div class="time-group-large">
                            <input type="time" id="ob-almoco-fim" value="13:30" required>
                            <span style="color: var(--text-muted); font-size: 14px;">até</span>
                            <input type="time" id="ob-fim" value="18:00" required>
                        </div>
                    </div>
                </div>

                <div class="mt-30">
                    <label class="text-center mb-10" style="color: var(--text-muted);">Em quais dias?</label>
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
                    <i class="fa-solid fa-circle-info icon-info-lg"></i>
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

    <script src="../static/onboarding.js"></script>
</body>

</html>