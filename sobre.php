<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sobre - Axis</title>

    <link rel="icon" href="/assets/img/logo.png">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">

    <link rel="stylesheet" href="style.css">
</head>

<body>

    <div id="app-container">
        <header>
            <a href="index.php" class="btn-back-icon" title="Voltar">
                <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                </svg>
            </a>

            <div class="logo-wrapper">
                <img src="/assets/img/logo.png" class="logo-icon" alt="Logo Axis">
                <h1>Axis</h1>
            </div>

            <div class="header-spacer"></div>
        </header>

        <div class="content-card">
            <h2 class="about-title">Sobre o Sistema</h2>
            <p class="about-text">
                O nome <strong>Axis</strong> vem da mecânica. Em um sistema de engrenagens, o eixo é a peça central que
                sustenta a rotação e transmite a força. Da mesma forma, este sistema atua como o ponto central de
                estabilidade para o gerenciamento de tarefas, garantindo que todas as 'peças' do dia a dia girem em
                sincronia e gerem resultados, em vez de caos.
            </p>

            <hr class="about-divider">

            <h3 class="about-subtitle">Versão</h3>
            <p class="about-text">1.0.0 (Beta)</p>

            <h3 class="about-subtitle">Desenvolvedor</h3>
            <p class="about-text">Cássio Durigon &copy; <?php echo date('Y'); ?></p>

            <div style="margin-top: 30px; text-align: center;">
                <a href="index.php" class="btn-new" style="text-decoration: none; display: inline-flex;">
                    Voltar
                </a>
            </div>
        </div>
    </div>

</body>

</html>