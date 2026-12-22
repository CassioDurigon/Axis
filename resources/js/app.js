import { CONSTANTS, Utils } from './shared/utils.js';
import { AppState } from './state.js';
import { SyncService } from './tasks/sync.js';
import { TaskManager } from './tasks/manager.js';
import { TaskUI } from './tasks/list.js';
import { FilterUI } from './tasks/filters.js';
import { ModalUI } from './tasks/modal.js';
import { AgendaService } from './agenda.js';
import { VersionService } from './version.js';
import { NotificationService } from './notifications.js';
import { forceSystemReload, toggleSidebar, toggleProfileMenu, toggleFilterMenu, trocarAba, mudarMes } from './navigation.js';
import { abrirModalCriacao, fecharModal, ativarModoEdicao, abrirModalConcluidas, fecharModalConcluidas, mudarFiltroSemana, deletarTarefaAtual } from './tasks/actions.js';
import { alterarOrdenacao, toggleApenasMinhas } from './tasks/sorting.js';
import { buscarColaboradores } from './tasks/participants.js';
import { SafeDOM } from './shared/safe-dom.js';
import { AxisAPI } from './shared/api-client.js';
import { AxisPreferences } from './shared/preferences.js';
import { startTour } from './tour.js';
import { initial } from './shared/data.js';
import { bind } from './shared/bindings.js';

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#sidebar .nav-item, .profile-item:not(button), .btn-filter-icon').forEach(control => {
        control.tabIndex = 0;
        control.setAttribute('role', 'button');
        control.addEventListener('keydown', event => {
            if (['Enter', ' '].includes(event.key)) { event.preventDefault(); control.click(); }
        });
    });
    document.querySelector('.btn-filter-icon')?.setAttribute('aria-label', 'Filtrar tarefas');


    const checkMinhas = document.getElementById('check-apenas-minhas');
    if (checkMinhas) {
        checkMinhas.checked = AppState.ui.ocultarTerceiros;
    }

    // Load Initial Data from PHP Injection
    if (initial.tarefasIniciais) {
        AppState.tarefas = initial.tarefasIniciais.map(t => ({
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

    if (initial.tagsIniciais) {
        AppState.userTags = initial.tagsIniciais;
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
    const lastTab = AxisPreferences.get(CONSTANTS.STORAGE_KEYS.LAST_TAB) || 'tarefas';
    trocarAba(lastTab);

    // Load Profile & Reminders
    fetch('../api/api_perfil.php').then(r => r.json()).then(d => {
        if (d) {
            AppState.user = {
                ...AppState.user,
                ...d,
                // Mapeia lembretes para ficar fácil de ler no NotificationService
                lembretes: (d.lembretes || []).filter(l => Number(l.ativo ?? 1) === 1).map(l => ({
                    id: l.id,
                    titulo: l.titulo,
                    valor: parseInt(l.frequencia_valor),
                    tipo: l.frequencia_tipo
                }))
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
    setInterval(SyncService.retryNext, 10000);
    // UI Timer Update & Status Icon (A cada 1 segundo)
    setInterval(() => {
        const agora = new Date();

        const nameEl = document.getElementById('header-nome');
        if (nameEl) {
            let icon = document.getElementById('user-status-icon');
            if (!icon) {
                icon = document.createElement('span');
                icon.id = 'user-status-icon';
                nameEl.after(icon);
            }
            const working = Boolean(NotificationService.getCurrentWorkShift());
            const status = working ? 'working' : 'sleeping';
            if (icon.dataset.status !== status) {
                icon.textContent = working ? '💼' : '💤';
                icon.title = working ? 'Horário de trabalho: Notificações Ativas' : 'Fora do expediente: Notificações Pausadas';
                icon.dataset.status = status;
            }
        }

        // Atualiza os cronômetros das tarefas.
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
    startTour();
});

bind('force-system-reload', forceSystemReload);
bind('toggle-profile-menu', toggleProfileMenu);
bind('go-profile', () => location.assign('perfil.php'));
bind('go-about', () => location.assign('/views/sobre.php'));
bind('logout', () => AxisAPI.logout());
bind('trocar-aba', event => trocarAba(event.currentTarget.dataset.value));
bind('toggle-sidebar', toggleSidebar);
bind('abrir-modal-concluidas', abrirModalConcluidas);
bind('toggle-filter-menu', toggleFilterMenu);
bind('toggle-apenas-minhas', event => toggleApenasMinhas(event.currentTarget.checked), 'change');
bind('alterar-ordenacao', event => alterarOrdenacao(event.currentTarget.dataset.value));
bind('abrir-modal-criacao', abrirModalCriacao);
bind('mudar-mes', event => mudarMes(Number(event.currentTarget.dataset.value)));
bind('fechar-modal', fecharModal);
bind('buscar-colaboradores', event => buscarColaboradores(event.currentTarget.value), 'keyup');
bind('deletar-tarefa-atual', deletarTarefaAtual);
bind('ativar-modo-edicao', ativarModoEdicao);
bind('fechar-modal-concluidas', fecharModalConcluidas);
bind('mudar-filtro-semana', event => mudarFiltroSemana(event.currentTarget.value), 'change');
