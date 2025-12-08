<?php
require 'db_connect.php';
// Busca tarefas
$sql = "SELECT * FROM tarefas ORDER BY criado_em DESC";
$stmt = $pdo->query($sql);
$tarefasDoBanco = $stmt->fetchAll(PDO::FETCH_ASSOC);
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

    <style>
        /* --- VARIÁVEIS --- */
        :root {
            --primary: #4f46e5;
            --primary-hover: #4338ca;
            --bg-body: #f8fafc;
            --bg-card: #ffffff;
            --text-main: #1e293b;
            --text-muted: #64748b;
            --radius: 16px;
        }

        /* --- GERAL --- */
        body { 
            font-family: 'Inter', sans-serif; 
            background-color: var(--bg-body); 
            margin: 0; padding: 40px 20px; 
            color: var(--text-main);
            display: flex; justify-content: center;
        }

        #app-container { width: 100%; max-width: 900px; position: relative; }
        
        /* Cabeçalho Flexível (Logo Esquerda/Centro, Filtro Direita) */
        header { 
            display: flex; justify-content: space-between; align-items: center; 
            margin-bottom: 40px; position: relative;
        }
        
        .header-spacer { width: 40px; } /* Espaço vazio para equilibrar o flex */

        .logo-wrapper {
            display: flex; align-items: center; gap: 12px;
        }
        
        .logo-icon { width: 32px; height: 32px; }

        h1 { 
            font-family: 'Poppins', sans-serif; margin: 0; 
            color: var(--primary); 
            font-size: 32px; font-weight: 700; letter-spacing: -1px;
        }

        /* --- BOTÃO DE FILTRO (Funil) --- */
        .filter-btn-wrapper { position: relative; }
        
        .btn-filter-icon {
            background: white; border: 1px solid #e2e8f0;
            width: 40px; height: 40px; border-radius: 12px;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; color: var(--text-muted);
            transition: all 0.2s;
            box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        }
        .btn-filter-icon:hover, .btn-filter-icon.active {
            background: var(--primary); color: white; border-color: var(--primary);
        }

        /* Menu de Filtros (Popover) */
        .filter-popover {
            display: none; /* Oculto por padrão */
            position: absolute; top: 110%; right: 0;
            background: white; width: 220px;
            padding: 15px; border-radius: 16px;
            box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1);
            border: 1px solid #f1f5f9;
            z-index: 200;
            animation: slideDown 0.2s ease-out;
        }
        .filter-popover.show { display: block; }
        
        .filter-title { font-size: 11px; text-transform: uppercase; color: var(--text-muted); font-weight: 700; margin-bottom: 10px; letter-spacing: 0.5px; }

        .filter-option {
            display: flex; align-items: center; justify-content: space-between;
            padding: 8px 10px; border-radius: 8px; cursor: pointer;
            font-size: 13px; font-weight: 500; color: var(--text-main);
            transition: background 0.1s; margin-bottom: 2px;
        }
        .filter-option:hover { background-color: #f8fafc; }
        
        /* Checkbox Customizado Visualmente */
        .check-circle {
            width: 16px; height: 16px; border: 2px solid #cbd5e1; border-radius: 50%;
            display: flex; align-items: center; justify-content: center; transition: all 0.2s;
        }
        .filter-option.active .check-circle {
            border-color: var(--primary); background-color: var(--primary);
        }
        .check-circle::after {
            content: ''; width: 4px; height: 8px; border: solid white;
            border-width: 0 2px 2px 0; transform: rotate(45deg); opacity: 0;
            margin-bottom: 2px;
        }
        .filter-option.active .check-circle::after { opacity: 1; }

        @keyframes slideDown { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }

        /* --- TABELA --- */
        #lista-tarefas { list-style: none; padding: 0; margin: 0; margin-bottom: 40px; }

        .grid-row { display: flex; align-items: center; gap: 20px; }
        .col-nome   { flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .col-link   { width: 100px; display: flex; justify-content: center; }
        .col-status { width: 170px; display: flex; justify-content: center; position: relative; } 
        .col-edit   { width: 50px; display: flex; justify-content: flex-end; }

        .table-header { padding: 0 24px 15px 24px; color: var(--text-muted); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.8px; }

        /* CORREÇÃO DO BUG VISUAL: position relative e z-index base */
        .tarefa-row { 
            padding: 20px 24px; background-color: var(--bg-card); margin-bottom: 12px;
            border-radius: var(--radius); box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            cursor: default; 
            transition: all 0.2s ease; border: 1px solid transparent;
            position: relative; /* Importante */
            z-index: 1; /* Nível base */
        }
        .tarefa-row:hover { transform: translateY(-2px); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); border-color: #e2e8f0; }

        /* Classe mágica para corrigir o bug: quando o menu abre, a linha vai pro topo */
        .tarefa-row.z-active { z-index: 100; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); }

        .tarefa-titulo { font-weight: 500; font-size: 15px; color: var(--text-main); cursor: pointer;}
        .tarefa-titulo:hover { color: var(--primary); }

        /* --- DROPDOWN STATUS --- */
        .custom-select-wrapper { position: relative; width: 100%; }
        
        .status-badge {
            width: 100%; padding: 8px 0; border-radius: 99px; 
            font-size: 12px; font-weight: 600; font-family: 'Poppins', sans-serif;
            text-align: center; cursor: pointer; user-select: none;
            transition: opacity 0.2s;
        }
        .status-badge:hover { opacity: 0.85; }

        .dropdown-options {
            display: none; 
            position: absolute; top: 110%; left: 0; width: 100%;
            background: white; border-radius: 12px;
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
            padding: 6px; z-index: 101; /* Maior que a linha */
            border: 1px solid #f1f5f9;
            animation: fadeIn 0.15s ease-out;
        }
        .dropdown-options.show { display: block; }

        .dropdown-item {
            padding: 8px 12px; border-radius: 8px;
            font-size: 12px; font-weight: 500; color: var(--text-main);
            cursor: pointer; transition: background 0.1s;
            text-align: center; margin-bottom: 2px;
        }
        .dropdown-item:hover { background-color: #f1f5f9; }

        @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }

        /* Cores */
        .bg-pendente { background-color: #f1f5f9; color: #64748b; }
        .bg-em-andamento { background-color: #e0e7ff; color: #4338ca; }
        .bg-aguardando-terceiro { background-color: #ffedd5; color: #c2410c; }
        .bg-concluida { background-color: #d1fae5; color: #047857; } 

        /* Link, Botões, Modal (Mantidos) */
        .tarefa-link { font-size: 13px; color: var(--primary); text-decoration: none; display: flex; align-items: center; gap: 4px; font-weight: 500; padding: 5px 10px; border-radius: 6px; background: #eef2ff; transition: background 0.2s; }
        .tarefa-link:hover { background: #e0e7ff; }
        .link-placeholder { color: #cbd5e1; font-size: 18px; }
        .btn-icon-edit { background: white; border: 1px solid #e2e8f0; cursor: pointer; color: var(--text-muted); width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; transition: all 0.2s; }
        .btn-icon-edit:hover { background-color: var(--primary); color: white; border-color: var(--primary); }
        .add-container { display: flex; justify-content: center; position: sticky; bottom: 30px; pointer-events: none; z-index: 40; }
        .btn-new { pointer-events: auto; background-color: var(--primary); color: white; border: none; padding: 14px 32px; border-radius: 99px; cursor: pointer; font-family: 'Poppins', sans-serif; font-weight: 600; font-size: 15px; box-shadow: 0 10px 25px rgba(79, 70, 229, 0.4); transition: transform 0.2s; display: flex; align-items: center; gap: 8px; }
        .btn-new:hover { transform: translateY(-4px) scale(1.02); background-color: var(--primary-hover); }

        #modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(255, 255, 255, 0.6); backdrop-filter: blur(8px); z-index: 1000; justify-content: center; align-items: center; }
        #modal-box { background: white; width: 90%; max-width: 480px; padding: 32px; border-radius: 24px; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1); border: 1px solid rgba(255,255,255,0.8); position: relative; }
        #modal-title { font-family: 'Poppins', sans-serif; margin-top: 0; margin-bottom: 24px; color: var(--text-main); font-size: 22px; }
        .form-group { margin-bottom: 20px; }
        .form-group label { display: block; margin-bottom: 8px; font-weight: 600; font-size: 13px; color: var(--text-muted); text-transform: uppercase; }
        .form-group input, .form-group textarea, .form-group select { width: 100%; padding: 14px; border: 2px solid #f1f5f9; border-radius: 12px; font-size: 15px; font-family: 'Inter', sans-serif; box-sizing: border-box; background-color: #f8fafc; color: var(--text-main); }
        .form-group input:focus { border-color: var(--primary); background-color: white; outline: none; }
        .form-group input:disabled { background-color: #f1f5f9; color: #94a3b8; }
        .modal-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 32px; }
        .btn-action { padding: 12px 24px; border-radius: 12px; cursor: pointer; font-weight: 600; font-family: 'Inter', sans-serif; border: none; }
        .btn-secondary { background: #f1f5f9; color: var(--text-muted); }
        .btn-primary { background: var(--primary); color: white; }
        .btn-danger { background: #fee2e2; color: #ef4444; margin-right: auto; }
        #status-footer { text-align: center; font-size: 13px; color: #cbd5e1; margin-top: 40px; font-weight: 500; }
    </style>
</head>
<body>

    <div id="app-container">
        <header>
            <div class="header-spacer"></div> <div class="logo-wrapper">
                <img src="/assets/img/logo.png" class="logo-icon">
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
            <div class="col-nome">Nome</div>
            <div class="col-link">Link</div>
            <div class="col-status">Status</div>
            <div class="col-edit">Editar</div>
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
                    <label>Título</label>
                    <input type="text" id="task-titulo" required>
                </div>
                <div class="form-group">
                    <label>Status</label>
                    <select id="task-status">
                        <option value="Pendente">Pendente</option>
                        <option value="Em andamento">Em andamento</option>
                        <option value="Aguardando terceiro">Aguardando terceiro</option>
                        <option value="Concluída">Concluída</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Descrição</label>
                    <textarea id="task-descricao"></textarea>
                </div>
                <div class="form-group">
                    <label>Link (Opcional)</label>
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
        // --- INICIALIZAÇÃO ---
        let tarefas = <?php echo json_encode($tarefasDoBanco); ?>;
        tarefas = tarefas.map(t => ({...t, id: parseInt(t.id), descricao: t.descricao || '', link: t.link || ''}));

        let filaNovas = JSON.parse(localStorage.getItem('filaNovas')) || [];
        let filaEditadas = JSON.parse(localStorage.getItem('filaEditadas')) || [];
        let filaDeletadas = JSON.parse(localStorage.getItem('filaDeletadas')) || [];
        
        let todasTarefas = [...tarefas, ...filaNovas];
        let timerSync = null;
        
        let filtrosAtivos = ['Pendente', 'Em andamento', 'Aguardando terceiro'];

        const listaEl = document.getElementById('lista-tarefas');
        const modalOverlay = document.getElementById('modal-overlay');
        const statusFooter = document.getElementById('status-footer');
        const filterMenu = document.getElementById('filter-menu');

        renderizarLista();
        verificarSync();

        // --- FILTROS (Novo Menu) ---
        function toggleFilterMenu(e) {
            e.stopPropagation();
            filterMenu.classList.toggle('show');
            // Fecha outros dropdowns de status se estiverem abertos
            document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
            document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
        }

        function toggleFilter(status, elemento) {
            // Evita fechar o menu ao clicar
            // Lógica de toggle
            if (filtrosAtivos.includes(status)) {
                filtrosAtivos = filtrosAtivos.filter(s => s !== status);
                elemento.classList.remove('active');
            } else {
                filtrosAtivos.push(status);
                elemento.classList.add('active');
            }
            renderizarLista();
        }

        // --- RENDERIZAÇÃO ---
        function renderizarLista() {
            listaEl.innerHTML = '';
            
            let ativas = todasTarefas.filter(t => !filaDeletadas.includes(t.id) && !filaDeletadas.includes(t.idTemp));
            ativas = ativas.filter(t => filtrosAtivos.includes(t.status));

            if (ativas.length === 0) {
                listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#cbd5e1; font-weight:500;">Nenhuma tarefa encontrada.</li>';
                return;
            }

            ativas.forEach(t => {
                const li = document.createElement('li');
                li.className = 'grid-row tarefa-row';
                // Adiciona ID único para referência de Z-Index
                const domId = `row-${t.id || t.idTemp}`;
                li.id = domId;
                
                const idRef = t.id || t.idTemp;
                const isTemp = !!t.idTemp;
                const classeCor = `bg-${t.status.toLowerCase().replace(/ /g, '-').replace('ç', 'c').replace('í', 'i').replace('ã', 'a')}`;

                li.innerHTML = `
                    <div class="col-nome tarefa-titulo" onclick="abrirModalVisualizacao('${idRef}', ${isTemp})">${t.titulo}</div>
                    <div class="col-link">
                        ${t.link ? `<a href="${t.link}" class="tarefa-link" target="_blank">Link ↗</a>` : '<span class="link-placeholder">-</span>'}
                    </div>
                    <div class="col-status">
                        <div class="custom-select-wrapper">
                            <div class="status-badge ${classeCor}" onclick="toggleDropdown(event, 'dd-${idRef}', '${domId}')">
                                ${t.status}
                            </div>
                            <div id="dd-${idRef}" class="dropdown-options">
                                <div class="dropdown-item" onclick="selecionarStatus('${idRef}', ${isTemp}, 'Pendente')">Pendente</div>
                                <div class="dropdown-item" onclick="selecionarStatus('${idRef}', ${isTemp}, 'Em andamento')">Em andamento</div>
                                <div class="dropdown-item" onclick="selecionarStatus('${idRef}', ${isTemp}, 'Aguardando terceiro')">Aguardando</div>
                                <div class="dropdown-item" onclick="selecionarStatus('${idRef}', ${isTemp}, 'Concluída')">Concluída</div>
                            </div>
                        </div>
                    </div>
                    <div class="col-edit">
                        <button class="btn-icon-edit" title="Ver Detalhes" onclick="abrirModalVisualizacao('${idRef}', ${isTemp})">
                            <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                        </button>
                    </div>
                `;
                listaEl.appendChild(li);
            });
        }

        // --- CORREÇÃO DO BUG DE DROPDOWN ---
        function toggleDropdown(event, dropdownId, rowId) {
            event.stopPropagation();
            
            const dropdown = document.getElementById(dropdownId);
            const row = document.getElementById(rowId);
            const estaAberto = dropdown.classList.contains('show');

            // 1. Fecha TUDO primeiro (reseta estados)
            document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
            document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
            filterMenu.classList.remove('show');

            // 2. Se não estava aberto, abre o atual e aplica Z-Index na linha
            if (!estaAberto) {
                dropdown.classList.add('show');
                if(row) row.classList.add('z-active'); // TRUQUE DO Z-INDEX AQUI
            }
        }

        function selecionarStatus(id, isTemp, novoStatus) {
            const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
            if(t) {
                t.status = novoStatus;
                if (isTemp) {
                    const idx = filaNovas.findIndex(item => item.idTemp == id);
                    if(idx !== -1) filaNovas[idx].status = novoStatus;
                } else {
                    const idxEdit = filaEditadas.findIndex(item => item.id == id);
                    if (idxEdit !== -1) filaEditadas[idxEdit].status = novoStatus;
                    else filaEditadas.push({ id: t.id, status: novoStatus, titulo: t.titulo });
                }
                salvarStorage();
                agendarSync();
                renderizarLista();
            }
        }

        // Fecha menus ao clicar fora
        window.addEventListener('click', () => {
            document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
            document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
            filterMenu.classList.remove('show');
        });

        // --- RESTANTE DAS FUNÇÕES (Modais, Sync) ---
        // (Mantidas idênticas às anteriores, apenas replicadas para funcionar)
        function abrirModalCriacao() {
            document.getElementById('modal-title').textContent = 'Nova Tarefa';
            document.getElementById('modal-form').reset();
            document.getElementById('task-id').value = '';
            alternarCamposBloqueados(false);
            document.getElementById('btn-delete').style.display = 'none';
            document.getElementById('btn-save').style.display = 'block';
            document.getElementById('btn-enable-edit').style.display = 'none';
            modalOverlay.style.display = 'flex';
        }
        function abrirModalVisualizacao(id, isTemp) {
            preencherModal(id, isTemp);
            document.getElementById('modal-title').textContent = 'Detalhes';
            alternarCamposBloqueados(true);
            document.getElementById('btn-delete').style.display = 'none';
            document.getElementById('btn-save').style.display = 'none';
            document.getElementById('btn-enable-edit').style.display = 'block';
            modalOverlay.style.display = 'flex';
        }
        function ativarModoEdicao() {
            document.getElementById('modal-title').textContent = 'Editar Tarefa';
            alternarCamposBloqueados(false);
            document.getElementById('btn-delete').style.display = 'block';
            document.getElementById('btn-save').style.display = 'block';
            document.getElementById('btn-enable-edit').style.display = 'none';
        }
        function preencherModal(id, isTemp) {
            const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
            if (!t) return;
            document.getElementById('task-id').value = isTemp ? 'TEMP_' + id : id;
            document.getElementById('task-titulo').value = t.titulo;
            document.getElementById('task-status').value = t.status;
            document.getElementById('task-descricao').value = t.descricao;
            document.getElementById('task-link').value = t.link;
        }
        function alternarCamposBloqueados(bloquear) {
            const campos = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');
            campos.forEach(c => { if(c.id !== 'task-id') c.disabled = bloquear; });
        }
        function fecharModal() { modalOverlay.style.display = 'none'; }
        document.getElementById('modal-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const idValue = document.getElementById('task-id').value;
            const dados = {
                titulo: document.getElementById('task-titulo').value,
                status: document.getElementById('task-status').value,
                descricao: document.getElementById('task-descricao').value,
                link: document.getElementById('task-link').value
            };
            if (!idValue) {
                const nova = { ...dados, idTemp: Date.now() };
                todasTarefas.push(nova); filaNovas.push(nova);
            } else {
                let isTemp = idValue.startsWith('TEMP_');
                let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);
                const index = todasTarefas.findIndex(t => (isTemp ? t.idTemp == realId : t.id == realId));
                if (index !== -1) todasTarefas[index] = { ...todasTarefas[index], ...dados };
                if (isTemp) {
                    const idxFila = filaNovas.findIndex(t => t.idTemp == realId);
                    if (idxFila !== -1) filaNovas[idxFila] = { ...filaNovas[idxFila], ...dados };
                } else {
                    const idxEdit = filaEditadas.findIndex(t => t.id == realId);
                    if (idxEdit !== -1) filaEditadas[idxEdit] = { ...filaEditadas[idxEdit], ...dados, id: realId };
                    else filaEditadas.push({ ...dados, id: realId });
                }
            }
            salvarStorage(); renderizarLista(); agendarSync(); fecharModal();
        });
        window.deletarTarefaAtual = function() {
            if (!confirm("Excluir tarefa?")) return;
            const idValue = document.getElementById('task-id').value;
            let isTemp = idValue.startsWith('TEMP_');
            let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);
            todasTarefas = todasTarefas.filter(t => (isTemp ? t.idTemp != realId : t.id != realId));
            if (isTemp) filaNovas = filaNovas.filter(t => t.idTemp != realId);
            else if (!filaDeletadas.includes(realId)) filaDeletadas.push(realId);
            salvarStorage(); renderizarLista(); agendarSync(); fecharModal();
        };
        function salvarStorage() {
            localStorage.setItem('filaNovas', JSON.stringify(filaNovas));
            localStorage.setItem('filaEditadas', JSON.stringify(filaEditadas));
            localStorage.setItem('filaDeletadas', JSON.stringify(filaDeletadas));
        }
        function agendarSync() {
            statusFooter.textContent = "Sincronizando...";
            if (timerSync) clearTimeout(timerSync);
            timerSync = setTimeout(sincronizar, 2000);
        }
        function verificarSync() {
            if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) agendarSync();
        }
        async function sincronizar() {
            if (filaNovas.length === 0 && filaEditadas.length === 0 && filaDeletadas.length === 0) {
                statusFooter.textContent = "Sincronizado"; return;
            }
            try {
                const res = await fetch('sync.php', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ novas: filaNovas, editadas: filaEditadas, deletadas: filaDeletadas }) });
                const result = await res.json();
                if (result.status === 'success') {
                    filaNovas = []; filaEditadas = []; filaDeletadas = [];
                    salvarStorage(); statusFooter.textContent = "Sincronizado";
                }
            } catch (e) { console.error(e); statusFooter.textContent = "Offline"; }
        }
    </script>
</body>
</html>