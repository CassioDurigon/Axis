// ==========================================
// 1. INICIALIZAÇÃO E VARIÁVEIS GLOBAIS
// ==========================================

// --- SEGURANÇA: Função para prevenir XSS ---
const escapeHtml = (unsafe) => {
    if (typeof unsafe !== 'string') return unsafe;
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
};

// Permissões de Notificação
if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
}

// VARIÁVEIS GLOBAIS (Declaradas apenas uma vez aqui)
let tarefas = (window.tarefasIniciais || []).map(t => ({
    ...t,
    id: parseInt(t.id),
    prioridade: parseInt(t.prioridade || 99),
    tempo_total: parseInt(t.tempo_total || 0),
    timer_status: t.timer_status || 'stopped',
    timer_last_start: t.timer_last_start || null,
    descricao: t.descricao || '',
    link: t.link || '',
    data_prazo: t.data_prazo || '',
    participantes: t.participantes || []
}));

// Filas de Sincronização
let filaNovas = JSON.parse(localStorage.getItem('filaNovas')) || [];
let filaEditadas = JSON.parse(localStorage.getItem('filaEditadas')) || [];
let filaDeletadas = JSON.parse(localStorage.getItem('filaDeletadas')) || [];
let todasTarefas = [...tarefas, ...filaNovas];

// Controles de Interface
let timerSync = null;
let participantesSelecionados = [];
let modoEdicaoAtivo = false;
let tarefaEmEdicaoDono = null;
let notificacoesEnviadas = [];
let filtrosAtivos = ['Pendente', 'Em andamento', 'Aguardando terceiro'];
let colOrdenacao = 'prioridade';
let ordemAsc = true;
let termoBusca = '';

// Variáveis da Agenda (Calendário)
// [CORREÇÃO] Declarado apenas aqui e inicializado no dia 1 para evitar bugs
let calendarDate = new Date();
calendarDate.setDate(1);

// Variável de Lembretes
let lembretes = [];

// Elementos DOM Principais
const listaEl = document.getElementById('lista-tarefas');
const modalOverlay = document.getElementById('modal-overlay');
const statusFooter = document.getElementById('status-footer');
const filterMenu = document.getElementById('filter-menu');
const inputBusca = document.getElementById('input-busca-tarefas');

// Configuração do Usuário
let configUsuario = {
    nome: 'Usuário',
    foto: '',
    horarios: [],
    alertas_agenda: '5'
};

// --- INICIALIZAÇÃO SEGURA ---
// Só tenta renderizar tarefas se a lista existir (ou seja, se estiver na index.php)
if (listaEl) {
    renderizarLista();
    verificarSync();
    atualizarIconesOrdenacao();
}

// Inicia serviços de fundo (funcionam em qualquer página)
iniciarVerificacaoDePrazos();
carregarPerfil();
carregarLembretes(); // Carrega array de lembretes para notificações em background

// Listener da Busca
if (inputBusca) {
    inputBusca.addEventListener('input', (e) => {
        termoBusca = e.target.value.toLowerCase();
        renderizarLista();
    });
}

// ==========================================
// 2. LAYOUT E NAVEGAÇÃO
// ==========================================

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const body = document.body;
    const icon = document.getElementById('toggle-icon');
    if (!sidebar) return;

    sidebar.classList.toggle('closed');
    body.classList.toggle('sidebar-closed');

    if (sidebar.classList.contains('closed')) {
        icon.className = 'fa-solid fa-angles-right';
    } else {
        icon.className = 'fa-solid fa-angles-left';
    }
}

function toggleProfileMenu(e) {
    e.stopPropagation();
    const dropdown = document.getElementById('profile-dropdown');
    if (dropdown) dropdown.classList.toggle('show');
}

function carregarPerfil() {
    fetch('../api/api_perfil.php')
        .then(r => r.json())
        .then(data => {
            if (data) {
                configUsuario.nome = data.nome || 'Usuário';
                configUsuario.foto = data.foto || '';
                configUsuario.horarios = data.horarios || [];
                configUsuario.alertas_agenda = data.alertas_agenda || '5';

                // Atualiza Header se existir
                const headerNome = document.getElementById('header-nome');
                const headerAvatar = document.getElementById('header-avatar');
                if (headerNome) headerNome.textContent = configUsuario.nome;
                if (headerAvatar) {
                    if (data.foto) {
                        headerAvatar.innerHTML = `<img src="${data.foto}" alt="Avatar" class="avatar-img">`;
                        headerAvatar.style.background = 'transparent';
                    } else {
                        if (!headerAvatar.querySelector('img')) {
                            headerAvatar.textContent = configUsuario.nome.charAt(0).toUpperCase();
                            headerAvatar.style.background = 'white';
                        }
                    }
                }
                atualizarStatusUI();
            }
        })
        .catch(() => { });
}

// Fecha menus ao clicar fora
window.addEventListener('click', () => {
    document.getElementById('profile-dropdown')?.classList.remove('show');
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu?.classList.remove('show');
    const listaSugestoes = document.getElementById('lista-sugestoes');
    if (listaSugestoes) listaSugestoes.style.display = 'none';
});

// ==========================================
// 3. SISTEMA DE LEMBRETES (Background Logic)
// ==========================================

function carregarLembretes() {
    fetch('../api/api_lembretes.php')
        .then(r => r.json())
        .then(data => {
            lembretes = data;
        });
}

function dentroDoHorarioDeTrabalho() {
    if (!configUsuario.horarios || configUsuario.horarios.length === 0) return false;
    const agora = new Date();
    const diaSemana = agora.getDay();
    const minutosAtuais = agora.getHours() * 60 + agora.getMinutes();
    const regrasHoje = configUsuario.horarios.filter(h => parseInt(h.dia_semana) === diaSemana);
    if (regrasHoje.length === 0) return false;

    return regrasHoje.some(regra => {
        const [hIni, mIni] = regra.horario_inicio.split(':').map(Number);
        const [hFim, mFim] = regra.horario_fim.split(':').map(Number);
        const inicioMins = hIni * 60 + mIni;
        const fimMins = hFim * 60 + mFim;
        return minutosAtuais >= inicioMins && minutosAtuais < fimMins;
    });
}

// Checagem de lembretes a cada 30s
setInterval(() => {
    atualizarStatusUI();
    if (!dentroDoHorarioDeTrabalho()) return;

    const agora = new Date();
    lembretes.forEach(l => {
        if (!l.ultimo_disparo) return;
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
    fetch('../api/api_lembretes.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'update_time', id: lembrete.id })
    }).then(() => {
        const idx = lembretes.findIndex(x => x.id == lembrete.id);
        if (idx !== -1) {
            const nowISO = new Date();
            const localISO = new Date(nowISO.getTime() - (nowISO.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');
            lembretes[idx].ultimo_disparo = localISO;
        }
    });
}

// ==========================================
// 4. SISTEMA DE TAREFAS (Dashboard)
// ==========================================

function iniciarVerificacaoDePrazos() {
    setInterval(() => {
        const agora = new Date();
        todasTarefas.forEach(t => {
            if (t.data_prazo && t.status !== 'Concluída' && !notificacoesEnviadas.includes(t.id || t.idTemp)) {
                const dataPrazo = new Date(t.data_prazo.replace(' ', 'T'));
                const diff = dataPrazo - agora;
                // Notifica se venceu ou vai vencer nos próximos 2 min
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
            body: `A tarefa "${tarefa.titulo}" venceu!`,
            icon: '/assets/img/logo.svg',
            requireInteraction: true
        });
    }
}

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

function renderizarLista() {
    if (!listaEl) return;

    listaEl.innerHTML = '';

    let ativas = todasTarefas.filter(t => !filaDeletadas.includes(t.id) && !filaDeletadas.includes(t.idTemp));
    ativas = ativas.filter(t => filtrosAtivos.includes(t.status));

    if (termoBusca && termoBusca.trim() !== '') {
        ativas = ativas.filter(t => t.titulo.toLowerCase().includes(termoBusca));
    }

    ativas = ordenarTarefas(ativas);

    if (ativas.length === 0) {
        listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#64748b; font-weight:500;">Nenhuma tarefa encontrada.</li>';
        return;
    }

    const agora = new Date();

    ativas.forEach(t => {
        const li = document.createElement('li');
        li.className = 'grid-row tarefa-row';
        const idRef = t.id || t.idTemp;
        const isTemp = !!t.idTemp;
        const domId = `row-${idRef}`;
        li.id = domId;

        const isRunning = t.timer_status === 'running';
        const btnIcon = isRunning
            ? '<i class="fa-solid fa-pause"></i>'
            : '<i class="fa-solid fa-play icon-timer-play"></i>';
        const btnClass = isRunning ? 'btn-timer active' : 'btn-timer';
        const displayClass = isRunning ? 'timer-display running' : 'timer-display';

        let segundosExibicao = parseInt(t.tempo_total);
        if (isNaN(segundosExibicao)) segundosExibicao = 0;

        if (isRunning && t.timer_last_start) {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diff = Math.floor((new Date() - start) / 1000);
            if (!isNaN(diff)) segundosExibicao += diff;
        }
        const tempoFormatado = formatarSegundos(segundosExibicao);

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

        let equipe = [];
        if (t.dono_nome) equipe.push({ id: parseInt(t.usuario_id), nome: t.dono_nome, foto_url: t.dono_foto, papel: 'Dono' });
        if (t.participantes) t.participantes.forEach(p => { if (parseInt(p.id) !== parseInt(t.usuario_id)) equipe.push({ ...p, papel: 'Colaborador' }); });

        let htmlEquipe = '<div class="avatar-stack">';
        equipe.forEach(p => {
            const isMe = parseInt(p.id) === window.currentUserId;
            const style = isMe ? 'border-color:#4f46e5' : '';
            let img = p.foto_url
                ? `<img src="${p.foto_url}" style="${style}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                   <div class="avatar-placeholder" style="display:none; ${style}">${p.nome.charAt(0)}</div>`
                : `<div class="avatar-placeholder" style="${style}">${p.nome.charAt(0)}</div>`;
            htmlEquipe += img;
        });
        htmlEquipe += '</div>';

        li.setAttribute('onclick', `abrirModalVisualizacao('${idRef}', ${isTemp})`);

        li.innerHTML = `
            <div class="col-prioridade">
                <input type="number" class="input-prioridade" value="${t.prioridade}" onclick="event.stopPropagation()" onchange="atualizarPrioridade('${idRef}', ${isTemp}, this.value)">
            </div>
            <div class="col-nome tarefa-titulo">${escapeHtml(t.titulo)}</div>
            <div class="col-timer" onclick="event.stopPropagation()">
                <div class="timer-display ${displayClass}" id="timer-txt-${idRef}">${tempoFormatado}</div>
                <button class="${btnClass}" onclick="toggleTimer('${idRef}', ${isTemp})">
                    ${btnIcon}
                </button>
            </div>
            <div class="col-participantes">${htmlEquipe}</div>
            <div class="col-prazo ${classeVencido}">${htmlPrazo}</div>
            <div class="col-link">
                ${t.link ? `<a href="${escapeHtml(t.link)}" class="tarefa-link" target="_blank" onclick="event.stopPropagation()">Link ↗</a>` : '<span class="link-placeholder">-</span>'}
            </div>
            <div class="col-status">
                <div class="custom-select-wrapper">
                    <div class="status-badge ${classeCor}" onclick="toggleDropdown(event, 'dd-${idRef}', '${domId}')">${t.status}</div>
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

// ==========================================
// 5. MODAIS E EDIÇÃO DE TAREFAS
// ==========================================

function renderizarParticipantesModal() {
    const container = document.getElementById('lista-participantes');
    if (!container) return;
    container.innerHTML = '';

    if (tarefaEmEdicaoDono) {
        const divDono = document.createElement('div');
        divDono.className = 'collaborator-badge is-owner';
        let imgHtml = '';
        if (tarefaEmEdicaoDono.foto && tarefaEmEdicaoDono.foto.trim() !== '') {
            imgHtml = `<img src="${tarefaEmEdicaoDono.foto}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="colab-placeholder" style="display:none;">${tarefaEmEdicaoDono.nome.charAt(0)}</div>`;
        } else {
            imgHtml = `<div class="colab-placeholder">${tarefaEmEdicaoDono.nome.charAt(0)}</div>`;
        }
        const textoNome = tarefaEmEdicaoDono.sou_dono ? 'Você' : tarefaEmEdicaoDono.nome.split(' ')[0];
        divDono.innerHTML = `${imgHtml} ${textoNome} <span style="font-weight:400; opacity:0.7; margin-left:2px;">(Dono)</span>`;
        container.appendChild(divDono);
    }

    participantesSelecionados.forEach(u => {
        if (tarefaEmEdicaoDono && parseInt(u.id) === parseInt(tarefaEmEdicaoDono.id)) return;
        const tag = document.createElement('div');
        tag.className = 'collaborator-badge';
        const btnRemover = modoEdicaoAtivo ? `<span onclick="removerParticipante(${u.id})" style="cursor:pointer; margin-left:5px; font-weight:bold; color:#ef4444; font-size:16px; line-height:1;">&times;</span>` : '';
        let imgHtml = '';
        if (u.foto_url && u.foto_url.trim() !== '') {
            imgHtml = `<img src="${u.foto_url}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="colab-placeholder" style="display:none;">${u.nome.charAt(0)}</div>`;
        } else {
            imgHtml = `<div class="colab-placeholder">${u.nome.charAt(0)}</div>`;
        }
        tag.innerHTML = `${imgHtml} ${u.nome.split(' ')[0]} ${btnRemover}`;
        container.appendChild(tag);
    });
}

function alternarCamposBloqueados(bloquear) {
    const campos = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');
    modoEdicaoAtivo = !bloquear;
    campos.forEach(c => {
        if (c.id !== 'task-id' && c.id !== 'busca-colab') c.disabled = bloquear;
    });

    const modalBox = document.getElementById('modal-box');
    if (modalBox) {
        if (bloquear) modalBox.classList.remove('editing-mode');
        else modalBox.classList.add('editing-mode');
    }

    const divBusca = document.getElementById('busca-colab');
    if (divBusca) {
        divBusca.disabled = bloquear;
        divBusca.style.display = bloquear ? 'none' : 'block';
        if (bloquear) { divBusca.value = ''; document.getElementById('lista-sugestoes').style.display = 'none'; }
    }
    renderizarParticipantesModal();
    const inputTempo = document.getElementById('task-tempo-manual');
    if (inputTempo) {
        inputTempo.disabled = bloquear;
        inputTempo.style.background = bloquear ? 'transparent' : '#fff';
    }
}

window.abrirModalCriacao = function () {
    document.getElementById('modal-title').textContent = 'Nova Tarefa';
    document.getElementById('modal-form').reset();
    document.getElementById('task-id').value = '';
    document.getElementById('task-prioridade').value = '1';

    const containerTimer = document.getElementById('container-timer-modal');
    if (containerTimer) containerTimer.style.display = 'none';
    const modalTimer = document.getElementById('modal-timer-badge');
    if (modalTimer) modalTimer.style.display = 'none';

    tarefaEmEdicaoDono = { id: window.currentUserId, nome: configUsuario.nome || 'Eu', foto: configUsuario.foto, sou_dono: true };
    modoEdicaoAtivo = true;
    alternarCamposBloqueados(false);
    participantesSelecionados = [];
    renderizarParticipantesModal();
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'block';
    document.getElementById('btn-enable-edit').style.display = 'none';
    modalOverlay.style.display = 'flex';
}

window.abrirModalVisualizacao = function (id, isTemp) {
    preencherModal(id, isTemp);
    document.getElementById('modal-title').textContent = 'Detalhes';
    modoEdicaoAtivo = false;
    alternarCamposBloqueados(true);
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('btn-save').style.display = 'none';
    document.getElementById('btn-enable-edit').style.display = 'block';
    modalOverlay.style.display = 'flex';
}

window.ativarModoEdicao = function () {
    document.getElementById('modal-title').textContent = 'Editar Tarefa';
    modoEdicaoAtivo = true;
    alternarCamposBloqueados(false);
    document.getElementById('btn-delete').style.display = 'block';
    document.getElementById('btn-save').style.display = 'block';
    document.getElementById('btn-enable-edit').style.display = 'none';
}

function preencherModal(id, isTemp) {
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if (!t) return;

    tarefaEmEdicaoDono = {
        id: t.usuario_id,
        nome: t.dono_nome || 'Usuário',
        foto: t.dono_foto,
        sou_dono: (parseInt(t.usuario_id) === window.currentUserId) || t.sou_dono
    };

    const timerBadge = document.getElementById('modal-timer-badge');
    const inputTempo = document.getElementById('task-tempo-manual');
    if (inputTempo) {
        inputTempo.value = segundosParaHHMM(parseInt(t.tempo_total || 0));
    }

    if (timerBadge) {
        timerBadge.style.display = 'inline-block';
        let segs = parseInt(t.tempo_total);
        if (isNaN(segs)) segs = 0;
        if (t.timer_status === 'running' && t.timer_last_start) {
            timerBadge.classList.add('running');
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diff = Math.floor((new Date() - start) / 1000);
            if (!isNaN(diff)) segs += diff;
            timerBadge.textContent = '⏱ ' + formatarSegundos(segs);
        } else {
            timerBadge.classList.remove('running');
            timerBadge.textContent = '';
            timerBadge.style.display = 'none';
        }
        timerBadge.dataset.taskId = isTemp ? t.idTemp : t.id;
        timerBadge.dataset.isTemp = isTemp;
    }

    document.getElementById('task-id').value = isTemp ? 'TEMP_' + id : id;
    document.getElementById('task-titulo').value = t.titulo;
    document.getElementById('task-status').value = t.status;
    document.getElementById('task-prioridade').value = t.prioridade;
    document.getElementById('task-descricao').value = t.descricao;
    document.getElementById('task-link').value = t.link;
    if (t.data_prazo) document.getElementById('task-data').value = t.data_prazo.replace(' ', 'T');
    else document.getElementById('task-data').value = '';

    participantesSelecionados = t.participantes || [];
    renderizarParticipantesModal();
}

window.fecharModal = function () { modalOverlay.style.display = 'none'; }

// MÁSCARA DE TEMPO (HH:MM:SS)
const inputTempoManual = document.getElementById('task-tempo-manual');
if (inputTempoManual) {
    inputTempoManual.addEventListener('input', (e) => {
        let v = e.target.value.replace(/\D/g, '');
        if (v.length > 6) v = v.substring(0, 6);
        if (v.length > 4) v = v.replace(/^(\d{2})(\d{2})(\d{0,2})/, '$1:$2:$3');
        else if (v.length > 2) v = v.replace(/^(\d{2})(\d{0,2})/, '$1:$2');
        e.target.value = v;
    });
}

document.getElementById('modal-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const idValue = document.getElementById('task-id').value;
    let isTemp = idValue.startsWith('TEMP_');
    let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);
    const tarefaOriginal = todasTarefas.find(t => (isTemp ? t.idTemp == realId : t.id == realId));

    const inputTempoVal = document.getElementById('task-tempo-manual').value;
    let novosSegundos = 0;
    if (inputTempoVal && inputTempoVal.includes(':')) {
        novosSegundos = HHMMpoParaSegundos(inputTempoVal);
    } else {
        novosSegundos = tarefaOriginal ? parseInt(tarefaOriginal.tempo_total || 0) : 0;
    }

    const participantesIds = participantesSelecionados.map(u => u.id);
    const dados = {
        titulo: document.getElementById('task-titulo').value,
        status: document.getElementById('task-status').value,
        prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
        descricao: document.getElementById('task-descricao').value,
        link: document.getElementById('task-link').value,
        data_prazo: document.getElementById('task-data').value,
        tempo_total: novosSegundos,
        timer_status: tarefaOriginal ? tarefaOriginal.timer_status : 'stopped',
        timer_last_start: tarefaOriginal ? tarefaOriginal.timer_last_start : null,
        participantes: participantesIds
    };
    const dadosCompletosParaUI = { ...dados, participantes: participantesSelecionados };

    if (!idValue) {
        const nomeDono = configUsuario.nome || 'Eu';
        const fotoDono = configUsuario.foto || '';
        const nova = { ...dadosCompletosParaUI, idTemp: Date.now(), usuario_id: window.currentUserId, dono_nome: nomeDono, dono_foto: fotoDono, sou_dono: true };
        todasTarefas.push(nova);
        filaNovas.push(nova);
        salvarStorage();
        agendarSync();
    } else {
        const index = todasTarefas.findIndex(t => (isTemp ? t.idTemp == realId : t.id == realId));
        if (index !== -1) {
            todasTarefas[index] = { ...todasTarefas[index], ...dadosCompletosParaUI };
            salvarAlteracao(todasTarefas[index], isTemp);
        }
    }
    renderizarLista();
    fecharModal();
});

window.deletarTarefaAtual = function () {
    const idValue = document.getElementById('task-id').value;
    let isTemp = idValue.startsWith('TEMP_');
    let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);

    const t = todasTarefas.find(item => (isTemp ? item.idTemp == realId : item.id == realId));
    if (!isTemp && t && t.usuario_id && parseInt(t.usuario_id) !== window.currentUserId) {
        alert("Essa tarefa pertence a outro usuário, não é possível excluir.");
        return;
    }

    if (!confirm("Excluir tarefa?")) return;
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
        const res = await fetch('../core/sync.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ novas: snapshotNovas, editadas: snapshotEditadas, deletadas: snapshotDeletadas })
        });
        if (res.status === 401) {
            alert("Sua sessão expirou."); window.location.href = '../auth/login.php'; return;
        }
        const result = await res.json();
        if (result.status === 'success') {
            const idsNovasEnviadas = snapshotNovas.map(t => t.idTemp);
            filaNovas = filaNovas.filter(t => !idsNovasEnviadas.includes(t.idTemp));
            filaDeletadas = filaDeletadas.filter(id => !snapshotDeletadas.includes(id));
            const idsEditadasEnviadas = snapshotEditadas.map(t => t.id);
            filaEditadas = filaEditadas.filter(t => !idsEditadasEnviadas.includes(t.id));

            if (result.novos_ids && result.novos_ids.length > 0) {
                result.novos_ids.forEach(map => {
                    const task = todasTarefas.find(t => t.idTemp == map.temp);
                    if (task) { task.id = parseInt(map.real); delete task.idTemp; }
                });
                renderizarLista();
            }
            salvarStorage();
            statusFooter.textContent = "Sincronizado";
            if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) agendarSync();
        } else {
            statusFooter.textContent = "Erro ao salvar";
        }
    } catch (e) {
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
        indicador.textContent = '💤';
        indicador.title = 'Fora do expediente: Notificações de lembretes pausadas.';
    }
}

window.buscarColaboradores = function (termo) {
    const lista = document.getElementById('lista-sugestoes');
    if (!lista) return;
    if (termo.length < 2) { lista.style.display = 'none'; return; }
    fetch(`../api/api_colaboradores.php?q=${termo}`)
        .then(r => r.json())
        .then(users => {
            lista.innerHTML = '';
            if (users.length > 0) {
                lista.style.display = 'block';
                users.forEach(u => {
                    if (participantesSelecionados.find(p => p.id == u.id)) return;
                    const div = document.createElement('div');
                    div.style.cssText = 'padding:8px; cursor:pointer; border-bottom:1px solid #eee; display:flex; align-items:center; gap:8px;';
                    let imgHtml = u.foto_url ? `<img src="${u.foto_url}" style="width:24px; height:24px; border-radius:50%">` : `<div style="width:24px; height:24px; border-radius:50%; background:#ccc; display:flex; align-items:center; justify-content:center; font-size:10px;">${u.nome.charAt(0)}</div>`;
                    div.innerHTML = `${imgHtml} <span>${u.nome}</span>`;
                    div.onclick = () => adicionarParticipante(u);
                    lista.appendChild(div);
                });
            } else { lista.style.display = 'none'; }
        });
}

function adicionarParticipante(user) {
    participantesSelecionados.push(user);
    renderizarParticipantesModal();
    document.getElementById('busca-colab').value = '';
    document.getElementById('lista-sugestoes').style.display = 'none';
}

window.removerParticipante = function (id) {
    participantesSelecionados = participantesSelecionados.filter(u => u.id != id);
    renderizarParticipantesModal();
}

function enviarNotificacaoNativa(titulo, corpo) {
    if (!("Notification" in window)) return;
    if (Notification.permission === "granted") {
        const notif = new Notification(titulo, { body: corpo, icon: '/assets/img/logo.svg', requireInteraction: true });
        notif.onclick = () => window.focus();
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission();
    }
}

// ==========================================
// 6. AGENDA (Lógica Separada e Fixada)
// ==========================================

// 1. Verificação em Segundo Plano (Notificações)
function checarAgendaGoogle() {
    fetch('../api/api_agenda.php') // Usa padrão (hoje/amanhã)
        .then(r => r.json())
        .then(eventos => {
            if (eventos.error || !Array.isArray(eventos)) return;
            let temposAlertas = configUsuario.alertas_agenda ? configUsuario.alertas_agenda.split(',').map(t => parseInt(t.trim())) : [5];

            eventos.forEach(ev => {
                temposAlertas.forEach(minutosAviso => {
                    // Tolerância para garantir que pegue o evento
                    if (ev.minutos_restantes === minutosAviso) {
                        const eventoKey = `${ev.id}_${minutosAviso}min`;
                        if (!notificacoesEnviadas.includes(eventoKey)) {
                            enviarNotificacaoNativa(`⏰ ${ev.titulo}`, `Começa em ${minutosAviso} min`);
                            notificacoesEnviadas.push(eventoKey);
                        }
                    }
                });
            });
        }).catch(() => { });
}
setInterval(checarAgendaGoogle, 60000);

// 2. Inicialização da Tela de Agenda
function carregarAgendaVisual() {
    // Se não estiver na página de agenda, para.
    const containerCalendar = document.getElementById('calendar-grid-days');
    if (!containerCalendar) return;

    // Carrega a lista da esquerda (HOJE) - APENAS UMA VEZ ou INDEPENDENTE
    carregarEventosHoje();

    // Carrega o calendário da direita (MÊS VISUALIZADO)
    carregarCalendarioMes();
}

// 3. Navegação de Mês (Só afeta o calendário da direita)
function mudarMes(delta) {
    // [FIX] Sempre define dia 1 antes de mudar o mês para evitar o bug "30 Jan -> Pula Fev -> Mar"
    calendarDate.setDate(1);
    calendarDate.setMonth(calendarDate.getMonth() + delta);
    carregarCalendarioMes();
}

// --- BUSCA 1: LISTA DE HOJE (FIXA) ---
function carregarEventosHoje() {
    const container = document.getElementById('lista-agenda-hoje');
    if (!container) return;

    // Busca apenas o dia de hoje
    const hoje = new Date();
    const strHoje = hoje.toISOString().split('T')[0];
    // Pegamos start=hoje e end=hoje para ser otimizado
    const url = `../api/api_agenda.php?start=${strHoje}&end=${strHoje} 23:59:59`;

    fetch(url)
        .then(r => r.json())
        .then(eventos => {
            if (eventos.error) {
                container.innerHTML = '<div class="text-center text-danger">Erro de sessão.</div>';
                return;
            }
            renderizarListaHoje(eventos, container);
        });
}

function renderizarListaHoje(eventos, container) {
    container.innerHTML = '';

    const hojeIso = new Date().toISOString().split('T')[0];
    const eventosHoje = eventos.filter(e => e.data_iso === hojeIso);

    if (eventosHoje.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding: 30px; background:#f8fafc; border-radius:12px; border:1px dashed #cbd5e1;">
                <p style="color:#94a3b8; margin:0; font-size:13px;">Nada para hoje.</p>
                <button onclick="window.open('https://calendar.google.com')" class="btn-secondary" style="margin-top:10px; font-size:11px;">Abrir Google</button>
            </div>`;
        return;
    }

    eventosHoje.forEach(ev => {
        const div = document.createElement('div');
        div.className = 'evento-card-compact';

        const corEvento = ev.cor || 'var(--primary)';

        // [MUDANÇA] Gera uma cor escura baseada na cor original para o TEXTO
        const corTexto = getReadableTextColor(corEvento);

        // Define variável para o hover (borda e faixa usam a cor original vibrante)
        div.style.setProperty('--event-color', corEvento);

        div.onclick = () => window.open(ev.link, '_blank');

        const horaTexto = ev.is_all_day ? 'Dia todo' : ev.inicio;
        let minutos = ev.minutos_restantes;
        if (minutos === undefined || minutos === null || isNaN(minutos)) minutos = 0;

        let statusBadgeHtml = '';
        let isEncerrado = false;

        if (ev.estado === 'encerrado') {
            isEncerrado = true;
            div.classList.add('encerrado');
            statusBadgeHtml = `<span class="badge-encerrado">Encerrado</span>`;
            div.style.removeProperty('--event-color');

        } else if (ev.estado === 'ocorrendo') {
            statusBadgeHtml = `<span class="status-badge bg-em-andamento" style="font-size:10px; width:auto; padding:2px 8px;">Acontecendo agora</span>`;
            // Se quiser destaque imediato:
            // div.style.boxShadow = `inset 4px 0 0 ${corEvento}, 0 2px 4px rgba(0,0,0,0.02)`;

        } else {
            if (ev.is_all_day) {
                statusBadgeHtml = '';
            } else {
                // [MUDANÇA] Texto da badge usa corTexto (Escura), Fundo usa corEvento (Original clara)
                statusBadgeHtml = `<span style="font-size:11px; color:${corTexto}; background:${hexToRgbaSafe(corEvento, 0.15)}; padding:2px 8px; border-radius:4px; font-weight:600;">Em ${minutos} min</span>`;
            }
        }

        // HTML do Card
        div.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:4px;">
                <span class="evento-hora-texto" style="font-weight:800; color:${isEncerrado ? 'inherit' : corTexto}; font-size:15px; letter-spacing:-0.5px;">${horaTexto}</span>
                ${statusBadgeHtml}
            </div>
            <div class="evento-titulo-texto" style="font-weight:600; color:#1e293b; font-size:14px; line-height:1.4;">${ev.titulo}</div>
            <div style="font-size:11px; color:#94a3b8; margin-top:4px; display:flex; align-items:center; gap:4px;">
                ${ev.origem || 'Google Calendar'}
            </div>
        `;
        container.appendChild(div);
    });
}

// --- BUSCA 2: CALENDÁRIO MENSAL (DINÂMICA) ---
function carregarCalendarioMes() {
    const container = document.getElementById('calendar-grid-days');
    const elTitle = document.getElementById('calendar-current-month');
    if (!container) return;

    // Atualiza Título
    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    if (elTitle) elTitle.textContent = `${monthNames[calendarDate.getMonth()]} ${calendarDate.getFullYear()}`;

    // [MUDANÇA] Loading Bonito
    container.innerHTML = `
        <div class="loading-state-calendar">
            <div class="spinner-calendar"></div>
            <span>Carregando agenda...</span>
        </div>
    `;

    // Calcula datas
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const strStart = firstDay.toISOString().split('T')[0];
    const strEnd = lastDay.toISOString().split('T')[0];

    fetch(`../api/api_agenda.php?start=${strStart}&end=${strEnd}`)
        .then(r => r.json())
        .then(eventos => {
            if (eventos.error) {
                container.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100%;color:#ef4444;">Erro ao carregar.</div>';
                return;
            }
            renderizarGridVisual(eventos, container, year, month);
        })
        .catch(() => {
            container.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100%;color:#ef4444;">Erro de conexão.</div>';
        });
}

function renderizarGridVisual(eventos, container, year, month) {
    container.innerHTML = '';

    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Total de células para renderizar o mês completo (linhas dinâmicas)
    const totalCellsNeeded = firstDayIndex + daysInMonth;
    // Arredonda para múltiplo de 7 (linhas completas)
    const totalCellsToRender = Math.ceil(totalCellsNeeded / 7) * 7;

    const hoje = new Date();
    const isCurrentMonth = (hoje.getFullYear() === year && hoje.getMonth() === month);

    for (let i = 0; i < totalCellsToRender; i++) {
        const cell = document.createElement('div');
        cell.className = 'calendar-day-cell';

        const dayNumber = i - firstDayIndex + 1;

        if (dayNumber > 0 && dayNumber <= daysInMonth) {
            if (isCurrentMonth && dayNumber === hoje.getDate()) {
                cell.classList.add('is-today');
            }

            cell.innerHTML = `<div class="day-number">${dayNumber}</div>`;

            const diaIso = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
            const eventosDoDia = eventos.filter(e => e.data_iso === diaIso);

            // [MUDANÇA] Renderiza TODOS os eventos, sem limite
            eventosDoDia.forEach(ev => {
                const dot = document.createElement('div');
                dot.className = 'cal-event-dot';

                const span = document.createElement('span');
                span.textContent = ev.is_all_day ? ev.titulo : `${ev.inicio} ${ev.titulo}`;
                dot.appendChild(span);

                const cor = ev.cor || '#4f46e5';

                // Visual Suave
                dot.style.backgroundColor = hexToRgbaSafe(cor, 0.15);
                dot.style.borderLeftColor = cor;

                // [REMOVIDO] Tooltip
                // dot.setAttribute('data-tooltip', ...); 

                dot.onclick = (e) => {
                    e.stopPropagation();
                    window.open(ev.link, '_blank');
                };

                cell.appendChild(dot);
            });

        } else {
            cell.style.background = '#fcfcfc'; // Dias fora do mês
        }

        container.appendChild(cell);
    }
}

// Auxiliar de cor segura
function hexToRgbaSafe(hex, alpha) {
    if (!hex || !/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) return `rgba(79, 70, 229, ${alpha})`;
    let c = hex.substring(1).split('');
    if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
    c = '0x' + c.join('');
    return 'rgba(' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',') + ',' + alpha + ')';
}

// ==========================================
// 7. UTILITÁRIOS E TIMER
// ==========================================

function segundosParaHHMM(totalSegundos) {
    if (isNaN(totalSegundos) || totalSegundos < 0) return "00:00:00";
    const h = Math.floor(totalSegundos / 3600);
    const m = Math.floor((totalSegundos % 3600) / 60);
    const s = Math.floor(totalSegundos % 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function HHMMpoParaSegundos(texto) {
    if (!texto || !texto.includes(':')) return 0;
    const partes = texto.split(':');
    let h = 0, m = 0, s = 0;
    if (partes.length === 2) { h = parseInt(partes[0]); m = parseInt(partes[1]); }
    else if (partes.length === 3) { h = parseInt(partes[0]); m = parseInt(partes[1]); s = parseInt(partes[2]); }
    if (isNaN(h)) h = 0; if (isNaN(m)) m = 0; if (isNaN(s)) s = 0;
    return (h * 3600) + (m * 60) + s;
}

function formatarSegundos(totalSegundos) {
    return segundosParaHHMM(totalSegundos);
}

window.toggleTimer = function (id, isTemp) {
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if (!t) return;
    const agora = new Date();
    if (t.timer_status === 'running') {
        if (t.timer_last_start) {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diffSegundos = Math.floor((agora - start) / 1000);
            t.tempo_total += diffSegundos;
        }
        t.timer_status = 'stopped';
        t.timer_last_start = null;
    } else {
        todasTarefas.forEach(other => {
            if (other !== t && other.timer_status === 'running') {
                if (other.timer_last_start) {
                    const oStart = new Date(other.timer_last_start.replace(' ', 'T'));
                    other.tempo_total += Math.floor((agora - oStart) / 1000);
                }
                other.timer_status = 'stopped';
                other.timer_last_start = null;
                salvarAlteracao(other, !!other.idTemp);
            }
        });
        t.timer_status = 'running';
        const localISO = new Date(agora.getTime() - (agora.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');
        t.timer_last_start = localISO;
    }
    salvarAlteracao(t, isTemp);
    renderizarLista();
};

setInterval(() => {
    const agora = new Date();
    todasTarefas.forEach(t => {
        if (t.timer_status === 'running' && t.timer_last_start) {
            const idRef = t.id || t.idTemp;
            const el = document.getElementById(`timer-txt-${idRef}`);
            if (el) {
                const start = new Date(t.timer_last_start.replace(' ', 'T'));
                let diff = Math.floor((agora - start) / 1000);
                if (isNaN(diff)) diff = 0;
                let total = parseInt(t.tempo_total);
                if (isNaN(total)) total = 0;
                el.textContent = formatarSegundos(total + diff);
            }
        }
    });

    const modalTimer = document.getElementById('modal-timer-badge');
    if (modalTimer && modalTimer.style.display !== 'none' && modalTimer.classList.contains('running')) {
        const idAlvo = modalTimer.dataset.taskId;
        const isTemp = modalTimer.dataset.isTemp === 'true';
        const t = todasTarefas.find(item => (isTemp ? item.idTemp == idAlvo : item.id == idAlvo));
        if (t && t.timer_status === 'running') {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            let diff = Math.floor((agora - start) / 1000);
            if (!isNaN(diff)) diff = 0;
            let total = parseInt(t.tempo_total);
            if (isNaN(total)) total = 0;
            modalTimer.textContent = '⏱ ' + formatarSegundos(total + diff);
        }
    }
}, 1000);

// ==========================================
// 8. GUARDIÃO DE SESSÃO E VERSÃO
// ==========================================
function verificarSessaoAtiva() {
    fetch('../api/api_perfil.php', { method: 'HEAD' })
        .then(res => { if (res.status === 401) bloquearTelaSessaoExpirada(); })
        .catch(() => { });
}

function bloquearTelaSessaoExpirada() {
    if (document.getElementById('session-lock-overlay')) return;
    todasTarefas.forEach(t => t.timer_status = 'stopped');
    const overlay = document.createElement('div');
    overlay.id = 'session-lock-overlay';
    overlay.innerHTML = `<div class="session-lock-card"><div class="lock-icon-wrapper"><i class="fa-solid fa-lock" style="font-size: 40px;"></i></div><h2 class="session-lock-title">Sessão Expirada</h2><p class="session-lock-text">Por segurança, sua conexão foi encerrada. <br> Clique abaixo para reconectar.</p><button onclick="location.reload()" class="btn-primary btn-reconnect">Reconectar</button></div>`;
    document.body.appendChild(overlay);
}
setInterval(verificarSessaoAtiva, 300000);
window.addEventListener('focus', verificarSessaoAtiva);

document.addEventListener('DOMContentLoaded', () => {
    // Se existir a função da agenda (estiver na página agenda.php), chama ela
    if (typeof carregarAgendaVisual === 'function') {
        carregarAgendaVisual();
    }

    // Checagem de Versão
    const metaVer = document.querySelector('meta[name="app-version"]');
    const currentVersion = metaVer ? metaVer.content : '1.0';

    window.forceSystemReload = function () {
        const url = new URL(window.location.href);
        url.searchParams.set('reloadTime', Date.now());
        window.location.href = url.toString();
    };

    function checkSystemVersion() {
        fetch('../api/check_version.php')
            .then(response => response.json())
            .then(data => {
                if (data.version && data.version !== currentVersion) {
                    const banner = document.getElementById('update-notification');
                    const notesList = document.getElementById('update-notes-list');
                    if (banner && notesList) {
                        notesList.innerHTML = '';
                        if (data.notes && Array.isArray(data.notes)) {
                            data.notes.forEach(nota => {
                                const li = document.createElement('li');
                                li.textContent = nota;
                                notesList.appendChild(li);
                            });
                        } else {
                            notesList.innerHTML = '<li>Melhorias gerais e correções de bugs.</li>';
                        }
                        banner.classList.remove('hidden');
                    }
                }
            })
            .catch(() => { });
    }
    setInterval(checkSystemVersion, 60000);
});

async function carregarDadosRemotos() {
    // 1. Travas de segurança existentes
    if (document.getElementById('modal-overlay').style.display === 'flex' && modoEdicaoAtivo) return;
    if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) return;
    if (!listaEl) return;

    // [NOVO] TRAVA DE FOCO: Se o usuário estiver digitando (Prioridade ou Busca), não atualiza
    const ativo = document.activeElement;
    if (ativo && (ativo.tagName === 'INPUT' || ativo.tagName === 'TEXTAREA' || ativo.classList.contains('input-prioridade'))) {
        return; // Pula esta atualização silenciosamente
    }

    try {
        const res = await fetch('../api/get_tarefas.php');
        if (!res.ok) return;
        const tarefasRemotas = await res.json();
        
        // Mapeamento para garantir tipos corretos
        const tarefasProcessadas = tarefasRemotas.map(t => ({
            ...t,
            id: parseInt(t.id),
            prioridade: parseInt(t.prioridade || 99),
            tempo_total: parseInt(t.tempo_total || 0),
            timer_status: t.timer_status || 'stopped',
            timer_last_start: t.timer_last_start || null,
            descricao: t.descricao || '',
            link: t.link || '',
            data_prazo: t.data_prazo || '',
            participantes: t.participantes || []
        }));
        
        todasTarefas = tarefasProcessadas;
        renderizarLista();
    } catch (error) {
        console.error("Erro no heartbeat:", error);
    }
}
setInterval(carregarDadosRemotos, 30000);

// Converte Hex para uma versão escura (HSL) segura para leitura de texto
function getReadableTextColor(hex) {
    if (!hex) return '#1e293b'; // Fallback para cinza escuro

    // Remove # se tiver
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');

    // Converte para RGB
    let r = parseInt(hex.substring(0, 2), 16) / 255;
    let g = parseInt(hex.substring(2, 4), 16) / 255;
    let b = parseInt(hex.substring(4, 6), 16) / 255;

    // Converte para HSL
    let max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0;
    } else {
        let d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }

    // [O SEGREDO] Força a luminosidade (L) a ser no máximo 35% (bem escuro)
    // Mantém a matiz (H) e a saturação (S) para parecer a mesma cor, só que legível.
    l = Math.min(l, 0.35);

    // Aumenta um pouco a saturação se for muito cinza, para não perder a cor
    s = Math.max(s, 0.8);

    return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}