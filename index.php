<?php
require 'db_connect.php';
require 'session_config.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: login.php');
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
<script>
    window.tarefasIniciais = <?php echo json_encode($tarefasDoBanco); ?>;
    window.currentUserId = <?php echo $_SESSION['user_id']; ?>; 
</script>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>
    <link rel="icon" href="/assets/img/logo.svg">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="global.css?v=<?php echo time(); ?>">
    <link rel="stylesheet" href="app.css?v=<?php echo time(); ?>">
</head>

<body class="sidebar-closed">

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="/assets/img/logo.svg" width="32" height="32" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>

        <div class="header-actions">
            <a href="sobre.php" class="btn-header-rounded" title="Sobre o Sistema">
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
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
                    <span class="profile-name" id="header-nome"><?php echo htmlspecialchars($userNome); ?></span>
                    <span id="status-indicator" style="margin-left: 8px; cursor: help; font-size: 16px;"></span>
                    <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"
                        style="margin-left: 4px; opacity: 0.6;">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                </div>

                <div id="profile-dropdown" class="profile-dropdown-menu">
                    <div class="profile-item" onclick="window.location.href='perfil.php'">
                        <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                        </svg>
                        Meu Perfil
                    </div>
                    <div class="profile-divider"></div>
                    <div class="profile-item" style="color: #ef4444;" onclick="window.location.href='logout.php'">
                        <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1">
                            </path>
                        </svg>
                        Sair
                    </div>
                </div>
            </div>
        </div>
    </header>

    <aside id="sidebar" class="closed">
        <nav>
            <div class="nav-item active" onclick="trocarAba('tarefas')" title="Tarefas">
                <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2">
                    </path>
                </svg>
                <span class="nav-text">Tarefas</span>
            </div>
            <div class="nav-item" onclick="trocarAba('lembretes')" title="Lembretes">
                <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                <span class="nav-text">Lembretes</span>
            </div>
            <div class="nav-item" onclick="trocarAba('agenda')" title="Agenda Google">
                <i class="fa-regular fa-calendar" style="font-size: 20px;"></i>
                <span class="nav-text">Agenda</span>
            </div>
        </nav>
        <div class="sidebar-toggle-btn" onclick="toggleSidebar()">
            <svg id="toggle-icon" width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 5l7 7-7 7M5 5l7 7-7 7">
                </path>
            </svg>
            <span class="nav-text">Recolher</span>
        </div>
    </aside>

    <main>
        <section id="view-tarefas" class="view-section active">
            <header class="flex-between mb-25">
                <h2>Minhas Tarefas</h2>
                <div class="filter-btn-wrapper">
                    <div class="btn-filter-icon" onclick="toggleFilterMenu(event)">
                        <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z">
                            </path>
                        </svg>
                    </div>
                    <div id="filter-menu" class="filter-popover">
                        <div
                            style="font-size:11px; font-weight:700; color:#94a3b8; margin-bottom:10px; text-transform:uppercase;">
                            Status</div>
                        <div class="filter-option active" onclick="toggleFilter('Pendente', this)"><span>Pendente</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option active" onclick="toggleFilter('Em andamento', this)"><span>Em
                                andamento</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option active" onclick="toggleFilter('Aguardando terceiro', this)">
                            <span>Aguardando</span>
                            <div class="check-circle"></div>
                        </div>
                        <div class="filter-option" onclick="toggleFilter('Concluída', this)"><span>Concluída</span>
                            <div class="check-circle"></div>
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

        <section id="view-lembretes" class="view-section">
            <header class="mb-25">
                <h2>Lembretes Recorrentes</h2>
            </header>

            <div class="lembrete-form-card">
                <form id="form-lembrete">
                    <div class="form-group-simple" style="grid-column: span 2;">
                        <label class="lbl-simple">O que lembrar?</label>
                        <input type="text" id="l-titulo" placeholder="Ex: Beber água, Alongar..." required>
                    </div>
                    <div class="form-group-simple">
                        <label class="lbl-simple">A cada</label>
                        <input type="number" id="l-valor" value="30" min="1" required>
                    </div>
                    <div class="form-group-simple">
                        <label class="lbl-simple">Unidade</label>
                        <select id="l-tipo">
                            <option value="minutos">Minutos</option>
                            <option value="horas">Horas</option>
                            <option value="dias">Dias</option>
                        </select>
                    </div>
                    <button type="submit" class="btn-add-lembrete">Adicionar Lembrete</button>
                </form>
            </div>

            <div id="lista-lembretes" class="lembrete-list-container"></div>
        </section>
        <section id="view-agenda" class="view-section">
            <header class="flex-between mb-25">
                <div>
                    <h2>Minha Agenda</h2>
                    <p style="color: var(--text-muted); font-size: 14px; margin-top: 5px;">
                        Eventos sincronizados do Google Calendar (Leitura)
                    </p>
                </div>
                <a href="https://calendar.google.com" target="_blank" class="btn-primary"
                    style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    Abrir Google Agenda
                </a>
            </header>

            <div id="lista-agenda" class="agenda-grid">
                <div class="text-center" style="padding: 40px; color: var(--text-muted);">
                    Carregando eventos...
                </div>
            </div>
        </section>
    </main>

    <div id="modal-overlay">
        <div id="modal-box">
            <div class="flex-between mb-25">
                <h2 id="modal-title" style="margin:0;">Nova Tarefa</h2>
                <button type="button" onclick="fecharModal()" class="btn-close-modal">
                    <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12">
                        </path>
                    </svg>
                </button>
            </div>

            <form id="modal-form">
                <input type="hidden" id="task-id">
                <div class="form-group mb-15">
                    <label>Título</label>
                    <input type="text" id="task-titulo" required placeholder="O que precisa ser feito?">
                </div>
                <div style="display: flex; gap: 15px;" class="mb-15">
                    <div class="form-group" style="flex: 1;">
                        <label>Prioridade</label>
                        <input type="number" id="task-prioridade" value="1">
                    </div>
                    <div class="form-group" style="flex: 1;">
                        <label>Status</label>
                        <select id="task-status">
                            <option value="Pendente">Pendente</option>
                            <option value="Em andamento">Em andamento</option>
                            <option value="Aguardando terceiro">Aguardando</option>
                            <option value="Concluída">Concluída</option>
                        </select>
                    </div>
                </div>
                <div class="form-group mb-15">
                    <label>Prazo</label>
                    <input type="datetime-local" id="task-data">
                </div>
                <div class="form-group mb-15">
                    <label>Link / URL</label>
                    <input type="url" id="task-link" placeholder="https://...">
                </div>
                <div class="form-group mb-15">
                    <label>Descrição</label>
                    <textarea id="task-descricao" rows="3"></textarea>
                </div>
                <div class="form-group mb-15" id="container-timer-modal" style="display:none;">
                    <label>Tempo Investido</label>
                    <div id="modal-timer-badge" class="modal-timer-badge" style="margin-top:0;">⏱ 00:00:00</div>
                </div>
                <div class="form-group mb-15">
                    <label>Colaboradores (Organização)</label>
                    <div style="display:flex; gap:10px; margin-bottom:10px;">
                        <input type="text" id="busca-colab" placeholder="Digite o nome para buscar..."
                            onkeyup="buscarColaboradores(this.value)">
                    </div>

                    <div id="lista-sugestoes"
                        style="border:1px solid #e2e8f0; border-radius:8px; display:none; max-height:150px; overflow-y:auto; margin-bottom:10px;">
                    </div>

                    <div id="lista-participantes" style="display:flex; gap:5px; flex-wrap:wrap;"></div>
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

    <script>window.tarefasIniciais = <?php echo json_encode($tarefasDoBanco); ?>;</script>
    <script src="app.js"></script>
</body>

</html>