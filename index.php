<?php
require 'db_connect.php';

// Busca tarefas (Já ordenando por prioridade no início)
try {
    $sql = "SELECT * FROM tarefas ORDER BY prioridade ASC, criado_em DESC";
    $stmt = $pdo->query($sql);
    $tarefasDoBanco = $stmt->fetchAll(PDO::FETCH_ASSOC);
} catch (Exception $e) {
    $tarefasDoBanco = [];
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
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <div id="app-container">
        <header>
            <div class="header-spacer"></div> 
            <div class="logo-wrapper">
                <img src="/assets/img/logo.png" class="logo-icon" alt="Logo Axis">
                <h1>Axis</h1>
            </div>

            <div class="filter-btn-wrapper">
                <div class="btn-filter-icon" onclick="toggleFilterMenu(event)" title="Filtrar Tarefas">
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"></path></svg>
                </div>
                
                <div id="filter-menu" class="filter-popover">
                    <div class="filter-title">Exibir Status</div>
                    
                    <div class="filter-option active" onclick="toggleFilter('Pendente', this)">
                        <span>Pendente</span>
                        <div class="check-circle"></div>
                    </div>
                    <div class="filter-option active" onclick="toggleFilter('Em andamento', this)">
                        <span>Em andamento</span>
                        <div class="check-circle"></div>
                    </div>
                    <div class="filter-option active" onclick="toggleFilter('Aguardando terceiro', this)">
                        <span>Aguardando</span>
                        <div class="check-circle"></div>
                    </div>
                    <div class="filter-option" onclick="toggleFilter('Concluída', this)">
                        <span>Concluída</span>
                        <div class="check-circle"></div>
                    </div>
                </div>
            </div>
        </header>
        
        <div class="grid-row table-header">
            <div class="col-prioridade sortable" onclick="alterarOrdenacao('prioridade')" id="header-prioridade">
                Prioridade <span class="sort-icon">▲</span>
            </div>
            <div class="col-nome sortable" onclick="alterarOrdenacao('titulo')" id="header-titulo">
                Nome <span class="sort-icon">⇅</span>
            </div>
            <div class="col-link">Link</div>
            <div class="col-status">Status</div>
        </div>

        <ul id="lista-tarefas">
            </ul>

        <div class="add-container">
            <button class="btn-new" onclick="abrirModalCriacao()">
                <span>+</span> Nova Tarefa
            </button>
        </div>

        <div id="status-footer">Sincronizado</div>
    </div>

    <div id="modal-overlay">
        <div id="modal-box">
            <h2 id="modal-title">Detalhes</h2>
            <form id="modal-form">
                <input type="hidden" id="task-id">
                <div class="form-group">
                    <label>Título <span class="required-mark">*</span></label>
                    <input type="text" id="task-titulo" required>
                </div>
                
                <div style="display: flex; gap: 15px;">
                    <div class="form-group" style="flex: 1;">
                        <label>Status <span class="required-mark">*</span></label>
                        <select id="task-status">
                            <option value="Pendente">Pendente</option>
                            <option value="Em andamento">Em andamento</option>
                            <option value="Aguardando terceiro">Aguardando terceiro</option>
                            <option value="Concluída">Concluída</option>
                        </select>
                    </div>
                    <div class="form-group" style="width: 100px;">
                        <label>Prioridade <span class="required-mark">*</span></label>
                        <input type="number" id="task-prioridade" value="1" min="1" required>
                    </div>
                </div>

                <div class="form-group">
                    <label>Descrição</label>
                    <textarea id="task-descricao"></textarea>
                </div>
                <div class="form-group">
                    <label>Link</label>
                    <input type="url" id="task-link" placeholder="https://...">
                </div>
                <div class="modal-actions">
                    <button type="button" id="btn-delete" class="btn-action btn-danger" style="display:none" onclick="deletarTarefaAtual()">Excluir</button>
                    <button type="button" class="btn-action btn-secondary" onclick="fecharModal()">Cancelar</button>
                    <button type="submit" id="btn-save" class="btn-action btn-primary">Salvar</button>
                    <button type="button" id="btn-enable-edit" class="btn-action btn-primary" style="display:none" onclick="ativarModoEdicao()">Editar</button>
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