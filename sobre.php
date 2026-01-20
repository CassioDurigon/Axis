<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sobre - Axis</title>
    <link rel="icon" href="/assets/img/logo.svg">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="app.css?v=<?php echo time(); ?>">
</head>

<body class="no-sidebar">
    <div class="blob-bg blob-one"></div>
    <div class="blob-bg blob-two"></div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="/assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded">
                <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                </svg>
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
            <p class="about-text">1.3.7 (Beta)</p>

            <h3 style="font-size:18px; color:#1e293b; margin-bottom:10px;">Desenvolvedor</h3>
            <p class="about-text">Cássio Durigon &copy; <?php echo date('Y'); ?></p>

        </div>
    </main>
</body>

</html>