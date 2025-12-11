// --- INICIALIZAÇÃO ---
let tarefas = (window.tarefasIniciais || []).map(t => ({
    ...t, 
    id: parseInt(t.id), 
    prioridade: parseInt(t.prioridade || 99), // Garante que é número
    descricao: t.descricao || '', 
    link: t.link || ''
}));

let filaNovas = JSON.parse(localStorage.getItem('filaNovas')) || [];
let filaEditadas = JSON.parse(localStorage.getItem('filaEditadas')) || [];
let filaDeletadas = JSON.parse(localStorage.getItem('filaDeletadas')) || [];

let todasTarefas = [...tarefas, ...filaNovas];
let timerSync = null;

let filtrosAtivos = ['Pendente', 'Em andamento', 'Aguardando terceiro'];

// Estado da Ordenação
let colOrdenacao = 'prioridade'; // Padrão
let ordemAsc = true;             // true = Crescente (1, 2, 3...)

const listaEl = document.getElementById('lista-tarefas');
const modalOverlay = document.getElementById('modal-overlay');
const statusFooter = document.getElementById('status-footer');
const filterMenu = document.getElementById('filter-menu');

renderizarLista();
verificarSync();
atualizarIconesOrdenacao();

// --- FILTROS ---
function toggleFilterMenu(e) {
    e.stopPropagation();
    filterMenu.classList.toggle('show');
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
}

function toggleFilter(status, elemento) {
    if (filtrosAtivos.includes(status)) {
        filtrosAtivos = filtrosAtivos.filter(s => s !== status);
        elemento.classList.remove('active');
    } else {
        filtrosAtivos.push(status);
        elemento.classList.add('active');
    }
    renderizarLista();
}

// --- ORDENAÇÃO ---
window.alterarOrdenacao = function(coluna) {
    if (colOrdenacao === coluna) {
        ordemAsc = !ordemAsc; // Inverte se clicou na mesma
    } else {
        colOrdenacao = coluna;
        ordemAsc = true;      // Reseta para crescente se mudou coluna
    }
    atualizarIconesOrdenacao();
    renderizarLista();
}

function atualizarIconesOrdenacao() {
    // Reseta icones visualmente
    document.getElementById('header-prioridade').classList.remove('active');
    document.getElementById('header-titulo').classList.remove('active');
    document.getElementById('header-prioridade').querySelector('.sort-icon').textContent = '⇅';
    document.getElementById('header-titulo').querySelector('.sort-icon').textContent = '⇅';

    // Ativa o atual
    const activeHeader = document.getElementById(`header-${colOrdenacao}`);
    if(activeHeader) {
        activeHeader.classList.add('active');
        activeHeader.querySelector('.sort-icon').textContent = ordemAsc ? '▲' : '▼';
    }
}

function ordenarTarefas(lista) {
    return lista.sort((a, b) => {
        let valA = a[colOrdenacao];
        let valB = b[colOrdenacao];

        // Se for string, usa localeCompare
        if (typeof valA === 'string') {
            return ordemAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        // Se for número (prioridade)
        return ordemAsc ? valA - valB : valB - valA;
    });
}


// --- RENDERIZAÇÃO ---
function renderizarLista() {
    listaEl.innerHTML = '';
    
    let ativas = todasTarefas.filter(t => !filaDeletadas.includes(t.id) && !filaDeletadas.includes(t.idTemp));
    ativas = ativas.filter(t => filtrosAtivos.includes(t.status));

    // Aplica a ordenação
    ativas = ordenarTarefas(ativas);

    if (ativas.length === 0) {
        listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#64748b; font-weight:500;">Nenhuma tarefa encontrada.</li>';
        return;
    }

    ativas.forEach(t => {
        const li = document.createElement('li');
        li.className = 'grid-row tarefa-row';
        const domId = `row-${t.id || t.idTemp}`;
        li.id = domId;
        
        const idRef = t.id || t.idTemp;
        const isTemp = !!t.idTemp;
        const classeCor = `bg-${t.status.toLowerCase().replace(/ /g, '-').replace('ç', 'c').replace('í', 'i').replace('ã', 'a')}`;

        li.innerHTML = `
            <div class="col-prioridade">
                <input type="number" class="input-prioridade" value="${t.prioridade}" 
                       onclick="event.stopPropagation()" 
                       onchange="atualizarPrioridade('${idRef}', ${isTemp}, this.value)">
            </div>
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
        `;
        listaEl.appendChild(li);
    });
}

// --- LÓGICA DE DADOS ---
window.atualizarPrioridade = function(id, isTemp, novaPrioridade) {
    novaPrioridade = parseInt(novaPrioridade);
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    
    if(t && t.prioridade !== novaPrioridade) {
        t.prioridade = novaPrioridade;
        
        salvarAlteracao(t, isTemp);
        
        // Se a ordenação for por prioridade, re-renderiza para mudar a posição
        if(colOrdenacao === 'prioridade') {
            renderizarLista();
        }
    }
}

function selecionarStatus(id, isTemp, novoStatus) {
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if(t) {
        t.status = novoStatus;
        salvarAlteracao(t, isTemp);
        renderizarLista();
    }
}

function salvarAlteracao(tarefa, isTemp) {
    if (isTemp) {
        // Se é temporária (ainda não salva no banco), atualiza na filaNovas
        const idx = filaNovas.findIndex(item => item.idTemp == tarefa.idTemp);
        if(idx !== -1) filaNovas[idx] = tarefa;
    } else {
        // Se já existe no banco, adiciona/atualiza na filaEditadas
        const idxEdit = filaEditadas.findIndex(item => item.id == tarefa.id);
        if (idxEdit !== -1) {
            filaEditadas[idxEdit] = tarefa; // Atualiza tudo (status, prioridade, titulo...)
        } else {
            filaEditadas.push(tarefa);
        }
    }
    salvarStorage();
    agendarSync();
}

// --- UI HELPERS ---
function toggleDropdown(event, dropdownId, rowId) {
    event.stopPropagation();
    const dropdown = document.getElementById(dropdownId);
    const row = document.getElementById(rowId);
    const estaAberto = dropdown.classList.contains('show');

    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu.classList.remove('show');

    if (!estaAberto) {
        dropdown.classList.add('show');
        if(row) row.classList.add('z-active');
    }
}

window.addEventListener('click', () => {
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu.classList.remove('show');
});

// --- MODAIS ---
window.abrirModalCriacao = function() {
    document.getElementById('modal-title').textContent = 'Nova Tarefa';
    document.getElementById('modal-form').reset();
    document.getElementById('task-id').value = '';
    document.getElementById('task-prioridade').value = '1'; // Default
    alternarCamposBloqueados(false);
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'block';
    document.getElementById('btn-enable-edit').style.display = 'none';
    modalOverlay.style.display = 'flex';
}

window.abrirModalVisualizacao = function(id, isTemp) {
    preencherModal(id, isTemp);
    document.getElementById('modal-title').textContent = 'Detalhes';
    alternarCamposBloqueados(true);
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'none';
    document.getElementById('btn-enable-edit').style.display = 'block';
    modalOverlay.style.display = 'flex';
}

window.ativarModoEdicao = function() {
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
    document.getElementById('task-prioridade').value = t.prioridade; // Preenche prioridade
    document.getElementById('task-descricao').value = t.descricao;
    document.getElementById('task-link').value = t.link;
}

function alternarCamposBloqueados(bloquear) {
    const campos = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');
    campos.forEach(c => { if(c.id !== 'task-id') c.disabled = bloquear; });
}

window.fecharModal = function() { modalOverlay.style.display = 'none'; }

document.getElementById('modal-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const idValue = document.getElementById('task-id').value;
    const dados = {
        titulo: document.getElementById('task-titulo').value,
        status: document.getElementById('task-status').value,
        prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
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
        salvarAlteracao(todasTarefas[index], isTemp);
    }
    // Não precisa chamar salvarStorage/agendarSync aqui pois salvarAlteracao já faz
    renderizarLista(); 
    fecharModal();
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