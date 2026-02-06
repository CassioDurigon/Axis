/**
 * AXIS - Application Logic
 * Refactored for Clean Code & Maintainability
 */

// ==========================================
// 1. CONSTANTS & UTILS
// ==========================================
const CONSTANTS = {
    VERSION_CHECK_INTERVAL: 60000,
    SYNC_CHECK_INTERVAL: 30000,
    SYNC_DEBOUNCE: 2000,
    HEARTBEAT_INTERVAL: 30000,
    STORAGE_KEYS: {
        NOVAS: 'filaNovas',
        EDITADAS: 'filaEditadas',
        DELETADAS: 'filaDeletadas',
        LAST_TAB: 'axis_ultima_aba'
    }
};

const Utils = {
    escapeHtml: (unsafe) => {
        if (typeof unsafe !== 'string') return unsafe;
        return unsafe.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    },
    segundosParaHHMM: (totalSegundos) => {
        if (isNaN(totalSegundos) || totalSegundos < 0) return "00:00:00";
        const h = Math.floor(totalSegundos / 3600);
        const m = Math.floor((totalSegundos % 3600) / 60);
        const s = Math.floor(totalSegundos % 60);
        return [h, m, s].map(v => v.toString().padStart(2, '0')).join(':');
    },
    HHMMpoParaSegundos: (texto) => {
        if (!texto || !texto.includes(':')) return 0;
        const parts = texto.split(':').map(Number);
        let h = 0, m = 0, s = 0;
        if (parts.length === 2) [h, m] = parts;
        if (parts.length === 3) [h, m, s] = parts;
        return (h * 3600) + (m * 60) + s;
    },
    hexToRgbaSafe: (hex, alpha) => {
        if (!hex || !/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) return `rgba(79, 70, 229, ${alpha})`;
        let c = hex.substring(1).split('');
        if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
        const num = parseInt(c.join(''), 16);
        return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
    },
    getReadableTextColor: (hex) => {
        if (!hex) return '#1e293b';
        hex = hex.replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        let r = parseInt(hex.substring(0, 2), 16) / 255;
        let g = parseInt(hex.substring(2, 4), 16) / 255;
        let b = parseInt(hex.substring(4, 6), 16) / 255;
        let max = Math.max(r, g, b), min = Math.min(r, g, b);
        let h, s, l = (max + min) / 2;
        if (max === min) { h = s = 0; }
        else {
            let d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = (g - b) / d + (g < b ? 6 : 0); break;
                case g: h = (b - r) / d + 2; break;
                case b: h = (r - g) / d + 4; break;
            }
            h /= 6;
        }
        l = Math.min(l, 0.35); 
        s = Math.max(s, 0.8);  
        return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    },
    formatDateISO: (dateObj) => {
        const offsetMs = dateObj.getTimezoneOffset() * 60000;
        return new Date(dateObj.getTime() - offsetMs).toISOString().slice(0, 19).replace('T', ' ');
    },
    
    getLocalISODate: () => {
        const d = new Date();
        const offsetMs = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offsetMs).toISOString().split('T')[0];
    }
};

// ==========================================
// 2. STATE MANAGEMENT
// ==========================================
const AppState = {
    tarefas: [], // Carregado via init
    filas: {
        novas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.NOVAS)) || [],
        editadas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.EDITADAS)) || [],
        deletadas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.DELETADAS)) || []
    },
    ui: {
        filtrosAtivos: ['Pendente', 'Em andamento', 'Aguardando terceiro'],
        colOrdenacao: 'prioridade',
        ordemAsc: true,
        termoBusca: '',
        modoEdicao: false,
        participantesSelecionados: [],
        tarefaEmEdicaoDono: null,
        agendaCarregada: false,
        notificacoesEnviadas: []
    },
    user: {
        id: window.currentUserId || 0,
        nome: 'Usuário',
        foto: '',
        horarios: [],
        alertas_agenda: '5'
    },
    timers: {
        sync: null,
        agendaUpdate: null
    },
    calendarDate: new Date() // Inicializado corretamente no init
};

// ==========================================
// 3. SERVICES (Domain Logic)
// ==========================================

const SyncService = {
    saveStorage: () => {
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.NOVAS, JSON.stringify(AppState.filas.novas));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.EDITADAS, JSON.stringify(AppState.filas.editadas));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.DELETADAS, JSON.stringify(AppState.filas.deletadas));
    },

    schedule: () => {
        const footer = document.getElementById('status-footer');
        if (footer) footer.textContent = "Sincronizando...";
        if (AppState.timers.sync) clearTimeout(AppState.timers.sync);
        AppState.timers.sync = setTimeout(SyncService.execute, CONSTANTS.SYNC_DEBOUNCE);
    },

    check: () => {
        const { novas, editadas, deletadas } = AppState.filas;
        if (novas.length > 0 || editadas.length > 0 || deletadas.length > 0) {
            SyncService.schedule();
        }
    },

    execute: async () => {
        const { novas, editadas, deletadas } = AppState.filas;
        const footer = document.getElementById('status-footer');

        if (!novas.length && !editadas.length && !deletadas.length) {
            if (footer) footer.textContent = "Sincronizado";
            return;
        }

        // Snapshots
        const snapNovas = [...novas];
        const snapEditadas = [...editadas];
        const snapDeletadas = [...deletadas];

        try {
            const res = await fetch('../core/sync.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ novas: snapNovas, editadas: snapEditadas, deletadas: snapDeletadas })
            });

            if (res.status === 401) {
                alert("Sua sessão expirou.");
                window.location.href = '../auth/login.php';
                return;
            }

            const result = await res.json();
            if (result.status === 'success') {
                // Limpeza segura das filas
                AppState.filas.novas = AppState.filas.novas.filter(t => !snapNovas.map(x => x.idTemp).includes(t.idTemp));
                AppState.filas.deletadas = AppState.filas.deletadas.filter(id => !snapDeletadas.includes(id));
                AppState.filas.editadas = AppState.filas.editadas.filter(t => !snapEditadas.map(x => x.id).includes(t.id));

                // Atualização de IDs temporários para reais
                if (result.novos_ids && result.novos_ids.length > 0) {
                    result.novos_ids.forEach(map => {
                        const task = AppState.tarefas.find(t => t.idTemp == map.temp);
                        if (task) {
                            task.id = parseInt(map.real);
                            delete task.idTemp;
                        }
                    });
                    TaskUI.renderList();
                }

                SyncService.saveStorage();
                if (footer) footer.textContent = "Sincronizado";

                // Se sobrou algo (novas adições durante o sync), agenda de novo
                SyncService.check();
            } else {
                if (footer) footer.textContent = "Erro ao salvar";
            }
        } catch (e) {
            if (footer) footer.textContent = "Offline";
        }
    },

    fetchRemote: async () => {
        // Guard Clauses (Não atualizar se...)
        if (AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') return;
        if (AppState.filas.novas.length > 0 || AppState.filas.editadas.length > 0 || AppState.filas.deletadas.length > 0) return;

        // Check Focus
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

        try {
            const res = await fetch('../api/get_tarefas.php');
            if (!res.ok) return;
            const data = await res.json();

            // Normalize types
            AppState.tarefas = data.map(t => ({
                ...t,
                id: parseInt(t.id),
                prioridade: parseInt(t.prioridade || 99),
                tempo_total: parseInt(t.tempo_total || 0),
                timer_status: t.timer_status || 'stopped',
                participantes: t.participantes || []
            }));

            TaskUI.renderList();
        } catch (error) {
            console.error("Heartbeat error", error);
        }
    }
};

const NotificationService = {
    requestPermission: () => {
        if ("Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission();
        }
    },

    send: (title, body, tag = null) => {
        if (Notification.permission === "granted") {
            new Notification(title, {
                body: body,
                icon: '/assets/img/logo.svg',
                tag: tag,
                requireInteraction: true
            });
        }
    },

    checkDeadlines: () => {
        const agora = new Date();
        AppState.tarefas.forEach(t => {
            if (t.data_prazo && t.status !== 'Concluída') {
                const idRef = t.id || t.idTemp;
                if (!AppState.ui.notificacoesEnviadas.includes(idRef)) {
                    const prazo = new Date(t.data_prazo.replace(' ', 'T'));
                    const diff = prazo - agora;
                    // Venceu ou vence em 2 min
                    if (diff <= 0 && diff > -120000) {
                        NotificationService.send("Axis - Prazo", `A tarefa "${t.titulo}" venceu!`);
                        AppState.ui.notificacoesEnviadas.push(idRef);
                    }
                }
            }
        });
    }
};

// ==========================================
// 4. TASK LOGIC & UI
// ==========================================
const TaskManager = {
    getById: (id, isTemp) => {
        return AppState.tarefas.find(t => (isTemp ? t.idTemp == id : t.id == id));
    },

    update: (tarefa, isTemp) => {
        if (isTemp) {
            const idx = AppState.filas.novas.findIndex(t => t.idTemp == tarefa.idTemp);
            idx !== -1 ? AppState.filas.novas[idx] = tarefa : AppState.filas.novas.push(tarefa);
        } else {
            const idx = AppState.filas.editadas.findIndex(t => t.id == tarefa.id);
            idx !== -1 ? AppState.filas.editadas[idx] = tarefa : AppState.filas.editadas.push(tarefa);
        }
        SyncService.saveStorage();
        SyncService.schedule();
    },

    toggleTimer: (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (!t) return;

        const agora = new Date();

        if (t.timer_status === 'running') {
            // STOP
            if (t.timer_last_start) {
                const start = new Date(t.timer_last_start.replace(' ', 'T'));
                t.tempo_total += Math.floor((agora - start) / 1000);
            }
            t.timer_status = 'stopped';
            t.timer_last_start = null;
        } else {
            // PLAY (Pause others first)
            AppState.tarefas.forEach(other => {
                if (other !== t && other.timer_status === 'running') {
                    if (other.timer_last_start) {
                        const oStart = new Date(other.timer_last_start.replace(' ', 'T'));
                        other.tempo_total += Math.floor((agora - oStart) / 1000);
                    }
                    other.timer_status = 'stopped';
                    other.timer_last_start = null;
                    TaskManager.update(other, !!other.idTemp);
                }
            });
            // Start current
            t.timer_status = 'running';
            t.timer_last_start = Utils.formatDateISO(agora);
        }
        TaskManager.update(t, isTemp);
        TaskUI.renderList();
    },

    delete: () => {
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const t = TaskManager.getById(realId, isTemp);

        // Permission check
        if (!isTemp && t && t.usuario_id && parseInt(t.usuario_id) !== AppState.user.id) {
            alert("Essa tarefa pertence a outro usuário.");
            return;
        }

        if (!confirm("Excluir tarefa?")) return;

        AppState.tarefas = AppState.tarefas.filter(item => (isTemp ? item.idTemp != realId : item.id != realId));

        if (isTemp) {
            AppState.filas.novas = AppState.filas.novas.filter(item => item.idTemp != realId);
        } else {
            if (!AppState.filas.deletadas.includes(realId)) AppState.filas.deletadas.push(realId);
        }

        SyncService.saveStorage();
        TaskUI.renderList();
        SyncService.schedule();
        ModalUI.close();
    }
};

const TaskUI = {
    renderList: () => {
        const listaEl = document.getElementById('lista-tarefas');
        if (!listaEl) return;

        listaEl.innerHTML = '';

        // 1. Filtrar
        let visible = AppState.tarefas
            .filter(t => !AppState.filas.deletadas.includes(t.id)) // Remove deletadas localmente
            .filter(t => AppState.ui.filtrosAtivos.includes(t.status)); // Filtro Status

        // 2. Busca
        if (AppState.ui.termoBusca) {
            visible = visible.filter(t => t.titulo.toLowerCase().includes(AppState.ui.termoBusca));
        }

        // 3. Ordenar
        visible.sort((a, b) => {
            const valA = a[AppState.ui.colOrdenacao];
            const valB = b[AppState.ui.colOrdenacao];
            const res = (typeof valA === 'string')
                ? valA.localeCompare(valB)
                : valA - valB;
            return AppState.ui.ordemAsc ? res : -res;
        });

        // Empty state
        if (visible.length === 0) {
            listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#64748b;">Nenhuma tarefa encontrada.</li>';
            return;
        }

        // Render Rows
        visible.forEach(t => {
            listaEl.appendChild(TaskUI.createRow(t));
        });
    },

    createRow: (t) => {
        const li = document.createElement('li');
        li.className = 'grid-row tarefa-row';
        const idRef = t.id || t.idTemp;
        const isTemp = !!t.idTemp;
        const domId = `row-${idRef}`;
        li.id = domId;

        // Timer Logic
        const isRunning = t.timer_status === 'running';
        let segundos = parseInt(t.tempo_total || 0);
        if (isRunning && t.timer_last_start) {
            const diff = Math.floor((new Date() - new Date(t.timer_last_start.replace(' ', 'T'))) / 1000);
            if (!isNaN(diff)) segundos += diff;
        }

        // Teams
        const collaborators = TaskUI.buildTeamHtml(t);

        // Status Class
        const statusClass = `bg-${t.status.toLowerCase().replace(/ /g, '-').replace(/[^a-z-]/g, 'a')}`;

        // Prazo
        let htmlPrazo = '<span class="link-placeholder">-</span>';
        let classPrazo = '';
        if (t.data_prazo) {
            const d = new Date(t.data_prazo.replace(' ', 'T'));
            htmlPrazo = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            if (d < new Date() && t.status !== 'Concluída') {
                classPrazo = 'prazo-vencido';
                htmlPrazo += ' ⚠️';
            }
        }

        li.onclick = () => window.abrirModalVisualizacao(idRef, isTemp);

        li.innerHTML = `
            <div class="col-prioridade">
                <input type="number" class="input-prioridade" value="${t.prioridade}" 
                    onclick="event.stopPropagation()" 
                    onchange="window.atualizarPrioridade('${idRef}', ${isTemp}, this.value)">
            </div>
            <div class="col-nome tarefa-titulo">${Utils.escapeHtml(t.titulo)}</div>
            <div class="col-timer" onclick="event.stopPropagation()">
                <div class="timer-display ${isRunning ? 'running' : ''}" id="timer-txt-${idRef}">${Utils.segundosParaHHMM(segundos)}</div>
                <button class="btn-timer ${isRunning ? 'active' : ''}" onclick="window.toggleTimer('${idRef}', ${isTemp})">
                    ${isRunning ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play icon-timer-play"></i>'}
                </button>
            </div>
            <div class="col-participantes">${collaborators}</div>
            <div class="col-prazo ${classPrazo}">${htmlPrazo}</div>
            <div class="col-link">
                ${t.link ? `<a href="${Utils.escapeHtml(t.link)}" class="tarefa-link" target="_blank" onclick="event.stopPropagation()">Link ↗</a>` : '<span class="link-placeholder">-</span>'}
            </div>
            <div class="col-status">
                <div class="custom-select-wrapper">
                    <div class="status-badge ${statusClass}" onclick="window.toggleDropdown(event, 'dd-${idRef}', '${domId}')">${t.status}</div>
                    <div id="dd-${idRef}" class="dropdown-options">
                        ${['Pendente', 'Em andamento', 'Aguardando terceiro', 'Concluída'].map(s =>
            `<div class="dropdown-item" onclick="event.stopPropagation(); window.selecionarStatus('${idRef}', ${isTemp}, '${s}')">${s}</div>`
        ).join('')}
                    </div>
                </div>
            </div>
        `;
        return li;
    },

    buildTeamHtml: (t) => {
        let html = '<div class="avatar-stack">';
        // Dono
        if (t.dono_nome) {
            const isMe = parseInt(t.usuario_id) === AppState.user.id;
            const style = isMe ? 'border-color:#4f46e5' : '';
            html += TaskUI.avatarHtml(t.dono_nome, t.dono_foto, style);
        }
        // Participantes
        if (t.participantes) {
            t.participantes.forEach(p => {
                if (parseInt(p.id) !== parseInt(t.usuario_id)) {
                    html += TaskUI.avatarHtml(p.nome, p.foto_url, '');
                }
            });
        }
        return html + '</div>';
    },

    avatarHtml: (nome, foto, style) => {
        if (foto) {
            return `<img src="${foto}" style="${style}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                    <div class="avatar-placeholder" style="display:none; ${style}">${nome.charAt(0)}</div>`;
        }
        return `<div class="avatar-placeholder" style="${style}">${nome.charAt(0)}</div>`;
    }
};

// ==========================================
// 5. MODAL LOGIC
// ==========================================
const ModalUI = {
    openCreate: () => {
        const form = document.getElementById('modal-form');
        form.reset();
        document.getElementById('modal-title').textContent = 'Nova Tarefa';
        document.getElementById('task-id').value = '';
        document.getElementById('task-prioridade').value = '1';
        
        AppState.ui.tarefaEmEdicaoDono = { 
            id: AppState.user.id, 
            nome: AppState.user.nome, 
            foto: AppState.user.foto, 
            sou_dono: true 
        };
        AppState.ui.participantesSelecionados = [];
        AppState.ui.modoEdicao = true;
        
        ModalUI.toggleFields(false);
        ModalUI.renderParticipants();
        ModalUI.setButtons('create');
        
        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) timerBadge.style.display = 'none';

        document.getElementById('modal-overlay').style.display = 'flex';
    },

    openView: (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (!t) return;

        ModalUI.fillData(t, isTemp);
        document.getElementById('modal-title').textContent = 'Detalhes';
        
        AppState.ui.modoEdicao = false;
        ModalUI.toggleFields(true);
        ModalUI.setButtons('view');
        
        document.getElementById('modal-overlay').style.display = 'flex';
    },

    close: () => {
        document.getElementById('modal-overlay').style.display = 'none';
    },

    fillData: (t, isTemp) => {
        // [CORREÇÃO CRÍTICA] Define o ID corretamente extraindo do objeto
        const taskId = isTemp ? t.idTemp : t.id;

        AppState.ui.tarefaEmEdicaoDono = {
            id: t.usuario_id,
            nome: t.dono_nome || 'Usuário',
            foto: t.dono_foto,
            sou_dono: (parseInt(t.usuario_id) === AppState.user.id) || t.sou_dono
        };
        
        // Agora usa a variável taskId definida acima
        document.getElementById('task-id').value = isTemp ? 'TEMP_' + taskId : taskId;
        
        document.getElementById('task-titulo').value = t.titulo;
        document.getElementById('task-status').value = t.status;
        document.getElementById('task-prioridade').value = t.prioridade;
        document.getElementById('task-descricao').value = t.descricao;
        document.getElementById('task-link').value = t.link;
        document.getElementById('task-data').value = t.data_prazo ? t.data_prazo.replace(' ', 'T') : '';
        
        const inputTempo = document.getElementById('task-tempo-manual');
        if (inputTempo) inputTempo.value = Utils.segundosParaHHMM(t.tempo_total || 0);

        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) {
            timerBadge.style.display = 'inline-block';
            let segs = parseInt(t.tempo_total || 0);
            if (t.timer_status === 'running' && t.timer_last_start) {
                timerBadge.classList.add('running');
                const start = new Date(t.timer_last_start.replace(' ', 'T'));
                const diff = Math.floor((new Date() - start) / 1000);
                if (!isNaN(diff)) segs += diff;
                timerBadge.textContent = '⏱ ' + Utils.segundosParaHHMM(segs);
            } else {
                timerBadge.classList.remove('running');
                timerBadge.style.display = 'none';
            }
            timerBadge.dataset.taskId = taskId;
            timerBadge.dataset.isTemp = isTemp;
        }

        AppState.ui.participantesSelecionados = t.participantes || [];
        ModalUI.renderParticipants();
    },

    toggleFields: (blocked) => {
        const fields = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');
        fields.forEach(f => {
            if (f.id !== 'task-id' && f.id !== 'busca-colab') f.disabled = blocked;
        });
        
        const modalBox = document.getElementById('modal-box');
        blocked ? modalBox.classList.remove('editing-mode') : modalBox.classList.add('editing-mode');
        
        const divBusca = document.getElementById('busca-colab');
        if (divBusca) {
            divBusca.style.display = blocked ? 'none' : 'block';
            if(blocked) document.getElementById('lista-sugestoes').style.display = 'none';
        }
        
        const inputTempo = document.getElementById('task-tempo-manual');
        if (inputTempo) inputTempo.style.background = blocked ? 'transparent' : '#fff';
    },

    setButtons: (mode) => {
        const btnDelete = document.getElementById('btn-delete');
        const btnSave = document.getElementById('btn-save');
        const btnEdit = document.getElementById('btn-enable-edit');

        if (mode === 'create' || mode === 'edit') {
            btnDelete.style.display = mode === 'edit' ? 'block' : 'none';
            btnSave.style.display = 'block';
            btnEdit.style.display = 'none';
        } else {
            btnDelete.style.display = 'none';
            btnSave.style.display = 'none';
            btnEdit.style.display = 'block';
        }
    },

    renderParticipants: () => {
        const container = document.getElementById('lista-participantes');
        if (!container) return;
        container.innerHTML = '';
        
        const { tarefaEmEdicaoDono, participantesSelecionados, modoEdicao } = AppState.ui;

        if (tarefaEmEdicaoDono) {
            const div = document.createElement('div');
            div.className = 'collaborator-badge is-owner';
            div.innerHTML = `${TaskUI.avatarHtml(tarefaEmEdicaoDono.nome, tarefaEmEdicaoDono.foto, '')} ${tarefaEmEdicaoDono.sou_dono ? 'Você' : tarefaEmEdicaoDono.nome.split(' ')[0]} <span style="opacity:0.7;margin-left:2px">(Dono)</span>`;
            container.appendChild(div);
        }

        participantesSelecionados.forEach(u => {
            if (tarefaEmEdicaoDono && parseInt(u.id) === parseInt(tarefaEmEdicaoDono.id)) return;
            const div = document.createElement('div');
            div.className = 'collaborator-badge';
            const btnRemove = modoEdicao ? `<span onclick="window.removerParticipante(${u.id})" style="cursor:pointer;margin-left:5px;color:#ef4444;font-weight:bold">&times;</span>` : '';
            div.innerHTML = `${TaskUI.avatarHtml(u.nome, u.foto_url, '')} ${u.nome.split(' ')[0]} ${btnRemove}`;
            container.appendChild(div);
        });
    },

    saveForm: (e) => {
        e.preventDefault();
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const inputTempo = document.getElementById('task-tempo-manual').value;
        let segundos = inputTempo ? Utils.HHMMpoParaSegundos(inputTempo) : 0;

        const original = TaskManager.getById(realId, isTemp);
        
        const newTaskData = {
            titulo: document.getElementById('task-titulo').value,
            status: document.getElementById('task-status').value,
            prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
            descricao: document.getElementById('task-descricao').value,
            link: document.getElementById('task-link').value,
            data_prazo: document.getElementById('task-data').value,
            tempo_total: segundos,
            timer_status: original ? original.timer_status : 'stopped',
            timer_last_start: original ? original.timer_last_start : null,
            participantes: AppState.ui.participantesSelecionados.map(p => ({...p}))
        };

        if (!idVal) {
            const nova = {
                ...newTaskData,
                idTemp: Date.now(),
                usuario_id: AppState.user.id,
                dono_nome: AppState.user.nome,
                dono_foto: AppState.user.foto,
                sou_dono: true,
                participantes: AppState.ui.participantesSelecionados
            };
            AppState.tarefas.push(nova);
            AppState.filas.novas.push(nova);
        } else {
            const idx = AppState.tarefas.findIndex(t => (isTemp ? t.idTemp == realId : t.id == realId));
            if (idx !== -1) {
                AppState.tarefas[idx] = { ...AppState.tarefas[idx], ...newTaskData };
                TaskManager.update(AppState.tarefas[idx], isTemp);
            }
        }

        SyncService.saveStorage();
        SyncService.schedule();
        TaskUI.renderList();
        ModalUI.close();
    }
};

// ==========================================
// 6. AGENDA LOGIC
// ==========================================
const AgendaService = {
    init: () => {
        AppState.calendarDate.setDate(1);
        AgendaService.startUpdateLoop();
        // [FIX] Carrega alertas imediatamente ao iniciar
        AgendaService.checkBackgroundAlerts();
    },

    startUpdateLoop: () => {
        if (AppState.timers.agendaUpdate) clearInterval(AppState.timers.agendaUpdate);

        AppState.timers.agendaUpdate = setInterval(() => {
            const agendaView = document.getElementById('view-agenda');
            if (agendaView && agendaView.style.display !== 'none') {
                AgendaService.loadToday();
            }
            AgendaService.checkBackgroundAlerts();
        }, 60000); 
    },

    loadVisual: () => {
        const container = document.getElementById('calendar-grid-days');
        if (!container) return;
        AgendaService.loadToday();
        AgendaService.loadMonthGrid();
    },

    loadToday: () => {
        const container = document.getElementById('lista-agenda-hoje');
        if (!container) return;
        
        // Data Local para a lista de hoje
        const hojeIso = Utils.getLocalISODate();
        
        fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`)
            .then(r => r.json())
            .then(eventos => {
                if (eventos.error) return;
                AgendaService.renderTodayList(eventos, container);
            })
            .catch(() => {});
    },

    renderTodayList: (eventos, container) => {
        const fragment = document.createDocumentFragment();
        const hojeIso = Utils.getLocalISODate();
        const filtered = eventos.filter(e => e.data_iso === hojeIso);

        if (filtered.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding: 30px; background:#f8fafc; border-radius:12px; border:1px dashed #cbd5e1;">
                    <p style="color:#94a3b8; margin:0; font-size:13px;">Nada para hoje.</p>
                    <button onclick="window.open('https://calendar.google.com')" class="btn-secondary" style="margin-top:10px; font-size:11px;">Abrir Google</button>
                </div>`;
            return;
        }

        filtered.forEach(ev => {
            const div = document.createElement('div');
            div.className = 'evento-card-compact';
            const cor = ev.cor || 'var(--primary)';
            const corTexto = Utils.getReadableTextColor(cor);
            
            div.style.setProperty('--event-color', cor);
            div.onclick = () => window.open(ev.link, '_blank');

            const statusHtml = AgendaService.getStatusBadge(ev, cor, corTexto);
            
            div.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:4px;">
                    <span class="evento-hora-texto" style="color:${ev.estado === 'encerrado' ? 'inherit' : corTexto}">${ev.is_all_day ? 'Dia todo' : ev.inicio}</span>
                    ${statusHtml}
                </div>
                <div class="evento-titulo-texto">${ev.titulo}</div>
                <div style="font-size:11px; color:#94a3b8; margin-top:4px;">${ev.origem || 'Google'}</div>
            `;
            fragment.appendChild(div);
        });

        container.innerHTML = '';
        container.appendChild(fragment);
    },

    calcularMinutosReais: (ev) => {
        if (!ev.data_iso || !ev.inicio) return 0;
        
        const [ano, mes, dia] = ev.data_iso.split('-').map(Number);
        const [hora, min] = ev.inicio.split(':').map(Number);
        
        const dataEvento = new Date(ano, mes - 1, dia, hora, min, 0);
        const agora = new Date();

        const diffMs = dataEvento - agora;
        return Math.ceil(diffMs / 60000);
    },

    getStatusBadge: (ev, cor, corTexto) => {
        if (ev.estado === 'encerrado') return `<span class="badge-encerrado">Encerrado</span>`;
        if (ev.estado === 'ocorrendo') return `<span class="status-badge bg-em-andamento" style="font-size:10px; width:auto; padding:2px 8px;">Agora</span>`;
        
        if (!ev.is_all_day) {
            const minutos = AgendaService.calcularMinutosReais(ev);
            if (minutos <= 0) return `<span class="status-badge bg-em-andamento" style="font-size:10px; width:auto; padding:2px 8px;">Agora</span>`;
            return `<span style="font-size:11px; color:${corTexto}; background:${Utils.hexToRgbaSafe(cor, 0.15)}; padding:2px 8px; border-radius:4px; font-weight:600;">Em ${minutos} min</span>`;
        }
        return '';
    },

    loadMonthGrid: () => {
        const container = document.getElementById('calendar-grid-days');
        const title = document.getElementById('calendar-current-month');
        if (!container) return;

        const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
        if (title) title.textContent = `${months[AppState.calendarDate.getMonth()]} ${AppState.calendarDate.getFullYear()}`;

        container.innerHTML = `<div class="loading-state-calendar"><div class="spinner-calendar"></div><span>Carregando...</span></div>`;

        const y = AppState.calendarDate.getFullYear();
        const m = AppState.calendarDate.getMonth();
        const last = new Date(y, m + 1, 0);

        // [CORREÇÃO CRÍTICA] Construção manual das strings de data para evitar conversão UTC
        // Isso garante que dia 01/Fev seja enviado como 01/Fev e não 31/Jan
        const strStart = `${y}-${String(m + 1).padStart(2, '0')}-01`;
        const strEnd = `${y}-${String(m + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;

        fetch(`../api/api_agenda.php?start=${strStart}&end=${strEnd}`)
            .then(r => r.json())
            .then(eventos => {
                if(eventos.error) throw new Error();
                AgendaService.renderGrid(eventos, container, y, m);
            })
            .catch(() => container.innerHTML = '<div class="text-center text-danger">Erro de conexão.</div>');
    },

    renderGrid: (eventos, container, y, m) => {
        container.innerHTML = '';
        const firstDayIdx = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const totalCells = Math.ceil((firstDayIdx + daysInMonth) / 7) * 7;
        const hoje = new Date();

        for (let i = 0; i < totalCells; i++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-day-cell';
            const dayNum = i - firstDayIdx + 1;

            if (dayNum > 0 && dayNum <= daysInMonth) {
                if (hoje.getFullYear() === y && hoje.getMonth() === m && hoje.getDate() === dayNum) {
                    cell.classList.add('is-today');
                }
                
                cell.innerHTML = `<div class="day-number">${dayNum}</div>`;
                
                const diaIso = `${y}-${String(m + 1).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`;
                eventos.filter(e => e.data_iso === diaIso).forEach(ev => {
                    const dot = document.createElement('div');
                    dot.className = 'cal-event-dot';
                    dot.style.setProperty('--event-color', ev.cor || '#4f46e5');
                    dot.style.backgroundColor = Utils.hexToRgbaSafe(ev.cor || '#4f46e5', 0.15);
                    dot.style.borderLeftColor = ev.cor || '#4f46e5';
                    
                    dot.innerHTML = `<span>${ev.is_all_day ? ev.titulo : ev.inicio + ' ' + ev.titulo}</span>`;
                    
                    const tooltipClass = i < 7 ? 'tooltip-down' : '';
                    const timeTxt = ev.is_all_day ? 'Dia todo' : `${ev.inicio} ${ev.fim ? '- '+ev.fim : ''}`;
                    const tooltip = document.createElement('div');
                    tooltip.className = `custom-event-tooltip ${tooltipClass}`;
                    tooltip.innerHTML = `<div class="tooltip-header">${ev.titulo}</div><div class="tooltip-time">${timeTxt}</div>`;
                    
                    dot.appendChild(tooltip);
                    dot.onclick = (e) => { e.stopPropagation(); window.open(ev.link, '_blank'); };
                    cell.appendChild(dot);
                });
            } else {
                cell.style.background = '#fcfcfc';
            }
            container.appendChild(cell);
        }
    },

    changeMonth: (delta) => {
        AppState.calendarDate.setDate(1);
        AppState.calendarDate.setMonth(AppState.calendarDate.getMonth() + delta);
        AgendaService.loadMonthGrid();
    },

    checkBackgroundAlerts: () => {
        const hojeIso = Utils.getLocalISODate();
        fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`)
            .then(r => r.json())
            .then(evs => {
                if (!Array.isArray(evs)) return;
                const alerts = AppState.user.alertas_agenda ? AppState.user.alertas_agenda.split(',').map(Number) : [5];
                evs.forEach(ev => {
                    const minutosReais = AgendaService.calcularMinutosReais(ev);
                    alerts.forEach(min => {
                        // Tolerância de 1 minuto para garantir o disparo
                        if (minutosReais === min || (minutosReais < min && minutosReais > min - 1)) {
                            const key = `${ev.id}_${min}min_${Utils.getLocalISODate()}`;
                            if (!AppState.ui.notificacoesEnviadas.includes(key)) {
                                NotificationService.send(`⏰ ${ev.titulo}`, `Começa em ${minutosReais} min`);
                                AppState.ui.notificacoesEnviadas.push(key);
                            }
                        }
                    });
                });
            }).catch(()=>{});
    }
};

// ==========================================
// 7. VERSION CONTROL SERVICE (Added Fix)
// ==========================================
const VersionService = {
    init: () => {
        // Pega a versão atual da meta tag no HTML
        const metaVer = document.querySelector('meta[name="app-version"]');
        AppState.currentVersion = metaVer ? metaVer.content : '1.0';

        // Inicia o loop de verificação
        setInterval(VersionService.check, CONSTANTS.VERSION_CHECK_INTERVAL);
    },

    check: () => {
        fetch('../api/check_version.php')
            .then(response => response.json())
            .then(data => {
                // Se a versão do servidor for diferente da carregada
                if (data.version && data.version !== AppState.currentVersion) {
                    VersionService.showNotification(data);
                }
            })
            .catch(() => { /* Falha silenciosa */ });
    },

    showNotification: (data) => {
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
            document.body.classList.add('no-scroll');
        }
    },

    reloadSystem: () => {
        const url = new URL(window.location.href);
        url.searchParams.set('reloadTime', Date.now());
        window.location.href = url.toString();
    }
};

// ==========================================
// 8. FEEDBACK SYSTEM (Novo Módulo)
// ==========================================
const FeedbackUI = {
    init: () => {
        const form = document.getElementById('form-feedback');
        if (form) {
            form.addEventListener('submit', FeedbackUI.submit);
        }
    },

    open: () => {
        const modal = document.getElementById('modal-feedback-overlay');
        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => document.getElementById('msg-feedback')?.focus(), 100);
        }
    },

    close: () => {
        const modal = document.getElementById('modal-feedback-overlay');
        if (modal) {
            modal.style.display = 'none';
            // Reseta o form ao fechar
            setTimeout(() => {
                document.getElementById('form-feedback').reset();
            }, 300);
        }
    },

    // Função Auxiliar para Mostrar Toast
    showToast: (title, message, isError = false) => {
        const toast = document.getElementById('global-toast');
        const titleEl = document.getElementById('toast-title');
        const msgEl = document.getElementById('toast-message');
        const iconContainer = toast.querySelector('.toast-icon-box');
        
        if (!toast) return; // Segurança

        titleEl.textContent = title;
        msgEl.textContent = message;

        if (isError) {
            toast.classList.add('error');
            iconContainer.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
        } else {
            toast.classList.remove('error');
            iconContainer.innerHTML = '<i class="fa-solid fa-check"></i>';
        }

        toast.classList.add('show');

        // Esconde após 4 segundos
        setTimeout(() => {
            toast.classList.remove('show');
        }, 4000);
    },

    submit: async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        const originalText = btn.textContent;
        
        btn.textContent = 'Enviando...';
        btn.disabled = true;
        btn.style.opacity = '0.7';

        const tipo = document.querySelector('input[name="tipo_feedback"]:checked').value;
        const msg = document.getElementById('msg-feedback').value;

        try {
            const res = await fetch('../api/feedback.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tipo: tipo, mensagem: msg })
            });
            
            const data = await res.json();
            
            if (data.status === 'success') {
                // SUCESSO: Toast Bonito
                FeedbackUI.showToast('Feedback Enviado!', 'Uma tarefa foi criada para o administrador.');
                FeedbackUI.close();
            } else {
                // ERRO: Toast de Erro
                FeedbackUI.showToast('Erro ao enviar', (data.error || 'Tente novamente.'), true);
            }
        } catch (err) {
            console.error(err);
            FeedbackUI.showToast('Erro de Conexão', 'Não foi possível contatar o servidor.', true);
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
            btn.style.opacity = '1';
        }
    }
};

// ==========================================
// 9. INITIALIZATION & GLOBAL BINDINGS
// ==========================================

// Version Control
window.forceSystemReload = VersionService.reloadSystem;

// Map global functions for HTML access (onclick="...")
window.toggleSidebar = () => {
    const sb = document.getElementById('sidebar');
    const icon = document.getElementById('toggle-icon');
    if (sb) {
        sb.classList.toggle('closed');
        document.body.classList.toggle('sidebar-closed');
        icon.className = sb.classList.contains('closed') ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
    }
};

window.abrirModalFeedback = FeedbackUI.open;
window.fecharModalFeedback = FeedbackUI.close;

window.toggleProfileMenu = (e) => {
    e.stopPropagation();
    document.getElementById('profile-dropdown')?.classList.toggle('show');
};

window.toggleFilterMenu = (e) => {
    e.stopPropagation();
    document.getElementById('filter-menu')?.classList.toggle('show');
};

window.trocarAba = (aba) => {
    document.querySelectorAll('.view-section').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

    if (aba === 'tarefas') {
        document.getElementById('view-tarefas').style.display = 'block';
        document.getElementById('nav-tarefas').classList.add('active');
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'tarefas');
    } else if (aba === 'agenda') {
        document.getElementById('view-agenda').style.display = 'block';
        document.getElementById('nav-agenda').classList.add('active');
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'agenda');
        if (!AppState.ui.agendaCarregada) {
            AgendaService.loadVisual();
            AppState.ui.agendaCarregada = true;
        }
    }
};

// Task Actions
window.abrirModalCriacao = ModalUI.openCreate;
window.abrirModalVisualizacao = ModalUI.openView;
window.fecharModal = ModalUI.close;
window.ativarModoEdicao = () => {
    AppState.ui.modoEdicao = true;
    document.getElementById('modal-title').textContent = 'Editar Tarefa';
    ModalUI.toggleFields(false);
    ModalUI.setButtons('edit');
};
window.deletarTarefaAtual = TaskManager.delete;
window.toggleTimer = TaskManager.toggleTimer;
window.atualizarPrioridade = (id, isTemp, val) => {
    const t = TaskManager.getById(id, isTemp);
    if (t && t.prioridade !== parseInt(val)) {
        t.prioridade = parseInt(val);
        TaskManager.update(t, isTemp);
        if (AppState.ui.colOrdenacao === 'prioridade') TaskUI.renderList();
    }
};
window.selecionarStatus = (id, isTemp, status) => {
    const t = TaskManager.getById(id, isTemp);
    if (t) {
        t.status = status;
        TaskManager.update(t, isTemp);
        TaskUI.renderList();
    }
};
window.toggleDropdown = (e, ddId, rowId) => {
    e.stopPropagation();
    const dd = document.getElementById(ddId);
    const row = document.getElementById(rowId);

    // Reset others
    document.querySelectorAll('.dropdown-options').forEach(el => { if (el.id !== ddId) el.classList.remove('show'); });
    document.querySelectorAll('.tarefa-row').forEach(el => { if (el.id !== rowId) el.classList.remove('z-active'); });

    dd.classList.toggle('show');
    if (row) row.classList.toggle('z-active', dd.classList.contains('show'));
};

// Filter & Sort
window.toggleFilter = (status, el) => {
    const { filtrosAtivos } = AppState.ui;
    if (filtrosAtivos.includes(status)) {
        AppState.ui.filtrosAtivos = filtrosAtivos.filter(s => s !== status);
        el.classList.remove('active');
    } else {
        AppState.ui.filtrosAtivos.push(status);
        el.classList.add('active');
    }
    TaskUI.renderList();
};
window.alterarOrdenacao = (col) => {
    if (AppState.ui.colOrdenacao === col) AppState.ui.ordemAsc = !AppState.ui.ordemAsc;
    else {
        AppState.ui.colOrdenacao = col;
        AppState.ui.ordemAsc = true;
    }
    // Update Icons UI
    const elPrio = document.getElementById('header-prioridade');
    const elTit = document.getElementById('header-titulo');
    if (elPrio) { elPrio.classList.remove('active'); elPrio.querySelector('.sort-icon').textContent = '⇅'; }
    if (elTit) { elTit.classList.remove('active'); elTit.querySelector('.sort-icon').textContent = '⇅'; }

    const active = document.getElementById(`header-${col}`);
    if (active) {
        active.classList.add('active');
        active.querySelector('.sort-icon').textContent = AppState.ui.ordemAsc ? '▲' : '▼';
    }
    TaskUI.renderList();
};

// Search & Colabs
window.buscarColaboradores = (termo) => {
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
                    if (AppState.ui.participantesSelecionados.find(p => p.id == u.id)) return;
                    const div = document.createElement('div');
                    div.style.cssText = 'padding:8px; cursor:pointer; border-bottom:1px solid #eee; display:flex; align-items:center; gap:8px;';
                    div.innerHTML = `${TaskUI.avatarHtml(u.nome, u.foto_url, 'width:24px;height:24px')} <span>${u.nome}</span>`;
                    div.onclick = () => {
                        AppState.ui.participantesSelecionados.push(u);
                        ModalUI.renderParticipants();
                        document.getElementById('busca-colab').value = '';
                        lista.style.display = 'none';
                    };
                    lista.appendChild(div);
                });
            } else lista.style.display = 'none';
        });
};
window.removerParticipante = (id) => {
    AppState.ui.participantesSelecionados = AppState.ui.participantesSelecionados.filter(u => u.id != id);
    ModalUI.renderParticipants();
};

// Agenda Controls
window.mudarMes = AgendaService.changeMonth;
window.forceSystemReload = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('reloadTime', Date.now());
    window.location.href = url.toString();
};

// --- APP STARTUP ---
document.addEventListener('DOMContentLoaded', () => {
    NotificationService.requestPermission();

    // Load Initial Data from PHP Injection
    if (window.tarefasIniciais) {
        AppState.tarefas = window.tarefasIniciais.map(t => ({
            ...t,
            id: parseInt(t.id),
            prioridade: parseInt(t.prioridade || 99),
            tempo_total: parseInt(t.tempo_total || 0),
            timer_status: t.timer_status || 'stopped',
            participantes: t.participantes || []
        }));
    }

    // Initialize Components
    SyncService.check();
    TaskUI.renderList();
    AgendaService.init();
    VersionService.init();
    FeedbackUI.init();

    // Setup Listeners
    document.getElementById('modal-form')?.addEventListener('submit', ModalUI.saveForm);
    document.getElementById('input-busca-tarefas')?.addEventListener('input', (e) => {
        AppState.ui.termoBusca = e.target.value.toLowerCase();
        TaskUI.renderList();
    });

    // Input Mask for Time
    const inputTempo = document.getElementById('task-tempo-manual');
    if (inputTempo) {
        inputTempo.addEventListener('input', (e) => {
            let v = e.target.value.replace(/\D/g, '');
            if (v.length > 6) v = v.substring(0, 6);
            if (v.length > 4) v = v.replace(/^(\d{2})(\d{2})(\d{0,2})/, '$1:$2:$3');
            else if (v.length > 2) v = v.replace(/^(\d{2})(\d{0,2})/, '$1:$2');
            e.target.value = v;
        });
    }

    // Close menus on outside click
    window.addEventListener('click', () => {
        document.getElementById('profile-dropdown')?.classList.remove('show');
        document.querySelectorAll('.dropdown-options').forEach(el => el.classList.remove('show'));
        document.querySelectorAll('.tarefa-row').forEach(el => el.classList.remove('z-active'));
        document.getElementById('filter-menu')?.classList.remove('show');
        const listaSugestoes = document.getElementById('lista-sugestoes');
        if (listaSugestoes) listaSugestoes.style.display = 'none';
    });

    // Load Last Tab
    const lastTab = localStorage.getItem(CONSTANTS.STORAGE_KEYS.LAST_TAB) || 'tarefas';
    window.trocarAba(lastTab);

    // Load Profile & Reminders
    fetch('../api/api_perfil.php').then(r => r.json()).then(d => {
        if (d) {
            AppState.user = { ...AppState.user, ...d };
            const av = document.getElementById('header-avatar');
            const nm = document.getElementById('header-nome');
            if (nm) nm.textContent = d.nome;
            if (av && d.foto) av.innerHTML = `<img src="${d.foto}" class="avatar-img">`;
        }
    });

    // Start Intervals
    setInterval(SyncService.fetchRemote, CONSTANTS.HEARTBEAT_INTERVAL);
    setInterval(NotificationService.checkDeadlines, 30000);
    setInterval(AgendaService.checkBackgroundAlerts, 60000);
    setInterval(() => {
        // UI Timer Update (Every second)
        const agora = new Date();
        AppState.tarefas.forEach(t => {
            if (t.timer_status === 'running' && t.timer_last_start) {
                const el = document.getElementById(`timer-txt-${t.id || t.idTemp}`);
                if (el) {
                    const diff = Math.floor((agora - new Date(t.timer_last_start.replace(' ', 'T'))) / 1000);
                    const total = (parseInt(t.tempo_total) || 0) + (isNaN(diff) ? 0 : diff);
                    el.textContent = Utils.segundosParaHHMM(total);
                }
            }
        });
        // Modal Timer Update
        const badge = document.getElementById('modal-timer-badge');
        if (badge && badge.classList.contains('running')) {
            const t = TaskManager.getById(badge.dataset.taskId, badge.dataset.isTemp === 'true');
            if (t) {
                const diff = Math.floor((agora - new Date(t.timer_last_start.replace(' ', 'T'))) / 1000);
                badge.textContent = '⏱ ' + Utils.segundosParaHHMM((parseInt(t.tempo_total) || 0) + diff);
            }
        }
    }, 1000);
});