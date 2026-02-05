<?php
require '../config/db_connect.php';
require '../config/session_config.php';
require_once '../config/version.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}

// --- CORREÇÃO: Busca apenas o NOME no banco ---
$userId = $_SESSION['user_id'];
$stmt = $pdo->prepare("SELECT nome FROM usuarios WHERE id = ?");
$stmt->execute([$userId]);
$dadosUsuario = $stmt->fetch(PDO::FETCH_ASSOC);

// Prioridade: Nome do banco > Nome da sessão > 'Usuário'
$userNome = $dadosUsuario['nome'] ?? ($_SESSION['user_nome'] ?? 'Usuário');

// Foto continua vindo APENAS da sessão (Google), já que não existe no banco
$userFoto = $_SESSION['user_foto'] ?? null;

$userInicial = strtoupper(substr($userNome, 0, 1));
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="app-version" content="<?= AXIS_VERSION ?>">
    <title>Agenda - Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?= AXIS_VERSION ?>">
</head>

<body class="sidebar-closed">

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>

        <div class="header-actions">
            <a href="sobre.php" class="btn-header-rounded" title="Sobre o Sistema">
                <i class="fa-solid fa-circle-info" style="font-size: 18px;"></i>
                <span>Sobre</span>
            </a>

            <div class="profile-container" onclick="toggleProfileMenu(event)">
                <div class="profile-trigger">
                    <div class="avatar-circle" id="header-avatar">
                        <?php if ($userFoto): ?>
                            <img src="<?php echo $userFoto; ?>" alt="Avatar" class="avatar-img"
                                referrerpolicy="no-referrer">
                        <?php else: ?>
                            <?php echo $userInicial; ?>
                        <?php endif; ?>
                    </div>
                    <span class="profile-name">
                        <?php echo htmlspecialchars($userNome); ?>
                    </span>

                    <span id="status-indicator" style="margin-left: 8px; cursor: help; font-size: 16px;"></span>
                    <i class="fa-solid fa-chevron-down" style="margin-left: 4px; opacity: 0.6; font-size: 12px;"></i>
                </div>

                <div id="profile-dropdown" class="profile-dropdown-menu">
                    <div class="profile-item" onclick="window.location.href='perfil.php'">
                        <i class="fa-regular fa-user" style="color: var(--primary);"></i>
                        Meu Perfil
                    </div>
                    <div class="profile-divider"></div>
                    <div class="profile-item" style="color: #ef4444;"
                        onclick="window.location.href='../auth/logout.php'">
                        <i class="fa-solid fa-arrow-right-from-bracket" style="color: #ef4444;"></i>
                        Sair
                    </div>
                </div>
            </div>
        </div>
    </header>

    <aside id="sidebar" class="closed">
        <nav>
            <div class="nav-item" onclick="window.location.href='index.php'" title="Tarefas">
                <i class="fa-solid fa-list-check" style="font-size: 20px;"></i>
                <span class="nav-text">Tarefas</span>
            </div>

            <div class="nav-item active" title="Agenda">
                <i class="fa-regular fa-calendar-days" style="font-size: 20px;"></i>
                <span class="nav-text">Agenda</span>
            </div>
        </nav>

        <div class="sidebar-toggle-btn" onclick="toggleSidebar()">
            <i id="toggle-icon" class="fa-solid fa-angles-right" style="font-size: 20px;"></i>
            <span class="nav-text">Recolher</span>
        </div>
    </aside>

    <main>
        <section id="view-agenda" class="view-section active">

            <header class="flex-between mb-10" style="align-items: center;">
                <div>
                    <h2 style="margin:0; font-size: 20px;">Minha Agenda</h2>
                </div>

                <div style="display: flex; gap: 10px; align-items: center;">
                    <div class="calendar-controls">
                        <button class="btn-secondary" onclick="mudarMes(-1)"><i
                                class="fa-solid fa-chevron-left"></i></button>
                        <span id="calendar-current-month"
                            style="font-weight: 700; color: var(--primary); width: 140px; text-align: center; font-size: 13px;">Carregando...</span>
                        <button class="btn-secondary" onclick="mudarMes(1)"><i
                                class="fa-solid fa-chevron-right"></i></button>
                    </div>

                    <a href="https://calendar.google.com" target="_blank" class="btn-primary"
                        style="text-decoration: none; margin-left: 5px; display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; font-size: 12px; height: 32px;">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        Acessar Google Agenda
                    </a>
                </div>
            </header>

            <div class="agenda-dashboard-grid">

                <div class="agenda-today-column">
                    <h3 class="agenda-column-title" style="font-size: 14px; margin-bottom: 10px;">
                        <i class="fa-solid fa-calendar-day" style="color: var(--primary);"></i>
                        Hoje
                    </h3>
                    <div id="lista-agenda-hoje" class="agenda-list-wrapper">
                        <div class="text-center" style="padding: 20px; color: var(--text-muted); font-size: 12px;">
                            <i class="fa-solid fa-circle-notch fa-spin"></i>
                        </div>
                    </div>
                </div>

                <div class="agenda-calendar-column">
                    <div class="calendar-grid-header">
                        <div>Dom</div>
                        <div>Seg</div>
                        <div>Ter</div>
                        <div>Qua</div>
                        <div>Qui</div>
                        <div>Sex</div>
                        <div>Sáb</div>
                    </div>
                    <div id="calendar-grid-days" class="calendar-grid-body">
                    </div>
                </div>

            </div>
        </section>
    </main>

    <script src="../static/app.js?v=<?= AXIS_VERSION ?>"></script>

    <script>
        document.addEventListener('DOMContentLoaded', () => {
            if (typeof carregarAgendaVisual === 'function') {
                carregarAgendaVisual();
            }
            iniciarVerificacaoDePrazos();
        });
    </script>
</body>

</html>