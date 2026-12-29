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
        icon.parentElement.setAttribute('aria-expanded', String(!sb.classList.contains('closed')));
        icon.className = sb.classList.contains('closed') ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
    }
};


export function closeMenu() {
    const trigger = document.querySelector('.profile-trigger[aria-expanded="true"], .btn-filter-icon[aria-expanded="true"]');
    if (trigger) {
        document.getElementById(trigger.getAttribute('aria-controls')).classList.remove('show');
        trigger.setAttribute('aria-expanded', 'false');
    }
    return trigger;
}

export function toggleMenu(event) {
    event.stopPropagation();
    const trigger = event.currentTarget;
    if (closeMenu() === trigger) return;
    document.getElementById(trigger.getAttribute('aria-controls')).classList.add('show');
    trigger.setAttribute('aria-expanded', 'true');
}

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
