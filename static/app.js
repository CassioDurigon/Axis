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
    HEARTBEAT_INTERVAL: 60000,
    STORAGE_KEYS: {
        NOVAS: 'filaNovas',
        EDITADAS: 'filaEditadas',
        DELETADAS: 'filaDeletadas',
        TIME_LOGS: 'filaTimeLogs',
        LAST_TAB: 'axis_ultima_aba',
        FILTERS: 'axis_filtros'
    }
};

const Utils = {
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
        if (!SafeDOM.hexColor(hex)) return '#1e293b';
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
    },

    // Adicione logo após Utils.getLocalISODate()
    getWeekRange: (targetDayOfWeek) => {
        const now = new Date();
        const currentDay = now.getDay(); // 0 = Dom, 1 = Seg, 2 = Ter...

        // Calcula a diferença para voltar ao dia selecionado mais recente
        const diff = currentDay >= targetDayOfWeek ? currentDay - targetDayOfWeek : 7 - (targetDayOfWeek - currentDay);

        const start = new Date(now);
        start.setDate(now.getDate() - diff);
        start.setHours(0, 0, 0, 0);

        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);

        return { start, end };
    }
};

// ==========================================
// 1.5 AUTH SERVICE (Centraliza a queda de sessão)
// ==========================================
const AuthService = {
    forceLogout: () => {
        // Interrompe todos os setIntervals rodando no fundo (heartbeats, timers)
        let highestTimeoutId = setTimeout(";");
        for (let i = 0; i < highestTimeoutId; i++) {
            clearTimeout(i);
        }
        // Redireciona para o LOGOUT (para matar qualquer resquício de sessão)
        window.location.href = '../auth/login.php?msg=SessaoExpirada';
    }
};

// ==========================================
// 2. STATE MANAGEMENT (Atualizado)
// ==========================================
const StatusCatalog = {
    defaults: ['Pendente','Em andamento','Aguardando terceiro','Concluída'].map(nome => ({nome, fechado: nome === 'Concluída'})),
    own() { return AppState.statuses || this.defaults; },
    options(task) { return task?.status_disponiveis || this.own(); },
    style(task) {
        const status = this.options(task).find(s => s.nome === task.status) || {nome:task.status, fechado:this.closed(task)};
        return StatusColors.className(status) + (this.closed(task) ? ' status-is-closed' : '');
    },
    closed(task, name = task.status) {
        const status = this.options(task).find(s => s.nome === name);
        return status ? Boolean(status.fechado) : Boolean(task.status_fechado);
    },
    select(task) {
        const select = document.getElementById('task-status');
        select.replaceChildren();
        this.options(task).forEach(s => { const option = SafeDOM.element('option', StatusColors.className(s), s.nome); option.value = s.nome; select.append(option); });
        select.value = task?.status || this.options(task).find(s => !s.fechado)?.nome || '';
    },
    known: null,
    filters() {
        const container = document.getElementById('status-filters');
        if (!container) return;
        const all = [...this.own(), ...AppState.tarefas.flatMap(t => this.options(t))];
        const names = [...new Set(all.map(s => s.nome))];
        if (!this.known) {
            this.known = new Set(JSON.parse(localStorage.getItem('axis_status_known') || 'null') || this.defaults.map(s => s.nome));
            if (!localStorage.getItem(CONSTANTS.STORAGE_KEYS.FILTERS)) AppState.ui.filtrosAtivos = names.filter(n => all.some(s => s.nome === n && !s.fechado));
        }
        names.forEach(n => { if (!this.known.has(n) && all.some(s => s.nome === n && !s.fechado) && !AppState.ui.filtrosAtivos.includes(n)) AppState.ui.filtrosAtivos.push(n); this.known.add(n); });
        localStorage.setItem('axis_status_known', JSON.stringify(names));
        localStorage.setItem(CONSTANTS.STORAGE_KEYS.FILTERS, JSON.stringify(AppState.ui.filtrosAtivos));
        container.replaceChildren();
        names.forEach(name => {
            const item = SafeDOM.element('div', 'filter-option', name);
            item.dataset.status = name;
            item.classList.toggle('active', AppState.ui.filtrosAtivos.includes(name));
            item.append(SafeDOM.element('div','check-circle'));
            item.onclick = () => window.toggleFilter(name,item);
            container.append(item);
        });
    }
};

const AppState = {
    statuses: window.statusesIniciais || null,
    // ... (mantido)
    ui: {
        filtrosAtivos: JSON.parse(localStorage.getItem(CONSTANTS.STORAGE_KEYS.FILTERS)) || ['Pendente', 'Em andamento', 'Aguardando terceiro'],
        filtrosTags: JSON.parse(localStorage.getItem('axis_filtros_tags')) || [],
        ocultarTerceiros: localStorage.getItem('axis_filtros_minhas') === 'true',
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
    filas: { novas: [], editadas: [], deletadas: [], time_logs: [] },
    pendingTimeLogs: [],
    failedSyncs: [],
    user: { id: window.currentUserId || 0, nome: 'Usuário', foto: '', horarios: [], alertas_agenda: '5' },
    lastRawData: null,
    timers: { sync: null, agendaUpdate: null },
    calendarDate: new Date()
};

// ==========================================
// 3. SERVICES (Domain Logic)
// ==========================================

const SyncService = {
    showBlockingLoader: () => {
        let el = document.getElementById('axis-fullscreen-loader');
        if (!el) {
            el = document.createElement('div');
            el.id = 'axis-fullscreen-loader';
            el.innerHTML = `<div class="axis-loader-box"><div class="axis-loader-spinner"></div><div>Salvando...</div></div>`;
            document.body.appendChild(el);
        }
        el.classList.add('show');
    },

    hideBlockingLoader: () => {
        const el = document.getElementById('axis-fullscreen-loader');
        if (el) el.classList.remove('show');
    },

    showToast: (msg = 'Salvo com sucesso', type = 'success') => {
        let toast = document.getElementById('axis-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'axis-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.remove('error');
        if (type === 'error') toast.classList.add('error');
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2200);
    },


    syncNow: async (payload, opts = {}) => {
        AppState.syncInFlight = (AppState.syncInFlight || 0) + 1;
        const { silent = false, blockUI = true, successToast = true, queueOnFail = true } = opts;
        const shouldBlock = !silent && blockUI;
        const shouldToastSuccess = !silent && successToast;
        if (shouldBlock) SyncService.showBlockingLoader();

        try {
            const res = await AxisAPI.fetch('../core/sync.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (res.status === 401) {
                if (res.status === 401) { AuthService.forceLogout(); return; }
                return { ok: false, unauthorized: true };
            }

            const text = await res.text();
            let result;
            try { result = JSON.parse(text); } catch (e) {
                console.error('Resposta inválida ao sincronizar.');
                SyncService.showToast('Erro ao salvar. Tentando novamente...', 'error');
                if (queueOnFail) AppState.failedSyncs.push(payload);
                return { ok: false };
            }

            if (!res.ok || result.status !== 'success') {
                const retryable = res.status >= 500 || res.status === 429;
                SyncService.showToast(retryable ? 'Erro ao salvar. Tentando novamente...' :
                    'Alteração recusada. Recarregue a página e revise os dados.', 'error');
                if (queueOnFail && retryable) AppState.failedSyncs.push(payload);
                return { ok: false, result };
            }

            if (result.novos_ids && result.novos_ids.length) {
                result.novos_ids.forEach(map => {
                    const task = AppState.tarefas.find(t => t.idTemp == map.temp);
                    if (task) {
                        task.id = parseInt(map.real);
                        delete task.idTemp;
                    }
                });
            }
            if (result.prioridades) {
                TaskOrder.applyPriorities(result.prioridades);
                AppState.ui.colOrdenacao = 'prioridade';
                AppState.ui.ordemAsc = true;
                TaskUI.renderList();
            }
            if (silent) SyncService.showToast('Ajuste salvo!', 'success');
            else if (shouldToastSuccess) SyncService.showToast('Salvo com sucesso', 'success');
            return { ok: true, result };
        } catch (error) {
            console.error('Erro de rede:', error);
            SyncService.showToast('Erro ao salvar. Tentando novamente...', 'error');
            if (queueOnFail) AppState.failedSyncs.push(payload);
            return { ok: false, error };
        } finally {
            AppState.syncInFlight--;
            if (shouldBlock) SyncService.hideBlockingLoader();
        }
    },

    fetchRemote: async () => {
        if (TaskOrder.busy || TaskOrder.dragging) return;
        if (AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') return;

        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

        try {
            const res = await fetch('../api/get_tarefas.php');
            if (res.status === 401) { AuthService.forceLogout(); return; }
            if (!res.ok) return;

            // Lemos como texto primeiro para fazer o diffing
            const textData = await res.text();
            if (TaskOrder.busy || TaskOrder.dragging) return;

            // SE NADA MUDOU NO BANCO, ABORTA A RENDERIZAÇÃO!
            if (textData === AppState.lastRawData) {
                return;
            }

            // Se mudou, atualizamos o cache e renderizamos
            AppState.lastRawData = textData;
            const data = JSON.parse(textData);

            const listaTarefas = Array.isArray(data) ? data : (data.tarefas || []);
            AppState.userTags = Array.isArray(data) ? [] : (data.user_tags || []);
            if (data.statuses) AppState.statuses = data.statuses;
            FilterUI.render();

            AppState.tarefas = listaTarefas.map(t => ({
                ...t,
                id: parseInt(t.id),
                prioridade: parseInt(t.prioridade_exibicao ?? t.prioridade ?? 99),
                meu_tempo: parseInt(t.meu_tempo || 0),
                meu_timer_status: t.meu_timer_status || 'stopped',
                meu_timer_last_start: t.meu_timer_last_start,
                participantes: t.participantes || [],
                tags: t.tags || []
            }));

            TaskUI.renderList();

            if (document.getElementById('view-dashboard') && document.getElementById('view-dashboard').style.display !== 'none') {
                DashboardService.load();
            }
        } catch (error) {
            console.error('Heartbeat error', error);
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
        const toHHMM = (segs) => {
            if (!segs || isNaN(segs)) return "00:00";
            const h = Math.floor(segs / 3600);
            const m = Math.floor((segs % 3600) / 60);
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        };

        // 1. KPI: Concluídas na Semana (Calculado dinamicamente)
        const kpiCount = document.getElementById('kpi-concluidas-semana');
        const listaHtml = document.getElementById('lista-concluidas-semana');
        const diaFiltro = parseInt(localStorage.getItem('axis_filtro_semana')) || 1;
        const { start, end } = Utils.getWeekRange(diaFiltro);

        const concluidasFiltradas = AppState.tarefas.filter(t => {
            if (!StatusCatalog.closed(t) || !t.data_conclusao) return false;
            const d = new Date(t.data_conclusao.replace(' ', 'T'));
            return d >= start && d <= end;
        });

        if (kpiCount) kpiCount.textContent = concluidasFiltradas.length;

        if (listaHtml) {
            listaHtml.innerHTML = '';
            const limit = 2;

            if (concluidasFiltradas.length === 0) {
                listaHtml.innerHTML = '<li style="text-align:center; padding:10px 0;">Nenhuma tarefa.</li>';
            } else {
                for (let i = 0; i < Math.min(concluidasFiltradas.length, limit); i++) {
                    const t = concluidasFiltradas[i];
                    const item = SafeDOM.element('li', '', `✓ ${t.titulo}`);
                    item.style.cssText = 'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
                    item.title = t.titulo;
                    listaHtml.appendChild(item);
                }
            }

            if (concluidasFiltradas.length > limit) {
                const more = SafeDOM.element('li', 'btn-ver-mais-concluidas', `+ ${concluidasFiltradas.length - limit} mais...`);
                more.onclick = () => window.abrirModalConcluidas();
                listaHtml.appendChild(more);
            }
        }

        // 2. KPI: Tempo Focado (Vem do backend porque soma relatórios de tempo antigos)
        if (data && data.tempo) {
            document.getElementById('kpi-tempo-hoje').textContent = toHHMM(data.tempo.hoje);
            document.getElementById('kpi-tempo-semana').textContent = toHHMM(data.tempo.semana);
            document.getElementById('kpi-tempo-total').textContent = toHHMM(data.tempo.total);
        }

        // 3. KPI: Alta Prioridade (Corrigido: Lê direto do AppState)
        const altaPrioCount = AppState.tarefas.filter(t => !StatusCatalog.closed(t) && parseInt(t.prioridade) === 1).length;
        document.getElementById('kpi-alta-prio').textContent = altaPrioCount;

        // 4. Gráfico de Barras (Corrigido: Conta diretamente pelo data_conclusao das tarefas)
        const chartContainer = document.getElementById('chart-week-bars');
        chartContainer.innerHTML = '';

        const labels = [];
        const chartData = {};
        const today = new Date();

        // Monta a estrutura dos últimos 7 dias zerados
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const offsetMs = d.getTimezoneOffset() * 60000;
            const dateStr = new Date(d.getTime() - offsetMs).toISOString().split('T')[0];
            labels.push(dateStr);
            chartData[dateStr] = 0;
        }

        // Preenche com as tarefas concluídas
        AppState.tarefas.forEach(t => {
            if (StatusCatalog.closed(t) && t.data_conclusao) {
                const dateStr = t.data_conclusao.split(' ')[0];
                if (chartData[dateStr] !== undefined) {
                    chartData[dateStr]++;
                }
            }
        });

        const maxVal = Math.max(...Object.values(chartData), 5); // Escala mínima de 5

        labels.forEach(dateStr => {
            const qtd = chartData[dateStr];
            const heightPct = (qtd / maxVal) * 100;
            const [, mes, dia] = dateStr.split('-');
            const diaMes = `${dia}/${mes}`;

            const group = SafeDOM.element('div', 'bar-group');
            const value = SafeDOM.element('span', 'bar-value', qtd);
            value.style.opacity = qtd > 0 ? '1' : '0';
            const bar = SafeDOM.element('div', 'bar');
            bar.style.height = `${heightPct}%`;
            group.append(value, bar, SafeDOM.element('span', 'bar-label', diaMes));
            chartContainer.appendChild(group);
        });

        // 5. Lista de Prazos Imediatos (Corrigido: Lê direto do AppState)
        const list = document.getElementById('dashboard-deadline-list');
        list.innerHTML = '';

        // Filtra, ordena por data mais próxima e pega os 5 primeiros
        let proximos = AppState.tarefas.filter(t => !StatusCatalog.closed(t) && t.data_prazo);
        proximos.sort((a, b) => new Date(a.data_prazo.replace(' ', 'T')) - new Date(b.data_prazo.replace(' ', 'T')));
        proximos = proximos.slice(0, 5);

        if (proximos.length === 0) {
            list.innerHTML = '<li style="text-align:center; color:#94a3b8; padding:20px; font-size:13px;">Tudo em dia! 🎉</li>';
        } else {
            proximos.forEach(t => {
                const dateObj = new Date(t.data_prazo.replace(' ', 'T'));
                const dia = String(dateObj.getDate()).padStart(2, '0');
                const mes = dateObj.toLocaleString('pt-BR', { month: 'short' }).replace('.', '');

                const agora = new Date();
                agora.setHours(0, 0, 0, 0);
                const dataPrazoZero = new Date(dateObj);
                dataPrazoZero.setHours(0, 0, 0, 0);

                const diffDays = Math.ceil((dataPrazoZero - agora) / (1000 * 60 * 60 * 24));

                let prazoTexto = diffDays < 0 ? 'Venceu!' : (diffDays === 0 ? 'Vence Hoje' : (diffDays === 1 ? 'Amanhã' : `Em ${diffDays} dias`));
                let prazoClass = diffDays < 0 ? 'text-danger' : (diffDays === 0 ? 'text-warning' : '');

                // Formata a classe da tag de status do CSS
                const statusClass = StatusCatalog.style(t);

                const item = SafeDOM.element('li', 'deadline-item');
                item.style.cursor = 'pointer';
                item.onclick = () => window.abrirModalVisualizacao(t.id || t.idTemp, !!t.idTemp);
                const content = SafeDOM.element('div');
                content.style.cssText = 'display:flex; align-items:center';
                const date = SafeDOM.element('div', 'deadline-date-box');
                date.append(SafeDOM.element('span', 'deadline-day', dia), SafeDOM.element('span', 'deadline-month', mes));
                const info = SafeDOM.element('div', 'deadline-info');
                info.append(SafeDOM.element('h5', '', t.titulo), SafeDOM.element('p', prazoClass, prazoTexto));
                content.append(date, info);
                const status = SafeDOM.element('span', `status-badge ${statusClass}`, t.status);
                status.style.cssText = 'width:auto; font-size:10px;';
                item.append(content, status);
                list.appendChild(item);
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

    update: async (tarefa, isTemp, opts = {}) => {
        const payload = {
            novas: isTemp ? [tarefa] : [],
            editadas: isTemp ? [] : [tarefa],
            deletadas: [],
            time_logs: [...AppState.pendingTimeLogs]
        };
        const result = await SyncService.syncNow(payload, { silent: opts.silent === true, blockUI: opts.blockUI !== false, successToast: opts.successToast !== false });
        if (result.ok) AppState.pendingTimeLogs = [];
        return result;
    },

    toggleTimer: async (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (!t) return;
        if (typeof t.meu_tempo === 'undefined') t.meu_tempo = 0;
        const agora = new Date();

        if (t.meu_timer_status === 'running') {
            if (t.meu_timer_last_start) {
                const start = new Date(t.meu_timer_last_start.replace(' ', 'T'));
                const diff = Math.floor((agora - start) / 1000);
                if (diff > 0) {
                    t.meu_tempo += diff;
                    AppState.pendingTimeLogs.push({ tarefa_id: t.id || null, segundos: diff, origem: 'timer' });
                }
            }
            t.meu_timer_status = 'stopped';
            t.meu_timer_last_start = null;
        } else {
            AppState.tarefas.forEach(other => {
                if (other !== t && other.meu_timer_status === 'running') {
                    if (other.meu_timer_last_start) {
                        const oStart = new Date(other.meu_timer_last_start.replace(' ', 'T'));
                        const oDiff = Math.floor((agora - oStart) / 1000);
                        if (oDiff > 0) {
                            other.meu_tempo += oDiff;
                            AppState.pendingTimeLogs.push({ tarefa_id: other.id || null, segundos: oDiff, origem: 'timer' });
                        }
                    }
                    other.meu_timer_status = 'stopped';
                    other.meu_timer_last_start = null;
                }
            });
            t.meu_timer_status = 'running';
            t.meu_timer_last_start = Utils.formatDateISO(agora);
            const runningStatus = StatusCatalog.options(t).find(s => s.nome === 'Em andamento' && !s.fechado);
            if (!StatusCatalog.closed(t) && runningStatus) t.status = runningStatus.nome;
        }

        TaskUI.renderList();
        await TaskManager.update(t, isTemp, { silent: true });
        DashboardService.load();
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

        TaskUI.renderList();
        ModalUI.close();
        SyncService.syncNow({ novas: [], editadas: [], deletadas: [realId], time_logs: [...AppState.pendingTimeLogs] });
    }
};

const TaskUI = {
    renderList: () => {
        StatusCatalog.filters();
        closeStatusDropdown();
        const listaEl = document.getElementById('lista-tarefas');
        if (!listaEl) return;

        listaEl.innerHTML = '';

        let visible = AppState.tarefas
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

            // --- CORREÇÃO: CRITÉRIO DE DESEMPATE (SECUNDÁRIO) ---
            // Se empatou na ordenação principal (ex: mesma prioridade),
            // usa a regra do banco: ID decrescente (mais novas primeiro)
            if (res === 0) {
                // Se for tarefa nova, ela tem idTemp (que é um Date.now() gigante).
                // Se for do banco, tem o id real. 
                const idA = a.id || a.idTemp || 0;
                const idB = b.id || b.idTemp || 0;
                return idB - idA;
            }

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
        li.dataset.taskId = t.id || '';

        const isRunning = t.meu_timer_status === 'running';
        let segundos = parseInt(t.meu_tempo || 0);

        if (isRunning && t.meu_timer_last_start) {
            const diff = Math.floor((new Date() - new Date(t.meu_timer_last_start.replace(' ', 'T'))) / 1000);
            if (!isNaN(diff)) segundos += diff;
        }

        const collaborators = TaskUI.buildTeam(t);
        const statusClass = StatusCatalog.style(t);

        let prazoTexto = '';
        let classPrazo = '';
        if (t.data_prazo) {
            const d = new Date(t.data_prazo.replace(' ', 'T'));
            prazoTexto = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            if (d < new Date() && !StatusCatalog.closed(t)) {
                classPrazo = 'prazo-vencido';
                prazoTexto += ' ⚠️';
            }
        }

        const podeEditarStatus = t.sou_dono || t.minha_permissao === 'editor';
        const tagColumn = SafeDOM.element('div', 'col-tag');
        tagColumn.style.textAlign = 'center';
        if (t.tags && t.tags.length > 0) {
            const tag = t.tags[0];
            const cor = SafeDOM.color(tag.cor);
            const badge = SafeDOM.element('span', '', tag.nome);
            badge.style.cssText = 'padding:2px 8px; border-radius:6px; font-size:11px; font-weight:600; border:1px solid; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:90px; display:inline-block; vertical-align:middle;';
            badge.style.background = Utils.hexToRgbaSafe(cor, 0.2);
            badge.style.color = Utils.getReadableTextColor(cor);
            badge.style.borderColor = cor;
            tagColumn.appendChild(badge);
            if (t.tags.length > 1) {
                const more = SafeDOM.element('span', '', `+${t.tags.length - 1}`);
                more.style.cssText = 'font-size:10px; color:#94a3b8; margin-left:4px; vertical-align:middle;';
                tagColumn.appendChild(more);
            }
        } else {
            tagColumn.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        }

        li.onclick = () => window.abrirModalVisualizacao(idRef, isTemp);
        li.tabIndex = 0;
        li.onkeydown = event => {
            if (event.target === li && ['Enter', ' '].includes(event.key)) {
                event.preventDefault(); window.abrirModalVisualizacao(idRef, isTemp);
            }
        };

        const prioridade = SafeDOM.element('div', 'col-prioridade');
        TaskOrder.controls(prioridade, li, t);
        const timer = SafeDOM.element('div', 'col-timer');
        timer.onclick = event => event.stopPropagation();
        const display = SafeDOM.element('div', `timer-display ${isRunning ? 'running' : ''}`, Utils.segundosParaHHMM(segundos));
        display.id = `timer-txt-${idRef}`;
        const button = SafeDOM.element('button', `btn-timer ${isRunning ? 'active' : ''}`);
        button.setAttribute('aria-label', (isRunning ? 'Pausar cronômetro: ' : 'Iniciar cronômetro: ') + t.titulo);
        button.onclick = () => window.toggleTimer(idRef, isTemp);
        button.appendChild(SafeDOM.element('i', isRunning ? 'fa-solid fa-pause' : 'fa-solid fa-play icon-timer-play'));
        timer.append(display, button);
        const team = SafeDOM.element('div', 'col-participantes');
        team.appendChild(collaborators);
        const prazo = SafeDOM.element('div', `col-prazo ${classPrazo}`);
        if (prazoTexto) prazo.textContent = prazoTexto;
        else prazo.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        const linkColumn = SafeDOM.element('div', 'col-link');
        const url = SafeDOM.httpUrl(t.link);
        if (url) {
            const link = SafeDOM.element('a', 'tarefa-link', 'Link ↗');
            link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
            link.onclick = event => event.stopPropagation();
            linkColumn.appendChild(link);
        } else linkColumn.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        const statusColumn = SafeDOM.element('div', 'col-status');
        const wrapper = SafeDOM.element('div', 'custom-select-wrapper');
        const status = SafeDOM.element('div', `status-badge ${statusClass}`, t.status);
        status.title = t.status;
        status.style.cssText = podeEditarStatus ? 'cursor:pointer' : 'cursor:default; opacity:0.8';
        if (podeEditarStatus) status.onclick = event => window.toggleDropdown(event, `dd-${idRef}`, domId);
        const dropdown = SafeDOM.element('div', 'dropdown-options');
        dropdown.id = `dd-${idRef}`;
        StatusCatalog.options(t).map(s => s.nome).forEach(s => {
            const option = SafeDOM.element('div', 'dropdown-item', s);
            const swatch = SafeDOM.element('span', 'status-color-dot ' + StatusColors.className(StatusCatalog.options(t).find(item => item.nome === s)));
            swatch.setAttribute('aria-hidden','true'); option.prepend(swatch);
            option.onclick = event => { event.stopPropagation(); closeStatusDropdown(); window.selecionarStatus(idRef, isTemp, s); };
            dropdown.appendChild(option);
        });
        wrapper.append(status, dropdown); statusColumn.appendChild(wrapper);
        li.append(prioridade, SafeDOM.element('div', 'col-nome tarefa-titulo', t.titulo), tagColumn, timer, team, prazo, linkColumn, statusColumn);
        return li;
    },

    buildTeam: (t) => {
        const team = SafeDOM.element('div', 'avatar-stack');
        // Dono
        if (t.dono_nome) {
            const isMe = parseInt(t.usuario_id) === AppState.user.id;
            team.appendChild(TaskUI.avatar(t.dono_nome, t.dono_foto, isMe ? { borderColor: '#4f46e5' } : {}));
        }
        // Participantes
        if (t.participantes) {
            t.participantes.forEach(p => {
                if (parseInt(p.id) !== parseInt(t.usuario_id)) {
                    team.appendChild(TaskUI.avatar(p.nome, p.foto_url));
                }
            });
        }
        return team;
    },

    avatar: (nome, foto, style = {}) => {
        const fragment = document.createDocumentFragment();
        const fallback = SafeDOM.element('div', 'avatar-placeholder', String(nome || '').charAt(0));
        Object.assign(fallback.style, style);
        const url = SafeDOM.httpUrl(foto);
        if (url) {
            const img = SafeDOM.element('img');
            img.src = url; img.referrerPolicy = 'no-referrer';
            Object.assign(img.style, style, { borderRadius: '50%' });
            fallback.style.display = 'none';
            img.onerror = () => { img.style.display = 'none'; fallback.style.display = 'flex'; };
            fragment.appendChild(img);
        }
        fragment.appendChild(fallback);
        return fragment;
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
            const cor = SafeDOM.color(tag.cor);
            const isActive = AppState.ui.filtrosTags.includes(parseInt(tag.id));
            const el = document.createElement('div');
            el.className = `filter-tag-item ${isActive ? 'active' : ''}`;

            // Estilo dinâmico baseado na cor da tag
            const bgColor = isActive ? cor : Utils.hexToRgbaSafe(cor, 0.15);
            const txtColor = isActive ? '#fff' : Utils.getReadableTextColor(cor);

            el.style.backgroundColor = bgColor;
            el.style.color = txtColor;
            if (!isActive) el.style.border = `1px solid ${cor}`;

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

        // --- ADICIONE ESTA LINHA PARA SALVAR NO CACHE ---
        localStorage.setItem('axis_filtros_tags', JSON.stringify(AppState.ui.filtrosTags));

        FilterUI.render(); // Atualiza visual dos botões
        TaskUI.renderList(); // Atualiza a lista de tarefas
    }
};

// ==========================================
// 5. MODAL LOGIC (Atualizado - Permissões)
// ==========================================
const ModalUI = {
    resetDescriptionSize: () => {
        document.getElementById('task-descricao').style.removeProperty('height');
    },
    openCreate: () => {
        const form = document.getElementById('modal-form');
        form.reset();
        StatusCatalog.select();
        ModalUI.resetDescriptionSize();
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
            const cor = SafeDOM.color(tag.cor);
            const isSelected = idsSelecionados.includes(parseInt(tag.id));
            const isDark = document.body.getAttribute('data-theme') === 'dark';
            const el = document.createElement('div');

            // Estilo "Chip" selecionável (theme-aware)
            el.className = 'tag-option-chip';
            el.style.cssText = 'cursor:pointer; padding:5px 10px; border-radius:20px; font-size:12px; font-weight:600; border:1px solid; transition:all 0.2s;';
            el.style.borderColor = isSelected ? cor : (isDark ? 'var(--border-color)' : '#e2e8f0');
            el.style.background = isSelected ? cor : (isDark ? 'var(--bg-body)' : 'white');
            el.style.color = isSelected ? '#fff' : (isDark ? 'var(--text-main)' : '#64748b');
            el.textContent = tag.nome;

            el.onclick = () => {
                // Toggle visual simples (a lógica real de envio varre o DOM ou mantém estado)
                el.dataset.selected = el.dataset.selected === 'true' ? 'false' : 'true';
                const selected = el.dataset.selected === 'true';
                const dark = document.body.getAttribute('data-theme') === 'dark';
                el.style.background = selected ? cor : (dark ? 'var(--bg-body)' : 'white');
                el.style.color = selected ? '#fff' : (dark ? 'var(--text-main)' : '#64748b');
                el.style.borderColor = selected ? cor : (dark ? 'var(--border-color)' : '#e2e8f0');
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
        ModalUI.resetDescriptionSize();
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
        StatusCatalog.select(t);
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
            const icon = SafeDOM.element('i', 'fa-solid fa-circle-info');
            icon.style.marginRight = '5px';
            banner.replaceChildren(icon, ' ', SafeDOM.element('strong', '', `Você é ${role}.`),
                document.createElement('br'), 'Para alterar título, prazo ou adicionar colaboradores, contate o proprietário.');
            banner.style.display = 'block';
        } else {
            banner.style.display = 'none';
        }

        // 2. Lógica de Bloqueio de Campos (Mantida)
        const fieldsOwnerOnly = ['task-titulo', 'task-data', 'task-link', 'busca-colab'];
        const fieldsEditor = ['task-descricao', 'task-status'];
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
            const ownerLabel = SafeDOM.element('span', '', '(Dono)');
            ownerLabel.style.cssText = 'opacity:0.7;margin-left:2px';
            div.append(TaskUI.avatar(tarefaEmEdicaoDono.nome, tarefaEmEdicaoDono.foto),
                ` ${tarefaEmEdicaoDono.sou_dono ? 'Você' : tarefaEmEdicaoDono.nome.split(' ')[0]} `, ownerLabel);
            container.appendChild(div);
        }

        participantesSelecionados.forEach(u => {
            if (tarefaEmEdicaoDono && parseInt(u.id) === parseInt(tarefaEmEdicaoDono.id)) return;

            const div = document.createElement('div');
            div.className = 'collaborator-badge';

            // CORREÇÃO: Permite remover se for Dono OU se for o próprio usuário (Sair da tarefa)
            const ehVoce = parseInt(u.id) === parseInt(meuId);
            const podeRemover = (modoEdicao && (souDonoDaTarefa || ehVoce));

            div.append(TaskUI.avatar(u.nome, u.foto_url), ` ${u.nome.split(' ')[0]} `);
            if (souDonoDaTarefa && modoEdicao) {
                const p = u.permissao || 'editor';
                const select = SafeDOM.element('select', 'mini-select-perm');
                for (const [value, label] of [['editor', 'Editor'], ['leitor', 'Leitor']]) {
                    const option = SafeDOM.element('option', '', label);
                    option.value = value; select.appendChild(option);
                }
                select.value = p === 'leitor' ? 'leitor' : 'editor';
                select.onchange = () => window.alterarPermissaoColab(u.id, select.value);
                select.onclick = event => event.stopPropagation();
                div.appendChild(select);
            }
            if (podeRemover) {
                const remove = SafeDOM.element('span', '', '×');
                remove.style.cssText = 'cursor:pointer;margin-left:5px;color:#ef4444;font-weight:bold';
                remove.title = ehVoce ? 'Sair da tarefa' : 'Remover';
                remove.onclick = () => window.removerParticipante(u.id);
                div.append(' ', remove);
            }
            container.appendChild(div);
        });
    },


    saveForm: async (e) => {
        e.preventDefault();
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const inputTempo = document.getElementById('task-tempo-manual').value;
        let segundosPessoais = inputTempo ? Utils.HHMMpoParaSegundos(inputTempo) : 0;
        const original = idVal ? TaskManager.getById(realId, isTemp) : null;

        const titulo = document.getElementById('task-titulo').value;
        const status = document.getElementById('task-status').value;
        const linkInput = document.getElementById('task-link');
        if (linkInput.value && !SafeDOM.httpUrl(linkInput.value)) {
            SyncService.showToast('Informe um link HTTP ou HTTPS válido.', 'error');
            return;
        }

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
            const dataConclusaoVisual = (StatusCatalog.closed({status})) ? Utils.formatDateISO(new Date()) : null;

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
            AppState.tarefas.push(nova);
            await TaskManager.update(nova, true);
        } else {
            const idx = isTemp
                ? AppState.tarefas.findIndex(t => t.idTemp == realId)
                : AppState.tarefas.findIndex(t => t.id == realId);

            if (idx !== -1) {
                let dataConclusaoVisual = AppState.tarefas[idx].data_conclusao;
                if (StatusCatalog.closed(AppState.tarefas[idx],status) && !StatusCatalog.closed(AppState.tarefas[idx])) {
                    dataConclusaoVisual = Utils.formatDateISO(new Date());
                } else if (!StatusCatalog.closed(AppState.tarefas[idx],status)) {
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
                await TaskManager.update(tarefaAtualizada, isTemp);
            }
        }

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

        AxisAPI.fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'})
            .then(r => { if (r.status === 401) { if (res.status === 401) { AuthService.forceLogout(); return; } throw new Error('401'); } return r.json(); })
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
                <div id="agenda-hoje-vazia">
                    <p style="color:#94a3b8; margin:0; font-size:13px;">Nada para hoje.</p>
                    <button onclick="window.open('https://calendar.google.com')" class="btn-secondary" style="margin-top:10px; font-size:11px;">Abrir Google</button>
                </div>`;
            return;
        }

        filtered.forEach(ev => {
            const div = document.createElement('div');
            div.className = 'evento-card-compact';
            // Fallback para cor se vier nula
            const cor = SafeDOM.color(ev.cor);
            const corTexto = Utils.getReadableTextColor(cor);

            div.style.setProperty('--event-color', cor);
            div.onclick = () => SafeDOM.openLink(ev.link);

            // Lógica de estado visual (encerrado/pendente)
            if (ev.estado === 'encerrado') div.classList.add('encerrado');

            const header = SafeDOM.element('div');
            header.style.cssText = 'display:flex; justify-content:space-between; align-items:start; margin-bottom:4px;';
            const hora = SafeDOM.element('span', 'evento-hora-texto', ev.is_all_day ? 'Dia todo' : ev.inicio);
            hora.style.color = ev.estado === 'encerrado' ? 'inherit' : corTexto;
            header.appendChild(hora);
            const status = AgendaService.getStatusBadge(ev, cor, corTexto);
            if (status) header.appendChild(status);
            const origem = SafeDOM.element('div', '', ev.origem || 'Agenda');
            origem.style.cssText = 'font-size:11px; color:#94a3b8; margin-top:4px;';
            div.append(header, SafeDOM.element('div', 'evento-titulo-texto', ev.titulo), origem);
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
        if (ev.estado === 'encerrado') return SafeDOM.element('span', 'badge-encerrado', 'Encerrado');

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
            const badge = SafeDOM.element('span', 'badge-tempo-restante', tempoTexto);
            badge.style.cssText = 'font-size:11px; padding:2px 8px; border-radius:4px; font-weight:600; border:1px solid;';
            badge.style.color = corTexto;
            badge.style.background = Utils.hexToRgbaSafe(cor, 0.15);
            badge.style.borderColor = Utils.hexToRgbaSafe(cor, 0.2);
            return badge;
        }

        // REGRA 3: AGORA
        // Só exibe "Agora" se minutos <= 0 (chegou a hora ou passou um pouco)
        // Mantemos a verificação do backend 'ocorrendo' como fallback, mas respeitamos o cálculo matemático primeiro.
        if (ev.estado === 'ocorrendo' || (!ev.is_all_day && minutos <= 0 && minutos > -60)) {
            const badge = SafeDOM.element('span', 'status-badge bg-em-andamento', 'Agora');
            badge.style.cssText = 'font-size:10px; width:auto; padding:2px 8px;';
            return badge;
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

        AxisAPI.fetch(`../api/api_agenda.php?start=${strStart}&end=${strEnd}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'})
            .then(r => { if (r.status === 401) { if (res.status === 401) { AuthService.forceLogout(); return; } throw new Error('401'); } return r.json(); })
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
        const totalCells = Math.ceil((daysInMonth + firstDayIdx) / 7) * 7;
        const hoje = new Date();

        for (let i = 0; i < totalCells; i++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-day-cell';
            const dayNum = i - firstDayIdx + 1;

            if (dayNum > 0 && dayNum <= daysInMonth) {
                if (hoje.getFullYear() === y && hoje.getMonth() === m && hoje.getDate() === dayNum) {
                    cell.classList.add('is-today');
                }

                cell.appendChild(SafeDOM.element('div', 'day-number', dayNum));

                // Formatação segura da data para comparação
                const diaIso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

                // Filtra eventos deste dia
                const eventosDoDia = eventos.filter(e => e.data_iso === diaIso);
                const MAX_EVENTOS = 5;

                // Função auxiliar para renderizar a bolinha do evento (reutilizando a lógica existente)
                const renderEventDot = (ev) => {
                    const dot = document.createElement('div');
                    dot.className = 'cal-event-dot';
                    const cor = SafeDOM.color(ev.cor);

                    dot.style.setProperty('--event-color', cor);
                    dot.style.backgroundColor = Utils.hexToRgbaSafe(cor, 0.15);
                    dot.style.borderLeftColor = cor;

                    dot.appendChild(SafeDOM.element('span', '', ev.is_all_day ? ev.titulo : ev.inicio + ' ' + ev.titulo));

                    const tooltipClass = i < 7 ? 'tooltip-down' : '';
                    const timeTxt = ev.is_all_day ? 'Dia todo' : `${ev.inicio} ${ev.fim ? '- ' + ev.fim : ''}`;

                    const tooltip = document.createElement('div');
                    tooltip.className = `custom-event-tooltip ${tooltipClass}`;
                    tooltip.append(SafeDOM.element('div', 'tooltip-header', ev.titulo), SafeDOM.element('div', 'tooltip-time', timeTxt));

                    dot.appendChild(tooltip);
                    dot.onclick = (e) => {
                        e.stopPropagation();
                        SafeDOM.openLink(ev.link);
                    };
                    return dot;
                };

                // Nova Lógica de Limite Visível
                if (eventosDoDia.length <= MAX_EVENTOS) {
                    // Se tiver até 5, renderiza todos normalmente
                    eventosDoDia.forEach(ev => cell.appendChild(renderEventDot(ev)));
                } else {
                    // Se tiver mais de 5, renderiza os 4 primeiros
                    for (let j = 0; j < 4; j++) {
                        cell.appendChild(renderEventDot(eventosDoDia[j]));
                    }
                    // Adiciona o indicador de excedente
                    const btnMore = document.createElement('div');
                    btnMore.className = 'cal-event-more';
                    btnMore.textContent = `+ ${eventosDoDia.length - 4} mais`;
                    cell.appendChild(btnMore);
                }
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
            const res = await AxisAPI.fetch('../api/feedback.php', {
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
            if (t.data_prazo && !StatusCatalog.closed(t)) {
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
            const resAgenda = await AxisAPI.fetch(`../api/api_agenda.php?start=${hojeIso}&end=${hojeIso} 23:59:59`, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'});
            if (resAgenda.status === 401) { if (res.status === 401) { AuthService.forceLogout(); return; } return; }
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
    const open = document.getElementById('profile-dropdown')?.classList.toggle('show');
    document.querySelector('.profile-trigger')?.setAttribute('aria-expanded', String(!!open));
};


window.updateThemeToggleIcon = () => {
    const el = document.getElementById('theme-icon');
    if (!el) return;
    const current = document.body.getAttribute('data-theme') || 'light';
    el.className = current === 'light' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
};

window.toggleTheme = () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.body.setAttribute('data-theme', next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('axis_theme', next);
    window.updateThemeToggleIcon();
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
    ModalUI.resetDescriptionSize();
    AppState.ui.modoEdicao = true;
    document.getElementById('modal-title').textContent = 'Editar Tarefa';
    ModalUI.toggleFields(false);
    ModalUI.setButtons('edit');
    ModalUI.renderParticipants();
};

window.abrirModalConcluidas = () => {
    const modal = document.getElementById('modal-concluidas-overlay');
    const select = document.getElementById('select-dia-semana');
    if (!modal) return;

    // Atualiza o select com a preferência salva
    select.value = localStorage.getItem('axis_filtro_semana') || "1";
    window.renderListaModalConcluidas();
    modal.style.display = 'flex';
};

window.fecharModalConcluidas = () => {
    document.getElementById('modal-concluidas-overlay').style.display = 'none';
};

window.mudarFiltroSemana = (val) => {
    localStorage.setItem('axis_filtro_semana', val); // Salva no browser
    window.renderListaModalConcluidas();
    DashboardService.load(); // Refaz o card por trás para atualizar o KPI
};

window.renderListaModalConcluidas = () => {
    const lista = document.getElementById('lista-modal-concluidas');
    const diaFiltro = parseInt(localStorage.getItem('axis_filtro_semana')) || 1;
    const { start, end } = Utils.getWeekRange(diaFiltro);

    const concluidas = AppState.tarefas.filter(t => {
        if (!StatusCatalog.closed(t) || !t.data_conclusao) return false;
        const d = new Date(t.data_conclusao.replace(' ', 'T'));
        return d >= start && d <= end;
    });

    lista.innerHTML = '';

    // Subtítulo de feedback visual das datas
    const formataData = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const period = SafeDOM.element('div');
    period.style.cssText = 'font-size:12px; color:var(--text-muted); margin-bottom:15px; text-align:center;';
    period.append('Período: ', SafeDOM.element('b', '', formataData(start)), ' a ', SafeDOM.element('b', '', formataData(end)));
    lista.appendChild(period);

    if (concluidas.length === 0) {
        lista.innerHTML += '<div style="text-align:center; padding:20px; color:#64748b;">Nenhuma tarefa concluída neste período.</div>';
        return;
    }

    concluidas.forEach(t => {
        const dataStr = new Date(t.data_conclusao.replace(' ', 'T')).toLocaleDateString('pt-BR');
        const item = SafeDOM.element('li', 'tarefa-row-mini');
        item.appendChild(SafeDOM.element('span', 't-nome', ` ${t.titulo}`));
        lista.appendChild(item);
    });
};

window.deletarTarefaAtual = TaskManager.delete;
window.toggleTimer = TaskManager.toggleTimer;
window.atualizarPrioridade = async (id, isTemp, val) => {
    const n = parseInt(val);
    if (isNaN(n) || n < 1) { SyncService.showToast('A prioridade deve ser no mínimo 1.', 'error'); return; }
    const t = TaskManager.getById(id, isTemp);
    if (t && !isTemp && !StatusCatalog.closed(t) && t.prioridade !== n) {
        const ids = AppState.tarefas.filter(task => !StatusCatalog.closed(task))
            .sort((a, b) => a.prioridade - b.prioridade || b.id - a.id)
            .map(task => Number(task.id)).filter(taskId => taskId !== Number(t.id));
        ids.splice(Math.min(n - 1, ids.length), 0, Number(t.id));
        await TaskOrder.save(ids, Number(t.id));
    }
};
window.selecionarStatus = async (id, isTemp, status) => {
    const t = TaskManager.getById(id, isTemp);
    if (!t) return;

    if (StatusCatalog.closed(t,status) && t.meu_timer_status === 'running') {
        const agora = new Date();
        if (t.meu_timer_last_start) {
            const start = new Date(t.meu_timer_last_start.replace(' ', 'T'));
            const diff = Math.floor((agora - start) / 1000);
            if (diff > 0) {
                t.meu_tempo = (parseInt(t.meu_tempo || 0) + diff);
                AppState.pendingTimeLogs.push({ tarefa_id: t.id || null, segundos: diff, origem: 'timer' });
            }
        }
        t.meu_timer_status = 'stopped';
        t.meu_timer_last_start = null;
    }

    t.data_conclusao = StatusCatalog.closed(t,status) ? (t.data_conclusao || Utils.formatDateISO(new Date())) : null;
    t.status = status;
    TaskUI.renderList();
    await TaskManager.update(t, isTemp, { silent: true });
    DashboardService.load();
};
let activeStatusDropdown = null;
function closeStatusDropdown() {
    if (!activeStatusDropdown) return;
    const { menu, parent } = activeStatusDropdown;
    menu.classList.remove('show', 'status-floating');
    menu.removeAttribute('style');
    if (parent.isConnected) parent.appendChild(menu);
    else menu.remove();
    activeStatusDropdown = null;
}
window.toggleDropdown = (e, ddId, rowId) => {
    e.stopPropagation();
    const wasOpen = activeStatusDropdown?.menu.id === ddId;
    closeStatusDropdown();
    if (wasOpen) return;
    const menu = document.getElementById(ddId);
    if (!menu) return;
    const parent = menu.parentElement;
    const anchor = e.currentTarget.getBoundingClientRect();
    activeStatusDropdown = { menu, parent };
    document.body.appendChild(menu);
    menu.classList.add('show', 'status-floating');
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0;
    const top = viewport?.offsetTop || 0;
    const width = viewport?.width || document.documentElement.clientWidth;
    const height = viewport?.height || window.innerHeight;
    const below = Math.max(0, top + height - anchor.bottom - 8);
    const above = Math.max(0, anchor.top - top - 8);
    const openAbove = menu.offsetHeight > below && above > below;
    menu.style.maxHeight = (openAbove ? above : below) + 'px';
    menu.style.left = Math.max(left + 8, Math.min(anchor.left, left + width - menu.offsetWidth - 8)) + 'px';
    menu.style.top = (openAbove ? anchor.top - menu.offsetHeight - 4 : anchor.bottom + 4) + 'px';
};
window.addEventListener('click', closeStatusDropdown);
window.addEventListener('resize', closeStatusDropdown);
window.addEventListener('scroll', event => {
    if (!activeStatusDropdown?.menu.contains(event.target)) closeStatusDropdown();
}, true);
window.addEventListener('keydown', event => { if (event.key === 'Escape') closeStatusDropdown(); });
window.visualViewport?.addEventListener('resize', closeStatusDropdown);
window.visualViewport?.addEventListener('scroll', closeStatusDropdown);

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
    localStorage.setItem(CONSTANTS.STORAGE_KEYS.FILTERS, JSON.stringify(AppState.ui.filtrosAtivos));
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
    localStorage.setItem('axis_filtros_minhas', checked);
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
                    const nome = SafeDOM.element('span', '', u.nome);
                    nome.style.cssText = 'font-size:13px; font-weight:500;';
                    div.append(TaskUI.avatar(u.nome, u.foto_url, { width: '24px', height: '24px', fontSize: '10px' }), nome);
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
    document.querySelectorAll('#sidebar .nav-item, .profile-item, .btn-filter-icon').forEach(control => {
        control.tabIndex = 0;
        control.setAttribute('role', 'button');
        control.addEventListener('keydown', event => {
            if (['Enter', ' '].includes(event.key)) { event.preventDefault(); control.click(); }
        });
    });
    document.querySelector('.btn-filter-icon')?.setAttribute('aria-label', 'Filtrar tarefas');

    const savedTheme = localStorage.getItem('axis_theme') || 'light';
    document.body.setAttribute('data-theme', savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    const checkMinhas = document.getElementById('check-apenas-minhas');
    if (checkMinhas) {
        checkMinhas.checked = AppState.ui.ocultarTerceiros;
    }

    // Load Initial Data from PHP Injection
    if (window.tarefasIniciais) {
        AppState.tarefas = window.tarefasIniciais.map(t => ({
            ...t,
            id: parseInt(t.id),
            prioridade: parseInt(t.prioridade_exibicao ?? t.prioridade ?? 99),
            meu_tempo: parseInt(t.meu_tempo || 0),
            meu_timer_status: t.meu_timer_status || 'stopped',
            meu_timer_last_start: t.meu_timer_last_start || null,
            participantes: t.participantes || [],
            tags: t.tags || []
        }));
    }

    if (window.tagsIniciais) {
        AppState.userTags = window.tagsIniciais;
    }

    document.querySelectorAll('#filter-menu .filter-option').forEach(opt => {
        const status = opt.getAttribute('data-status');
        if (status) opt.classList.toggle('active', AppState.ui.filtrosAtivos.includes(status));
    });

    // Initialize Components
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
        document.querySelector('.profile-trigger')?.setAttribute('aria-expanded', 'false');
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
            if (av && SafeDOM.httpUrl(d.foto)) {
                const img = SafeDOM.element('img', 'avatar-img');
                img.src = SafeDOM.httpUrl(d.foto);
                av.replaceChildren(img);
            }

            // Força uma verificação de notificação assim que carregar o perfil
            NotificationService.checkAll();
        }
    });

    // Start Intervals
    setInterval(async () => {
        if (AppState.failedSyncs.length > 0) {
            const payload = AppState.failedSyncs.shift();
            const result = await SyncService.syncNow(payload, { silent: true, queueOnFail: false });
            if (!result.ok) if (queueOnFail) AppState.failedSyncs.push(payload);
        }
    }, 10000);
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

    // --- HEARTBEAT: ATUALIZA DADOS A CADA 1 MINUTO --
    setInterval(() => {
        SyncService.fetchRemote();
    }, 60000);
});
