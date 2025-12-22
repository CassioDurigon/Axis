// ==========================================
// 1. INICIALIZAÇÃO E PERMISSÕES
// ==========================================
if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
}

// Carrega tarefas iniciais (vindas do PHP) e garante tipos corretos
let tarefas = (window.tarefasIniciais || []).map(t => ({
    ...t,
    id: parseInt(t.id),
    prioridade: parseInt(t.prioridade || 99),
    descricao: t.descricao || '',
    link: t.link || '',
    data_prazo: t.data_prazo || ''
}));

// Filas de Sincronização (Local Storage)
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

// Inicializa a interface principal
renderizarLista();
verificarSync();
atualizarIconesOrdenacao();
iniciarVerificacaoDePrazos();

// ==========================================
// 2. LAYOUT E NAVEGAÇÃO
// ==========================================

// Configuração global do usuário (Agora suporta múltiplos horários)
let configUsuario = {
    nome: 'Usuário',
    horarios: [] // Array de objetos { dia_semana, horario_inicio, horario_fim }
};

// A. Alternar Sidebar (Recolher/Expandir)
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const body = document.body;
    const icon = document.getElementById('toggle-icon');

    if (!sidebar) return;

    sidebar.classList.toggle('closed');
    body.classList.toggle('sidebar-closed');

    if (sidebar.classList.contains('closed')) {
        icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path>';
    } else {
        icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7"></path>';
    }
}

// B. Menu Dropdown do Perfil
function toggleProfileMenu(e) {
    e.stopPropagation();
    const dropdown = document.getElementById('profile-dropdown');
    if (dropdown) dropdown.classList.toggle('show');
}

// C. Navegação entre Abas (Tarefas / Lembretes)
function trocarAba(aba) {
    const itens = document.querySelectorAll('.nav-item');
    itens.forEach(el => el.classList.remove('active'));

    if (aba === 'tarefas' && itens[0]) itens[0].classList.add('active');
    else if (aba === 'lembretes' && itens[1]) itens[1].classList.add('active');

    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    const viewAlvo = document.getElementById(`view-${aba}`);
    if (viewAlvo) viewAlvo.classList.add('active');
}

// D. Carregar Dados do Perfil (Nome e Horários Complexos)
function carregarPerfil() {
    fetch('api_perfil.php')
        .then(r => r.json())
        .then(data => {
            if (data) {
                configUsuario.nome = data.nome || 'Usuário';
                configUsuario.horarios = data.horarios || [];

                // Atualiza Header
                const headerNome = document.getElementById('header-nome');
                const headerAvatar = document.getElementById('header-avatar');

                if (headerNome) headerNome.textContent = configUsuario.nome;

                if (headerAvatar) {
                    // Se a API retornar uma foto, usa ela
                    if (data.foto) {
                        headerAvatar.innerHTML = `<img src="${data.foto}" alt="Avatar" class="avatar-img">`;
                        headerAvatar.style.background = 'transparent';
                    } else {
                        // Se não, usa a inicial (apenas se já não tiver imagem carregada via PHP)
                        // Verificamos se tem img dentro para não sobrescrever
                        if (!headerAvatar.querySelector('img')) {
                            headerAvatar.textContent = configUsuario.nome.charAt(0).toUpperCase();
                            headerAvatar.style.background = 'white';
                        }
                    }
                }
                atualizarStatusUI();
            }
        });
}

// Fecha menus ao clicar fora
window.addEventListener('click', () => {
    document.getElementById('profile-dropdown')?.classList.remove('show');
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu?.classList.remove('show');
});


// ==========================================
// 3. SISTEMA DE LEMBRETES (OTIMIZADO)
// ==========================================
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
    if (!container) return;

    container.innerHTML = '';
    const listaOrdenada = [...lembretes].sort((a, b) => b.id - a.id);

    if (listaOrdenada.length === 0) {
        container.style.display = 'block';
        container.innerHTML = '<div style="text-align:center; color:#94a3b8; padding: 40px; background: #fff; border-radius: 16px; border: 1px dashed #e2e8f0;">Você ainda não tem lembretes ativos.</div>';
        return;
    }

    container.style.display = 'grid';

    listaOrdenada.forEach(l => {
        const div = document.createElement('div');
        div.className = 'lembrete-item';
        const idRef = l.idTemp ? l.idTemp : l.id;
        const style = l.idTemp ? 'opacity: 0.7;' : '';

        div.style.cssText = style;
        div.innerHTML = `
            <div class="lembrete-content">
                <div class="lembrete-icon-wrapper">
                    <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                </div>
                <div class="lembrete-details">
                    <h4>${l.titulo}</h4>
                    <p>Repete a cada <strong>${l.frequencia_valor} ${l.frequencia_tipo}</strong></p>
                </div>
            </div>
            <button class="btn-icon-danger" title="Excluir" onclick="deletarLembrete(${idRef}, ${!!l.idTemp})">
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
        `;
        container.appendChild(div);
    });
}

document.getElementById('form-lembrete')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const titulo = document.getElementById('l-titulo').value;
    const valor = document.getElementById('l-valor').value;
    const tipo = document.getElementById('l-tipo').value;

    const tempId = Date.now();

    // Gera ISO local para exibição imediata
    const nowLocal = new Date();
    const localISO = new Date(nowLocal.getTime() - (nowLocal.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');

    const novoLembrete = {
        id: tempId, idTemp: tempId, titulo, frequencia_valor: valor, frequencia_tipo: tipo,
        ultimo_disparo: localISO, ativo: 1
    };

    lembretes.unshift(novoLembrete);
    renderizarLembretes();
    document.getElementById('form-lembrete').reset();

    fetch('api_lembretes.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', titulo, valor, tipo })
    })
        .then(r => r.json())
        .then(res => {
            if (res.status === 'success') {
                const item = lembretes.find(l => l.idTemp === tempId);
                if (item) {
                    item.id = res.id;
                    delete item.idTemp;
                    renderizarLembretes();
                }
            } else {
                lembretes = lembretes.filter(l => l.idTemp !== tempId);
                renderizarLembretes();
                alert("Erro ao salvar.");
            }
        });
});

window.deletarLembrete = function (id, isTemp) {
    if (!confirm('Parar este lembrete?')) return;
    const snapshotBackup = [...lembretes];

    if (isTemp) {
        lembretes = lembretes.filter(l => l.idTemp != id);
    } else {
        lembretes = lembretes.filter(l => l.id != id);
    }
    renderizarLembretes();

    if (isTemp) return;

    fetch('api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', id: id })
    })
        .then(r => r.json())
        .catch(() => {
            lembretes = snapshotBackup;
            renderizarLembretes();
            alert("Erro de conexão.");
        });
}

// ==========================================
// 4. NOTIFICAÇÕES E HORÁRIO DE TRABALHO
// ==========================================

// Verifica se o usuário está em horário de trabalho com base na tabela de horários
function dentroDoHorarioDeTrabalho() {
    if (!configUsuario.horarios || configUsuario.horarios.length === 0) return false;

    const agora = new Date();
    const diaSemana = agora.getDay(); // 0 (Domingo) a 6 (Sábado)

    // Converte hora atual para minutos totais do dia (Ex: 13:30 = 810)
    const minutosAtuais = agora.getHours() * 60 + agora.getMinutes();

    // Filtra regras para o dia de hoje
    const regrasHoje = configUsuario.horarios.filter(h => parseInt(h.dia_semana) === diaSemana);

    if (regrasHoje.length === 0) return false;

    // Verifica se bate com algum dos intervalos do dia
    return regrasHoje.some(regra => {
        const [hIni, mIni] = regra.horario_inicio.split(':').map(Number);
        const [hFim, mFim] = regra.horario_fim.split(':').map(Number);

        const inicioMins = hIni * 60 + mIni;
        const fimMins = hFim * 60 + mFim;

        return minutosAtuais >= inicioMins && minutosAtuais < fimMins;
    });
}

// Loop de Lembretes (30s)
setInterval(() => {
    atualizarStatusUI();
    if (!dentroDoHorarioDeTrabalho()) return;

    const agora = new Date();

    lembretes.forEach(l => {
        if (!l.ultimo_disparo) return;

        // CORREÇÃO: replace(' ', 'T') para garantir que ISO string funcione em todos navegadores
        // e respeite a data que veio do banco (que agora está em UTC-3)
        const ultimo = new Date(l.ultimo_disparo.replace(' ', 'T'));

        let proximo = new Date(ultimo);

        if (l.frequencia_tipo === 'minutos') proximo.setMinutes(proximo.getMinutes() + parseInt(l.frequencia_valor));
        if (l.frequencia_tipo === 'horas') proximo.setHours(proximo.getHours() + parseInt(l.frequencia_valor));
        if (l.frequencia_tipo === 'dias') proximo.setDate(proximo.getDate() + parseInt(l.frequencia_valor));

        if (agora >= proximo) dispararNotificacaoLembrete(l);
    });
}, 30000);

function dispararNotificacaoLembrete(lembrete) {
    if (Notification.permission === "granted") {
        new Notification("Lembrete Axis", {
            body: lembrete.titulo,
            icon: '/assets/img/logo.svg',
            tag: 'axis-lembrete-' + lembrete.id,
            requireInteraction: true
        });
    }

    fetch('api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'update_time', id: lembrete.id })
    }).then(() => {
        const idx = lembretes.findIndex(x => x.id == lembrete.id);
        if (idx !== -1) {
            // Atualiza visualmente para evitar disparos duplos até o próximo refresh
            const nowISO = new Date();
            const localISO = new Date(nowISO.getTime() - (nowISO.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');
            lembretes[idx].ultimo_disparo = localISO;
        }
    });
}

// ==========================================
// 5. SISTEMA DE TAREFAS
// ==========================================

// Loop de Prazos de Tarefas
function iniciarVerificacaoDePrazos() {
    setInterval(() => {
        const agora = new Date();
        todasTarefas.forEach(t => {
            // Verifica se tem prazo, se não está concluída e se já não foi notificada
            if (t.data_prazo && t.status !== 'Concluída' && !notificacoesEnviadas.includes(t.id || t.idTemp)) {

                const dataPrazo = new Date(t.data_prazo.replace(' ', 'T'));

                const diff = dataPrazo - agora;

                if (diff <= 0 && diff > -120000) {
                    enviarNotificacaoWindows(t);
                    notificacoesEnviadas.push(t.id || t.idTemp);
                }
            }
        });
    }, 30000);
}

function enviarNotificacaoWindows(tarefa) {
    if (Notification.permission === "granted") {
        new Notification("Axis - Prazo de Tarefa", {
            body: `A tarefa "${tarefa.titulo}" venceu (ou vence agora)!`,
            icon: '/assets/img/logo.svg',
            requireInteraction: true
        });
    }
}

// Filtros
function toggleFilterMenu(e) {
    e.stopPropagation();
    filterMenu.classList.toggle('show');
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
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

// Ordenação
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

// Renderização de Tarefas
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

// Manipulação de Tarefas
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

function toggleDropdown(event, dropdownId, rowId) {
    event.stopPropagation();
    const dropdown = document.getElementById(dropdownId);
    const row = document.getElementById(rowId);

    document.querySelectorAll('.dropdown-options').forEach(el => {
        if (el.id !== dropdownId) el.classList.remove('show');
    });
    document.querySelectorAll('.tarefa-row').forEach(el => {
        if (el.id !== rowId) el.classList.remove('z-active');
    });

    const estaAberto = dropdown.classList.contains('show');

    if (!estaAberto) {
        dropdown.classList.add('show');
        if (row) row.classList.add('z-active');
    } else {
        dropdown.classList.remove('show');
        if (row) row.classList.remove('z-active');
    }
}

// Modais Tarefas
window.abrirModalCriacao = function () {
    document.getElementById('modal-title').textContent = 'Nova Tarefa';
    document.getElementById('modal-form').reset();
    document.getElementById('task-id').value = '';
    document.getElementById('task-prioridade').value = '1';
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

// Sincronização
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

        if (res.status === 401) {
            alert("Sua sessão expirou. Por favor, faça login novamente.");
            window.location.href = 'login.php';
            return;
        }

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
            const idsNovasEnviadas = snapshotNovas.map(t => t.idTemp);
            filaNovas = filaNovas.filter(t => !idsNovasEnviadas.includes(t.idTemp));

            filaDeletadas = filaDeletadas.filter(id => !snapshotDeletadas.includes(id));

            const idsEditadasEnviadas = snapshotEditadas.map(t => t.id);
            filaEditadas = filaEditadas.filter(t => !idsEditadasEnviadas.includes(t.id));

            if (result.novos_ids && result.novos_ids.length > 0) {
                result.novos_ids.forEach(map => {
                    const task = todasTarefas.find(t => t.idTemp == map.temp);
                    if (task) {
                        task.id = parseInt(map.real);
                        delete task.idTemp;
                    }
                });
                renderizarLista();
            }

            salvarStorage();
            statusFooter.textContent = "Sincronizado";

            if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) {
                agendarSync();
            }
        } else {
            console.error("Erro do servidor:", result);
            statusFooter.textContent = "Erro ao salvar";
        }
    } catch (e) {
        console.error("Erro de conexão:", e);
        statusFooter.textContent = "Offline";
    }
}

function atualizarStatusUI() {
    const indicador = document.getElementById('status-indicator');
    if (!indicador) return;

    const trabalhando = dentroDoHorarioDeTrabalho();

    if (trabalhando) {
        indicador.textContent = '💼';
        indicador.title = 'Em horário de expediente: Notificações de lembretes ativas.';
    } else {
        // Fora do expediente: Lua + Tooltip explicativo
        indicador.textContent = '💤';
        indicador.title = 'Fora do expediente: Notificações de lembretes pausadas.';
    }
}

// Inicializa módulos adicionais
carregarPerfil();
carregarLembretes();