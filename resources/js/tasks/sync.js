import { Notices } from './notices.js';
import { AuthService } from '../shared/auth.js';
import { AppState } from '../state.js';
import { DashboardService } from '../dashboard.js';
import { TaskUI } from './list.js';
import { FilterUI } from './filters.js';
import { TaskOrder } from './order.js';
import { AxisAPI } from '../shared/api-client.js';

export const SyncService = {
    ...Notices,

    updateQueue() {
        const pending = AppState.failedSyncs;
        const notice = document.getElementById('sync-pending');
        if (notice) notice.hidden = !pending.length;
        if (!AppState.user.id) return;
        try {
            if (pending.length) sessionStorage.setItem('axis-sync', JSON.stringify({user: AppState.user.id, pending}));
            else sessionStorage.removeItem('axis-sync');
        } catch { /* A fila em memória continua disponível na aba. */ }
    },

    restoreQueue() {
        try {
            const saved = JSON.parse(sessionStorage.getItem('axis-sync'));
            if (AppState.user.id && saved?.user === AppState.user.id && Array.isArray(saved.pending)) {
                AppState.failedSyncs = saved.pending;
            }
        } catch { /* Armazenamento indisponível. */ }
        SyncService.updateQueue();
        window.addEventListener('online', SyncService.retryNext);
        window.addEventListener('beforeunload', event => {
            if (AppState.failedSyncs.length || AppState.syncInFlight) {
                event.preventDefault();
                event.returnValue = true;
            }
        });
        return SyncService.retryNext();
    },

    syncNow: (payload, opts = {}) => {
        // O estado da tela pode mudar enquanto a conexão está indisponível.
        const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
        const batch = Object.freeze({ key, body: JSON.stringify(payload) });
        SyncService.read = null;
        AppState.lastRawData = null;
        if (AppState.failedSyncs.length || AppState.syncInFlight) {
            AppState.failedSyncs.push(batch);
            SyncService.updateQueue();
            return Promise.resolve({ok: false, queued: true});
        }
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
                AppState.failedSyncs.unshift(batch);
                SyncService.updateQueue();
                AuthService.forceLogout();
                return { ok: false, unauthorized: true, queued: true };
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
                    (result?.message || 'Alteração recusada. Recarregue a página e revise os dados.'), 'error');
                if (queueOnFail && retryable) AppState.failedSyncs.unshift(batch);
                return { ok: false, result, queued: queueOnFail && retryable };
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
            if (queueOnFail) AppState.failedSyncs.unshift(batch);
            return { ok: false, error, queued: queueOnFail };
        } finally {
            AppState.syncInFlight--;
            SyncService.updateQueue();
            if (shouldBlock) SyncService.hideBlockingLoader();
        }
    },

    retryNext: async () => {
        if (AppState.syncInFlight || !AppState.failedSyncs.length || Date.now() < SyncService.retryAfter) return;
        // Reenvie o corpo e a chave originais.
        const batch = AppState.failedSyncs.shift();
        const result = await SyncService.send(batch, { silent: true });
        if (!result.ok && !result.queued) {
            const draft = document.getElementById('sync-draft');
            if (draft) {
                const payload = JSON.parse(batch.body);
                draft.hidden = false;
                draft.querySelector('pre').textContent += [...(payload.novas || []), ...(payload.editadas || [])]
                    .map(t => [t.titulo, t.descricao, t.link, t.status].filter(Boolean).join('\n')).join('\n') + '\n';
            }
        }
        if (result.ok && AppState.failedSyncs.length) return SyncService.retryNext();
        if (!AppState.failedSyncs.length) await SyncService.fetchRemote();
    },

    fetchRemote: async (force = false) => {
        if (AppState.syncInFlight || AppState.failedSyncs.length || TaskOrder.busy || TaskOrder.dragging) return;
        if (!force && AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') return;

        const active = document.activeElement;
        if (!force && active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

        try {
            const request = SyncService.read = Symbol();
            const headers = !force && AppState.lastRawData && SyncService.etag ? {'If-None-Match': SyncService.etag} : {};
            const res = await fetch('../api/get_tarefas.php', {headers});
            if (res.status === 304) return;
            if (res.status === 401) { AuthService.forceLogout(); return; }
            if (!res.ok) return;

            // Lemos como texto primeiro para fazer o diffing
            const textData = await res.text();
            if (request !== SyncService.read || AppState.syncInFlight || AppState.failedSyncs.length || TaskOrder.busy || TaskOrder.dragging) return;

            // SE NADA MUDOU NO BANCO, ABORTA A RENDERIZAÇÃO!
            SyncService.etag = res.headers?.get('ETag');
            if (!force && textData === AppState.lastRawData) {
                return;
            }

            // Se mudou, atualizamos o cache e renderizamos
            AppState.lastRawData = textData;
            const data = JSON.parse(textData);
            if (!Array.isArray(data) && !Array.isArray(data.tarefas)) return;
            AppState.redmine = data.redmine === true;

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

            const idRef = document.getElementById('task-id')?.value;
            if (idRef && !AppState.ui.modoEdicao && document.getElementById('modal-overlay').style.display === 'flex') {
                document.dispatchEvent(new CustomEvent('axis:open', {detail: {idRef, isTemp: false}}));
            }

            if (document.getElementById('view-dashboard') && document.getElementById('view-dashboard').style.display !== 'none') {
                DashboardService.load();
            }
        } catch (error) {
            console.error('Heartbeat error', error);
        }
    }
};
