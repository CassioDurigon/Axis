import { AuthService } from '../shared/auth.js';
import { AppState } from '../state.js';
import { DashboardService } from '../dashboard.js';
import { TaskUI } from './list.js';
import { FilterUI } from './filters.js';
import { TaskOrder } from './order.js';
import { AxisAPI } from '../shared/api-client.js';

export const SyncService = {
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

    syncNow: (payload, opts = {}) => {
        // O estado da tela pode mudar enquanto a conexão está indisponível.
        const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
        const batch = Object.freeze({ key, body: JSON.stringify(payload) });
        return SyncService.send(batch, opts);
    },

    send: async (batch, opts) => {
        AppState.syncInFlight = (AppState.syncInFlight || 0) + 1;
        const { silent = false, blockUI = true, successToast = true, queueOnFail = true } = opts;
        const shouldBlock = !silent && blockUI;
        const shouldToastSuccess = !silent && successToast;
        if (shouldBlock) SyncService.showBlockingLoader();

        let confirmed = false;
        try {
            const res = await AxisAPI.fetch('../core/sync.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Idempotency-Key': batch.key },
                body: batch.body
            });

            if (res.status === 401) {
                AuthService.forceLogout();
                return { ok: false, unauthorized: true };
            }

            const text = await res.text();
            if (res.status === 429) {
                const delay = Number(res.headers.get('Retry-After'));
                SyncService.retryAfter = Date.now() + (delay > 0 ? delay : 10) * 1000;
            }
            const transient = res.status === 408 || res.status === 429 || res.status >= 500;
            let result;
            try {
                result = JSON.parse(text);
            } catch {
                console.error('Resposta inválida ao sincronizar.');
            }

            if (!res.ok || result?.status !== 'success') {
                const retryable = transient || (res.ok && !result);
                SyncService.showToast(retryable ? 'Erro ao salvar. Tentando novamente...' :
                    'Alteração recusada. Recarregue a página e revise os dados.', 'error');
                if (queueOnFail && retryable) AppState.failedSyncs.push(batch);
                return { ok: false, result };
            }

            confirmed = true;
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
            if (confirmed) {
                console.error('Falha ao atualizar a tela:', error);
                SyncService.showToast('Salvo. Recarregue para atualizar a tela.', 'error');
                return { ok: true };
            }
            console.error('Erro de rede:', error);
            SyncService.showToast('Erro ao salvar. Tentando novamente...', 'error');
            if (queueOnFail) AppState.failedSyncs.push(batch);
            return { ok: false, error };
        } finally {
            AppState.syncInFlight--;
            if (shouldBlock) SyncService.hideBlockingLoader();
        }
    },

    retryNext: async () => {
        if (AppState.syncInFlight || !AppState.failedSyncs.length || Date.now() < SyncService.retryAfter) return;
        // Reenvie o corpo e a chave originais.
        await SyncService.send(AppState.failedSyncs.shift(), { silent: true });
    },

    fetchRemote: async () => {
        if (AppState.syncInFlight || AppState.failedSyncs.length || TaskOrder.busy || TaskOrder.dragging) return;
        if (AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') return;

        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

        try {
            const res = await fetch('../api/get_tarefas.php');
            if (res.status === 401) { AuthService.forceLogout(); return; }
            if (!res.ok) return;

            // Lemos como texto primeiro para fazer o diffing
            const textData = await res.text();
            if (AppState.syncInFlight || AppState.failedSyncs.length || TaskOrder.busy || TaskOrder.dragging) return;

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
