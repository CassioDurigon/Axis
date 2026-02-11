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
        TIME_LOGS: 'filaTimeLogs',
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
// 2. STATE MANAGEMENT (Atualizado)
// ==========================================
const AppState = {
    // ... (mantido)
    ui: {
        filtrosAtivos: ['Pendente', 'Em andamento', 'Aguardando terceiro'],
        filtrosTags: [],
        ocultarTerceiros: false, // NOVO FILTRO
        colOrdenacao: 'prioridade',
        ordemAsc: true,
        termoBusca: '',
        modoEdicao: false,
        participantesSelecionados: [],
        tarefaEmEdicaoDono: null,
        minhaPermissaoAtual: 'dono', // 'dono', 'editor', 'leitor'
        agendaCarregada: false,
        notificacoesEnviadas: []
    },
    // ... (resto mantido)
    tarefas: [],
    userTags: [],
    filas: {
        novas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.NOVAS)) || [],
        editadas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.EDITADAS)) || [],
        deletadas: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.DELETADAS)) || [],
        time_logs: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.TIME_LOGS)) || []
    },
    user: { id: window.currentUserId || 0, nome: 'Usuário', foto: '', horarios: [], alertas_agenda: '5' },
    timers: { sync: null, agendaUpdate: null },
    calendarDate: new Date()
};

// ==========================================
// 3. SERVICES (Domain Logic)
// ==========================================

const SyncService = {
    saveStorage: () => {
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.NOVAS, JSON.stringify(AppState.filas.novas));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.EDITADAS, JSON.stringify(AppState.filas.editadas));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.DELETADAS, JSON.stringify(AppState.filas.deletadas));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.TIME_LOGS, JSON.stringify(AppState.filas.time_logs));
    },

    schedule: () => {
        const footer = document.getElementById('status-footer');
        if (footer) footer.textContent = "Sincronizando...";
        if (AppState.timers.sync) clearTimeout(AppState.timers.sync);
        AppState.timers.sync = setTimeout(SyncService.execute, CONSTANTS.SYNC_DEBOUNCE);
    },

    check: () => {
        const { novas, editadas, deletadas, time_logs } = AppState.filas;
        if (novas.length > 0 || editadas.length > 0 || deletadas.length > 0 || time_logs.length > 0) {
            SyncService.schedule();
        }
    },

    execute: async () => {
        const { novas, editadas, deletadas, time_logs } = AppState.filas;
        const footer = document.getElementById('status-footer');

        // Verifica se há algo em QUALQUER uma das 4 filas
        if (!novas.length && !editadas.length && !deletadas.length && (!time_logs || !time_logs.length)) {
            if (footer) footer.textContent = "Sincronizado";
            return;
        }

        // Tira "foto" (snapshot) do que será enviado para não perder dados novos que entrarem durante o envio
        const snapNovas = [...novas];
        const snapEditadas = [...editadas];
        const snapDeletadas = [...deletadas];
        const snapLogs = time_logs ? [...time_logs] : [];

        if (footer) footer.textContent = "Sincronizando...";

        try {
            const res = await fetch('../core/sync.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    novas: snapNovas,
                    editadas: snapEditadas,
                    deletadas: snapDeletadas,
                    time_logs: snapLogs // Envia os novos logs
                })
            });

            // Tenta ler como texto primeiro para capturar erros fatais do PHP (HTML de erro)
            const text = await res.text();
            let result;
            try {
                result = JSON.parse(text);
            } catch (e) {
                console.error("ERRO FATAL NO BACKEND (PHP):", text);
                if (footer) footer.textContent = "Erro no Servidor";
                return;
            }

            if (res.status === 401) {
                alert("Sessão expirada. Faça login novamente.");
                window.location.href = '../auth/login.php';
                return;
            }

            if (result.status === 'success') {
                // === LIMPEZA DAS FILAS (Sucesso) ===

                // Remove apenas os itens que estavam no snapshot (mantém os que foram adicionados durante o sync)
                AppState.filas.novas = AppState.filas.novas.filter(t => !snapNovas.map(x => x.idTemp).includes(t.idTemp));
                AppState.filas.deletadas = AppState.filas.deletadas.filter(id => !snapDeletadas.includes(id));
                AppState.filas.editadas = AppState.filas.editadas.filter(t => !snapEditadas.map(x => x.id).includes(t.id));

                // Limpa logs enviados (filtra pelo índice ou quantidade enviada)
                if (AppState.filas.time_logs) {
                    AppState.filas.time_logs = AppState.filas.time_logs.filter((l, i) => i >= snapLogs.length);
                }

                // === ATUALIZAÇÃO DE IDs (Temp -> Real) ===
                if (result.novos_ids && result.novos_ids.length > 0) {
                    result.novos_ids.forEach(map => {
                        // Atualiza na lista visual
                        const task = AppState.tarefas.find(t => t.idTemp == map.temp);
                        if (task) {
                            task.id = parseInt(map.real);
                            delete task.idTemp;
                        }
                        // Atualiza na fila de editadas se houver pendência lá
                        const editPending = AppState.filas.editadas.find(t => t.idTemp == map.temp);
                        if (editPending) {
                            editPending.id = parseInt(map.real);
                            delete editPending.idTemp;
                        }
                    });
                    TaskUI.renderList();
                }

                // Salva o estado limpo e atualiza UI
                SyncService.saveStorage();
                if (footer) footer.textContent = "Sincronizado";

                // Atualiza Dashboard se estiver visível
                if (document.getElementById('view-dashboard').style.display !== 'none') {
                    DashboardService.load();
                }

                // Chama recursivamente caso tenha sobrado algo nas filas
                SyncService.check();
            } else {
                console.error("Erro lógico no Sync:", result);
                if (footer) footer.textContent = "Erro ao salvar";
            }
        } catch (e) {
            console.error("Erro de Rede:", e);
            if (footer) footer.textContent = "Offline";
        }
    },

    fetchRemote: async () => {
        // Bloqueia atualização se estiver editando ou com filas pendentes
        if (AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') return;
        if (AppState.filas.novas.length > 0 || AppState.filas.editadas.length > 0 || AppState.filas.deletadas.length > 0) return;

        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

        try {
            const res = await fetch('../api/get_tarefas.php');
            if (!res.ok) return;
            const data = await res.json();

            // Detecta se a API retornou o novo formato {tarefas, user_tags} ou o antigo array
            const listaTarefas = Array.isArray(data) ? data : (data.tarefas || []);

            // Atualiza a lista mestre de tags do usuário (usada no ModalUI.renderTagsSelection)
            AppState.userTags = Array.isArray(data) ? [] : (data.user_tags || []);
            FilterUI.render();

            // Mapeia as tarefas e garante que o array 'tags' exista
            AppState.tarefas = listaTarefas.map(t => ({
                ...t,
                id: parseInt(t.id),
                prioridade: parseInt(t.prioridade || 99),
                meu_tempo: parseInt(t.meu_tempo || 0),
                meu_timer_status: t.meu_timer_status || 'stopped',
                meu_timer_last_start: t.meu_timer_last_start,
                participantes: t.participantes || [],
                tags: t.tags || [] // Garante array vazio se não houver tags
            }));

            TaskUI.renderList();
        } catch (error) {
            console.error("Heartbeat error", error);
        }
    }
};

const DashboardService = {
    load: async () => {
        try {
            const res = await fetch('../api/dashboard_stats.php');
            const data = await res.json();
            DashboardUI.render(data);
        } catch (e) {
            console.error("Erro dashboard", e);
        }
    }
};

const DashboardUI = {
    render: (data) => {
        // Função Auxiliar: Formata segundos para HH:MM
        // Ex: 3660s -> "01:01"
        const toHHMM = (segs) => {
            if (!segs || isNaN(segs)) return "00:00";
            const h = Math.floor(segs / 3600);
            const m = Math.floor((segs % 3600) / 60);
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        };

        // 1. KPI: Concluídas na Semana
        // Garante que mostre 0 se vier null/undefined
        document.getElementById('kpi-concluidas-semana').textContent = data.conclusao.concluidas_semana || 0;

        // 2. KPI: Tempo Focado (Hoje / Semana / Total)
        // Usa o objeto 'tempo' que criamos na API
        if (data.tempo) {
            document.getElementById('kpi-tempo-hoje').textContent = toHHMM(data.tempo.hoje);
            document.getElementById('kpi-tempo-semana').textContent = toHHMM(data.tempo.semana);
            document.getElementById('kpi-tempo-total').textContent = toHHMM(data.tempo.total);
        } else {
            // Fallback caso a API antiga ainda esteja em cache
            document.getElementById('kpi-tempo-total').textContent = toHHMM(data.tempo_total || 0);
        }

        // 3. KPI: Alta Prioridade
        // Filtra onde prioridade == 1
        const altaPrio = data.por_prioridade.find(p => p.prioridade == 1);
        document.getElementById('kpi-alta-prio').textContent = altaPrio ? altaPrio.qtd : 0;
        // O tooltip (title="...") já está no HTML, não precisa injetar via JS aqui.

        // 4. Gráfico de Barras (Últimos 7 dias)
        const chartContainer = document.getElementById('chart-week-bars');
        chartContainer.innerHTML = '';

        // Gera labels para os últimos 7 dias
        const labels = [];
        const today = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            labels.push(d.toISOString().split('T')[0]);
        }

        // Define escala máxima (mínimo de 5 para o gráfico não ficar feio se tiver poucos dados)
        const maxVal = Math.max(...data.grafico_semana.map(d => d.qtd), 5);

        labels.forEach(dateStr => {
            // Busca se tem dados para este dia
            const diaData = data.grafico_semana.find(d => d.dia === dateStr);
            const qtd = diaData ? parseInt(diaData.qtd) : 0;
            const heightPct = (qtd / maxVal) * 100;
            const diaMes = dateStr.split('-')[2] + '/' + dateStr.split('-')[1];

            const barHtml = `
                <div class="bar-group">
                    <span class="bar-value" style="opacity:${qtd > 0 ? 1 : 0}">${qtd}</span>
                    <div class="bar" style="height:${heightPct}%"></div>
                    <span class="bar-label">${diaMes}</span>
                </div>
            `;
            chartContainer.innerHTML += barHtml;
        });

        // 5. Lista de Prazos Imediatos
        const list = document.getElementById('dashboard-deadline-list');
        list.innerHTML = '';

        if (!data.proximos_prazos || data.proximos_prazos.length === 0) {
            list.innerHTML = '<li style="text-align:center; color:#94a3b8; padding:20px; font-size:13px;">Tudo em dia! 🎉</li>';
        } else {
            data.proximos_prazos.forEach(t => {
                // Tratamento seguro de data para evitar erro no Safari/Firefox
                const dateObj = new Date(t.data_prazo.replace(' ', 'T'));
                const dia = String(dateObj.getDate()).padStart(2, '0');
                // Mês abreviado (jan, fev...)
                const mes = dateObj.toLocaleString('pt-BR', { month: 'short' }).replace('.', '');

                // Cálculo de dias restantes
                const diffTime = dateObj - new Date();
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                let prazoTexto = diffDays < 0 ? 'Venceu!' : (diffDays === 0 ? 'Vence Hoje' : (diffDays === 1 ? 'Amanhã' : `Em ${diffDays} dias`));
                let prazoClass = diffDays < 0 ? 'text-danger' : (diffDays === 0 ? 'text-warning' : '');

                list.innerHTML += `
                    <li class="deadline-item" onclick="window.abrirModalVisualizacao(${t.id}, false)" style="cursor:pointer">
                        <div style="display:flex; align-items:center">
                            <div class="deadline-date-box">
                                <span class="deadline-day">${dia}</span>
                                <span class="deadline-month">${mes}</span>
                            </div>
                            <div class="deadline-info">
                                <h5>${Utils.escapeHtml(t.titulo)}</h5>
                                <p class="${prazoClass}">${prazoTexto}</p>
                            </div>
                        </div>
                        <span class="status-badge" style="width:auto; font-size:10px; background:#f1f5f9; color:#64748b">${t.status}</span>
                    </li>
                `;
            });
        }
    }
};

// ==========================================
// 4. TASK LOGIC & UI (Atualizado)
// ==========================================
const TaskManager = {
    // ... (getById igual) ...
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
        if (typeof t.meu_tempo === 'undefined') t.meu_tempo = 0;
        const agora = new Date();

        if (t.meu_timer_status === 'running') {
            // --- PARANDO O TIMER (CRIAR LOG) ---
            if (t.meu_timer_last_start) {
                const start = new Date(t.meu_timer_last_start.replace(' ', 'T'));
                const diff = Math.floor((agora - start) / 1000);

                if (diff > 0) {
                    t.meu_tempo += diff;
                    // Cria log para o dashboard
                    AppState.filas.time_logs.push({
                        tarefa_id: t.id || null, // Se for temp, o backend ignora por segurança ou sync corrige
                        segundos: diff,
                        data_criacao: Utils.formatDateISO(agora)
                    });
                }
            }
            t.meu_timer_status = 'stopped';
            t.meu_timer_last_start = null;
        } else {
            // --- INICIANDO TIMER ---
            // Para outros timers
            AppState.tarefas.forEach(other => {
                if (other !== t && other.meu_timer_status === 'running') {
                    if (other.meu_timer_last_start) {
                        const oStart = new Date(other.meu_timer_last_start.replace(' ', 'T'));
                        const oDiff = Math.floor((agora - oStart) / 1000);
                        if (oDiff > 0) {
                            other.meu_tempo += oDiff;
                            // Cria log para o outro timer também
                            AppState.filas.time_logs.push({
                                tarefa_id: other.id || null,
                                segundos: oDiff,
                                data_criacao: Utils.formatDateISO(agora)
                            });
                        }
                    }
                    other.meu_timer_status = 'stopped';
                    other.meu_timer_last_start = null;
                    TaskManager.update(other, !!other.idTemp);
                }
            });
            t.meu_timer_status = 'running';
            t.meu_timer_last_start = Utils.formatDateISO(agora);
        }
        TaskManager.update(t, isTemp);
        TaskUI.renderList();
    },

    delete: () => { /* ...Código original... */
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const t = TaskManager.getById(realId, isTemp);

        // Permission check
        if (!isTemp && t && t.usuario_id && parseInt(t.usuario_id) !== AppState.user.id) {
            alert("Apenas o dono pode excluir esta tarefa.");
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

        let visible = AppState.tarefas
            .filter(t => !AppState.filas.deletadas.includes(t.id))
            .filter(t => AppState.ui.filtrosAtivos.includes(t.status));

        // Filtro: Ocultar Terceiros
        if (AppState.ui.ocultarTerceiros) {
            visible = visible.filter(t => t.sou_dono === true || parseInt(t.usuario_id) === AppState.user.id);
        }

        // NOVO: Filtro por Tags
        if (AppState.ui.filtrosTags && AppState.ui.filtrosTags.length > 0) {
            visible = visible.filter(t => {
                // Se a tarefa não tem tags, esconde
                if (!t.tags || t.tags.length === 0) return false;

                // Verifica se a tarefa tem ALGUMA das tags selecionadas (Lógica OR)
                return t.tags.some(tag => AppState.ui.filtrosTags.includes(parseInt(tag.id)));
            });
        }

        // Filtro: Busca Texto
        if (AppState.ui.termoBusca) {
            visible = visible.filter(t => t.titulo.toLowerCase().includes(AppState.ui.termoBusca));
        }

        // Ordenação
        visible.sort((a, b) => {
            let valA, valB;
            if (AppState.ui.colOrdenacao === 'tag') {
                valA = (a.tags && a.tags.length > 0) ? a.tags[0].nome.toLowerCase() : 'zzz';
                valB = (b.tags && b.tags.length > 0) ? b.tags[0].nome.toLowerCase() : 'zzz';
            } else {
                valA = a[AppState.ui.colOrdenacao];
                valB = b[AppState.ui.colOrdenacao];
            }
            const res = (typeof valA === 'string') ? valA.localeCompare(valB) : valA - valB;
            return AppState.ui.ordemAsc ? res : -res;
        });

        if (visible.length === 0) {
            listaEl.innerHTML = '<li style="text-align:center; padding:60px 20px; color:#64748b;">Nenhuma tarefa encontrada com estes filtros.</li>';
            return;
        }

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

        const isRunning = t.meu_timer_status === 'running';
        let segundos = parseInt(t.meu_tempo || 0);

        if (isRunning && t.meu_timer_last_start) {
            const diff = Math.floor((new Date() - new Date(t.meu_timer_last_start.replace(' ', 'T'))) / 1000);
            if (!isNaN(diff)) segundos += diff;
        }

        const collaborators = TaskUI.buildTeamHtml(t);
        const statusClass = `bg-${t.status.toLowerCase().replace(/ /g, '-').replace(/[^a-z-]/g, 'a')}`;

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

        const podeEditarStatus = t.sou_dono || t.minha_permissao === 'editor';
        const onclickStatus = podeEditarStatus ? `window.toggleDropdown(event, 'dd-${idRef}', '${domId}')` : '';
        const cursorStatus = podeEditarStatus ? 'cursor:pointer' : 'cursor:default; opacity:0.8';

        // --- GERAÇÃO HTML DA TAG ---
        let htmlTag = '<span class="link-placeholder">-</span>';
        if (t.tags && t.tags.length > 0) {
            const tag = t.tags[0];
            // Renderiza estilo badge/chip
            htmlTag = `<span style="background:${Utils.hexToRgbaSafe(tag.cor, 0.2)}; color:${Utils.getReadableTextColor(tag.cor)}; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:600; border:1px solid ${tag.cor}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:90px; display:inline-block; vertical-align:middle;">${tag.nome}</span>`;

            if (t.tags.length > 1) {
                htmlTag += `<span style="font-size:10px; color:#94a3b8; margin-left:4px; vertical-align:middle;">+${t.tags.length - 1}</span>`;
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
            
            <div class="col-tag" style="text-align:center;">${htmlTag}</div>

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
                    <div class="status-badge ${statusClass}" style="${cursorStatus}" onclick="${onclickStatus}">${t.status}</div>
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

    // ... (buildTeamHtml igual) ...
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
            // CORREÇÃO: Adicionado 'border-radius: 50%;' ao estilo inline da imagem
            return `<img src="${foto}" style="${style} border-radius: 50%;" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
                    <div class="avatar-placeholder" style="display:none; ${style}">${nome.charAt(0)}</div>`;
        }
        // O placeholder já recebe arredondamento via CSS (.avatar-placeholder), não precisa mexer aqui.
        return `<div class="avatar-placeholder" style="${style}">${nome.charAt(0)}</div>`;
    }
};

const FilterUI = {
    render: () => {
        const container = document.getElementById('filter-tags-container');
        if (!container) return;

        if (!AppState.userTags || AppState.userTags.length === 0) {
            container.innerHTML = '<span style="font-size:11px; color:#cbd5e1; padding:0 5px;">Nenhuma tag criada</span>';
            return;
        }

        container.innerHTML = '';

        AppState.userTags.forEach(tag => {
            const isActive = AppState.ui.filtrosTags.includes(parseInt(tag.id));
            const el = document.createElement('div');
            el.className = `filter-tag-item ${isActive ? 'active' : ''}`;

            // Estilo dinâmico baseado na cor da tag
            const bgColor = isActive ? tag.cor : Utils.hexToRgbaSafe(tag.cor, 0.15);
            const txtColor = isActive ? '#fff' : Utils.getReadableTextColor(tag.cor);

            el.style.backgroundColor = bgColor;
            el.style.color = txtColor;
            if (!isActive) el.style.border = `1px solid ${tag.cor}`; // Borda colorida quando inativo

            el.textContent = tag.nome;

            el.onclick = (e) => {
                e.stopPropagation(); // Não fecha o menu
                FilterUI.toggle(tag.id);
            };

            container.appendChild(el);
        });
    },

    toggle: (tagId) => {
        const id = parseInt(tagId);
        const idx = AppState.ui.filtrosTags.indexOf(id);

        if (idx > -1) {
            AppState.ui.filtrosTags.splice(idx, 1); // Remove
        } else {
            AppState.ui.filtrosTags.push(id); // Adiciona
        }

        FilterUI.render(); // Atualiza visual dos botões
        TaskUI.renderList(); // Atualiza a lista de tarefas
    }
};

// ==========================================
// 5. MODAL LOGIC (Atualizado - Permissões)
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
        AppState.ui.minhaPermissaoAtual = 'dono';
        AppState.ui.participantesSelecionados = [];
        AppState.ui.modoEdicao = true;

        ModalUI.toggleFields(false); // Desbloqueia tudo
        ModalUI.renderParticipants();
        ModalUI.setButtons('create');

        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) timerBadge.style.display = 'none';

        document.getElementById('modal-overlay').style.display = 'flex';
        ModalUI.renderTagsSelection([]);
    },

    renderTagsSelection: (tagsDaTarefa = []) => {
        const container = document.getElementById('modal-tags-selection');
        if (!container) return;

        if (!AppState.userTags || AppState.userTags.length === 0) {
            container.innerHTML = '<span style="font-size:12px; color:#94a3b8;">Nenhuma tag criada no perfil.</span>';
            return;
        }

        container.innerHTML = '';
        // Cria lista de IDs que a tarefa já possui
        const idsSelecionados = tagsDaTarefa.map(t => parseInt(t.id));

        AppState.userTags.forEach(tag => {
            const isSelected = idsSelecionados.includes(parseInt(tag.id));
            const el = document.createElement('div');

            // Estilo "Chip" selecionável
            el.className = 'tag-option-chip';
            el.style.cssText = `
                cursor: pointer; padding: 5px 10px; border-radius: 20px; font-size: 12px; font-weight: 600;
                border: 1px solid ${isSelected ? tag.cor : '#e2e8f0'};
                background: ${isSelected ? tag.cor : 'white'};
                color: ${isSelected ? '#fff' : '#64748b'};
                transition: all 0.2s;
            `;
            el.textContent = tag.nome;

            el.onclick = () => {
                // Toggle visual simples (a lógica real de envio varre o DOM ou mantém estado)
                el.dataset.selected = el.dataset.selected === 'true' ? 'false' : 'true';
                const selected = el.dataset.selected === 'true';
                el.style.background = selected ? tag.cor : 'white';
                el.style.color = selected ? '#fff' : '#64748b';
                el.style.borderColor = selected ? tag.cor : '#e2e8f0';
            };

            // Marca estado inicial no dataset
            el.dataset.selected = isSelected ? 'true' : 'false';
            el.dataset.tagId = tag.id;

            container.appendChild(el);
        });
    },

    openView: (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (!t) return;

        // CORREÇÃO: Reseta o modo de edição ANTES de desenhar a tela
        AppState.ui.modoEdicao = false;

        // Agora sim preenche os dados (o renderParticipants vai ler 'false' e não mostrará o X)
        ModalUI.fillData(t, isTemp);

        document.getElementById('modal-title').textContent = 'Detalhes';
        ModalUI.toggleFields(true); // Bloqueia tudo
        ModalUI.setButtons('view');

        document.getElementById('modal-overlay').style.display = 'flex';
    },

    close: () => {
        document.getElementById('modal-overlay').style.display = 'none';
    },

    fillData: (t, isTemp) => {
        const taskId = isTemp ? t.idTemp : t.id;

        AppState.ui.tarefaEmEdicaoDono = {
            id: t.usuario_id,
            nome: t.dono_nome || 'Usuário',
            foto: t.dono_foto,
            sou_dono: (parseInt(t.usuario_id) === AppState.user.id) || t.sou_dono
        };

        // Define a permissão atual baseada no dado vindo do banco
        AppState.ui.minhaPermissaoAtual = t.sou_dono ? 'dono' : (t.minha_permissao || 'leitor');

        document.getElementById('task-id').value = isTemp ? 'TEMP_' + taskId : taskId;
        document.getElementById('task-titulo').value = t.titulo;
        document.getElementById('task-status').value = t.status;
        document.getElementById('task-prioridade').value = t.prioridade;
        document.getElementById('task-descricao').value = t.descricao;
        document.getElementById('task-link').value = t.link;
        document.getElementById('task-data').value = t.data_prazo ? t.data_prazo.replace(' ', 'T') : '';

        // *** AJUSTE AQUI: Lendo o MEU tempo pessoal, não o total da tarefa ***
        const inputTempo = document.getElementById('task-tempo-manual');
        const meuTempoAtual = parseInt(t.meu_tempo || 0);

        if (inputTempo) {
            inputTempo.value = Utils.segundosParaHHMM(meuTempoAtual);
        }

        // *** AJUSTE AQUI: Badge do Timer agora olha para o MEU status ***
        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) {
            timerBadge.style.display = 'inline-block';
            let segs = meuTempoAtual;

            // Verifica se o MEU timer está rodando
            if (t.meu_timer_status === 'running' && t.meu_timer_last_start) {
                timerBadge.classList.add('running');

                const start = new Date(t.meu_timer_last_start.replace(' ', 'T'));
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
        ModalUI.renderTagsSelection(t.tags || []);
    },

    // LÓGICA CRÍTICA DE PERMISSÃO
    // static/app.js - Substitua a função ModalUI.toggleFields
    toggleFields: (blocked) => {
        const { minhaPermissaoAtual } = AppState.ui;
        const modalBox = document.getElementById('modal-box');
        const form = document.getElementById('modal-form');

        // 1. Lógica do Banner de Aviso (NOVO)
        const bannerId = 'perm-alert-banner';
        let banner = document.getElementById(bannerId);

        // Cria o banner se não existir
        if (!banner) {
            banner = document.createElement('div');
            banner.id = bannerId;
            banner.style.cssText = 'background:#eff6ff; color:#1e40af; padding:12px; border-radius:8px; font-size:13px; margin-bottom:15px; border:1px solid #dbeafe; display:none; line-height: 1.4;';
            form.insertBefore(banner, form.firstChild);
        }

        // Exibe mensagem se estiver editando e não for dono
        if (!blocked && minhaPermissaoAtual !== 'dono') {
            const role = minhaPermissaoAtual.charAt(0).toUpperCase() + minhaPermissaoAtual.slice(1);
            banner.innerHTML = `<i class="fa-solid fa-circle-info" style="margin-right:5px"></i> <strong>Você é ${role}.</strong><br>Para alterar título, prazo ou adicionar colaboradores, contate o proprietário.`;
            banner.style.display = 'block';
        } else {
            banner.style.display = 'none';
        }

        // 2. Lógica de Bloqueio de Campos (Mantida)
        const fieldsOwnerOnly = ['task-titulo', 'task-data', 'task-link', 'busca-colab', 'task-status'];
        const fieldsEditor = ['task-descricao'];
        const fieldsPersonal = ['task-prioridade'];

        const allInputs = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');

        allInputs.forEach(f => {
            if (f.id === 'task-id') return;

            if (blocked) {
                f.disabled = true;
            } else {
                if (fieldsPersonal.includes(f.id)) {
                    f.disabled = false;
                } else if (minhaPermissaoAtual === 'dono') {
                    f.disabled = false;
                } else if (minhaPermissaoAtual === 'editor') {
                    f.disabled = !fieldsEditor.includes(f.id);
                } else {
                    f.disabled = true;
                }
            }
        });

        blocked ? modalBox.classList.remove('editing-mode') : modalBox.classList.add('editing-mode');

        const divBusca = document.getElementById('container-busca-colab');
        if (divBusca) {
            const showBusca = !blocked && minhaPermissaoAtual === 'dono';
            divBusca.style.display = showBusca ? 'block' : 'none';
            if (!showBusca) document.getElementById('lista-sugestoes').style.display = 'none';
        }

        const inputTempo = document.getElementById('task-tempo-manual');
        if (inputTempo) inputTempo.style.background = blocked ? 'transparent' : '#fff';
    },

    renderParticipants: () => {
        const container = document.getElementById('lista-participantes');
        if (!container) return;
        container.innerHTML = '';

        const { tarefaEmEdicaoDono, participantesSelecionados, modoEdicao, minhaPermissaoAtual } = AppState.ui;
        // Eu só posso remover participantes se eu for o DONO e estiver editando
        const souDonoDaTarefa = minhaPermissaoAtual === 'dono';
        const meuId = AppState.user.id; // Pega meu ID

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

            // CORREÇÃO: Permite remover se for Dono OU se for o próprio usuário (Sair da tarefa)
            const ehVoce = parseInt(u.id) === parseInt(meuId);
            const podeRemover = (modoEdicao && (souDonoDaTarefa || ehVoce));

            const btnRemove = podeRemover ? `<span onclick="window.removerParticipante(${u.id})" style="cursor:pointer;margin-left:5px;color:#ef4444;font-weight:bold" title="${ehVoce ? 'Sair da tarefa' : 'Remover'}">&times;</span>` : '';

            // Seletor de permissão (Só dono vê e edita)
            let selectPermissao = '';
            if (souDonoDaTarefa && modoEdicao) {
                const p = u.permissao || 'editor';
                selectPermissao = `
                    <select class="mini-select-perm" onchange="window.alterarPermissaoColab(${u.id}, this.value)" onclick="event.stopPropagation()">
                        <option value="editor" ${p === 'editor' ? 'selected' : ''}>Editor</option>
                        <option value="leitor" ${p === 'leitor' ? 'selected' : ''}>Leitor</option>
                    </select>
                `;
            }

            div.innerHTML = `${TaskUI.avatarHtml(u.nome, u.foto_url, '')} ${u.nome.split(' ')[0]} ${selectPermissao} ${btnRemove}`;
            container.appendChild(div);
        });
    },


    saveForm: (e) => {
        e.preventDefault();
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const inputTempo = document.getElementById('task-tempo-manual').value;
        let segundosPessoais = inputTempo ? Utils.HHMMpoParaSegundos(inputTempo) : 0;
        const original = idVal ? TaskManager.getById(realId, isTemp) : null;

        const titulo = document.getElementById('task-titulo').value;
        const status = document.getElementById('task-status').value;

        // --- COLETA DOS IDs DAS TAGS SELECIONADAS ---
        const tagsChips = document.querySelectorAll('#modal-tags-selection .tag-option-chip');
        const selectedTagIds = Array.from(tagsChips)
            .filter(el => el.dataset.selected === 'true')
            .map(el => parseInt(el.dataset.tagId));
        // --------------------------------------------

        const newTaskData = {
            titulo: titulo,
            status: status,
            prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
            descricao: document.getElementById('task-descricao').value,
            link: document.getElementById('task-link').value,
            data_prazo: document.getElementById('task-data').value,
            meu_tempo: segundosPessoais,
            meu_timer_status: original ? original.meu_timer_status : 'stopped',
            meu_timer_last_start: original ? original.meu_timer_last_start : null,
            participantes: AppState.ui.participantesSelecionados.map(p => ({
                id: p.id,
                nome: p.nome,
                foto_url: p.foto_url,
                permissao: p.permissao || 'editor'
            })),
            // Envia a lista de IDs para o backend fazer o vínculo
            tags_ids: selectedTagIds
        };

        if (!idVal) {
            const dataConclusaoVisual = (status === 'Concluída') ? Utils.formatDateISO(new Date()) : null;

            // Recria o array de objetos de tags visualmente para a UI atualizar sem refresh
            // Filtra de AppState.userTags os que foram selecionados
            const tagsVisuais = AppState.userTags.filter(t => selectedTagIds.includes(parseInt(t.id)));

            const nova = {
                ...newTaskData,
                id: null,
                idTemp: Date.now(),
                sou_dono: true,
                dono_nome: AppState.user.nome,
                dono_foto: AppState.user.foto,
                minha_permissao: 'dono',
                data_conclusao: dataConclusaoVisual,
                criado_em: Utils.formatDateISO(new Date()),
                tags: tagsVisuais // Atualização otimista da UI
            };
            AppState.filas.novas.push(nova);
            AppState.tarefas.push(nova);
        } else {
            const idx = isTemp
                ? AppState.tarefas.findIndex(t => t.idTemp == realId)
                : AppState.tarefas.findIndex(t => t.id == realId);

            if (idx !== -1) {
                let dataConclusaoVisual = AppState.tarefas[idx].data_conclusao;
                if (status === 'Concluída' && AppState.tarefas[idx].status !== 'Concluída') {
                    dataConclusaoVisual = Utils.formatDateISO(new Date());
                } else if (status !== 'Concluída') {
                    dataConclusaoVisual = null;
                }

                // Recria o array de objetos de tags visualmente
                const tagsVisuais = AppState.userTags.filter(t => selectedTagIds.includes(parseInt(t.id)));

                const tarefaAtualizada = {
                    ...AppState.tarefas[idx],
                    ...newTaskData,
                    data_conclusao: dataConclusaoVisual,
                    tags: tagsVisuais // Atualização otimista da UI
                };
                AppState.tarefas[idx] = tarefaAtualizada;
                TaskManager.update(tarefaAtualizada, isTemp);
            }
        }

        SyncService.saveStorage();
        SyncService.schedule();
        TaskUI.renderList();
        ModalUI.close();
        if (document.getElementById('view-dashboard').style.display !== 'none') {
            DashboardService.load();
        }
    },

    setButtons: (mode) => {
        const btnDelete = document.getElementById('btn-delete');
        const btnSave = document.getElementById('btn-save');
        const btnEdit = document.getElementById('btn-enable-edit');

        // Pega a permissão atual salva no estado (definida no fillData)
        const { minhaPermissaoAtual } = AppState.ui;

        if (mode === 'create' || mode === 'edit') {
            if (btnDelete) btnDelete.style.display = mode === 'edit' ? 'block' : 'none';
            if (btnSave) btnSave.style.display = 'block';
            if (btnEdit) btnEdit.style.display = 'none';
        } else {
            // Modo Visualização (View)
            if (btnDelete) btnDelete.style.display = 'none';
            if (btnSave) btnSave.style.display = 'none';

            // CORREÇÃO: Mostra o botão "Editar" para TODOS (Dono, Editor e Leitor)
            // O Leitor precisa disso para poder remover a si mesmo da tarefa.
            // A função toggleFields() já garante que ele não conseguirá alterar título/descrição.
            if (btnEdit) {
                btnEdit.style.display = 'block';
            }
        }
    }
};
// ==========================================
// 6. AGENDA LOGIC (CORRIGIDA E BLINDADA)
// ==========================================
const AgendaService = {
    init: () => {
        AppState.calendarDate.setDate(1);
        AgendaService.startUpdateLoop();
        // Carrega alertas imediatamente ao iniciar
        setTimeout(AgendaService.checkBackgroundAlerts, 1000);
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

        const hojeIso = Utils.getLocalISODate();

        fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`)
            .then(r => r.json())
            .then(data => {
                // Garante que é array, mesmo se a API falhar
                const eventos = Array.isArray(data) ? data : [];
                AgendaService.renderTodayList(eventos, container);
            })
            .catch(err => {
                console.error("Erro Agenda Hoje:", err);
                container.innerHTML = '<div style="text-align:center; padding:10px; color:#ef4444; font-size:12px;">Erro ao carregar.</div>';
            });
    },

    renderTodayList: (eventos, container) => {
        const fragment = document.createDocumentFragment();
        const hojeIso = Utils.getLocalISODate();

        // Filtro mais flexível para garantir match da data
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
            // Fallback para cor se vier nula
            const cor = ev.cor || '#4f46e5';
            const corTexto = Utils.getReadableTextColor(cor);

            div.style.setProperty('--event-color', cor);
            div.onclick = () => window.open(ev.link || '#', '_blank');

            // Lógica de estado visual (encerrado/pendente)
            if (ev.estado === 'encerrado') div.classList.add('encerrado');

            const statusHtml = AgendaService.getStatusBadge(ev, cor, corTexto);

            div.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:4px;">
                    <span class="evento-hora-texto" style="color:${ev.estado === 'encerrado' ? 'inherit' : corTexto}">${ev.is_all_day ? 'Dia todo' : ev.inicio}</span>
                    ${statusHtml}
                </div>
                <div class="evento-titulo-texto">${Utils.escapeHtml(ev.titulo)}</div>
                <div style="font-size:11px; color:#94a3b8; margin-top:4px;">${ev.origem || 'Agenda'}</div>
            `;
            fragment.appendChild(div);
        });

        container.innerHTML = '';
        container.appendChild(fragment);
    },

    calcularMinutosReais: (ev) => {
        if (!ev.data_iso || !ev.inicio) return 0;
        // Tratamento simples para evitar erro de split em dados inválidos
        try {
            const [ano, mes, dia] = ev.data_iso.split('-').map(Number);
            const [hora, min] = ev.inicio.split(':').map(Number);
            const dataEvento = new Date(ano, mes - 1, dia, hora, min, 0);
            const agora = new Date();
            const diffMs = dataEvento - agora;
            return Math.ceil(diffMs / 60000);
        } catch (e) { return 0; }
    },

    getStatusBadge: (ev, cor, corTexto) => {
        if (ev.estado === 'encerrado') return `<span class="badge-encerrado">Encerrado</span>`;

        let minutos = 0;
        if (!ev.is_all_day) {
            // Garante o cálculo correto
            minutos = (ev.minutos_restantes !== undefined) ? parseInt(ev.minutos_restantes) : AgendaService.calcularMinutosReais(ev);
        }

        // REGRA 1: FUTURO (Se falta 1 minuto ou mais)
        // Alterado de > 2 para > 0. Assim, "Falta 1 min" aparece como tempo, não como "Agora".
        if (!ev.is_all_day && minutos > 0) {
            // REGRA 2: SEMPRE MINUTOS
            // Removemos a conversão de horas. Vai mostrar "Em 65 min", "Em 120 min", etc.
            let tempoTexto = `Em ${minutos} min`;

            // Mantém o visual de tag colorida
            return `<span style="font-size:11px; color:${corTexto}; background:${Utils.hexToRgbaSafe(cor, 0.15)}; padding:2px 8px; border-radius:4px; font-weight:600; border: 1px solid ${Utils.hexToRgbaSafe(cor, 0.2)};">${tempoTexto}</span>`;
        }

        // REGRA 3: AGORA
        // Só exibe "Agora" se minutos <= 0 (chegou a hora ou passou um pouco)
        // Mantemos a verificação do backend 'ocorrendo' como fallback, mas respeitamos o cálculo matemático primeiro.
        if (ev.estado === 'ocorrendo' || (!ev.is_all_day && minutos <= 0 && minutos > -60)) {
            return `<span class="status-badge bg-em-andamento" style="font-size:10px; width:auto; padding:2px 8px;">Agora</span>`;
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

        const strStart = `${y}-${String(m + 1).padStart(2, '0')}-01`;
        const strEnd = `${y}-${String(m + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;

        fetch(`../api/api_agenda.php?start=${strStart}&end=${strEnd}`)
            .then(r => r.json())
            .then(data => {
                // Validação crítica: Se não for array, trata como vazio
                const eventos = Array.isArray(data) ? data : [];
                AgendaService.renderGrid(eventos, container, y, m);
            })
            .catch(err => {
                console.error("Erro Grid Agenda:", err);
                container.innerHTML = '<div class="text-center text-danger" style="grid-column: 1/-1; padding:20px;">Não foi possível carregar a agenda.</div>';
            });
    },

    renderGrid: (eventos, container, y, m) => {
        container.innerHTML = '';
        const firstDayIdx = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        // Garante 6 linhas para estabilidade visual (42 células)
        const totalCells = 42;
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

                // Formatação segura da data para comparação
                const diaIso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

                // Filtra eventos deste dia
                eventos.filter(e => e.data_iso === diaIso).forEach(ev => {
                    const dot = document.createElement('div');
                    dot.className = 'cal-event-dot';
                    // Cor fallback
                    const cor = ev.cor || '#4f46e5';

                    dot.style.setProperty('--event-color', cor);
                    dot.style.backgroundColor = Utils.hexToRgbaSafe(cor, 0.15);
                    dot.style.borderLeftColor = cor;

                    dot.innerHTML = `<span>${ev.is_all_day ? ev.titulo : ev.inicio + ' ' + ev.titulo}</span>`;

                    // Tooltip
                    const tooltipClass = i < 7 ? 'tooltip-down' : '';
                    const timeTxt = ev.is_all_day ? 'Dia todo' : `${ev.inicio} ${ev.fim ? '- ' + ev.fim : ''}`;

                    const tooltip = document.createElement('div');
                    tooltip.className = `custom-event-tooltip ${tooltipClass}`;
                    tooltip.innerHTML = `<div class="tooltip-header">${Utils.escapeHtml(ev.titulo)}</div><div class="tooltip-time">${timeTxt}</div>`;

                    dot.appendChild(tooltip);
                    dot.onclick = (e) => {
                        e.stopPropagation();
                        if (ev.link && ev.link !== '#') window.open(ev.link, '_blank');
                    };
                    cell.appendChild(dot);
                });
            } else {
                cell.style.background = '#fcfcfc'; // Dias de outros meses
                // Se passou do total de dias do mês e já preencheu a grade visual, para.
                if (dayNum > daysInMonth && i >= 35) {
                    // Opcional: Break se quiser grid variável, mas fixo 42 é melhor pro layout
                }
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
        // ... (Mesma lógica anterior, mantida para brevidade)
        // Se quiser manter alertas, copie a função checkBackgroundAlerts do seu arquivo original
        // ou deixe vazia se não for crítico agora:
        // fetch(...).then...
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
// 9. NOTIFICATION SERVICE (Business Rules)
// ==========================================
const NotificationService = {

    init: () => {
        if ("Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission();
        }
        // Verifica a cada 30 segundos para garantir precisão no minuto
        setInterval(NotificationService.checkAll, 30000);
        setTimeout(NotificationService.checkAll, 2000);
    },

    send: (title, body, tag, icon = null) => {
        if (Notification.permission === "granted") {
            new Notification(title, {
                body: body,
                icon: icon || '../assets/img/logo.svg',
                tag: tag,
                requireInteraction: true
            });
        }
    },

    // --- REGRA 0: HORÁRIO DE TRABALHO ---
    // Retorna o objeto do horário atual se estiver trabalhando, ou null se estiver fora.
    getCurrentWorkShift: () => {
        if (!AppState.user.horarios || AppState.user.horarios.length === 0) return true; // Se não configurou, assume livre

        const agora = new Date();
        const diaSemana = agora.getDay(); // 0 = Domingo, 1 = Segunda...

        // Formata hora atual para HH:MM:SS para comparar string
        const horaAtual = agora.toTimeString().split(' ')[0];

        // Busca se existe alguma faixa de horário ativa AGORA
        return AppState.user.horarios.find(h => {
            // Nota: O banco salva dia_semana compatível com JS (0-6) ou precisa converter?
            // Baseado no seu perfil.js, parece estar salvando 0-6. Vamos garantir conversão.
            return parseInt(h.dia_semana) === diaSemana &&
                horaAtual >= h.horario_inicio &&
                horaAtual <= h.horario_fim;
        });
    },

    checkAll: async () => {
        const agora = new Date();

        // 1. BLOQUEIO GLOBAL: Se não estiver em horário de trabalho, não notifica NADA.
        const turnoAtual = NotificationService.getCurrentWorkShift();
        if (!turnoAtual && AppState.user.horarios.length > 0) {
            return;
        }

        const jaNotificados = AppState.ui.notificacoesEnviadas;

        // --- 2. TAREFAS (Exatamente na hora) ---
        AppState.tarefas.forEach(t => {
            if (t.data_prazo && t.status !== 'Concluída') {
                const prazo = new Date(t.data_prazo.replace(' ', 'T'));
                const diffMs = prazo - agora;
                const diffMin = Math.floor(diffMs / 60000);

                const idRef = `task_prazo_${t.id || t.idTemp}_${prazo.getTime()}`;

                if (diffMin === 0 && !jaNotificados.includes(idRef)) {
                    NotificationService.send("⏰ Prazo de Tarefa", `A tarefa "${t.titulo}" vence agora!`, idRef);
                    AppState.ui.notificacoesEnviadas.push(idRef);
                }
            }
        });

        // --- 3. AGENDA (X minutos antes) ---
        try {
            const hojeIso = Utils.getLocalISODate();
            const resAgenda = await fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`);
            const eventos = await resAgenda.json();

            const alertasConfig = AppState.user.alertas_agenda
                ? AppState.user.alertas_agenda.split(',').map(n => parseInt(n))
                : [10];

            eventos.forEach(ev => {
                if (ev.estado !== 'encerrado') {
                    let minutos = ev.minutos_restantes;
                    if (minutos === undefined) minutes = AgendaService.calcularMinutosReais(ev);

                    if (alertasConfig.includes(minutos)) {
                        const idRef = `agenda_${ev.id}_${minutos}min`;

                        if (!jaNotificados.includes(idRef)) {
                            NotificationService.send("📅 " + ev.titulo, `Começa em ${minutos} minutos.`, idRef);
                            AppState.ui.notificacoesEnviadas.push(idRef);
                        }
                    }
                }
            });
        } catch (e) { console.warn("Erro notify agenda", e); }

        // --- 4. LEMBRETES RECORRENTES (Ajustado) ---
        if (AppState.user.lembretes && turnoAtual !== true) {
            const [hInicio, mInicio] = turnoAtual.horario_inicio.split(':').map(Number);
            const dataInicioTurno = new Date();
            dataInicioTurno.setHours(hInicio, mInicio, 0, 0);

            const minutosDesdeInicio = Math.floor((agora - dataInicioTurno) / 60000);

            if (minutosDesdeInicio > 0) {
                AppState.user.lembretes.forEach(l => {
                    let intervaloMinutos = parseInt(l.valor);
                    if (l.tipo === 'horas') intervaloMinutos = intervaloMinutos * 60;
                    if (l.tipo === 'dias') return;

                    if (minutosDesdeInicio % intervaloMinutos === 0) {
                        const idRef = `lembrete_${l.id}_${turnoAtual.horario_inicio}_${minutosDesdeInicio}`;

                        if (!jaNotificados.includes(idRef)) {
                            NotificationService.send(l.titulo, "Lembrete Recorrente do Axis", idRef);

                            AppState.ui.notificacoesEnviadas.push(idRef);
                        }
                    }
                });
            }
        }
    }
};

// ==========================================
// 10. INITIALIZATION & GLOBAL BINDINGS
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
    if (!document.getElementById('view-tarefas')) return;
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
    } else if (aba === 'dashboard') {
        document.getElementById('view-dashboard').style.display = 'block';
        document.getElementById('nav-dashboard').classList.add('active');
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'dashboard');
        DashboardService.load(); // Carrega dados frescos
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
    ModalUI.renderParticipants();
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
        DashboardService.load();
        if (AppState.timers.sync) clearTimeout(AppState.timers.sync);
        SyncService.execute();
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

window.toggleApenasMinhas = (checked) => {
    AppState.ui.ocultarTerceiros = checked;
    TaskUI.renderList();
};

window.alterarPermissaoColab = (idUser, novaPermissao) => {
    const p = AppState.ui.participantesSelecionados.find(u => u.id == idUser);
    if (p) {
        p.permissao = novaPermissao;
        // Não precisa re-renderizar tudo, pois é um select nativo
    }
};

// Search & Colabs
window.buscarColaboradores = (termo) => {
    const lista = document.getElementById('lista-sugestoes');
    if (!lista) return;

    if (termo.length < 2) {
        lista.style.display = 'none';
        return;
    }

    // Usa encodeURIComponent para permitir buscas com acentos e espaços
    fetch(`../api/api_colaboradores.php?q=${encodeURIComponent(termo)}`)
        .then(r => {
            // Se o servidor der erro 500, lemos o texto do erro
            if (!r.ok) return r.json().then(err => { throw new Error(err.error || 'Erro no servidor'); });
            return r.json();
        })
        .then(users => {
            // SEGURANÇA: Verifica se recebemos uma lista real
            if (!Array.isArray(users)) {
                console.warn("A resposta não é uma lista:", users);
                return;
            }

            lista.innerHTML = '';

            const disponiveis = users.filter(u =>
                !AppState.ui.participantesSelecionados.some(p => p.id == u.id)
            );

            if (disponiveis.length > 0) {
                lista.style.display = 'block';
                disponiveis.forEach(u => {
                    const div = document.createElement('div');
                    div.style.cssText = 'padding:10px; cursor:pointer; border-bottom:1px solid #f1f5f9; display:flex; align-items:center; gap:10px; background:white; color:#334155;';
                    div.innerHTML = `
                        ${TaskUI.avatarHtml(u.nome, u.foto_url, 'width:24px;height:24px;font-size:10px;')} 
                        <span style="font-size:13px; font-weight:500;">${u.nome}</span>
                    `;
                    div.onclick = (e) => {
                        e.stopPropagation();
                        AppState.ui.participantesSelecionados.push(u);
                        ModalUI.renderParticipants();
                        const input = document.getElementById('busca-colab');
                        input.value = '';
                        input.focus();
                        lista.style.display = 'none';
                    };
                    div.onmouseover = () => div.style.background = '#f8fafc';
                    div.onmouseout = () => div.style.background = 'white';
                    lista.appendChild(div);
                });
            } else {
                lista.style.display = 'none';
            }
        })
        .catch(err => {
            console.error("Erro na busca (Veja a aba Network para detalhes):", err);
            lista.style.display = 'none';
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

    // Load Initial Data from PHP Injection
    if (window.tarefasIniciais) {
        AppState.tarefas = window.tarefasIniciais.map(t => ({
            ...t,
            id: parseInt(t.id),
            prioridade: parseInt(t.prioridade || 99),
            tempo_total: parseInt(t.tempo_total || 0),
            timer_status: t.timer_status || 'stopped',
            participantes: t.participantes || [],
            tags: t.tags || []
        }));
    }

    if (window.tagsIniciais) {
        AppState.userTags = window.tagsIniciais;
    }

    // Initialize Components
    SyncService.check();
    NotificationService.init();
    TaskUI.renderList();
    FilterUI.render();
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

    const filterMenu = document.getElementById('filter-menu');
    if (filterMenu) {
        filterMenu.addEventListener('click', (e) => {
            e.stopPropagation();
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
            AppState.user = {
                ...AppState.user,
                ...d,
                // Mapeia lembretes para ficar fácil de ler no NotificationService
                lembretes: d.lembretes ? d.lembretes.map(l => ({
                    id: l.id,
                    titulo: l.titulo,
                    valor: parseInt(l.frequencia_valor),
                    tipo: l.frequencia_tipo
                })) : []
            };

            const av = document.getElementById('header-avatar');
            const nm = document.getElementById('header-nome');
            if (nm) nm.textContent = d.nome;
            if (av && d.foto) av.innerHTML = `<img src="${d.foto}" class="avatar-img">`;

            // Força uma verificação de notificação assim que carregar o perfil
            NotificationService.checkAll();
        }
    });

    // Start Intervals
    setInterval(SyncService.fetchRemote, CONSTANTS.HEARTBEAT_INTERVAL);
    // UI Timer Update & Status Icon (A cada 1 segundo)
    setInterval(() => {
        const agora = new Date();

        // --- 1. ATUALIZA ÍCONE DE STATUS (💼 vs 💤) ---
        const nameEl = document.getElementById('header-nome');
        if (nameEl) {
            let iconEl = document.getElementById('user-status-icon');

            // Cria o elemento do ícone se ele ainda não existir
            if (!iconEl) {
                iconEl = document.createElement('span');
                iconEl.id = 'user-status-icon';
                iconEl.style.marginLeft = '8px';
                iconEl.style.fontSize = '16px'; // Tamanho ideal para o emoji
                iconEl.style.cursor = 'help';   // Cursor de interrogação para indicar que tem dica

                // Insere LOGO APÓS o elemento do nome
                if (nameEl.nextSibling) {
                    nameEl.parentNode.insertBefore(iconEl, nameEl.nextSibling);
                } else {
                    nameEl.parentNode.appendChild(iconEl);
                }
            }

            // Verifica status usando o serviço de notificação
            const turnoAtual = NotificationService.getCurrentWorkShift();
            const isWorking = !!turnoAtual; // Converte para booleano (true se trabalhando/sem config, false se folga)

            if (isWorking) {
                // Modo Trabalho: Notificações ATIVAS
                if (iconEl.dataset.status !== 'working') {
                    iconEl.innerHTML = '💼';
                    iconEl.title = "Horário de trabalho: Notificações Ativas";
                    iconEl.style.opacity = '1';
                    iconEl.dataset.status = 'working';
                }
            } else {
                // Modo Descanso: Notificações PAUSADAS
                if (iconEl.dataset.status !== 'sleeping') {
                    iconEl.innerHTML = '💤';
                    iconEl.title = "Fora do expediente: Notificações Pausadas";
                    iconEl.style.opacity = '0.7'; // Levemente transparente para não poluir
                    iconEl.dataset.status = 'sleeping';
                }
            }
        }

        // --- 2. ATUALIZA CRONÔMETROS DAS TAREFAS (Mantido) ---
        AppState.tarefas.forEach(t => {
            if (t.meu_timer_status === 'running' && t.meu_timer_last_start) {
                const el = document.getElementById(`timer-txt-${t.id || t.idTemp}`);
                if (el) {
                    const diff = Math.floor((agora - new Date(t.meu_timer_last_start.replace(' ', 'T'))) / 1000);
                    const total = (parseInt(t.meu_tempo) || 0) + (isNaN(diff) ? 0 : diff);
                    el.textContent = Utils.segundosParaHHMM(total);
                }
            }
        });

        // --- 3. ATUALIZA TIMER DO MODAL (Mantido) ---
        const badge = document.getElementById('modal-timer-badge');
        if (badge && badge.classList.contains('running')) {
            const t = TaskManager.getById(badge.dataset.taskId, badge.dataset.isTemp === 'true');
            if (t && t.meu_timer_last_start) {
                const diff = Math.floor((agora - new Date(t.meu_timer_last_start.replace(' ', 'T'))) / 1000);
                badge.textContent = '⏱ ' + Utils.segundosParaHHMM((parseInt(t.meu_tempo) || 0) + diff);
            }
        }
    }, 1000);
});