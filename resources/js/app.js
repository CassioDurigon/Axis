import { openReview } from './tasks/review.js';
import './shared/info.js';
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
import { forceSystemReload, toggleSidebar, toggleMenu, closeMenu, trocarAba, mudarMes } from './navigation.js';
import { selecionarStatus, abrirModalCriacao, fecharModal, ativarModoEdicao, abrirModalConcluidas, fecharModalConcluidas, mudarFiltroSemana, deletarTarefaAtual } from './tasks/actions.js';
import { alterarOrdenacao, toggleApenasMinhas } from './tasks/sorting.js';
import { buscarColaboradores } from './tasks/participants.js';
import { SafeDOM } from './shared/safe-dom.js';
import { AxisAPI } from './shared/api-client.js';
import { AxisPreferences } from './shared/preferences.js';
import { startTour } from './tour.js';
import { initial } from './shared/data.js';
import { bind } from './shared/bindings.js';

document.addEventListener('axis:open', ({detail}) => ModalUI.openView(detail.idRef, detail.isTemp));
document.addEventListener('axis:history', abrirModalConcluidas);
document.addEventListener('axis:timer', ({detail}) => TaskManager.toggleTimer(detail.idRef, detail.isTemp));
document.addEventListener('axis:status', ({detail}) => selecionarStatus(detail.idRef, detail.isTemp, detail.status));
document.addEventListener('axis:render', () => TaskUI.renderList());
document.addEventListener('axis:review', ({detail}) => {
    const task = TaskManager.getById(detail.id, false);
    if (!task?.redmine_issue) return SyncService.showToast('Atualize o vínculo da tarefa.', 'error');
    if (AppState.syncInFlight || AppState.failedSyncs.length) {
        return SyncService.showToast('Aguarde a sincronização das tarefas.', 'error');
    }
    ModalUI.close();
    openReview(task, (total, last) => {
        const live = TaskManager.getById(task.id, false);
        if (live?.redmine_issue === task.redmine_issue) Object.assign(live, {redmine_saldo: total, redmine_ultimo: last});
        TaskUI.renderList();
    }, SyncService.showToast, () => TaskManager.toggleTimer(task.id, false));
});

document.addEventListener('DOMContentLoaded', () => {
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

    document.getElementById('filter-menu')?.addEventListener('click', event => event.stopPropagation());
    window.addEventListener('click', () => {
        closeMenu();
        const listaSugestoes = document.getElementById('lista-sugestoes');
        if (listaSugestoes) listaSugestoes.style.display = 'none';
    });
    window.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeMenu()?.focus();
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
    SyncService.restoreQueue();
    setInterval(SyncService.retryNext, 10000);
    // UI Timer Update & Status Icon (A cada 1 segundo)
    setInterval(() => {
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
                icon.className = working ? 'fa-regular fa-bell' : 'fa-regular fa-bell-slash';
                icon.title = working ? 'Notificações ativas no horário de trabalho' : 'Notificações pausadas fora do expediente';
                icon.dataset.status = status;
            }
        }

        TaskUI.updateTimers();
    }, 1000);

    // --- HEARTBEAT: ATUALIZA DADOS A CADA 1 MINUTO --
    setInterval(() => {
        SyncService.fetchRemote();
    }, 60000);
    startTour();
});

bind('force-system-reload', forceSystemReload);
bind('toggle-profile-menu', toggleMenu);
bind('go-profile', () => location.assign('perfil.php'));
bind('go-about', () => location.assign('/views/sobre.php'));
bind('logout', () => AxisAPI.logout());
bind('trocar-aba', event => trocarAba(event.currentTarget.dataset.value));
bind('toggle-sidebar', toggleSidebar);
bind('abrir-modal-concluidas', abrirModalConcluidas);
bind('toggle-filter-menu', toggleMenu);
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
