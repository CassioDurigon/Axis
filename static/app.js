// ==========================================
// 1. INICIALIZAÇÃO E PERMISSÕES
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
// -------------------------------------------

if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
}

// Carrega tarefas iniciais (vindas do PHP) e garante tipos corretos
let tarefas = (window.tarefasIniciais || []).map(t => ({
    ...t,
    id: parseInt(t.id),
    prioridade: parseInt(t.prioridade || 99),
    // Novos campos
    tempo_total: parseInt(t.tempo_total || 0),
    timer_status: t.timer_status || 'stopped',
    timer_last_start: t.timer_last_start || null,
    // ... resto igual
    descricao: t.descricao || '',
    link: t.link || '',
    data_prazo: t.data_prazo || '',
    participantes: t.participantes || []
}));

// Filas de Sincronização (Local Storage)
let filaNovas = JSON.parse(localStorage.getItem('filaNovas')) || [];
let filaEditadas = JSON.parse(localStorage.getItem('filaEditadas')) || [];
let filaDeletadas = JSON.parse(localStorage.getItem('filaDeletadas')) || [];

let todasTarefas = [...tarefas, ...filaNovas];
let timerSync = null;

// Controle de Colaboradores
let participantesSelecionados = [];
let modoEdicaoAtivo = false;
let tarefaEmEdicaoDono = null; // Armazena quem é o dono da tarefa aberta no modal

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

// Configuração global do usuário
let configUsuario = {
    nome: 'Usuário',
    foto: '', // Armazena a foto para uso imediato
    horarios: []
};

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const body = document.body;
    const icon = document.getElementById('toggle-icon');

    if (!sidebar) return;

    sidebar.classList.toggle('closed');
    body.classList.toggle('sidebar-closed');

    // Lógica Font Awesome:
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

function trocarAba(aba) {
    const itens = document.querySelectorAll('.nav-item');
    itens.forEach(el => el.classList.remove('active'));

    // Lógica visual dos botões
    if (aba === 'tarefas' && itens[0]) itens[0].classList.add('active');
    else if (aba === 'lembretes' && itens[1]) itens[1].classList.add('active');
    else if (aba === 'agenda' && itens[2]) itens[2].classList.add('active');

    // Troca a tela
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    const viewAlvo = document.getElementById(`view-${aba}`);
    if (viewAlvo) viewAlvo.classList.add('active');

    // --- CORREÇÃO: Dispara o carregamento ao entrar na aba Agenda ---
    if (aba === 'agenda') {
        // Pequeno delay para garantir que a animação de troca de aba terminou
        setTimeout(() => {
            carregarAgendaVisual();
        }, 50);
    }
}

function carregarPerfil() {
    fetch('../api/api_perfil.php')
        .then(r => r.json())
        .then(data => {
            if (data) {
                configUsuario.nome = data.nome || 'Usuário';
                configUsuario.foto = data.foto || ''; // Salva foto globalmente
                configUsuario.horarios = data.horarios || [];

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
        });
}

window.addEventListener('click', () => {
    document.getElementById('profile-dropdown')?.classList.remove('show');
    document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
    filterMenu?.classList.remove('show');

    const listaSugestoes = document.getElementById('lista-sugestoes');
    if (listaSugestoes) listaSugestoes.style.display = 'none';
});

// ==========================================
// 3. SISTEMA DE LEMBRETES
// ==========================================
let lembretes = [];

function carregarLembretes() {
    fetch('../api/api_lembretes.php')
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

        // --- SEGURANÇA: Aplica escapeHtml no título ---
        div.style.cssText = style;
        div.innerHTML = `
            <div class="lembrete-content">
                <div class="lembrete-icon-wrapper">
                    <i class="fa-regular fa-clock icon-lembrete-lg"></i>
                </div>
                <div class="lembrete-details">
                    <h4>${escapeHtml(l.titulo)}</h4> 
                    <p>Repete a cada <strong>${l.frequencia_valor} ${l.frequencia_tipo}</strong></p>
                </div>
            </div>
            <button class="btn-icon-danger" title="Excluir" onclick="deletarLembrete(${idRef}, ${!!l.idTemp})">
                <i class="fa-regular fa-trash-can icon-trash"></i>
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
    const nowLocal = new Date();
    const localISO = new Date(nowLocal.getTime() - (nowLocal.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');

    const novoLembrete = {
        id: tempId, idTemp: tempId, titulo, frequencia_valor: valor, frequencia_tipo: tipo,
        ultimo_disparo: localISO, ativo: 1
    };

    lembretes.unshift(novoLembrete);
    renderizarLembretes();
    document.getElementById('form-lembrete').reset();

    fetch('../api/api_lembretes.php', {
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

    fetch('../api/api_lembretes.php', {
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
// 5. SISTEMA DE TAREFAS
// ==========================================

function iniciarVerificacaoDePrazos() {
    setInterval(() => {
        const agora = new Date();
        todasTarefas.forEach(t => {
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
    listaEl.innerHTML = '';

    // Filtros e Ordenação
    let ativas = todasTarefas.filter(t => !filaDeletadas.includes(t.id) && !filaDeletadas.includes(t.idTemp));
    ativas = ativas.filter(t => filtrosAtivos.includes(t.status));
    ativas = ordenarTarefas(ativas);

    // Estado Vazio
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

        // --- LÓGICA DO TIMER (CORRIGIDA) ---
        const isRunning = t.timer_status === 'running';

        // Ícones Play/Pause
        const btnIcon = isRunning
            ? '<i class="fa-solid fa-pause"></i>'
            : '<i class="fa-solid fa-play icon-timer-play"></i>';

        const btnClass = isRunning ? 'btn-timer active' : 'btn-timer';
        const displayClass = isRunning ? 'timer-display running' : 'timer-display';

        // CORREÇÃO: Garante que lemos um número válido, senão assume 0
        let segundosExibicao = parseInt(t.tempo_total);
        if (isNaN(segundosExibicao)) segundosExibicao = 0;

        // Se estiver rodando, soma o tempo decorrido desde o último start
        if (isRunning && t.timer_last_start) {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diff = Math.floor((new Date() - start) / 1000);

            if (!isNaN(diff)) {
                segundosExibicao += diff;
            }
        }
        const tempoFormatado = formatarSegundos(segundosExibicao);
        // ------------------------------------

        // Cores e Prazos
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

        // Equipe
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

        // Ação de clique na linha (abre modal)
        li.setAttribute('onclick', `abrirModalVisualizacao('${idRef}', ${isTemp})`);

        // HTML Interno da Linha
        // --- SEGURANÇA: Aplica escapeHtml no título e link ---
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
// 6. MODAIS, EDIÇÃO E COLABORADORES
// ==========================================

function renderizarParticipantesModal() {
    const container = document.getElementById('lista-participantes');
    if (!container) return;

    container.innerHTML = '';

    // 1. Renderiza o DONO (Ajustado com parênteses)
    if (tarefaEmEdicaoDono) {
        const divDono = document.createElement('div');
        divDono.className = 'collaborator-badge is-owner';

        // Define imagem ou placeholder
        let imgHtml = '';
        if (tarefaEmEdicaoDono.foto && tarefaEmEdicaoDono.foto.trim() !== '') {
            imgHtml = `<img src="${tarefaEmEdicaoDono.foto}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                       <div class="colab-placeholder" style="display:none;">${tarefaEmEdicaoDono.nome.charAt(0)}</div>`;
        } else {
            imgHtml = `<div class="colab-placeholder">${tarefaEmEdicaoDono.nome.charAt(0)}</div>`;
        }

        const textoNome = tarefaEmEdicaoDono.sou_dono ? 'Você' : tarefaEmEdicaoDono.nome.split(' ')[0];

        // MUDANÇA AQUI: (Dono) entre parênteses e sem background cinza forte
        divDono.innerHTML = `${imgHtml} ${textoNome} <span style="font-weight:400; opacity:0.7; margin-left:2px;">(Dono)</span>`;

        container.appendChild(divDono);
    }

    // 2. Renderiza os OUTROS PARTICIPANTES
    participantesSelecionados.forEach(u => {
        if (tarefaEmEdicaoDono && parseInt(u.id) === parseInt(tarefaEmEdicaoDono.id)) return;

        const tag = document.createElement('div');
        tag.className = 'collaborator-badge';

        const btnRemover = modoEdicaoAtivo
            ? `<span onclick="removerParticipante(${u.id})" style="cursor:pointer; margin-left:5px; font-weight:bold; color:#ef4444; font-size:16px; line-height:1;">&times;</span>`
            : '';

        let imgHtml = '';
        if (u.foto_url && u.foto_url.trim() !== '') {
            imgHtml = `<img src="${u.foto_url}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                       <div class="colab-placeholder" style="display:none;">${u.nome.charAt(0)}</div>`;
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

    // Controla input de busca de colaboradores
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
        // Se estiver bloqueado, aplicamos uma cor mais suave
        inputTempo.style.background = bloquear ? '#e2e8f0' : '#fff';
    }
}

window.abrirModalCriacao = function () {
    document.getElementById('modal-title').textContent = 'Nova Tarefa';
    document.getElementById('modal-form').reset();
    document.getElementById('task-id').value = '';
    document.getElementById('task-prioridade').value = '1';

    // 1. ESCONDE O TIMER NA CRIAÇÃO (Pois não tem tempo ainda)
    const containerTimer = document.getElementById('container-timer-modal');
    if (containerTimer) containerTimer.style.display = 'none';

    // 2. DEFINE O DONO COMO O USUÁRIO LOGADO
    tarefaEmEdicaoDono = {
        id: window.currentUserId,
        nome: configUsuario.nome || 'Eu',
        foto: configUsuario.foto,
        sou_dono: true
    };

    modoEdicaoAtivo = true;
    alternarCamposBloqueados(false);
    participantesSelecionados = [];

    // Isso vai desenhar o badge "Você (Dono)" imediatamente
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

    // --- Lógica do Dono ---
    tarefaEmEdicaoDono = {
        id: t.usuario_id,
        nome: t.dono_nome || 'Usuário',
        foto: t.dono_foto,
        sou_dono: (parseInt(t.usuario_id) === window.currentUserId) || t.sou_dono
    };

    // --- Lógica do Timer no Modal ---
    const timerBadge = document.getElementById('modal-timer-badge');
    const containerTimer = document.getElementById('container-timer-modal'); // Novo container
    const inputTempo = document.getElementById('task-tempo-manual');
    if (inputTempo) {
        // Usa o valor do banco convertendo para HH:MM
        inputTempo.value = segundosParaHHMM(parseInt(t.tempo_total || 0));
    }

    // 2. Lógica do Badge (Visual para quando está rodando)
    if (timerBadge) {
        if (t.timer_status === 'running') {
            timerBadge.style.display = 'inline-block';
            timerBadge.className = 'status-badge bg-em-andamento'; // Reaproveita estilo
            timerBadge.textContent = 'Rodando...';
            // O loop do timer vai atualizar o texto deste badge se quiser
        } else {
            timerBadge.style.display = 'none';
        }
    }

    if (timerBadge && containerTimer) {
        // Mostra o campo inteiro
        containerTimer.style.display = 'block';
        timerBadge.style.display = 'inline-block';

        let segs = parseInt(t.tempo_total);
        if (isNaN(segs)) segs = 0;

        if (t.timer_status === 'running' && t.timer_last_start) {
            timerBadge.classList.add('running');
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diff = Math.floor((new Date() - start) / 1000);
            if (!isNaN(diff)) segs += diff;
        } else {
            timerBadge.classList.remove('running');
        }
        timerBadge.textContent = '⏱ ' + formatarSegundos(segs);
        timerBadge.dataset.taskId = isTemp ? t.idTemp : t.id;
        timerBadge.dataset.isTemp = isTemp;
    }

    // Preenchimento normal dos campos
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

document.getElementById('modal-form').addEventListener('submit', (e) => {
    e.preventDefault();

    // 1. Identifica qual tarefa estamos mexendo
    const idValue = document.getElementById('task-id').value;

    // Precisamos encontrar a tarefa original na memória para ter um "backup" dos dados
    let isTemp = idValue.startsWith('TEMP_');
    let realId = isTemp ? parseInt(idValue.replace('TEMP_', '')) : parseInt(idValue);

    // Busca a tarefa original na lista (Memória)
    const tarefaOriginal = todasTarefas.find(t => (isTemp ? t.idTemp == realId : t.id == realId));

    // ============================================================
    // LÓGICA DE PROTEÇÃO DO TIMER (O ajuste que evita zerar)
    // ============================================================
    const inputTempoVal = document.getElementById('task-tempo-manual').value;
    let novosSegundos = 0;

    if (inputTempoVal && inputTempoVal.includes(':')) {
        // Cenário A: Usuário digitou algo válido (ex: "01:30")
        novosSegundos = HHMMpoParaSegundos(inputTempoVal);
    } else {
        // Cenário B: Campo vazio, inválido ou apagado sem querer
        // AÇÃO: Resgata o valor que já estava no banco (Fallback)
        novosSegundos = tarefaOriginal ? parseInt(tarefaOriginal.tempo_total || 0) : 0;
    }
    // ============================================================

    // Monta o objeto para salvar
    const participantesIds = participantesSelecionados.map(u => u.id);

    const dados = {
        titulo: document.getElementById('task-titulo').value,
        status: document.getElementById('task-status').value,
        prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
        descricao: document.getElementById('task-descricao').value,
        link: document.getElementById('task-link').value,
        data_prazo: document.getElementById('task-data').value,

        // Novos campos vitais:
        tempo_total: novosSegundos,
        // Mantém o estado do timer (se estava rodando, continua rodando)
        timer_status: tarefaOriginal ? tarefaOriginal.timer_status : 'stopped',
        timer_last_start: tarefaOriginal ? tarefaOriginal.timer_last_start : null,

        participantes: participantesIds
    };

    const dadosCompletosParaUI = { ...dados, participantes: participantesSelecionados };

    // Lógica de Salvar (Novo ou Edição)
    if (!idValue) {
        // --- CRIAÇÃO DE NOVA TAREFA ---
        const nomeDono = configUsuario.nome || 'Eu';
        const fotoDono = configUsuario.foto || '';

        const nova = {
            ...dadosCompletosParaUI,
            idTemp: Date.now(),
            usuario_id: window.currentUserId, // Pode precisar ajustar se usar variável global
            dono_nome: nomeDono,
            dono_foto: fotoDono,
            sou_dono: true
        };

        todasTarefas.push(nova);
        filaNovas.push(nova);
        salvarStorage();
        agendarSync();

    } else {
        // --- EDIÇÃO DE TAREFA EXISTENTE ---
        const index = todasTarefas.findIndex(t => (isTemp ? t.idTemp == realId : t.id == realId));

        if (index !== -1) {
            // Atualiza mantendo propriedades que não mudaram (como ID original)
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

    // --- NOVO: TRAVA DE EXCLUSÃO ---
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == realId : item.id == realId));
    if (!isTemp && t && t.usuario_id && parseInt(t.usuario_id) !== window.currentUserId) {
        alert("Essa tarefa pertence a outro usuário, não é possível excluir. Você pode editá-la e remover os colaboradores!");
        return;
    }
    // -------------------------------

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
            body: JSON.stringify({
                novas: snapshotNovas,
                editadas: snapshotEditadas,
                deletadas: snapshotDeletadas
            })
        });

        if (res.status === 401) {
            alert("Sua sessão expirou. Por favor, faça login novamente.");
            window.location.href = '../auth/login.php';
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
        indicador.textContent = '💤';
        indicador.title = 'Fora do expediente: Notificações de lembretes pausadas.';
    }
}

window.buscarColaboradores = function (termo) {
    const lista = document.getElementById('lista-sugestoes');
    if (!lista) return;

    if (termo.length < 2) {
        lista.style.display = 'none';
        return;
    }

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

                    let imgHtml = '';
                    if (u.foto_url) {
                        imgHtml = `<img src="${u.foto_url}" style="width:24px; height:24px; border-radius:50%" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                                   <div style="width:24px; height:24px; border-radius:50%; background:#ccc; display:none; align-items:center; justify-content:center; font-size:10px;">${u.nome.charAt(0)}</div>`;
                    } else {
                        imgHtml = `<div style="width:24px; height:24px; border-radius:50%; background:#ccc; display:flex; align-items:center; justify-content:center; font-size:10px;">${u.nome.charAt(0)}</div>`;
                    }

                    div.innerHTML = `${imgHtml} <span>${u.nome}</span>`;
                    div.onclick = () => adicionarParticipante(u);
                    lista.appendChild(div);
                });
            } else {
                lista.style.display = 'none';
            }
        });
}

function adicionarParticipante(user) {
    participantesSelecionados.push(user);
    renderizarParticipantesModal();
    const inputBusca = document.getElementById('busca-colab');
    const listaSugestoes = document.getElementById('lista-sugestoes');
    if (inputBusca) inputBusca.value = '';
    if (listaSugestoes) listaSugestoes.style.display = 'none';
}

window.removerParticipante = function (id) {
    participantesSelecionados = participantesSelecionados.filter(u => u.id != id);
    renderizarParticipantesModal();
}

carregarPerfil();
carregarLembretes();

// ==========================================
// 7. INTEGRAÇÃO GOOGLE CALENDAR (FINAL)
// ==========================================
let eventosNotificados = [];

// Garante permissão ao carregar
if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
}

function enviarNotificacaoNativa(titulo, corpo) {
    if (!("Notification" in window)) return;

    if (Notification.permission === "granted") {
        const notif = new Notification(titulo, {
            body: corpo,
            icon: '/assets/img/logo.svg',
            requireInteraction: true // Obriga o usuário a fechar (garante que veja)
        });
        notif.onclick = () => window.focus();
    } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then(permission => {
            if (permission === "granted") {
                enviarNotificacaoNativa(titulo, corpo);
            }
        });
    }
}

// 1. Verificação em Segundo Plano (Notificações)
function checarAgendaGoogle() {
    // Se quiser respeitar horário de trabalho, descomente abaixo:
    // if (!dentroDoHorarioDeTrabalho()) return;

    fetch('../api/api_agenda.php')
        .then(r => r.json())
        .then(eventos => {
            if (eventos.error || !Array.isArray(eventos)) return;

            eventos.forEach(ev => {
                // Notificar APENAS entre 5 minutos e 1 minuto antes
                if (ev.minutos_restantes > 0 && ev.minutos_restantes <= 5) {

                    const eventoKey = `${ev.id}_5min`;

                    if (!eventosNotificados.includes(eventoKey)) {
                        // --- AJUSTE AQUI: Título com nome do evento e Corpo limpo ---
                        enviarNotificacaoNativa(
                            `⏰ ${ev.titulo} começa em ${ev.minutos_restantes} min!`,
                            `Horário: ${ev.inicio}`
                        );

                        eventosNotificados.push(eventoKey);
                    }
                }
            });
        })
        .catch(() => { });
}

// 2. Verificação Visual (Aba Agenda)
function carregarAgendaVisual() {
    const container = document.getElementById('lista-agenda');
    if (!container) return;

    container.innerHTML = `
        <div class="text-center" style="padding:40px; color:#64748b;">
            <div style="margin-bottom:10px; font-size:24px; animation: spin 1s linear infinite; display:inline-block;">⏳</div>
            <p>Buscando compromissos...</p>
        </div>`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    fetch('../api/api_agenda.php', { signal: controller.signal })
        .then(r => r.json())
        .then(eventos => {
            clearTimeout(timeoutId);
            container.innerHTML = '';

            if (eventos.error) {
                let msg = "Erro ao conectar.";
                if (eventos.error === 'token_expired' || eventos.error === 'no_token' || eventos.error === 'refresh_failed') {
                    msg = `Sessão expirada. <a href="logout.php" style="color:#ef4444; text-decoration:underline;">Relogar no Google</a>.`;
                }
                container.innerHTML = `<div style="text-align:center; padding: 20px; color: #ef4444; background: #fee2e2; border-radius: 12px;">${msg}</div>`;
                return;
            }

            if (!Array.isArray(eventos) || eventos.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; padding: 40px; background:white; border-radius:16px;">
                        <i class="fa-regular fa-calendar-check" style="font-size: 32px; color: #cbd5e1; margin-bottom: 15px;"></i>
                        <p style="color: #64748b;">Sem compromissos agendados.</p>
                        <p style="font-size:12px; color:#94a3b8;">Eventos de "Dia Todo" estão ocultos.</p>
                    </div>`;
                return;
            }

            eventos.forEach(ev => {
                let badgeClass = '';
                let badgeText = '';

                // Lógica atualizada baseada no estado retornado pelo PHP
                if (ev.estado === 'encerrado') {
                    badgeClass = 'status-passado';
                    badgeText = 'Encerrado';
                } else if (ev.estado === 'ocorrendo') {
                    badgeClass = 'status-breve'; // Vermelho/Laranja alerta
                    badgeText = 'Acontecendo agora';
                } else {
                    // Futuro
                    badgeClass = 'status-futuro';
                    badgeText = `Em ${ev.minutos_restantes} min`;
                }

                let colorDot = `<span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${ev.cor || '#4f46e5'}; margin-right:6px;"></span>`;

                // Se estiver encerrado, podemos deixar o card um pouco mais transparente (opcional)
                const opacityStyle = ev.estado === 'encerrado' ? 'opacity: 0.6;' : '';

                const div = document.createElement('div');
                div.className = 'evento-card';
                div.title = `Agenda: ${ev.origem}`;
                div.style.cssText = `cursor:pointer; ${opacityStyle}`;
                div.onclick = () => window.open(ev.link, '_blank');

                div.innerHTML = `
        <div class="evento-info">
            <span class="evento-hora">${ev.inicio}</span>
            <span class="evento-titulo">${ev.titulo}</span>
            <span style="font-size:11px; color:#94a3b8; display:flex; align-items:center; margin-top:2px;">
                ${colorDot} ${ev.origem}
            </span>
        </div>
        <div class="evento-status ${badgeClass}">
            ${badgeText}
        </div>
    `;
                container.appendChild(div);
            });
            agendaCarregada = true;
        })
        .catch(err => {
            if (err.name !== 'AbortError') {
                container.innerHTML = '<div class="text-center" style="color:#ef4444; padding:20px;">Não foi possível carregar a agenda.</div>';
            }
        });
}

setInterval(checarAgendaGoogle, 60000);
setTimeout(checarAgendaGoogle, 2000);

const styleSheet = document.createElement("style");
styleSheet.innerText = `@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
document.head.appendChild(styleSheet);

function formatarSegundos(totalSegundos) {
    // PROTEÇÃO: Se vier vazio, nulo ou texto inválido, vira zero
    totalSegundos = parseInt(totalSegundos);
    if (isNaN(totalSegundos)) totalSegundos = 0;

    const h = Math.floor(totalSegundos / 3600);
    const m = Math.floor((totalSegundos % 3600) / 60);
    const s = Math.floor(totalSegundos % 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

window.toggleTimer = function (id, isTemp) {
    const t = todasTarefas.find(item => (isTemp ? item.idTemp == id : item.id == id));
    if (!t) return;

    const agora = new Date();

    if (t.timer_status === 'running') {
        // PAUSAR
        // Calcula o tempo decorrido desde o último start e adiciona ao total
        if (t.timer_last_start) {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            const diffSegundos = Math.floor((agora - start) / 1000);
            t.tempo_total += diffSegundos;
        }
        t.timer_status = 'stopped';
        t.timer_last_start = null;
    } else {
        // INICIAR
        // Se houver outro timer rodando, pausa ele (opcional, estilo Toggl)
        todasTarefas.forEach(other => {
            if (other !== t && other.timer_status === 'running') {
                // Pausa o outro
                if (other.timer_last_start) {
                    const oStart = new Date(other.timer_last_start.replace(' ', 'T'));
                    other.tempo_total += Math.floor((agora - oStart) / 1000);
                }
                other.timer_status = 'stopped';
                other.timer_last_start = null;
                salvarAlteracao(other, !!other.idTemp);
            }
        });

        // Inicia o atual
        t.timer_status = 'running';
        // Ajusta para fuso local ISO string para o banco
        const localISO = new Date(agora.getTime() - (agora.getTimezoneOffset() * 60000)).toISOString().slice(0, 19).replace('T', ' ');
        t.timer_last_start = localISO;
    }

    salvarAlteracao(t, isTemp);
    renderizarLista();
};

// Loop Visual: Atualiza apenas os números na tela a cada segundo (sem salvar no banco)
setInterval(() => {
    const agora = new Date();

    // 1. Atualiza lista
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

    // 2. Atualiza Modal (se estiver aberto com timer rodando)
    const modalTimer = document.getElementById('modal-timer-badge');
    if (modalTimer && modalTimer.style.display !== 'none' && modalTimer.classList.contains('running')) {
        const idAlvo = modalTimer.dataset.taskId;
        const isTemp = modalTimer.dataset.isTemp === 'true';

        const t = todasTarefas.find(item => (isTemp ? item.idTemp == idAlvo : item.id == idAlvo));
        if (t && t.timer_status === 'running') {
            const start = new Date(t.timer_last_start.replace(' ', 'T'));
            let diff = Math.floor((agora - start) / 1000);
            if (isNaN(diff)) diff = 0;

            let total = parseInt(t.tempo_total);
            if (isNaN(total)) total = 0;

            modalTimer.textContent = '⏱ ' + formatarSegundos(total + diff);
        }
    }
}, 1000);

// ==========================================
// 8. GUARDIÃO DE SESSÃO (Heartbeat)
// ==========================================
function verificarSessaoAtiva() {
    // Faz uma requisição leve apenas para checar se retorna 401
    fetch('../api/api_perfil.php', { method: 'HEAD' })
        .then(res => {
            if (res.status === 401) {
                bloquearTelaSessaoExpirada();
            }
        })
        .catch(() => {
            // Ignora erros de rede (offline), foca apenas em 401
        });
}

function bloquearTelaSessaoExpirada() {
    // Evita criar múltiplos overlays se a função for chamada várias vezes
    if (document.getElementById('session-lock-overlay')) return;

    // Pausa timers visuais imediatamente
    todasTarefas.forEach(t => t.timer_status = 'stopped');

    const overlay = document.createElement('div');
    overlay.id = 'session-lock-overlay';

    overlay.innerHTML = `
        <div class="session-lock-card">
            <div class="lock-icon-wrapper">
                <i class="fa-solid fa-lock" style="font-size: 40px;"></i>
            </div>
            
            <h2 class="session-lock-title">Sessão Expirada</h2>
            <p class="session-lock-text">
                Por segurança, sua conexão foi encerrada. <br>
                Clique abaixo para reconectar e continuar.
            </p>
            
            <button onclick="location.reload()" class="btn-primary btn-reconnect">
                Reconectar
            </button>
        </div>
    `;

    document.body.appendChild(overlay);
}

// Verifica a cada 5 minutos
setInterval(verificarSessaoAtiva, 300000);

// Verifica também sempre que a janela ganhar foco (o usuário voltou pra aba)
window.addEventListener('focus', verificarSessaoAtiva);

// ==========================================
// 9. SINCRONIZAÇÃO REVERSA (Evitar Sobrescrita)
// ==========================================

async function carregarDadosRemotos() {
    // Se o usuário estiver com o modal de edição aberto, PAUSA a atualização
    // para não mudar o texto enquanto ele digita.
    const modalAberto = document.getElementById('modal-overlay').style.display === 'flex';
    if (modalAberto && modoEdicaoAtivo) return;

    // Se tiver coisas pendentes para enviar (filaEditadas), não puxe nada agora
    // para evitar conflito. Espere o envio terminar.
    if (filaNovas.length > 0 || filaEditadas.length > 0 || filaDeletadas.length > 0) return;

    try {
        const res = await fetch('../api/get_tarefas.php');
        if (!res.ok) return;

        const tarefasRemotas = await res.json();

        let houveMudanca = false;

        // Atualiza a lista local 'todasTarefas' com os dados frescos do servidor
        // Mapeamos para manter a consistência de tipos (int, array, etc)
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

        // Comparação simples: Se o tamanho mudou ou IDs mudaram, atualiza tudo.
        // (Para um sistema mais refinado, compararíamos item a item, mas isso resolve 90%)

        // Vamos atualizar SOMENTE se não houver interação local ativa
        // Substituímos o array global
        todasTarefas = tarefasProcessadas;

        // Re-renderiza a lista na tela com os dados novos (Ex: Nova descrição)
        renderizarLista();

    } catch (error) {
        console.error("Erro no heartbeat:", error);
    }
}

// Inicia o "Heartbeat" (Batimento) a cada 5 segundos
setInterval(carregarDadosRemotos, 5000);

// ==========================================
// 10. UTILITÁRIOS DE TEMPO (NOVO)
// ==========================================

function segundosParaHHMM(totalSegundos) {
    if (isNaN(totalSegundos) || totalSegundos < 0) return "00:00";
    const h = Math.floor(totalSegundos / 3600);
    const m = Math.floor((totalSegundos % 3600) / 60);
    // Retorna ex: 05:30 ou 120:00
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function HHMMpoParaSegundos(texto) {
    if (!texto || !texto.includes(':')) return 0;
    const partes = texto.split(':');
    if (partes.length !== 2) return 0;

    const h = parseInt(partes[0]);
    const m = parseInt(partes[1]);

    if (isNaN(h) || isNaN(m)) return 0;

    return (h * 3600) + (m * 60);
}

document.addEventListener('DOMContentLoaded', () => {
    // 1. Captura a versão que foi carregada com a página (Snapshot)
    const currentVersion = document.querySelector('meta[name="app-version"]').content;

    // 2. Função para forçar recarregamento (Simula Ctrl+Shift+R)
    window.forceSystemReload = function () {
        // Adiciona um timestamp na URL para ignorar o cache do documento HTML principal
        const url = new URL(window.location.href);
        url.searchParams.set('reloadTime', Date.now());
        window.location.href = url.toString();
        // Nota: Como o PHP adiciona ?v=NOVA_VERSAO nos CSS/JS, 
        // o navegador será obrigado a baixar os novos assets automaticamente.
    };

    // 3. Função de verificação de versão
    function checkSystemVersion() {
        fetch('../api/check_version.php')
            .then(response => response.json())
            .then(data => {
                // Verifica se a versão mudou
                if (data.version && data.version !== currentVersion) {
                    const banner = document.getElementById('update-notification');
                    const notesList = document.getElementById('update-notes-list');

                    if (banner && notesList) {
                        // Limpa a lista atual
                        notesList.innerHTML = '';

                        // Se vieram notas da API, cria os itens
                        if (data.notes && Array.isArray(data.notes)) {
                            data.notes.forEach(nota => {
                                const li = document.createElement('li');
                                li.textContent = nota;
                                notesList.appendChild(li);
                            });
                        } else {
                            // Fallback caso não tenha notas
                            notesList.innerHTML = '<li>Melhorias gerais e correções de bugs.</li>';
                        }

                        // Exibe o modal
                        banner.classList.remove('hidden');
                    }
                }
            })
            .catch(err => console.error('Erro ao verificar versão:', err));
    }

    // 4. Iniciar Polling de Versão (A cada 60 segundos)
    setInterval(checkSystemVersion, 60000);
});