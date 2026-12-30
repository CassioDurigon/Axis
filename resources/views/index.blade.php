<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta charset="UTF-8">
    <script src="{{ Vite::asset('resources/js/theme.js') }}"></script>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="app-version" content="{{ AXIS_VERSION }}">
    <title>Axis</title>
    <link rel="icon" type="image/png" sizes="32x32" href="../assets/img/favicon.png">
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700;800&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>

<body class="sidebar-closed">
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

            <button data-action="force-system-reload" class="btn-primary btn-update-large">
                <i class="fa-solid fa-rotate"></i> Atualizar Agora
            </button>
        </div>
    </div>

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="../assets/img/axis-icon.png" width="44" height="44" alt="">
            <a href="index.php" class="brand-name">Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php?tour=1" class="btn-header-rounded profile-tour" aria-label="Conheça o Axis"><i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Conheça o Axis</span></a>
            <div class="profile-container">
                <button type="button" class="profile-trigger" aria-label="Abrir menu do perfil" aria-expanded="false" aria-controls="profile-dropdown" data-action="toggle-profile-menu">

                    <span class="ui-profile-name profile-name" id="header-nome">
                        {{ $userNome }}
                    </span>

                    <span class="avatar-circle" id="header-avatar">
                        @if ($userFoto)
                            <img src="{{ $userFoto }}" alt="Avatar" class="avatar-img"
                                referrerpolicy="no-referrer">
                        @else
                            {{ $userInicial }}
                        @endif
                    </span>

                    <i class="ui-small-muted fa-solid fa-chevron-down"></i>
                </button>

                <div id="profile-dropdown" class="profile-dropdown-menu">
                    <button type="button" class="profile-item" data-action="go-profile">
                        <i class="fa-regular fa-user"></i> Meu Perfil
                    </button>
                    <button type="button" class="profile-item" data-action="go-about">
                        <i class="fa-solid fa-circle-info"></i> Sobre o Axis
                    </button>
                    <button type="button" class="profile-item theme-switch" data-theme-toggle
                        role="switch" aria-label="Tema escuro" aria-checked="false">
                        <i data-theme-icon class="fa-solid fa-sun" aria-hidden="true"></i>
                        <span data-theme-label>Tema claro</span>
                        <span class="theme-switch-track" aria-hidden="true"></span>
                    </button>
                    <div class="profile-divider"></div>
                    <button type="button" class="ui-main-ink profile-item" data-action="logout">
                        <i class="fa-solid fa-arrow-right-from-bracket"></i> Sair
                    </button>
                </div>
            </div>
        </div>
    </header>

    <aside id="sidebar" class="closed">
        <nav aria-label="Navegação principal">
            <button type="button" class="ui-clickable nav-item" id="nav-dashboard" data-action="trocar-aba" data-value="dashboard" title="Dashboard">
                <i class="ui-icon-large fa-solid fa-chart-pie"></i> <span class="nav-text">Dashboard</span>
            </button>
            <button type="button" class="ui-clickable nav-item active" id="nav-tarefas" data-action="trocar-aba" data-value="tarefas" title="Tarefas">
                <i class="ui-icon-large fa-solid fa-list-check"></i> <span class="nav-text">Tarefas</span>
            </button>
            <button type="button" class="ui-clickable nav-item" id="nav-agenda" data-action="trocar-aba" data-value="agenda" title="Agenda">
                <i class="ui-icon-large fa-regular fa-calendar-days"></i> <span
                    class="nav-text">Agenda</span>
            </button>
        </nav>
        <button type="button" class="sidebar-toggle-btn" data-action="toggle-sidebar" aria-label="Alternar menu lateral" aria-expanded="false">
            <i id="toggle-icon" class="ui-icon-large fa-solid fa-angles-right"></i> <span
                class="nav-text">Recolher</span>
        </button>
    </aside>

    <main>
        <section id="view-dashboard" class="ui-initially-hidden view-section">
            <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Visão geral</h2>

            <div class="dashboard-kpi-grid">
                <div class="ui-completed-summary kpi-card">
                    <div class="ui-completed-heading">
                        <div class="ui-completed-avatar kpi-icon bg-blue">
                            <i class="fa-solid fa-check-double"></i>
                        </div>
                        <span class="ui-completed-label kpi-label">Concluídas na semana</span>
                        <button data-action="abrir-modal-concluidas" class="btn-icon-config-card"
                            title="Filtrar e visualizar"><i class="fa-solid fa-gear"></i></button>

                        <h3 class="ui-completed-count kpi-value" id="kpi-concluidas-semana">0
                        </h3>
                    </div>
                    <ul id="lista-concluidas-semana" class="ui-completed-list no-scrollbar">
                        <li>Carregando...</li>
                    </ul>
                </div>

                <div class="ui-metrics-layout kpi-card">
                    <div class="ui-completed-heading">
                        <div class="ui-completed-avatar kpi-icon bg-purple"><i
                                class="fa-solid fa-stopwatch"></i></div>
                        <span class="ui-completed-label kpi-label">Tempo de foco</span>
                    </div>
                    <div class="ui-metrics-row">
                        <div>
                            <span class="ui-metric-label">HOJE</span>
                            <strong class="ui-metric-number" id="kpi-tempo-hoje">00:00</strong>
                        </div>
                        <div class="ui-metric-divider">
                            <span class="ui-metric-label">SEMANA</span>
                            <strong class="ui-metric-number"
                                id="kpi-tempo-semana">00:00</strong>
                        </div>
                        <div>
                            <span class="ui-metric-label">TOTAL</span>
                            <strong class="ui-metric-highlight" id="kpi-tempo-total">00:00</strong>
                        </div>
                    </div>
                </div>

                <div class="kpi-card">
                    <div class="kpi-icon bg-orange"><i class="fa-solid fa-fire"></i></div>
                    <div class="kpi-info">
                        <span class="kpi-label">Alta prioridade em aberto <span data-info="alta prioridade">Considera apenas tarefas com prioridade 1.</span></span>
                        <h3 class="kpi-value" id="kpi-alta-prio">0</h3>
                    </div>
                </div>
            </div>

            <div class="dashboard-content-grid">
                <div class="chart-card">
                    <h4 class="card-title">Tarefas concluídas nos últimos 7 dias</h4>
                    <div class="bar-chart-container" id="chart-week-bars">
                        <div class="ui-empty-summary">Carregando dados...</div>
                    </div>
                </div>

                <div class="chart-card">
                    <h4 class="card-title">Próximos prazos</h4>
                    <ul class="deadline-list" id="dashboard-deadline-list">
                    </ul>
                </div>
            </div>
        </section>
        <section id="view-tarefas" class="view-section active">
            <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Minhas tarefas <span id="task-count" aria-live="polite"></span></h2>
            <header class="task-toolbar">
                <div class="search-wrapper">
                    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                    <input type="search" id="input-busca-tarefas" placeholder="Buscar tarefas" aria-label="Buscar tarefas">
                </div>
                <div class="filter-btn-wrapper">
                    <button type="button" class="btn-filter-icon" data-action="toggle-filter-menu"
                        aria-controls="filter-menu" aria-expanded="false" aria-label="Filtrar tarefas">
                        <i class="fa-solid fa-sliders" aria-hidden="true"></i><span>Filtros</span>
                    </button>
                    <div id="filter-menu" class="filter-popover">
                        <div class="ui-filter-switch">
                            <label class="ui-filter-label">
                                <span>Apenas minhas</span>
                                <span class="toggle-switch">
                                    <input type="checkbox" id="check-apenas-minhas"
                                        data-action="toggle-apenas-minhas">
                                    <span class="slider"></span>
                                </span>
                            </label>
                        </div>
                        <div class="ui-filter-title">
                            Status</div>
                        <div id="status-filters"></div>
                        <div class="ui-filter-tags-title">
                            Tags
                        </div>

                        <div id="filter-tags-container" class="filter-tags-grid">
                            <span class="ui-filter-hint">Nenhuma tag</span>
                        </div>
                    </div>
                </div>
                <div class="add-container">
                    <button class="btn-new" data-action="abrir-modal-criacao" aria-label="Nova tarefa">
                        <i class="fa-solid fa-plus" aria-hidden="true"></i> <span>Nova tarefa</span>
                    </button>
                </div>
            </header>

            <div class="main-content-card">
                <div class="grid-row table-header">
                    <button type="button" class="col-prioridade sortable" data-action="alterar-ordenacao" data-value="prioridade"
                        id="header-prioridade">Prioridade <span class="sort-icon">▲</span></button>
                    <button type="button" class="col-nome sortable" data-action="alterar-ordenacao" data-value="titulo" id="header-titulo">Tarefa <span
                            class="sort-icon">⇅</span></button>
                    <button type="button" class="ui-centered col-tag sortable" data-action="alterar-ordenacao" data-value="tag" id="header-tag">Tag <span class="sort-icon">⇅</span></button>
                    <div class="ui-centered col-timer">Tempo</div>
                    <div class="col-participantes">Equipe</div>
                    <div class="col-prazo">Prazo</div>
                    <div class="col-link">Link</div>
                    <div class="col-status">Status</div>
                </div>
                <ul id="lista-tarefas"></ul>
            </div>

        </section>
        <section id="view-agenda" class="ui-initially-hidden view-section">
            <h2 class="view-title"><img src="../assets/img/horizonte.svg" alt="">Minha agenda</h2>
            <div class="agenda-dashboard-grid">
                <div class="agenda-today-column">
                    <h3 class="ui-day-caption">Hoje</h3>

                    <div id="lista-agenda-hoje" class="agenda-list-wrapper no-scrollbar">
                        <div class="ui-agenda-loading">Carregando...</div>
                    </div>
                </div>

                <div class="agenda-calendar-column">
                    <div class="ui-calendar-header calendar-header-wrapper">
                        <div class="ui-fit-content calendar-controls">
                            <button data-action="mudar-mes" data-value="-1" aria-label="Mês anterior"><i class="fa-solid fa-chevron-left"></i></button>
                            <span class="ui-calendar-month" id="calendar-current-month">Mês Ano</span>
                            <button data-action="mudar-mes" data-value="1" aria-label="Próximo mês"><i class="fa-solid fa-chevron-right"></i></button>
                        </div>

                        <a href="https://calendar.google.com" target="_blank" class="ui-calendar-external btn-secondary">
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

    <div id="sync-pending" role="status" hidden>Alterações pendentes. Mantenha a aba aberta até o envio.</div>
    <details id="sync-draft" hidden>
        <summary>Uma alteração foi recusada. Confira o texto não salvo.</summary>
        <pre></pre>
    </details>

    <div id="modal-overlay">
        <div id="modal-box" role="dialog" aria-labelledby="modal-title">
            <div class="flex-between mb-25">
                <h2 class="ui-no-margin" id="modal-title">Nova Tarefa</h2>
                <button type="button" data-action="fechar-modal" class="btn-close-modal" aria-label="Fechar"><i class="ui-icon-medium fa-solid fa-x"></i></button>
            </div>
            <form id="modal-form">
                <input type="hidden" id="task-id">
                <p role="alert" id="task-conflict" hidden></p>
                <div id="perm-alert-banner" hidden>
                    <strong></strong><span data-info="permissões da tarefa">Para alterar título, prazo ou adicionar colaboradores, contate o proprietário.</span>
                </div>
                <section id="redmine-link" hidden>
                    <div class="redmine-actions">
                        <label for="redmine-issue" id="redmine-label">Importar do Redmine</label>
                        <input id="redmine-issue" type="text" inputmode="numeric" placeholder="Nº do chamado" maxlength="11">
                        <button type="button" id="redmine-lookup" class="btn-secondary">Buscar</button>
                        <button type="button" id="redmine-unlink" class="btn-secondary">Desvincular</button>
                        <button type="button" id="redmine-review" class="btn-secondary">Lançar no Redmine</button>
                        <span id="redmine-info" data-info="o chamado do Redmine"></span>
                    </div>
                    <p id="redmine-result" role="status"></p>
                </section>
                <div class="form-group mb-15">
                    <label for="task-titulo" class="required">Título</label>
                    <input type="text" id="task-titulo" required placeholder="O que precisa ser feito?">
                </div>
                <div class="modal-meta-grid">
                    <div class="form-group">
                        <label for="task-prioridade" class="required">Prioridade</label>
                        <input type="text" id="task-prioridade" readonly value="1">
                    </div>
                    <div class="form-group">
                        <label for="task-status" class="required">Status</label>
                        <select class="ui-padded-select" id="task-status">
                        </select>
                    </div>
                    <div class="form-group modal-tags-field">
                        <label>Tags</label>
                        <div class="ui-task-tags-field" id="modal-tags-selection">
                            <span class="ui-small-muted">Carregando tags...</span>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="task-data">Prazo</label>
                        <input class="ui-small-text" type="datetime-local" id="task-data">
                    </div>
                    <div class="form-group">
                        <label for="task-tempo-manual" class="lbl-simple">Tempo (HH:MM:SS)</label>
                        <input class="ui-timer-value" type="text" id="task-tempo-manual" placeholder="00:00:00" maxlength="8"
                            pattern="[0-9]{2,}:[0-5][0-9](:[0-5][0-9])?" title="Informe horas, minutos e segundos no formato 00:00:00">
                    </div>
                </div>
                <div class="form-group mb-15">
                    <label for="task-link">Link / URL</label>
                    <input type="url" id="task-link" placeholder="https://...">
                </div>
                <div class="form-group mb-15">
                    <label for="task-descricao">Descrição</label>
                    <textarea id="task-descricao" rows="9"></textarea>
                </div>
                <div class="form-group mb-15">
                    <label for="busca-colab">Colaboradores</label>
                    <div id="container-busca-colab">
                        <input type="text" id="busca-colab" placeholder="Adicionar participante..."
                            data-action="buscar-colaboradores">
                        <div class="ui-suggestion-list" id="lista-sugestoes">
                        </div>
                    </div>
                    <div class="ui-selected-people" id="lista-participantes"></div>
                </div>
                <div class="modal-actions">
                    <button type="button" id="btn-delete" class="ui-initially-hidden btn-action btn-danger" data-action="deletar-tarefa-atual">Excluir</button>
                    <button type="button" class="btn-action btn-secondary" data-action="fechar-modal">Cancelar</button>
                    <button type="submit" id="btn-save" class="btn-action btn-primary">Salvar</button>
                    <button type="button" id="btn-enable-edit" class="ui-initially-hidden btn-action btn-primary"
                        data-action="ativar-modo-edicao">Editar</button>
                </div>
            </form>
        </div>
    </div>

    <div id="modal-concluidas-overlay" class="ui-initially-hidden modal-overlay-custom">
        <div class="modal-box-custom">
            <div class="flex-between mb-25">
                <h2 class="ui-history-title">Histórico da Semana</h2>
                <button type="button" data-action="fechar-modal-concluidas" class="btn-close-modal" aria-label="Fechar"><i class="ui-icon-small fa-solid fa-x"></i></button>
            </div>

            <div class="form-group mb-15">
                <div class="info-heading"><label for="select-dia-semana">Ciclo semanal começa na</label>
                    <span data-info="o ciclo semanal">Salvo automaticamente (apenas para você).</span>
                </div>
                <select class="ui-padded-select" id="select-dia-semana" data-action="mudar-filtro-semana">
                    <option value="0">Domingo</option>
                    <option value="1">Segunda-feira</option>
                    <option value="2">Terça-feira</option>
                    <option value="3">Quarta-feira</option>
                    <option value="4">Quinta-feira</option>
                    <option value="5">Sexta-feira</option>
                    <option value="6">Sábado</option>
                </select>
            </div>

            <ul id="lista-modal-concluidas" class="tarefa-lista-modal"></ul>
        </div>
    </div>

    @include('redmine-dialog')

    <script type="application/json" id="axis-data">
        {
            "tarefasIniciais": @json($tarefasDoBanco),
            "redmine": @json($redmine),
            "statusesIniciais": @json($statusesIniciais),
            "tagsIniciais": @json($tagsIniciais),
            "axisTourPending": @json($tourPending),
            "currentUserId": @json($userId)
        }
    </script>
</body>

</html>
