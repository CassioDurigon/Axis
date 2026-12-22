import { CONSTANTS } from '../shared/utils.js';
import { AppState } from '../state.js';
import { TaskUI } from './list.js';
import { AxisPreferences } from '../shared/preferences.js';

// Filter & Sort
export const toggleFilter = (status, el) => {
    const { filtrosAtivos } = AppState.ui;
    if (filtrosAtivos.includes(status)) {
        AppState.ui.filtrosAtivos = filtrosAtivos.filter(s => s !== status);
        el.classList.remove('active');
    } else {
        AppState.ui.filtrosAtivos.push(status);
        el.classList.add('active');
    }
    AxisPreferences.set(CONSTANTS.STORAGE_KEYS.FILTERS, JSON.stringify(AppState.ui.filtrosAtivos));
    TaskUI.renderList();
};
export const alterarOrdenacao = (col) => {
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

export const toggleApenasMinhas = (checked) => {
    AppState.ui.ocultarTerceiros = checked;
    AxisPreferences.set('axis_filtros_minhas', checked);
    TaskUI.renderList();
};
