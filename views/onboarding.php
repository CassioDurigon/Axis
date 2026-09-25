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
    <link rel="stylesheet" href="../static/experience.css">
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
                <h2 class="mb-10" style="font-family: 'Poppins', sans-serif; font-size: 26px;">Bem-vindo ao Axis
                </h2>
                <p class="mb-0 font-sm">
                    Organize sua semana do seu jeito. Depois, conheça as ferramentas em uma visita guiada.
                </p>
            </div>

            <form id="form-onboarding">
                <div id="container-horarios"></div>
                <p class="schedule-help">Sem rotina fixa? Você pode deixar todos os dias sem faixas. Nesse caso, os lembretes não ficam restritos a horários de trabalho.</p>
                <p id="onboarding-error" role="alert"></p>
                <div class="mt-30">
                    <button type="submit" class="btn-new w-100 flex-center" style="padding: 16px;">
                        Salvar e Começar
                    </button>
                </div>
            </form>
        </div>
    </main>

    <script src="../static/schedule-editor.js"></script>
    <script src="../static/onboarding.js"></script>
</body>

</html>
