'use strict';
// Explicit wrapper: never send the session token to an external origin.
export const AxisAPI = {
    fetch(input, options = {}) {
        const url = new URL(input, window.location.href);
        if (url.origin !== window.location.origin) throw new Error('Destino inválido.');
        const method = (options.method || 'GET').toUpperCase();
        if (!['GET', 'HEAD'].includes(method)) {
            const token = document.querySelector('meta[name="csrf-token"]')?.content;
            if (!token) throw new Error('Recarregue a página para continuar.');
            options = {...options, headers: {...options.headers, 'X-CSRF-Token': token}, credentials: 'same-origin'};
        }
        return fetch(input, options);
    },
    async logout() {
        const response = await this.fetch('../auth/logout.php', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'});
        if (response.ok || response.status === 401) window.location.replace('../auth/login.php?logout=success');
        else window.alert('Não foi possível sair. Recarregue a página e tente novamente.');
    }
};
