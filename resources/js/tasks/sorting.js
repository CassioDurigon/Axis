import { CONSTANTS } from '../shared/utils.js';
import { AppState } from '../state.js';
import { AxisPreferences } from '../shared/preferences.js';

// Filter & Sort
export const toggleFilter = (status) => {
    const { filtrosAtivos } = AppState.ui;
    if (filtrosAtivos.includes(status)) {
        AppState.ui.filtrosAtivos = filtrosAtivos.filter(s => s !== status);
    } else {
        AppState.ui.filtrosAtivos.push(status);
    }
    AxisPreferences.set(CONSTANTS.STORAGE_KEYS.FILTERS, JSON.stringify(AppState.ui.filtrosAtivos));
    document.dispatchEvent(new Event('axis:render'));
};
export const alterarOrdenacao = (col) => {
    if (AppState.ui.colOrdenacao === col) AppState.ui.ordemAsc = !AppState.ui.ordemAsc;
    else {
        AppState.ui.colOrdenacao = col;
        AppState.ui.ordemAsc = true;
    }
    document.dispatchEvent(new Event('axis:render'));
};

export const toggleApenasMinhas = (checked) => {
    AppState.ui.ocultarTerceiros = checked;
    AxisPreferences.set('axis_filtros_minhas', checked);
    document.dispatchEvent(new Event('axis:render'));
};
