<?php
// 1. Adicione esta linha no topo absoluto do arquivo
require_once '../config/version.php';
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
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
</head>

<body class="no-sidebar">
    <div class="blob-bg blob-one"></div>
    <div class="blob-bg blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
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
            <hr style="border:0; border-top:1px solid #e2e8f0; margin: 30px 0;">

            <h3 style="font-size:18px; color:#1e293b; margin-bottom:10px;">Versão</h3>

            <p class="about-text">
                <?= AXIS_VERSION ?>
            </p>

            <?php if (isset($releaseNotes) && !empty($releaseNotes)): ?>
                <div
                    style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 20px 0;">
                    <h4
                        style="margin: 0 0 15px 0; font-size: 14px; color: #1e293b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">
                        Notas da última atualização
                    </h4>
                    <ul style="list-style: none; padding: 0; margin: 0;">
                        <?php foreach ($releaseNotes as $nota): ?>
                            <li
                                style="display: flex; gap: 12px; color: #475569; font-size: 14px; margin-bottom: 10px; line-height: 1.5; align-items: flex-start;">
                                <i class="fa-solid fa-check"
                                    style="color: var(--primary); margin-top: 4px; font-size: 12px;"></i>
                                <span>
                                    <?= htmlspecialchars($nota) ?>
                                </span>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                </div>
            <?php endif; ?>

            <h3 style="font-size:18px; color:#1e293b; margin-bottom:10px;">Desenvolvedor</h3>
            <p class="about-text">Cássio Durigon &copy; <?php echo date('Y'); ?></p>
            <div style="margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 20px;">
                <h3 style="font-size:16px; color:#1e293b; margin-bottom:10px;">Legal</h3>
                <a href="politica.php"
                    style="display: inline-flex; align-items: center; gap: 8px; text-decoration: none; color: #6366f1; font-weight: 500; font-size: 14px;">
                    <i class="fa-solid fa-shield-halved"></i>
                    Ler Política de Privacidade
                </a>
            </div>

        </div>
    </main>
</body>

</html>