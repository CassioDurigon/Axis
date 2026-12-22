import { CONSTANTS } from './shared/utils.js';
import { AppState } from './state.js';
import { DashboardService } from './dashboard.js';
import { AgendaService } from './agenda.js';
import { VersionService } from './version.js';
import { AxisPreferences } from './shared/preferences.js';

// Version Control
export const forceSystemReload = (...args) => VersionService.reloadSystem(...args);

export const toggleSidebar = () => {
    const sb = document.getElementById('sidebar');
    const icon = document.getElementById('toggle-icon');
    if (sb) {
        sb.classList.toggle('closed');
        document.body.classList.toggle('sidebar-closed');
        icon.className = sb.classList.contains('closed') ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
    }
};


export const toggleProfileMenu = (e) => {
    e.stopPropagation();
    const open = document.getElementById('profile-dropdown')?.classList.toggle('show');
    document.querySelector('.profile-trigger')?.setAttribute('aria-expanded', String(!!open));
};


export const toggleFilterMenu = (e) => {
    e.stopPropagation();
    document.getElementById('filter-menu')?.classList.toggle('show');
};

export const trocarAba = (aba) => {
    if (!document.getElementById('view-tarefas')) return;
    document.querySelectorAll('.view-section').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

    if (aba === 'tarefas') {
        document.getElementById('view-tarefas').style.display = 'block';
        document.getElementById('nav-tarefas').classList.add('active');
        AxisPreferences.set(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'tarefas');
    } else if (aba === 'agenda') {
        document.getElementById('view-agenda').style.display = 'block';
        document.getElementById('nav-agenda').classList.add('active');
        AxisPreferences.set(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'agenda');
        if (!AppState.ui.agendaCarregada) {
            AgendaService.loadVisual();
            AppState.ui.agendaCarregada = true;
        }
    } else if (aba === 'dashboard') {
        document.getElementById('view-dashboard').style.display = 'block';
        document.getElementById('nav-dashboard').classList.add('active');
        AxisPreferences.set(CONSTANTS.STORAGE_KEYS.LAST_TAB, 'dashboard');
        DashboardService.load(); // Carrega dados frescos
    }
};
export const mudarMes = (...args) => AgendaService.changeMonth(...args);
