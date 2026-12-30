export const Notices = {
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
};
