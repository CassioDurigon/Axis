<?php
require '../config/db_connect.php';
require '../config/session_config.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}
header('Cache-Control: no-store');
if (empty($_SESSION['excluir_conta_csrf'])) {
    $_SESSION['excluir_conta_csrf'] = bin2hex(random_bytes(32));
}
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="<?php echo htmlspecialchars(axisCsrfToken(), ENT_QUOTES, 'UTF-8'); ?>">
    <script src="../static/api-client.js"></script>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu Perfil - Axis</title>
    <meta name="excluir-conta-csrf" content="<?php echo htmlspecialchars($_SESSION['excluir_conta_csrf'], ENT_QUOTES, 'UTF-8'); ?>">
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="../static/experience.css">
</head>

<body class="no-sidebar onboarding-page profile-page">

    <div class="blob-onboarding blob-one"></div>
    <div class="blob-onboarding blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour">Conheça o Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded">
                <i class="fa-solid fa-arrow-left"></i>
                Voltar
            </a>
            <button type="submit" form="form-perfil-lista" id="salvar-perfil" class="btn-new profile-save">Salvar Alterações</button>
        </div>
    </header>

    <main>
        <form id="form-perfil-lista">

            <div class="active-form-container mt-30" style="max-width: 800px; margin: 30px auto">

                <h2 class="mb-30" style="font-family:'Poppins'">Editar Perfil</h2>

                <div class="mb-30">
                    <label class="lbl-simple required">Nome de Exibição</label>
                    <input type="text" id="p-nome" required placeholder="Seu nome visível">
                </div>

                <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 30px 0; opacity: 0.5;">

                <div class="mb-30">
                    <div class="flex-between mb-15">
                        <h3 style="font-size: 16px; margin: 0">Lembretes Recorrentes</h3>
                        <p style="font-size:12px; color:#64748b; margin:0;">Crie alertas para beber água, alongar, etc.
                        </p>
                    </div>

                    <div class="reminder-editor" style="display: grid; grid-template-columns: 2fr 1fr 1fr auto; gap: 15px; align-items: end; padding: 20px; border-radius: 16px; border: 1px dashed #cbd5e1">
                        <div>
                            <label class="lbl-simple" style="font-size: 11px">Título</label>
                            <input type="text" id="temp-lembrete-titulo" placeholder="Ex: Beber água"
                                style="height: 45px;">
                        </div>
                        <div>
                            <label class="lbl-simple" style="font-size: 11px">Frequência</label>
                            <input type="number" id="temp-lembrete-valor" value="30" min="1" style="height: 45px;">
                        </div>
                        <div>
                            <label class="lbl-simple" style="font-size: 11px">Unidade</label>
                            <select id="temp-lembrete-tipo" style="height: 45px;">
                                <option value="minutos">Minutos</option>
                                <option value="horas">Horas</option>
                                <option value="dias">Dias</option>
                            </select>
                        </div>
                        <button type="button" class="btn-secondary" onclick="adicionarLembreteCard()"
                            style="height: 45px; padding: 0 25px; border-color: #94a3b8; font-weight:700;">
                            + Adicionar
                        </button>
                    </div>

                    <div id="container-lembretes-cards" class="tags-container" style="margin-top: 20px"></div>
                </div>

                <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 30px 0; opacity: 0.5;">

                <div class="mb-30">
                    <div class="flex-between mb-15">
                        <h3 style="font-size: 16px; margin: 0">Minhas Tags</h3>
                        <p style="font-size:12px; color:#64748b; margin:0;">Crie categorias para suas tarefas.</p>
                    </div>

                    <div class="tags-creation-box">
                        <div style="flex: 2">
                            <label class="lbl-simple" style="font-size: 11px">Nome da Tag</label>
                            <input type="text" id="temp-tag-nome" placeholder="Ex: Urgente, Design..."
                                style="height: 40px;">
                        </div>

                        <div style="flex: 1; max-width: 80px">
                            <label class="lbl-simple" style="font-size: 11px">Cor</label>
                            <input type="color" id="temp-tag-cor" value="#6366f1" class="input-color-custom">
                        </div>

                        <button type="button" class="btn-secondary" onclick="adicionarTagPerfil()"
                            style="height: 40px; padding: 0 20px; font-weight:700;">
                            + Criar
                        </button>
                    </div>

                    <div id="container-tags-perfil" class="tags-container" style="margin-top: 20px"></div>
                </div>

                <section class="mb-30 status-config" aria-labelledby="status-title">
                    <div class="status-config-heading">
                        <h3 id="status-title">Status das tarefas</h3>
                        <button type="button" class="btn-secondary" onclick="adicionarStatusPerfil()">+ Adicionar status</button>
                    </div>
                    <div id="container-status-perfil"></div>
                </section>

                <div class="mb-30">
                    <h3 style="font-size: 16px; margin: 0 0 10px 0">Notificações da Agenda</h3>

                    <div style="display: flex; gap: 15px; align-items: flex-end">
                        <div style="flex: 1; max-width: 200px">
                            <label class="lbl-simple">Minutos de antecedência</label>
                            <input type="number" id="temp-alerta-input" placeholder="Ex: 10" style="height: 45px;">
                        </div>
                        <button type="button" class="btn-secondary" onclick="adicionarTagAlerta()"
                            style="height: 45px; padding: 0 25px; font-weight: 600;">
                            + Adicionar Tempo
                        </button>
                    </div>

                    <div id="container-tags-alertas" class="tags-container" style="margin-top: 15px"></div>
                    <input type="hidden" id="p-alertas">
                </div>

                <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 30px 0; opacity: 0.5;">

                <div class="mb-30">
                    <h3 style="font-size: 16px; margin: 0 0 15px">Horários de Trabalho</h3>
                    <div id="container-horarios" class="mb-30" style="display: flex; flex-direction: column; gap: 10px"></div>
                </div>
            </div>

        </form>
        <section class="account-danger-zone" aria-labelledby="excluir-conta-titulo">
            <h2 id="excluir-conta-titulo">Excluir conta</h2>
            <p>Apague permanentemente sua conta e seus dados do Axis. Esta ação não pode ser desfeita.</p>
            <button type="button" id="abrir-exclusao-conta" class="btn-danger">Excluir minha conta</button>
        </section>
    </main>

    <dialog id="modal-excluir-conta" class="account-delete-dialog" aria-labelledby="confirmar-exclusao-titulo" aria-describedby="exclusao-consequencias">
        <h2 id="confirmar-exclusao-titulo">Excluir sua conta permanentemente?</h2>
        <div id="exclusao-consequencias">
            <p>Serão excluídos seu perfil, horários, lembretes, tags e registros de tempo. O conteúdo e a autoria dos feedbacks enviados serão removidos.</p>
            <p>Suas tarefas serão apagadas também para os colaboradores. Em tarefas de outras pessoas, apenas seus vínculos e dados pessoais serão removidos.</p>
            <p>Sua conta Google e seus eventos no Google Calendar continuarão existindo. Não será possível recuperar os dados apagados do Axis.</p>
        </div>
        <form id="form-excluir-conta">
            <label for="confirmacao-excluir-conta">Digite <strong>EXCLUIR</strong> para confirmar:</label>
            <input id="confirmacao-excluir-conta" autocomplete="off" required pattern="EXCLUIR">
            <p id="excluir-conta-erro" role="alert"></p>
            <div class="account-delete-actions">
                <button type="button" id="cancelar-exclusao-conta" class="btn-secondary" autofocus>Cancelar</button>
                <button type="submit" id="confirmar-exclusao-conta" class="btn-danger" disabled>Excluir permanentemente</button>
            </div>
        </form>
    </dialog>

    <script src="../static/safe-dom.js?v=<?php echo time(); ?>"></script>
    <script src="../static/schedule-editor.js"></script>
    <script src="../static/perfil.js?v=<?php echo time(); ?>"></script>
</body>

</html>
