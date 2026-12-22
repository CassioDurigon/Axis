import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { SyncService } from './sync.js';
import { DashboardService } from '../dashboard.js';
import { TaskUI } from './list.js';
import { ModalUI } from './modal.js';

export const TaskManager = {
    getById: (id, isTemp) => {
        return AppState.tarefas.find(t => (isTemp ? t.idTemp == id : t.id == id));
    },

    update: async (tarefa, isTemp, opts = {}) => {
        const payload = {
            novas: isTemp ? [tarefa] : [],
            editadas: isTemp ? [] : [tarefa],
            deletadas: [],
            time_logs: AppState.pendingTimeLogs.splice(0)
        };
        return SyncService.syncNow(payload, { silent: opts.silent === true, blockUI: opts.blockUI !== false, successToast: opts.successToast !== false });
    },

    toggleTimer: async (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (isTemp) return SyncService.showToast('Aguarde a sincronização da tarefa.', 'error');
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
        SyncService.syncNow({ novas: [], editadas: [], deletadas: [realId], time_logs: AppState.pendingTimeLogs.splice(0) });
    }
};
