<?php
require 'db_connect.php';

$tarefasDoBanco = [];

// Só tenta buscar no banco se a conexão ($pdo) existir
if ($pdo) {
    try {
        // Ordenação segura por ID
        $sql = "SELECT * FROM tarefas ORDER BY prioridade ASC, id DESC";
        $stmt = $pdo->query($sql);
        $tarefasDoBanco = $stmt->fetchAll(PDO::FETCH_ASSOC);
    } catch (Exception $e) {
        $tarefasDoBanco = [];
    }
} else {
    // Opcional: Você pode descomentar a linha abaixo se quiser ver o erro na tela para debug
    // echo "";
}
?>

<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Axis</title>

    <link rel="icon" href="/assets/img/logo.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>

<body>

    <div class="main-layout">

        <aside>
            <div class="logo-wrapper" style="margin-bottom: 30px; padding-left: 10px;">
                <img src="/assets/img/logo.png" class="logo-icon" alt="Logo">
                <h1>Axis</h1>
            </div>

            <nav>
                <div class="nav-item active" onclick="trocarAba('tarefas')">
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2">
                        </path>
                    </svg>
                    Tarefas
                </div>
                <div class="nav-item" onclick="trocarAba('lembretes')">
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    Lembretes Recorrentes
                </div>
            </nav>

            <div style="margin-top: auto; padding-top: 40px; text-align: center;">
                <a href="sobre.php" class="btn-about-icon" style="width: 100%; justify-content: center;">Sobre</a>
            </div>
        </aside>

        <main>

            <section id="view-tarefas" class="view-section active">
                <header>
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
                            <div class="filter-title">Exibir Status</div>
                            <div class="filter-option active" onclick="toggleFilter('Pendente', this)">
                                <span>Pendente</span>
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

                <div class="grid-row table-header">
                    <div class="col-prioridade sortable" onclick="alterarOrdenacao('prioridade')"
                        id="header-prioridade">Prioridade <span class="sort-icon">▲</span></div>
                    <div class="col-nome sortable" onclick="alterarOrdenacao('titulo')" id="header-titulo">Nome <span
                            class="sort-icon">⇅</span></div>
                    <div class="col-prazo">Prazo</div>
                    <div class="col-link">Link</div>
                    <div class="col-status">Status</div>
                </div>

                <ul id="lista-tarefas"></ul>

                <div class="add-container">
                    <button class="btn-new" onclick="abrirModalCriacao()"><span>+</span> Nova Tarefa</button>
                </div>

                <div id="status-footer">Sincronizado</div>
            </section>


            <section id="view-lembretes" class="view-section">
                <header>
                    <h2>Lembretes Recorrentes</h2>
                </header>

                <div
                    style="background: #fff; padding: 20px; border-radius: 16px; margin-bottom: 30px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
                    <div class="lembrete-form-card">
                        <form id="form-lembrete">

                            <div class="form-group-simple">
                                <label class="lbl-simple">O que lembrar?</label>
                                <input type="text" id="l-titulo" class="input-simple" placeholder="Ex: Beber água"
                                    required>
                            </div>

                            <div class="form-group-simple">
                                <label class="lbl-simple">A cada</label>
                                <input type="number" id="l-valor" class="input-simple" value="30" min="1" required>
                            </div>

                            <div class="form-group-simple">
                                <label class="lbl-simple">Unidade</label>
                                <select id="l-tipo" class="input-simple">
                                    <option value="minutos">Minutos</option>
                                    <option value="horas">Horas</option>
                                    <option value="dias">Dias</option>
                                </select>
                            </div>

                            <button type="submit" class="btn-add-lembrete">Adicionar</button>
                        </form>
                    </div>
                </div>

                <div id="lista-lembretes">
                </div>
            </section>

        </main>
    </div>

    <div id="modal-overlay" onclick="if(event.target === this) fecharModal()">
        <div id="modal-box">
            <h2 id="modal-title">Nova Tarefa</h2>

            <form id="modal-form">
                <input type="hidden" id="task-id">

                <div class="form-group">
                    <label>Título <span class="required-mark">*</span></label>
                    <input type="text" id="task-titulo" required placeholder="O que precisa ser feito?">
                </div>

                <div style="display: flex; gap: 15px;">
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

                <div class="form-group">
                    <label>Prazo</label>
                    <input type="datetime-local" id="task-data">
                </div>

                <div class="form-group">
                    <label>Link / URL</label>
                    <input type="url" id="task-link" placeholder="https://...">
                </div>

                <div class="form-group">
                    <label>Descrição</label>
                    <textarea id="task-descricao" rows="3"></textarea>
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

    <script>
        window.tarefasIniciais = <?php echo json_encode($tarefasDoBanco); ?>;
    </script>
    <script src="app.js"></script>

</body>

</html>