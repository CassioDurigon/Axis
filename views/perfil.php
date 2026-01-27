<?php
require '../config/db_connect.php';
require '../config/session_config.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu Perfil - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?php echo time(); ?>">
</head>

<body class="no-sidebar onboarding-page">

    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded">
                <i class="fa-solid fa-arrow-left"></i>
                Voltar
            </a>
        </div>
    </header>

    <main>
        <div class="onboarding-card mt-30" style="max-width: 650px;">
            <h2 class="mb-30" style="font-family:'Poppins';">Editar Perfil</h2>

            <form id="form-perfil-lista">
                <div class="text-left mb-30">
                    <label class="lbl-simple">Nome de Exibição</label>
                    <input type="text" id="p-nome" required style="background: #f8fafc;">
                </div>

                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;">

                <div class="flex-between mb-15">
                    <h3 style="font-size: 16px; color: #1e293b; margin: 0;">Seus Horários</h3>
                    <button type="button" class="btn-action btn-secondary" onclick="adicionarLinhaHorario()"
                        style="padding: 8px 16px; font-size: 13px;">
                        + Adicionar
                    </button>
                </div>

                <div id="container-horarios" class="mb-30">
                </div>

                <div class="mt-35">
                    <button type="submit" class="btn-new w-100 flex-center" style="padding: 16px;">
                        Salvar Alterações
                    </button>
                </div>
            </form>
        </div>
    </main>

    <script src="../static/perfil.js"></script>
</body>

</html>