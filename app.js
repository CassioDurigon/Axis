// --- INICIALIZAÇÃO ---
if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
}

// Carrega tarefas iniciais e garante tipos corretos
let tarefas = (window.tarefasIniciais || []).map(t => ({
    ...t,
    id: parseInt(t.id),
    prioridade: parseInt(t.prioridade || 99),
    descricao: t.descricao || '',
    link: t.link || '',
    data_prazo: t.data_prazo || ''
}));

let filaNovas = JSON.parse(localStorage.getItem('filaNovas')) || [];
let filaEditadas = JSON.parse(localStorage.getItem('filaEditadas')) || [];
let filaDeletadas = JSON.parse(localStorage.getItem('filaDeletadas')) || [];

let todasTarefas = [...tarefas, ...filaNovas];
let timerSync = null;

let notificacoesEnviadas = [];
let filtrosAtivos = ['Pendente', 'Em andamento', 'Aguardando terceiro'];
let colOrdenacao = 'prioridade';
let ordemAsc = true;

const listaEl = document.getElementById('lista-tarefas');
const modalOverlay = document.getElementById('modal-overlay');
const statusFooter = document.getElementById('status-footer');
const filterMenu = document.getElementById('filter-menu');

renderizarLista();
verificarSync();
atualizarIconesOrdenacao();
iniciarVerificacaoDePrazos();

// --- SISTEMA DE NOTIFICAÇÃO ---
function iniciarVerificacaoDePrazos() {
    setInterval(() => {
        const agora = new Date();
        todasTarefas.forEach(t => {
            if (t.data_prazo && t.status !== 'Concluída' && !notificacoesEnviadas.includes(t.id || t.idTemp)) {
                const dataPrazo = new Date(t.data_prazo.replace(' ', 'T'));
                const diff = dataPrazo - agora;
                if (diff <= 0 && diff > -60000) {
                    enviarNotificacaoWindows(t);
                    notificacoesEnviadas.push(t.id || t.idTemp);
                }
            }
        });
    }, 30000);
}

function enviarNotificacaoWindows(tarefa) {
    if (Notification.permission === "granted") {
        new Notification("Axis - Lembrete de Tarefa", {
            body: `A tarefa "${tarefa.titulo}" venceu agora!`,
            icon: '/assets/img/logo.png',
            requireInteraction: true
        });
    }
}

// --- FILTROS & ORDENAÇÃO ---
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

window.alterarOrdenacao = function (coluna) {
    if (colOrdenacao === coluna) {
        ordemAsc = !ordemAsc;
    } else {
        colOrdenacao = coluna;
        ordemAsc = true;
    }
    atualizarIconesOrdenacao();
    renderizarLista();
}

function atualizarIconesOrdenacao() {
    const elPrio = document.getElementById('header-prioridade');
    const elTitulo = document.getElementById('header-titulo');
    if (elPrio) {
        elPrio.classList.remove('active');
        elPrio.querySelector('.sort-icon').textContent = '⇅';
    }
    if (elTitulo) {
        elTitulo.classList.remove('active');
        elTitulo.querySelector('.sort-icon').textContent = '⇅';
    }
    const activeHeader = document.getElementById(`header-${colOrdenacao}`);
    if (activeHeader) {
        activeHeader.classList.add('active');
        activeHeader.querySelector('.sort-icon').textContent = ordemAsc ? '▲' : '▼';
    }
}

function ordenarTarefas(lista) {
    return lista.sort((a, b) => {
        let valA = a[colOrdenacao];
        let valB = b[colOrdenacao];
        if (typeof valA === 'string') {
            return ordemAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return ordemAsc ? valA - valB : valB - valA;
    });
}

// --- RENDERIZAÇÃO ---
function renderizarLista() {
    listaEl.innerHTML = '';

    let ativas = todasTarefas.filter(t => !filaDeletadas.includes(t.id) && !filaDeletadas.includes(t.idTemp));
    ativas = ativas.filter(t => filtrosAtivos.includes(t.status));
    ativas = ordenarTarefas(ativas);

    if (ativas.length === 0) {
        listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#64748b; font-weight:500;">Nenhuma tarefa encontrada.</li>';
        return;
    }

    const agora = new Date();

    ativas.forEach(t => {
        const li = document.createElement('li');
        li.className = 'grid-row tarefa-row';
        const domId = `row-${t.id || t.idTemp}`;
        li.id = domId;

        const idRef = t.id || t.idTemp;
        const isTemp = !!t.idTemp;
        const classeCor = `bg-${t.status.toLowerCase().replace(/ /g, '-').replace('ç', 'c').replace('í', 'i').replace('ã', 'a')}`;

        let htmlPrazo = '<span class="link-placeholder">-</span>';
        let classeVencido = '';

        if (t.data_prazo) {
            const dataPrazo = new Date(t.data_prazo.replace(' ', 'T'));
            const dia = String(dataPrazo.getDate()).padStart(2, '0');
            const mes = String(dataPrazo.getMonth() + 1).padStart(2, '0');
            const hora = String(dataPrazo.getHours()).padStart(2, '0');
            const min = String(dataPrazo.getMinutes()).padStart(2, '0');
            htmlPrazo = `${dia}/${mes} ${hora}:${min}`;

            if (dataPrazo < agora && t.status !== 'Concluída') {
                classeVencido = 'prazo-vencido';
                htmlPrazo += ' ⚠️';
            }
        }

        li.setAttribute('onclick', `abrirModalVisualizacao('${idRef}', ${isTemp})`);

        li.innerHTML = `
            <div class="col-prioridade">
                <input type="number" class="input-prioridade" value="${t.prioridade}" 
                       onclick="event.stopPropagation()" 
                       onchange="atualizarPrioridade('${idRef}', ${isTemp}, this.value)">
            </div>
            <div class="col-nome tarefa-titulo">${t.titulo}</div>
            <div class="col-prazo ${classeVencido}">${htmlPrazo}</div>
            <div class="col-link">
                ${t.link ? `<a href="${t.link}" class="tarefa-link" target="_blank" onclick="event.stopPropagation()">Link ↗</a>` : '<span class="link-placeholder">-</span>'}
            </div>
            <div class="col-status">
                <div class="custom-select-wrapper">
                    <div class="status-badge ${classeCor}" onclick="toggleDropdown(event, 'dd-${idRef}', '${domId}')">
                        ${t.status}
                    </div>
                    <div id="dd-${idRef}" class="dropdown-options">
                        <div class="dropdown-item" onclick="event.stopPropagation(); selecionarStatus('${idRef}', ${isTemp}, 'Pendente')">Pendente</div>
                        <div class="dropdown-item" onclick="event.stopPropagation(); selecionarStatus('${idRef}', ${isTemp}, 'Em andamento')">Em andamento</div>
                        <div class="dropdown-item" onclick="event.stopPropagation(); selecionarStatus('${idRef}', ${isTemp}, 'Aguardando terceiro')">Aguardando</div>
                        <div class="dropdown-item" onclick="event.stopPropagation(); selecionarStatus('${idRef}', ${isTemp}, 'Concluída')">Concluída</div>
                    </div>
                </div>
            </div>
        `;
        listaEl.appendChild(li);
    });
}

// --- LÓGICA DE DADOS ---
window.atualizarPrioridade = function (id, isTemp, novaPrioridade) {
    novaPrioridade = parseInt(novaPrioridade);
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if (t && t.prioridade !== novaPrioridade) {
        t.prioridade = novaPrioridade;
        salvarAlteracao(t, isTemp);
        if (colOrdenacao === 'prioridade') renderizarLista();
    }
}

function selecionarStatus(id, isTemp, novoStatus) {
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if (t) {
        t.status = novoStatus;
        salvarAlteracao(t, isTemp);
        renderizarLista();
    }
}

function salvarAlteracao(tarefa, isTemp) {
    if (isTemp) {
        const idx = filaNovas.findIndex(item => item.idTemp == tarefa.idTemp);
        if (idx !== -1) filaNovas[idx] = tarefa;
        else filaNovas.push(tarefa);
    } else {
        const idxEdit = filaEditadas.findIndex(item => item.id == tarefa.id);
        if (idxEdit !== -1) filaEditadas[idxEdit] = tarefa;
        else filaEditadas.push(tarefa);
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
        if (row) row.classList.add('z-active');
    }
}

window.addEventListener('click', () => {
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu.classList.remove('show');
});

// --- MODAIS ---
window.abrirModalCriacao = function () {
    document.getElementById('modal-title').textContent = 'Nova Tarefa';
    document.getElementById('modal-form').reset();
    document.getElementById('task-id').value = '';
    document.getElementById('task-prioridade').value = '1';
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    document.getElementById('task-data').value = '';
    alternarCamposBloqueados(false);
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'block';
    document.getElementById('btn-enable-edit').style.display = 'none';
    modalOverlay.style.display = 'flex';
}

window.abrirModalVisualizacao = function (id, isTemp) {
    preencherModal(id, isTemp);
    document.getElementById('modal-title').textContent = 'Detalhes';
    alternarCamposBloqueados(true);
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'none';
    document.getElementById('btn-enable-edit').style.display = 'block';
    modalOverlay.style.display = 'flex';
}

window.ativarModoEdicao = function () {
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
    document.getElementById('task-prioridade').value = t.prioridade;
    document.getElementById('task-descricao').value = t.descricao;
    document.getElementById('task-link').value = t.link;
    if (t.data_prazo) document.getElementById('task-data').value = t.data_prazo.replace(' ', 'T');
    else document.getElementById('task-data').value = '';
}

function alternarCamposBloqueados(bloquear) {
    const campos = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');
    campos.forEach(c => { if (c.id !== 'task-id') c.disabled = bloquear; });
}

window.fecharModal = function () { modalOverlay.style.display = 'none'; }

document.getElementById('modal-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const idValue = document.getElementById('task-id').value;
    const dados = {
        titulo: document.getElementById('task-titulo').value,
        status: document.getElementById('task-status').value,
        prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
        descricao: document.getElementById('task-descricao').value,
        link: document.getElementById('task-link').value,
        data_prazo: document.getElementById('task-data').value
    };
    if (!idValue) {
        const nova = { ...dados, idTemp: Date.now() };
        todasTarefas.push(nova); filaNovas.push(nova);
        salvarStorage(); agendarSync();
    } else {
        let isTemp = idValue.startsWith('TEMP_');
        let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);
        const index = todasTarefas.findIndex(t => (isTemp ? t.idTemp == realId : t.id == realId));
        if (index !== -1) {
            todasTarefas[index] = { ...todasTarefas[index], ...dados };
            salvarAlteracao(todasTarefas[index], isTemp);
        }
    }
    renderizarLista(); fecharModal();
});

window.deletarTarefaAtual = function () {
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
        statusFooter.textContent = "Sincronizado";
        return;
    }

    const snapshotNovas = [...filaNovas];
    const snapshotEditadas = [...filaEditadas];
    const snapshotDeletadas = [...filaDeletadas];

    try {
        const res = await fetch('sync.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                novas: snapshotNovas,
                editadas: snapshotEditadas,
                deletadas: snapshotDeletadas
            })
        });

        const textoResposta = await res.text();
        let result;
        try {
            result = JSON.parse(textoResposta);
        } catch (err) {
            console.error("Erro JSON:", textoResposta);
            statusFooter.textContent = "Erro Servidor";
            return;
        }

        if (result.status === 'success') {
            // Limpa as filas de pendências
            const idsNovasEnviadas = snapshotNovas.map(t => t.idTemp);
            filaNovas = filaNovas.filter(t => !idsNovasEnviadas.includes(t.idTemp));

            filaDeletadas = filaDeletadas.filter(id => !snapshotDeletadas.includes(id));

            const idsEditadasEnviadas = snapshotEditadas.map(t => t.id);
            filaEditadas = filaEditadas.filter(t => !idsEditadasEnviadas.includes(t.id));

            // --- A MÁGICA SEM RELOAD ---
            // Atualiza os IDs temporários para reais na memória do usuário
            if (result.novos_ids && result.novos_ids.length > 0) {
                result.novos_ids.forEach(map => {
                    const task = todasTarefas.find(t => t.idTemp == map.temp);
                    if (task) {
                        task.id = parseInt(map.real);
                        delete task.idTemp; // Remove o flag de temporário
                    }
                });
                renderizarLista(); // Atualiza o HTML para usar os novos IDs
            }
            // ---------------------------

            salvarStorage();
            statusFooter.textContent = "Sincronizado";

            // Se ainda tiver coisa na fila, sincroniza de novo
            if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) {
                agendarSync();
            }
            // FIM: removemos o window.location.reload()
        } else {
            console.error("Erro do servidor:", result);
            statusFooter.textContent = "Erro ao salvar";
        }
    } catch (e) {
        console.error("Erro de conexão:", e);
        statusFooter.textContent = "Offline";
    }
}

// ==========================================
// MÓDULO DE NAVEGAÇÃO E LEMBRETES (NOVO)
// ==========================================

// 1. Navegação Lateral
function trocarAba(aba) {
    // Atualiza Menu
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    // Encontra o item clicado baseando-se no texto ou índice (simplificado aqui para pegar pelo onclick)
    const itens = document.querySelectorAll('.nav-item');
    if (aba === 'tarefas') itens[0].classList.add('active');
    else itens[1].classList.add('active');

    // Atualiza Views
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    document.getElementById(`view-${aba}`).classList.add('active');
}

// 2. Gerenciamento de Lembretes
let lembretes = [];

function carregarLembretes() {
    fetch('api_lembretes.php')
        .then(r => r.json())
        .then(data => {
            lembretes = data;
            renderizarLembretes();
        });
}

function renderizarLembretes() {
    const container = document.getElementById('lista-lembretes');
    container.innerHTML = '';

    lembretes.forEach(l => {
        const div = document.createElement('div');
        div.className = 'lembrete-card';
        div.innerHTML = `
            <div class="lembrete-info">
                <h4>${l.titulo}</h4>
                <p>Repete a cada <strong>${l.frequencia_valor} ${l.frequencia_tipo}</strong></p>
            </div>
            <button class="btn-icon-danger" onclick="deletarLembrete(${l.id})">🗑️</button>
        `;
        container.appendChild(div);
    });
}

document.getElementById('form-lembrete')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const dados = {
        action: 'create',
        titulo: document.getElementById('l-titulo').value,
        valor: document.getElementById('l-valor').value,
        tipo: document.getElementById('l-tipo').value
    };

    fetch('api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify(dados)
    })
        .then(r => r.json())
        .then(res => {
            if (res.status === 'success') {
                document.getElementById('form-lembrete').reset();
                carregarLembretes(); // Recarrega lista
            }
        });
});

window.deletarLembrete = function (id) {
    if (!confirm('Parar este lembrete?')) return;
    fetch('api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', id: id })
    }).then(() => carregarLembretes());
}

// 3. Motor de Verificação de Tempo (Roda a cada 30s)
setInterval(() => {
    const agora = new Date();

    lembretes.forEach(l => {
        if (!l.ultimo_disparo) return;

        // Converter string SQL para Objeto Date
        // Formato SQL esperado: YYYY-MM-DD HH:MM:SS
        const ultimo = new Date(l.ultimo_disparo.replace(' ', 'T'));

        let proximo = new Date(ultimo);

        // Adiciona o tempo
        if (l.frequencia_tipo === 'minutos') proximo.setMinutes(proximo.getMinutes() + parseInt(l.frequencia_valor));
        if (l.frequencia_tipo === 'horas') proximo.setHours(proximo.getHours() + parseInt(l.frequencia_valor));
        if (l.frequencia_tipo === 'dias') proximo.setDate(proximo.getDate() + parseInt(l.frequencia_valor));

        if (agora >= proximo) {
            dispararNotificacaoLembrete(l);
        }
    });
}, 30000); // Checa a cada 30 segundos

function dispararNotificacaoLembrete(lembrete) {
    // 1. Envia notificação visual do Windows/Browser
    if (Notification.permission === "granted") {
        new Notification("Lembrete Axis", {
            body: lembrete.titulo,
            icon: '/assets/img/logo.png',
            requireInteraction: true
        });
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission();
    }

    // 2. Atualiza no banco que já foi disparado (para resetar o contador)
    fetch('api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'update_time', id: lembrete.id })
    }).then(() => {
        // Atualiza localmente para não disparar de novo imediatamente
        const idx = lembretes.findIndex(x => x.id == lembrete.id);
        if (idx !== -1) {
            lembretes[idx].ultimo_disparo = new Date().toISOString().slice(0, 19).replace('T', ' ');
        }
    });
}

// Inicializa
carregarLembretes();