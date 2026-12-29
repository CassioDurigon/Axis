import { CONSTANTS } from '../shared/utils.js';
import { AppState } from '../state.js';
import { toggleFilter } from './sorting.js';
import { StatusColors, SafeDOM } from '../shared/safe-dom.js';
import { AxisPreferences } from '../shared/preferences.js';

export const StatusCatalog = {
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
            this.known = new Set(AxisPreferences.list('axis_status_known', this.defaults.map(s => s.nome)));
            if (!AxisPreferences.get(CONSTANTS.STORAGE_KEYS.FILTERS)) AppState.ui.filtrosAtivos = names.filter(n => all.some(s => s.nome === n && !s.fechado));
        }
        names.forEach(n => { if (!this.known.has(n) && all.some(s => s.nome === n && !s.fechado) && !AppState.ui.filtrosAtivos.includes(n)) AppState.ui.filtrosAtivos.push(n); this.known.add(n); });
        AxisPreferences.set('axis_status_known', JSON.stringify(names));
        AxisPreferences.set(CONSTANTS.STORAGE_KEYS.FILTERS, JSON.stringify(AppState.ui.filtrosAtivos));
        container.replaceChildren();
        names.forEach((name, index) => {
            const item = SafeDOM.element('button', 'filter-option', name);
            item.dataset.status = name;
            item.classList.toggle('active', AppState.ui.filtrosAtivos.includes(name));
            item.setAttribute('aria-pressed', String(item.classList.contains('active')));
            item.append(SafeDOM.element('span','check-circle'));
            item.onclick = () => {
                toggleFilter(name);
                container.children[index]?.focus({ preventScroll: true });
            };
            container.append(item);
        });
    }
};
