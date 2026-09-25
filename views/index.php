<?php
require '../config/db_connect.php';
require '../config/session_config.php';
require_once '../config/version.php';
require_once '../core/output.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: ../auth/login.php');
    exit;
}

$usuario_id = $_SESSION['user_id'];
$tarefasDoBanco = [];

if ($pdo) {
    try {
        // 1. Busca TODAS as tags do usuário (para o filtro e modal)
        $stmtTagsInit = $pdo->prepare("SELECT id, nome, cor FROM tags WHERE usuario_id = ? ORDER BY nome ASC");
        $stmtTagsInit->execute([$usuario_id]);
        $tagsIniciais = $stmtTagsInit->fetchAll(PDO::FETCH_ASSOC);

        // 2. Query Principal das Tarefas
        $sql = "
            SELECT t.*, 
               u.nome AS dono_nome, 
               u.foto_url AS dono_foto,
               (t.usuario_id = ?) AS sou_dono,
               MAX(tp_user.permissao) AS minha_permissao,
               COALESCE(MAX(tp_user.prioridade_pessoal), t.prioridade) AS prioridade_exibicao,
               COALESCE(MAX(tp_user.tempo_pessoal), 0) AS meu_tempo,
               COALESCE(MAX(tp_user.timer_status), 'stopped') AS meu_timer_status,
               MAX(tp_user.timer_last_start) AS meu_timer_last_start
        FROM tarefas t
        JOIN usuarios u ON t.usuario_id = u.id
        LEFT JOIN tarefa_participantes tp_user ON t.id = tp_user.tarefa_id AND tp_user.usuario_id = ?
        LEFT JOIN tarefa_participantes tp_acesso ON t.id = tp_acesso.tarefa_id
        WHERE t.usuario_id = ? OR tp_acesso.usuario_id = ?
        GROUP BY t.id
        ORDER BY prioridade_exibicao ASC, t.id DESC
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$usuario_id, $usuario_id, $usuario_id, $usuario_id]);
        $tarefasDoBanco = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // 3. Loop para popular Participantes E Tags (CORREÇÃO AQUI)
        foreach ($tarefasDoBanco as &$tarefa) {
            $tarefa['prioridade'] = $tarefa['prioridade_exibicao'];
            if ($tarefa['sou_dono']) {
                $tarefa['minha_permissao'] = 'dono';
            } elseif (!$tarefa['minha_permissao']) {
                $tarefa['minha_permissao'] = 'leitor';
            }

            // Participantes
            $stmtPart = $pdo->prepare("SELECT u.id, u.nome, u.foto_url, tp.permissao FROM tarefa_participantes tp JOIN usuarios u ON tp.usuario_id = u.id WHERE tp.tarefa_id = ?");
            $stmtPart->execute([$tarefa['id']]);
            $tarefa['participantes'] = $stmtPart->fetchAll(PDO::FETCH_ASSOC);

            // [NOVO] Tags da Tarefa (Faltava isso aqui!)
            $stmtTaskTags = $pdo->prepare("
                SELECT tg.id, tg.nome, tg.cor 
                FROM tarefa_tags tt
                JOIN tags tg ON tt.tag_id = tg.id
                WHERE tt.tarefa_id = ? AND tg.usuario_id = ?
            ");
            $stmtTaskTags->execute([$tarefa['id'], $usuario_id]);
            $tarefa['tags'] = $stmtTaskTags->fetchAll(PDO::FETCH_ASSOC);
        }

    } catch (Exception $e) {
        $tarefasDoBanco = [];
        $tagsIniciais = [];
    }
}

if ($pdo) {
    $stmtU = $pdo->prepare("SELECT nome, foto_url FROM usuarios WHERE id = ?");
    $stmtU->execute([$usuario_id]);
    $userDb = $stmtU->fetch(PDO::FETCH_ASSOC);

    if ($userDb) {
        $userNome = $userDb['nome'];
        $userFoto = $userDb['foto_url'];
    } else {
        $userNome = $_SESSION['user_nome'] ?? 'Usuário';
        $userFoto = $_SESSION['user_foto'] ?? null;
    }
} else {
    $userNome = $_SESSION['user_nome'] ?? 'Usuário';
    $userFoto = $_SESSION['user_foto'] ?? null;
}

$userInicial = strtoupper(substr($userNome, 0, 1));
$userFoto = axisHttpUrl($userFoto);

?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="<?php echo htmlspecialchars(axisCsrfToken(), ENT_QUOTES, 'UTF-8'); ?>">
    <script src="../static/api-client.js"></script>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="app-version" content="<?= AXIS_VERSION ?>">
    <title>Axis</title>
    <link rel="icon" href="../assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="../static/global.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/app.css?v=<?= AXIS_VERSION ?>">
    <link rel="stylesheet" href="../static/experience.css">
</head>

<body class="sidebar-closed" data-theme="light">
    <script>
        (function () {
            try {
                var t = localStorage.getItem('axis_theme') || 'light';
                document.documentElement.setAttribute('data-theme', t);
                document.body.setAttribute('data-theme', t);
            } catch (e) { }
        })();
    </script>
    <div id="update-notification" class="update-overlay hidden">
        <div class="update-card">
            <div class="update-icon-wrapper">
                <i class="fa-solid fa-rocket"></i>
            </div>
            <h2 class="update-title">Nova Versão Disponível!</h2>
            <p class="update-text">
                Uma nova versão do Axis foi detectada.<br>
                Confira as novidades abaixo:
            </p>

            <ul id="update-notes-list" class="update-notes-container">
                <li>Carregando notas da versão...</li>
            </ul>

            <button onclick="window.forceSystemReload()" class="btn-primary btn-update-large">
                <i class="fa-solid fa-rotate"></i> Atualizar Agora
            </button>
        </div>
    </div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour">Conheça o Axis</a>
        </div>
        <div class="header-actions">


            <div class="profile-container">
                <button type="button" class="profile-trigger" aria-label="Abrir menu do perfil" aria-expanded="false" aria-controls="profile-dropdown" onclick="toggleProfileMenu(event)"
                    style="cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 6px 12px 6px 16px; border-radius: 30px; transition: background 0.2s;">

                    <span class="profile-name" id="header-nome"
                        style="font-size: 14px; font-weight: 600; color: var(--text-main);">
                        <?php echo htmlspecialchars($userNome, ENT_QUOTES, 'UTF-8'); ?>
                    </span>

                    <div class="avatar-circle" id="header-avatar">
                        <?php if ($userFoto): ?>
                            <img src="<?php echo htmlspecialchars($userFoto, ENT_QUOTES, 'UTF-8'); ?>" alt="Avatar" class="avatar-img"
                                referrerpolicy="no-referrer">
                        <?php else: ?>
                            <?php echo htmlspecialchars($userInicial, ENT_QUOTES, 'UTF-8'); ?>
                        <?php endif; ?>
                    </div>

                    <i class="fa-solid fa-chevron-down" style="font-size: 12px; color: var(--text-muted);"></i>
                </button>

                <div id="profile-dropdown" class="profile-dropdown-menu">
                    <div class="profile-item" onclick="window.location.href='perfil.php'">
                        <i class="fa-regular fa-user"></i> Meu Perfil
                    </div>
                    <div class="profile-item" onclick="window.location.href='/views/sobre.php'">
                        <i class="fa-solid fa-circle-info"></i> Sobre o Axis
                    </div>
                    <div class="profile-item" onclick="window.toggleTheme()">
                        <i id="theme-icon" class="fa-solid fa-sun"></i> Mudar Tema
                    </div>
                    <div class="profile-divider"></div>
                    <div class="profile-item" onclick="AxisAPI.logout()"
                        style="color: var(--text-main);">
                        <i class="fa-solid fa-arrow-right-from-bracket"></i> Sair
                    </div>
                </div>
            </div>
        </div>
    </header>

    <aside id="sidebar" class="closed">
        <nav>
            <div class="nav-item" id="nav-dashboard" onclick="trocarAba('dashboard')" title="Dashboard"
                style="cursor: pointer;">
                <i class="fa-solid fa-chart-pie" style="font-size: 20px;"></i> <span class="nav-text">Dashboard</span>
            </div>
            <div class="nav-item active" id="nav-tarefas" onclick="trocarAba('tarefas')" title="Tarefas"
                style="cursor: pointer;">
                <i class="fa-solid fa-list-check" style="font-size: 20px;"></i> <span class="nav-text">Tarefas</span>
            </div>
            <div class="nav-item" id="nav-agenda" onclick="trocarAba('agenda')" title="Agenda" style="cursor: pointer;">
                <i class="fa-regular fa-calendar-days" style="font-size: 20px;"></i> <span
                    class="nav-text">Agenda</span>
            </div>
        </nav>
        <div class="sidebar-toggle-btn" onclick="toggleSidebar()">
            <i id="toggle-icon" class="fa-solid fa-angles-right" style="font-size: 20px;"></i> <span
                class="nav-text">Recolher</span>
        </div>
    </aside>

    <main>
        <section id="view-dashboard" class="view-section" style="display:none;">
            <h2 class="mb-25">Visão Geral</h2>

            <div class="dashboard-kpi-grid">
                <div class="kpi-card"
                    style="flex-direction: column; align-items: flex-start; gap: 10px; max-height: 200px;">
                    <div
                        style="display:flex; gap:15px; align-items:center; width:100%; border-bottom:1px solid #f1f5f9; padding-bottom:8px;">
                        <div class="kpi-icon bg-blue" style="width:36px; height:36px; font-size:16px;">
                            <i class="fa-solid fa-check-double"></i>
                        </div>
                        <span class="kpi-label" style="font-weight:700; color:var(--text-main);">Concluídas
                            (Semana)</span>
                        <button onclick="window.abrirModalConcluidas()" class="btn-icon-config-card"
                            title="Filtrar e visualizar"><i class="fa-solid fa-gear"></i></button>

                        <h3 class="kpi-value" id="kpi-concluidas-semana" style="margin-left:auto; font-size:18px;">0
                        </h3>
                    </div>
                    <ul id="lista-concluidas-semana" class="no-scrollbar"
                        style="list-style:none; padding:0; margin:0; width:100%; overflow-y:auto; font-size:12px; color:var(--text-muted); display:flex; flex-direction:column; gap:6px;">
                        <li>Carregando...</li>
                    </ul>
                </div>

                <div class="kpi-card" style="flex-direction: column; align-items: flex-start; gap: 10px;">
                    <div
                        style="display:flex; gap:15px; align-items:center; width:100%; border-bottom:1px solid #f1f5f9; padding-bottom:8px;">
                        <div class="kpi-icon bg-purple" style="width:36px; height:36px; font-size:16px;"><i
                                class="fa-solid fa-stopwatch"></i></div>
                        <span class="kpi-label" style="font-weight:700; color:var(--text-main);">Tempo Focado</span>
                    </div>
                    <div style="display:flex; justify-content:space-between; width:100%; text-align:center;">
                        <div>
                            <span style="font-size:10px; color: var(--text-muted); display:block;">HOJE</span>
                            <strong style="font-size:15px; color: var(--text-main);" id="kpi-tempo-hoje">00:00</strong>
                        </div>
                        <div style="border-left:1px solid #f1f5f9; border-right:1px solid #f1f5f9; padding:0 15px;">
                            <span style="font-size:10px; color: var(--text-muted); display:block;">SEMANA</span>
                            <strong style="font-size:15px; color: var(--text-main);"
                                id="kpi-tempo-semana">00:00</strong>
                        </div>
                        <div>
                            <span style="font-size:10px; color: var(--text-muted); display:block;">TOTAL</span>
                            <strong style="font-size:15px; color:var(--primary);" id="kpi-tempo-total">00:00</strong>
                        </div>
                    </div>
                </div>

                <div class="kpi-card" title="Considera apenas tarefas com Prioridade nível 1">
                    <div class="kpi-icon bg-orange"><i class="fa-solid fa-fire"></i></div>
                    <div class="kpi-info">
                        <span class="kpi-label">Em Aberto (Alta Prioridade) <i class="fa-solid fa-circle-info"
                                style="font-size:11px; color: var(--text-muted); margin-left:4px;"></i></span>
                        <h3 class="kpi-value" id="kpi-alta-prio">0</h3>
                    </div>
                </div>
            </div>

            <div class="dashboard-content-grid">
                <div class="chart-card">
                    <h4 class="card-title">Produtividade (Últimos 7 dias)</h4>
                    <div class="bar-chart-container" id="chart-week-bars">
                        <div style="text-align:center;color: var(--text-muted);padding:20px">Carregando dados...</div>
                    </div>
                </div>

                <div class="chart-card">
                    <h4 class="card-title">Tarefas com prazo/lembretes</h4>
                    <ul class="deadline-list" id="dashboard-deadline-list">
                    </ul>
                </div>
            </div>
        </section>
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
                        <div style="padding: 0 10px 10px 10px; border-bottom: 1px solid #f1f5f9; margin-bottom: 5px;">
                            <label
                                style="display:flex; align-items:center; justify-content:space-between; cursor:pointer; font-size:13px; font-weight:500;">
                                <span>Apenas minhas</span>
                                <label class="toggle-switch">
                                    <input type="checkbox" id="check-apenas-minhas"
                                        onchange="window.toggleApenasMinhas(this.checked)">
                                    <span class="slider"></span>
                                </label>
                            </label>
                        </div>
                        <div
                            style="font-size:11px; font-weight:700; color: var(--text-muted); margin: 5px 0 5px 10px; text-transform:uppercase;">
                            Status</div>
                        <div class="filter-option active" onclick="toggleFilter('Pendente', this)"
                            data-status="Pendente"><span>Pendente</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option active" onclick="toggleFilter('Em andamento', this)"
                            data-status="Em andamento"><span>Em
                                andamento</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option active" onclick="toggleFilter('Aguardando terceiro', this)"
                            data-status="Aguardando terceiro">
                            <span>Aguardando</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option" onclick="toggleFilter('Concluída', this)" data-status="Concluída">
                            <span>Concluída</span>
                            <div class="check-circle"></div>
                        </div>
                        <div
                            style="font-size:11px; font-weight:700; color: var(--text-muted); margin: 10px 0 5px 10px; text-transform:uppercase; border-top:1px solid #f1f5f9; padding-top:10px;">
                            Tags
                        </div>

                        <div id="filter-tags-container" class="filter-tags-grid">
                            <span style="font-size:11px; color: var(--text-muted); padding:0 5px;">Nenhuma tag</span>
                        </div>
                    </div>
                </div>
            </header>

            <div class="main-content-card">
                <div class="grid-row table-header">
                    <div class="col-prioridade sortable" onclick="alterarOrdenacao('prioridade')"
                        id="header-prioridade">Prioridade <span class="sort-icon">▲</span></div>
                    <div class="col-nome sortable" onclick="alterarOrdenacao('titulo')" id="header-titulo">Nome <span
                            class="sort-icon">⇅</span></div>
                    <div class="col-tag sortable" onclick="alterarOrdenacao('tag')" id="header-tag"
                        style="text-align:center;">Tag <span class="sort-icon">⇅</span></div>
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

            </div>
        </section>
        <section id="view-agenda" class="view-section" style="display:none;">
            <div class="agenda-dashboard-grid">
                <div class="agenda-today-column">
                    <h2
                        style="margin: 0 0 15px 0; font-size: 24px; color: var(--primary); font-family: 'Poppins', sans-serif; line-height: 1;">
                        Minha Agenda</h2>

                    <h3
                        style="font-size:13px; color: var(--text-muted); margin:0 0 10px 0; font-weight:700; text-transform:uppercase; letter-spacing:0.5px;">
                        Hoje</h3>

                    <div id="lista-agenda-hoje" class="agenda-list-wrapper no-scrollbar">
                        <div style="text-align:center; padding:20px; color: var(--text-muted);">Carregando...</div>
                    </div>
                </div>

                <div class="agenda-calendar-column">
                    <div class="calendar-header-wrapper"
                        style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                        <div class="calendar-controls" style="width: fit-content;">
                            <button onclick="mudarMes(-1)"><i class="fa-solid fa-chevron-left"></i></button>
                            <span id="calendar-current-month"
                                style="width: 130px; display:inline-block; text-align:center;">Mês Ano</span>
                            <button onclick="mudarMes(1)"><i class="fa-solid fa-chevron-right"></i></button>
                        </div>

                        <a href="https://calendar.google.com" target="_blank" class="btn-secondary"
                            style="text-decoration: none; font-size: 12px; padding: 6px 12px; display: flex; align-items: center; gap: 6px; height: 28px;">
                            <i class="fa-brands fa-google"></i> Google Agenda <i
                                class="fa-solid fa-up-right-from-square"></i>
                        </a>
                    </div>

                    <div class="calendar-grid-header">
                        <div>D</div>
                        <div>S</div>
                        <div>T</div>
                        <div>Q</div>
                        <div>Q</div>
                        <div>S</div>
                        <div>S</div>
                    </div>

                    <div id="calendar-grid-days" class="calendar-grid-body no-scrollbar">
                    </div>
                </div>
            </div>
        </section>
    </main>

    <div id="modal-overlay">
        <div id="modal-box">
            <div class="flex-between mb-25">
                <h2 id="modal-title" style="margin:0;">Nova Tarefa</h2>
                <button type="button" onclick="fecharModal()" class="btn-close-modal"><i class="fa-solid fa-x"
                        style="font-size: 18px;"></i></button>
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
                        <input type="text" id="task-prioridade" readonly value="1">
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
                    <div class="form-group modal-tags-field">
                        <label>Tags</label>
                        <div id="modal-tags-selection"
                            style="display:flex; flex-wrap:wrap; gap:8px; padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; min-height:45px;">
                            <span style="font-size:12px; color: var(--text-muted);">Carregando tags...</span>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Prazo</label>
                        <input type="datetime-local" id="task-data" style="font-size: 13px;">
                    </div>
                    <div class="form-group">
                        <label class="lbl-simple">Tempo (HH:MM:SS)</label>
                        <div style="display: flex; gap: 5px; align-items: center;">
                            <input type="text" id="task-tempo-manual" placeholder="00:00:00" maxlength="8"
                                style="font-family: monospace; letter-spacing: 0.5px; text-align: center;">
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
                    <textarea id="task-descricao" rows="9"></textarea>
                </div>
                <div class="form-group mb-15">
                    <label>Colaboradores</label>
                    <div id="container-busca-colab">
                        <input type="text" id="busca-colab" placeholder="Adicionar participante..."
                            onkeyup="buscarColaboradores(this.value)">
                        <div id="lista-sugestoes"
                            style="border:1px solid #e2e8f0; border-radius:8px; display:none; max-height:150px; overflow-y:auto; margin-top:5px;">
                        </div>
                    </div>
                    <div id="lista-participantes" style="display:flex; gap:5px; flex-wrap:wrap; margin-top:10px;"></div>
                </div>
                <div class="modal-actions">
                    <button type="button" id="btn-delete" class="btn-action btn-danger" onclick="deletarTarefaAtual()"
                        style="display: none;">Excluir</button>
                    <button type="button" class="btn-action btn-secondary" onclick="fecharModal()">Cancelar</button>
                    <button type="submit" id="btn-save" class="btn-action btn-primary">Salvar</button>
                    <button type="button" id="btn-enable-edit" class="btn-action btn-primary"
                        onclick="ativarModoEdicao()" style="display: none;">Editar</button>
                </div>
            </form>
        </div>
    </div>

    <div id="modal-concluidas-overlay" class="modal-overlay-custom" style="display:none;">
        <div class="modal-box-custom">
            <div class="flex-between mb-25">
                <h2 style="margin:0; font-size: 20px; font-family: 'Poppins', sans-serif; color: var(--primary);">Histórico da Semana</h2>
                <button type="button" onclick="fecharModalConcluidas()" class="btn-close-modal"><i class="fa-solid fa-x" style="font-size: 14px;"></i></button>
            </div>
            
            <div class="form-group mb-15">
                <label>Ciclo semanal começa na:</label>
                <select id="select-dia-semana" onchange="window.mudarFiltroSemana(this.value)" style="padding: 0 10px;">
                    <option value="0">Domingo</option>
                    <option value="1">Segunda-feira</option>
                    <option value="2">Terça-feira</option>
                    <option value="3">Quarta-feira</option>
                    <option value="4">Quinta-feira</option>
                    <option value="5">Sexta-feira</option>
                    <option value="6">Sábado</option>
                </select>
                <small style="color:var(--text-muted); font-size:11px; margin-top:5px; display:block;">Salvo automaticamente (apenas para você).</small>
            </div>

            <ul id="lista-modal-concluidas" class="tarefa-lista-modal"></ul>
        </div>
    </div>

    <script>
        window.tarefasIniciais = <?php echo json_encode($tarefasDoBanco, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>;
        window.tagsIniciais = <?php echo json_encode($tagsIniciais ?? [], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>;
        window.axisTourPending = <?php echo !empty($_SESSION['axis_tour_pending']) ? 'true' : 'false'; ?>;
        window.currentUserId = <?php echo (int) $_SESSION['user_id']; ?>;
    </script>
    <script src="../static/safe-dom.js?v=<?= AXIS_VERSION ?>"></script>
    <script src="../static/task-order.js"></script>
    <script src="../static/app.js?v=<?= AXIS_VERSION ?>"></script>
    <script src="../static/tour.js"></script>
</body>

</html>
