<?php
require_once '../config/version.php';
require_once '../config/session_config.php';
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="<?php echo htmlspecialchars(axisCsrfToken(), ENT_QUOTES, 'UTF-8'); ?>">
    <script src="../static/api-client.js"></script>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sobre - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <link rel="stylesheet" href="../static/global.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/experience.css">
</head>

<body class="no-sidebar" data-theme="light">
    <script>
        (function(){
            try {
                var t = localStorage.getItem('axis_theme') || 'light';
                document.documentElement.setAttribute('data-theme', t);
                document.body.setAttribute('data-theme', t);
            } catch(e) {}
        })();
    </script>
    <div class="blob-bg blob-one"></div>
    <div class="blob-bg blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour">Conheça o Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded">
                <i class="fa-solid fa-arrow-left"></i>
                Voltar ao Início
            </a>
        </div>
    </header>

    <main class="centered-layout">
        <div class="content-simple-layout">
            <h2 class="about-title">Sobre o Sistema</h2>
            <p class="about-text">
                O nome <strong>Axis</strong> vem da mecânica. Em um sistema de engrenagens, o eixo é a peça central que
                sustenta a rotação e transmite a força. Da mesma forma, este sistema atua como o ponto central de
                estabilidade para o gerenciamento de tarefas, garantindo que todas as 'peças' do dia a dia girem em
                sincronia e gerem resultados, em vez de caos.
            </p>
            <hr style="border:0; border-top:1px solid var(--border-color); margin: 30px 0;">

            <h3 style="font-size:18px; color: var(--text-main); margin-bottom:10px;">Versão</h3>
            <p class="about-text"><?= AXIS_VERSION ?></p>

            <?php if (isset($releaseNotes) && !empty($releaseNotes)): ?>
                <div class="release-notes-box" style="border-radius: 12px; padding: 20px; margin: 20px 0;">
                    <h4
                        style="margin: 0 0 15px 0; font-size: 14px; color: var(--text-main); font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">
                        Notas da última atualização
                    </h4>
                    <ul style="list-style: none; padding: 0; margin: 0;">
                        <?php foreach ($releaseNotes as $nota): ?>
                            <li
                                style="display: flex; gap: 12px; color: var(--text-muted); font-size: 14px; margin-bottom: 10px; line-height: 1.5; align-items: flex-start;">
                                <i class="fa-solid fa-check"
                                    style="color: var(--primary); margin-top: 4px; font-size: 12px;"></i>
                                <span><?= htmlspecialchars($nota, ENT_QUOTES, 'UTF-8') ?></span>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                </div>
            <?php endif; ?>

            <h3 style="font-size:18px; color: var(--text-main); margin-bottom:10px;">Desenvolvedor</h3>
            <p class="about-text">Cássio Durigon &copy; <?php echo date('Y'); ?></p>

            <div class="legal-section">
                <h3 style="font-size:16px; color: var(--text-main); margin-bottom:15px; font-weight: 600;">Central de Ajuda &
                    Legal</h3>

                <div style="display: flex; gap: 15px; flex-wrap: wrap;">
                    <a href="politica.php" class="btn-soft btn-soft-primary">
                        <i class="fa-solid fa-shield-halved"></i>
                        Política de Privacidade
                    </a>

                    <?php if (isset($_SESSION['user_id'])): ?>
                        <button onclick="abrirModalFeedback()" class="btn-soft btn-soft-primary">
                            <i class="fa-solid fa-comment-dots"></i>
                            Reportar Bug ou Sugestão
                        </button>
                    <?php else: ?>
                        <div style="display:flex; flex-direction:column; gap:10px;">
                            <span style="font-size:14px; color: var(--text-muted);">Você precisa fazer login para enviar um report.</span>
                            <a href="../auth/login.php" class="btn-soft btn-soft-primary" style="width: fit-content;">
                                <i class="fa-solid fa-right-to-bracket"></i>
                                Ir para Login
                            </a>
                        </div>
                    <?php endif; ?>
                </div>
            </div>
        </div>
    </main>

    <div id="modal-feedback-overlay"
        style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 23, 42, 0.6); z-index: 2000; justify-content: center; align-items: center; backdrop-filter: blur(4px);">
        <div
            style="background: var(--bg-card); width: 90%; max-width: 500px; padding: var(--space-6); border-radius: var(--radius); box-shadow: var(--shadow-md); border: 1px solid var(--border-color); position: relative; animation: fadeUp 0.3s ease;">

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                <h3 style="margin: 0; font-family: var(--font-ui); font-size: 20px; color: var(--text-main);">
                    Enviar Feedback</h3>
                <button type="button" onclick="fecharModalFeedback()"
                    style="background: transparent; border: none; font-size: 18px; color: var(--text-muted); cursor: pointer; padding: 5px;"><i
                        class="fa-solid fa-xmark"></i></button>
            </div>

            <p style="font-size: 14px; color: var(--text-muted); margin-bottom: 20px; line-height: 1.5;">
                Encontrou um erro ou tem uma ideia? Envie abaixo e isso será convertido em uma tarefa para a equipe.
            </p>

            <form id="form-feedback">
                <div class="form-group mb-15">
                    <label>Tipo de mensagem</label>
                    <div class="feedback-type-wrapper">
                        <label class="radio-option-card">
                            <input type="radio" name="tipo_feedback" value="sugestao" checked> 💡 Sugestão
                        </label>
                        <label class="radio-option-card">
                            <input type="radio" name="tipo_feedback" value="bug"> 🐞 Bug / Erro
                        </label>
                    </div>
                </div>

                <div class="form-group mb-15" style="margin-bottom: 25px;">
                    <label>Detalhes</label>
                    <textarea id="msg-feedback" rows="4" placeholder="Descreva o que aconteceu ou sua ideia..." required
                        style="resize: vertical; min-height: 100px;"></textarea>
                </div>

                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button type="button" onclick="fecharModalFeedback()" class="btn-secondary">Cancelar</button>
                    <button type="submit" class="btn-primary"
                        style="padding-left: 30px; padding-right: 30px;">Enviar</button>
                </div>
            </form>
        </div>
    </div>
    <div id="global-toast">
        <div class="toast-icon-box">
            <i class="fa-solid fa-check"></i>
        </div>
        <div class="toast-content">
            <h4 id="toast-title">Sucesso!</h4>
            <p id="toast-message">Ação realizada com sucesso.</p>
        </div>
    </div>

    <script src="../static/safe-dom.js?v=<?= AXIS_VERSION ?>"></script>
    <script src="../static/app.js?v=<?= AXIS_VERSION ?>"></script>
</body>

</html>
