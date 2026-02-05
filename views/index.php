<?php
require '../config/db_connect.php';
require '../config/session_config.php';
require_once '../config/version.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}

$usuario_id = $_SESSION['user_id'];
$tarefasDoBanco = [];

if ($pdo) {
    try {
        $sql = "
            SELECT t.*, 
                   u.nome AS dono_nome, 
                   u.foto_url AS dono_foto,
                   (t.usuario_id = ?) AS sou_dono
            FROM tarefas t
            JOIN usuarios u ON t.usuario_id = u.id
            LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
            WHERE t.usuario_id = ? OR tp.usuario_id = ?
            GROUP BY t.id
            ORDER BY t.prioridade ASC, t.id DESC
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$usuario_id, $usuario_id, $usuario_id]);
        $tarefasDoBanco = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($tarefasDoBanco as &$tarefa) {
            $stmtPart = $pdo->prepare("SELECT u.id, u.nome, u.foto_url FROM tarefa_participantes tp JOIN usuarios u ON tp.usuario_id = u.id WHERE tp.tarefa_id = ?");
            $stmtPart->execute([$tarefa['id']]);
            $tarefa['participantes'] = $stmtPart->fetchAll(PDO::FETCH_ASSOC);
        }

    } catch (Exception $e) {
        $tarefasDoBanco = [];
    }
}

$userNome = $_SESSION['user_nome'] ?? 'Usuário';
$userFoto = $_SESSION['user_foto'] ?? null;
$userInicial = strtoupper(substr($userNome, 0, 1));
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="app-version" content="<?= AXIS_VERSION ?>">
    <title>Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?= AXIS_VERSION ?>">
    <style>
        /* Animação suave para troca de abas */
        .view-section { animation: fadeIn 0.3s ease-in-out; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
    </style>
</head>

<body class="sidebar-closed">
    <div id="update-notification" class="update-overlay hidden">
        <div class="update-card">
            <div class="update-icon-wrapper"><i class="fa-solid fa-cloud-arrow-down"></i></div>
            <h3 class="update-title">Atualização Disponível</h3>
            <p class="update-text">Uma nova versão do Axis foi instalada.<br>Confira o que mudou:</p>
            <ul id="update-notes-list" class="update-notes-container"></ul>
            <button onclick="forceSystemReload()" class="btn-primary btn-update-large">
                <i class="fa-solid fa-rotate"></i> Atualizar Agora
            </button>
        </div>
    </div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>
        <div class="header-actions">
            <a href="sobre.php" class="btn-header-rounded" title="Sobre o Sistema">
                <i class="fa-solid fa-circle-info" style="font-size: 20px;"></i> <span>Sobre</span>
            </a>
            <div class="profile-container" onclick="toggleProfileMenu(event)">
                <div class="profile-trigger">
                    <div class="avatar-circle" id="header-avatar">
                        <?php if ($userFoto): ?>
                            <img src="<?php echo $userFoto; ?>" alt="Avatar" class="avatar-img" referrerpolicy="no-referrer">
                        <?php else: ?>
                            <?php echo $userInicial; ?>
                        <?php endif; ?>
                    </div>
                    <span class="profile-name" id="header-nome"><?php echo htmlspecialchars($userNome); ?></span>
                    <span id="status-indicator" style="margin-left: 8px; cursor: help; font-size: 16px;"></span>
                    <i class="fa-solid fa-chevron-down" style="margin-left: 4px; opacity: 0.6; font-size: 12px;"></i>
                </div>
                <div id="profile-dropdown" class="profile-dropdown-menu">
                    <div class="profile-item" onclick="window.location.href='perfil.php'">
                        <i class="fa-regular fa-user" style="color: var(--primary);"></i> Meu Perfil
                    </div>
                    <div class="profile-divider"></div>
                    <div class="profile-item" style="color: #ef4444;" onclick="window.location.href='../auth/logout.php'">
                        <i class="fa-solid fa-arrow-right-from-bracket" style="color: #ef4444;"></i> Sair
                    </div>
                </div>
            </div>
        </div>
    </header>

    <aside id="sidebar" class="closed">
        <nav>
            <div class="nav-item active" id="nav-tarefas" onclick="trocarAba('tarefas')" title="Tarefas" style="cursor: pointer;">
                <i class="fa-solid fa-list-check" style="font-size: 20px;"></i> <span class="nav-text">Tarefas</span>
            </div>
            <div class="nav-item" id="nav-agenda" onclick="trocarAba('agenda')" title="Agenda" style="cursor: pointer;">
                <i class="fa-regular fa-calendar-days" style="font-size: 20px;"></i> <span class="nav-text">Agenda</span>
            </div>
        </nav>
        <div class="sidebar-toggle-btn" onclick="toggleSidebar()">
            <i id="toggle-icon" class="fa-solid fa-angles-right" style="font-size: 20px;"></i> <span class="nav-text">Recolher</span>
        </div>
    </aside>

    <main>
        <section id="view-tarefas" class="view-section active">
            <header class="flex-between mb-25" style="align-items: center;">
                <div style="display: flex; align-items: center; gap: 20px;">
                    <h2 style="margin: 0;">Minhas Tarefas</h2>
                    <div class="search-wrapper">
                        <i class="fa-solid fa-magnifying-glass"></i>
                        <input type="text" id="input-busca-tarefas" placeholder="Pesquisar tarefa...">
                    </div>
                </div>
                <div class="filter-btn-wrapper">
                    <div class="btn-filter-icon" onclick="toggleFilterMenu(event)">
                        <i class="fa-solid fa-filter" style="font-size: 18px;"></i>
                    </div>
                    <div id="filter-menu" class="filter-popover">
                        <div style="font-size:11px; font-weight:700; color:#94a3b8; margin-bottom:10px; text-transform:uppercase;">Status</div>
                        <div class="filter-option active" onclick="toggleFilter('Pendente', this)"><span>Pendente</span><div class="check-circle"></div></div>
                        <div class="filter-option active" onclick="toggleFilter('Em andamento', this)"><span>Em andamento</span><div class="check-circle"></div></div>
                        <div class="filter-option active" onclick="toggleFilter('Aguardando terceiro', this)"><span>Aguardando</span><div class="check-circle"></div></div>
                        <div class="filter-option" onclick="toggleFilter('Concluída', this)"><span>Concluída</span><div class="check-circle"></div></div>
                    </div>
                </div>
            </header>

            <div class="main-content-card">
                <div class="grid-row table-header">
                    <div class="col-prioridade sortable" onclick="alterarOrdenacao('prioridade')" id="header-prioridade">Prioridade <span class="sort-icon">▲</span></div>
                    <div class="col-nome sortable" onclick="alterarOrdenacao('titulo')" id="header-titulo">Nome <span class="sort-icon">⇅</span></div>
                    <div class="col-timer" style="text-align:center;">Tempo</div>
                    <div class="col-participantes">Equipe</div>
                    <div class="col-prazo">Prazo</div>
                    <div class="col-link">Link</div>
                    <div class="col-status">Status</div>
                </div>
                <ul id="lista-tarefas"></ul>
            </div>
            <div class="add-container">
                <button class="btn-new" onclick="abrirModalCriacao()"><span>+</span> Nova Tarefa</button>
                <div id="status-footer">Sincronizado</div>
            </div>
        </section>

        <section id="view-agenda" class="view-section" style="display:none;">
            <header class="flex-between mb-10" style="align-items: center;">
                <div><h2 style="margin:0; font-size: 20px;">Minha Agenda</h2></div>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <div class="calendar-controls">
                        <button class="btn-secondary" onclick="mudarMes(-1)"><i class="fa-solid fa-chevron-left"></i></button>
                        <span id="calendar-current-month" style="font-weight: 700; color: var(--primary); width: 140px; text-align: center; font-size: 13px;">Carregando...</span>
                        <button class="btn-secondary" onclick="mudarMes(1)"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    <a href="https://calendar.google.com" target="_blank" class="btn-primary" style="text-decoration: none; margin-left: 5px; display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; font-size: 12px; height: 32px;">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i> Google
                    </a>
                </div>
            </header>

            <div class="agenda-dashboard-grid">
                <div class="agenda-today-column">
                    <h3 class="agenda-column-title" style="font-size: 14px; margin-bottom: 10px;">
                        <i class="fa-solid fa-calendar-day" style="color: var(--primary);"></i> Hoje
                    </h3>
                    <div id="lista-agenda-hoje" class="agenda-list-wrapper">
                        <div class="text-center" style="padding: 20px; color: #94a3b8; font-size: 12px;">
                            <i class="fa-solid fa-circle-notch fa-spin"></i>
                        </div>
                    </div>
                </div>
                <div class="agenda-calendar-column">
                    <div class="calendar-grid-header">
                        <div>Dom</div><div>Seg</div><div>Ter</div><div>Qua</div><div>Qui</div><div>Sex</div><div>Sáb</div>
                    </div>
                    <div id="calendar-grid-days" class="calendar-grid-body"></div>
                </div>
            </div>
        </section>
    </main>

    <div id="modal-overlay">
        <div id="modal-box">
            <div class="flex-between mb-25">
                <h2 id="modal-title" style="margin:0;">Nova Tarefa</h2>
                <button type="button" onclick="fecharModal()" class="btn-close-modal"><i class="fa-solid fa-x" style="font-size: 18px;"></i></button>
            </div>
            <form id="modal-form">
                <input type="hidden" id="task-id">
                <div class="form-group mb-15">
                    <label class="required">Título</label>
                    <input type="text" id="task-titulo" required placeholder="O que precisa ser feito?">
                </div>
                <div class="modal-meta-grid">
                    <div class="form-group">
                        <label class="required">Prioridade</label>
                        <input type="number" id="task-prioridade" required value="1">
                    </div>
                    <div class="form-group">
                        <label class="required">Status</label>
                        <select id="task-status" style="padding: 0 10px;">
                            <option value="Pendente">Pendente</option>
                            <option value="Em andamento">Em andamento</option>
                            <option value="Aguardando terceiro">Aguardando</option>
                            <option value="Concluída">Concluída</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Prazo</label>
                        <input type="datetime-local" id="task-data" style="font-size: 13px;">
                    </div>
                    <div class="form-group">
                        <label class="lbl-simple">Tempo (HH:MM:SS)</label>
                        <div style="display: flex; gap: 5px; align-items: center;">
                            <input type="text" id="task-tempo-manual" placeholder="00:00:00" maxlength="8" style="font-family: monospace; letter-spacing: 0.5px; text-align: center;">
                            <div id="modal-timer-badge" style="display:none;"></div>
                        </div>
                    </div>
                </div>
                <div class="form-group mb-15">
                    <label>Link / URL</label>
                    <input type="url" id="task-link" placeholder="https://...">
                </div>
                <div class="form-group mb-15">
                    <label>Descrição</label>
                    <textarea id="task-descricao" rows="5"></textarea>
                </div>
                <div class="form-group mb-15">
                    <label>Colaboradores</label>
                    <input type="text" id="busca-colab" placeholder="Adicionar participante..." onkeyup="buscarColaboradores(this.value)">
                    <div id="lista-sugestoes" style="border:1px solid #e2e8f0; border-radius:8px; display:none; max-height:150px; overflow-y:auto; margin-top:5px;"></div>
                    <div id="lista-participantes" style="display:flex; gap:5px; flex-wrap:wrap; margin-top:10px;"></div>
                </div>
                <div class="modal-actions">
                    <button type="button" id="btn-delete" class="btn-action btn-danger" onclick="deletarTarefaAtual()" style="display: none;">Excluir</button>
                    <button type="button" class="btn-action btn-secondary" onclick="fecharModal()">Cancelar</button>
                    <button type="submit" id="btn-save" class="btn-action btn-primary">Salvar</button>
                    <button type="button" id="btn-enable-edit" class="btn-action btn-primary" onclick="ativarModoEdicao()" style="display: none;">Editar</button>
                </div>
            </form>
        </div>
    </div>

    <script>
        // Injeção unificada de variáveis PHP para JS
        window.tarefasIniciais = <?php echo json_encode($tarefasDoBanco); ?>;
        window.currentUserId = <?php echo $_SESSION['user_id']; ?>;
    </script>
    <script src="../static/app.js?v=<?= AXIS_VERSION ?>"></script>
</body>
</html>