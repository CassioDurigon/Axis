import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { Notices } from './notices.js';
import { DashboardService } from '../dashboard.js';
import { SafeDOM } from '../shared/safe-dom.js';
import { AxisAPI } from '../shared/api-client.js';

/* Reorder the visible subset; the server preserves hidden slots. */
export const TaskOrder = {
    busy: false,
    dragging: false,
    ids() {
        return Array.from(document.querySelectorAll('#lista-tarefas .tarefa-row'), row => Number(row.dataset.taskId))
            .filter(id => !id || AppState.tarefas.some(task => Number(task.id) === id && !StatusCatalog.closed(task)));
    },
    applyPriorities(priorities) {
        AppState.tarefas.forEach(task => {
            if (priorities[task.id] !== undefined) task.prioridade = Number(priorities[task.id]);
        });
    },
    async save(ids, focusId) {
        if (this.busy || ids.some(id => !id)) return;
        if (AppState.syncInFlight || AppState.failedSyncs.length) {
            Notices.showToast('Aguarde a sincronização das alterações antes de reordenar.', 'error');
            return;
        }
        this.busy = true;
        Notices.showBlockingLoader();
        try {
            const response = await AxisAPI.fetch('../api/reorder_tasks.php', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids })
            });
            const result = await response.json();
            if (!response.ok || result.status !== 'success') throw new Error();
            this.applyPriorities(result.prioridades);
            AppState.ui.colOrdenacao = 'prioridade'; AppState.ui.ordemAsc = true;
            document.dispatchEvent(new Event('axis:render'));
            document.querySelector('#row-' + focusId + ' .task-drag-handle')?.focus({ preventScroll: true });
            Notices.showToast('Prioridades salvas.');
            DashboardService.load();
        } catch (_) {
            Notices.showToast('Não foi possível reordenar. Tente novamente.', 'error');
            document.dispatchEvent(new Event('axis:render'));
        } finally { this.busy = false; Notices.hideBlockingLoader(); }
    },
    move(id, offset) {
        const ids = this.ids(), from = ids.indexOf(id), to = from + offset;
        if (from < 0 || to < 0 || to >= ids.length) return;
        ids.splice(from, 1); ids.splice(to, 0, id); this.save(ids, id);
    },
    controls(container, row, task) {
        if (StatusCatalog.closed(task)) {
            const position = SafeDOM.element('span', 'priority-position', '-');
            position.setAttribute('aria-label', 'Tarefa fechada: sem prioridade ativa');
            container.append(position);
            return;
        }
        const id = Number(task.id);
        const handle = SafeDOM.element('button', 'task-drag-handle', '⠿');
        handle.type = 'button'; handle.title = 'Arraste para priorizar; use ↑ e ↓ no teclado';
        handle.setAttribute('aria-label', 'Mover tarefa: ' + task.titulo);
        handle.disabled = !id;
        handle.onclick = event => event.stopPropagation();
        handle.onkeydown = event => {
            if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
                event.preventDefault(); event.stopPropagation(); this.move(id, event.key === 'ArrowUp' ? -1 : 1);
            }
        };
        handle.onpointerdown = event => {
            if (this.busy || !id || event.button !== 0) return;
            event.preventDefault(); event.stopPropagation();
            this.dragging = true; handle.setPointerCapture(event.pointerId);
            row.classList.add('task-dragging');
            let target = null, after = false;
            const clear = () => document.querySelectorAll('.task-drop-before,.task-drop-after').forEach(el => el.classList.remove('task-drop-before', 'task-drop-after'));
            handle.onpointermove = move => {
                clear();
                target = document.elementFromPoint(move.clientX, move.clientY)?.closest('#lista-tarefas .tarefa-row');
                if (!target || target === row || !this.ids().includes(Number(target.dataset.taskId))) { target = null; return; }
                const rect = target.getBoundingClientRect(); after = move.clientY > rect.top + rect.height / 2;
                target.classList.add(after ? 'task-drop-after' : 'task-drop-before');
                if (move.clientY < 100) window.scrollBy(0, -18);
                else if (move.clientY > window.innerHeight - 100) window.scrollBy(0, 18);
            };
            const finish = cancelled => {
                clear(); this.dragging = false; row.classList.remove('task-dragging');
                handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
                if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
                if (cancelled || !target) return;
                const ids = this.ids().filter(value => value !== id);
                const index = ids.indexOf(Number(target.dataset.taskId));
                if (index < 0) return;
                ids.splice(index + (after ? 1 : 0), 0, id); this.save(ids, id);
            };
            handle.onpointerup = () => finish(false);
            handle.onpointercancel = () => finish(true);
        };
        container.append(handle);
        const arrows = SafeDOM.element('div', 'task-order-arrows');
        [-1, 1].forEach(offset => {
            const button = SafeDOM.element('button', 'task-move');
            button.append(SafeDOM.element('i', offset < 0 ? 'fa-solid fa-angle-up' : 'fa-solid fa-angle-down'));
            button.type = 'button'; button.disabled = !id;
            button.setAttribute('aria-label', (offset < 0 ? 'Subir ' : 'Descer ') + task.titulo);
            button.onclick = event => { event.stopPropagation(); this.move(id, offset); };
            arrows.append(button);
        });
        const position = SafeDOM.element('span', 'priority-position', String(task.prioridade));
        position.setAttribute('aria-label', 'Prioridade ' + task.prioridade);
        container.append(arrows, position);
    }
};
