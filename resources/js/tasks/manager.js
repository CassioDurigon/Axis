import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { SyncService } from './sync.js';
import { DashboardService } from '../dashboard.js';
import { TaskUI } from './list.js';

export const TaskManager = {
    getById: (id, isTemp) => {
        return AppState.tarefas.find(t => (isTemp ? t.idTemp == id : t.id == id));
    },

    update: async (tarefa, isTemp, opts = {}) => {
        const payload = {
            novas: isTemp ? [tarefa] : [],
            editadas: isTemp ? [] : [tarefa, ...(opts.stopped || [])],
            deletadas: [],
            time_logs: AppState.pendingTimeLogs.splice(0)
        };
        for (const edit of payload.editadas) {
            const live = TaskManager.getById(edit.id, false);
            if (!live) continue;
            for (const key of ['versao', 'versao_pessoal']) {
                if (edit[key] != null && live[key] === edit[key]) live[key]++;
            }
        }
        return SyncService.syncNow(payload, opts);
    },

    pause(t, now = new Date()) {
        if (t.meu_timer_status !== 'running') return;
        const start = Utils.clockStart(t);
        const end = Math.floor(now.getTime() / 1000);
        const seconds = end - Math.floor(start.getTime() / 1000);
        if (seconds >= 0) {
            t.meu_tempo = Number(t.meu_tempo || 0) + seconds;
            if (t.redmine_issue) t.redmine_saldo = Number(t.redmine_saldo || 0) + seconds;
            AppState.pendingTimeLogs.push({ tarefa_id: t.id, segundos: seconds, origem: 'timer',
                fim_unix: end, inicio: t.meu_timer_last_start, inicio_unix: Math.floor(start.getTime() / 1000) });
        }
        t.meu_timer_status = 'stopped';
        t.meu_timer_last_start = null;
        t.meu_inicio_unix = null;
    },

    toggleTimer: async (id, isTemp) => {
        const t = TaskManager.getById(id, isTemp);
        if (isTemp) return SyncService.showToast('Aguarde a sincronização da tarefa.', 'error');
        if (!t) return;
        const now = new Date();
        const stopped = [];
        const edit = {id: t.id, versao_pessoal: t.versao_pessoal};
        if (t.meu_timer_status === 'running') {
            TaskManager.pause(t, now);
        } else {
            for (const other of AppState.tarefas) {
                if (other !== t && other.meu_timer_status === 'running') {
                    TaskManager.pause(other, now);
                    stopped.push({id: other.id, versao_pessoal: other.versao_pessoal, meu_timer_status: 'stopped'});
                }
            }
            t.meu_timer_status = 'running';
            edit.meu_inicio_unix = t.meu_inicio_unix = Math.floor(now.getTime() / 1000);
            t.meu_timer_last_start = now.toLocaleString('sv-SE', {timeZone: 'America/Sao_Paulo'});
            const runningStatus = StatusCatalog.options(t).find(s => s.nome === 'Em andamento' && !s.fechado);
            if (!StatusCatalog.closed(t) && runningStatus && t.status !== runningStatus.nome && t.minha_permissao !== 'leitor') {
                edit.status = t.status = runningStatus.nome;
                edit.versao = t.versao;
            }
        }

        TaskUI.renderList();
        edit.meu_timer_status = t.meu_timer_status;
        const result = await TaskManager.update(edit, false, { silent: true, stopped });
        if (!result.ok && !result.queued) {
            AppState.lastRawData = null;
            await SyncService.fetchRemote();
        }
        DashboardService.load();
        return result;
    },

    delete: async () => {
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const t = TaskManager.getById(realId, isTemp);

        // Permission check
        if (!isTemp && t && t.usuario_id && parseInt(t.usuario_id) !== AppState.user.id) {
            alert("Apenas o dono pode excluir esta tarefa.");
            return;
        }

        if (!confirm("Excluir tarefa? O histórico pessoal e os saldos pendentes serão preservados no Axis.")) return;

        AppState.tarefas = AppState.tarefas.filter(item => (isTemp ? item.idTemp != realId : item.id != realId));

        TaskUI.renderList();
        const result = await SyncService.syncNow({ novas: [], editadas: [], deletadas: [realId], time_logs: AppState.pendingTimeLogs.splice(0) });
        if (!result.ok && !result.queued) await SyncService.fetchRemote(true);
        return result.ok || result.queued;
    }
};
