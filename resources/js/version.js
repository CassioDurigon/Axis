import { CONSTANTS } from './shared/utils.js';
import { AppState } from './state.js';

export const VersionService = {
    init: () => {
        // Pega a versão atual da meta tag no HTML
        const metaVer = document.querySelector('meta[name="app-version"]');
        AppState.currentVersion = metaVer ? metaVer.content : '1.0';

        // Inicia o loop de verificação
        setInterval(VersionService.check, CONSTANTS.VERSION_CHECK_INTERVAL);
    },

    check: () => {
        fetch('../api/check_version.php')
            .then(response => response.json())
            .then(data => {
                // Se a versão do servidor for diferente da carregada
                if (data.version && data.version !== AppState.currentVersion) {
                    VersionService.showNotification(data);
                }
            })
            .catch(() => { /* Falha silenciosa */ });
    },

    showNotification: (data) => {
        const banner = document.getElementById('update-notification');
        const notesList = document.getElementById('update-notes-list');

        if (banner && notesList) {
            notesList.innerHTML = '';

            if (data.notes && Array.isArray(data.notes)) {
                data.notes.forEach(nota => {
                    const li = document.createElement('li');
                    li.textContent = nota;
                    notesList.appendChild(li);
                });
            } else {
                notesList.innerHTML = '<li>Melhorias gerais e correções de bugs.</li>';
            }

            banner.classList.remove('hidden');
            document.body.classList.add('no-scroll');
        }
    },

    reloadSystem: () => {
        const url = new URL(window.location.href);
        url.searchParams.set('reloadTime', Date.now());
        window.location.href = url.toString();
    }
};
