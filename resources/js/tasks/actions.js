import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { SyncService } from './sync.js';
import { DashboardService } from '../dashboard.js';
import { TaskManager } from './manager.js';
import { TaskUI } from './list.js';
import { ModalUI } from './modal.js';
import { TaskOrder } from './order.js';
import { SafeDOM } from '../shared/safe-dom.js';
import { AxisPreferences } from '../shared/preferences.js';

// Task Actions
export const abrirModalCriacao = (...args) => ModalUI.openCreate(...args);
export const abrirModalVisualizacao = (...args) => ModalUI.openView(...args);
export const fecharModal = (...args) => ModalUI.close(...args);

export const ativarModoEdicao = () => {
    ModalUI.resetDescriptionSize();
    AppState.ui.modoEdicao = true;
    document.getElementById('modal-title').textContent = 'Editar Tarefa';
    ModalUI.toggleFields(false);
    ModalUI.setButtons('edit');
    ModalUI.renderParticipants();
};

export const abrirModalConcluidas = () => {
    const modal = document.getElementById('modal-concluidas-overlay');
    const select = document.getElementById('select-dia-semana');
    if (!modal) return;

    // Atualiza o select com a preferência salva
    select.value = AxisPreferences.get('axis_filtro_semana') || "1";
    renderListaModalConcluidas();
    modal.style.display = 'flex';
};

export const fecharModalConcluidas = () => {
    document.getElementById('modal-concluidas-overlay').style.display = 'none';
};

export const mudarFiltroSemana = (val) => {
    AxisPreferences.set('axis_filtro_semana', val); // Salva no browser
    renderListaModalConcluidas();
    DashboardService.load(); // Refaz o card por trás para atualizar o KPI
};

export const renderListaModalConcluidas = () => {
    const lista = document.getElementById('lista-modal-concluidas');
    const diaFiltro = parseInt(AxisPreferences.get('axis_filtro_semana')) || 1;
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
    period.classList.add('history-period');
    period.append('Período: ', SafeDOM.element('b', '', formataData(start)), ' a ', SafeDOM.element('b', '', formataData(end)));
    lista.appendChild(period);

    if (concluidas.length === 0) {
        lista.innerHTML += '<div class="history-empty">Nenhuma tarefa concluída neste período.</div>';
        return;
    }

    concluidas.forEach(t => {
        const dataStr = new Date(t.data_conclusao.replace(' ', 'T')).toLocaleDateString('pt-BR');
        const item = SafeDOM.element('li', 'tarefa-row-mini');
        item.appendChild(SafeDOM.element('span', 't-nome', ` ${t.titulo}`));
        lista.appendChild(item);
    });
};

export const deletarTarefaAtual = (...args) => TaskManager.delete(...args);
export const toggleTimer = (...args) => TaskManager.toggleTimer(...args);
export const atualizarPrioridade = async (id, isTemp, val) => {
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
export const selecionarStatus = async (id, isTemp, status) => {
    if (isTemp) return SyncService.showToast('Aguarde a sincronização da tarefa.', 'error');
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
