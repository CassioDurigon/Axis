(() => {
    const key = 'axis_theme';
    const root = document.documentElement;

    function apply(value) {
        const dark = value === 'dark';
        root.dataset.theme = dark ? 'dark' : 'light';
        const toggle = document.querySelector('[data-theme-toggle]');
        if (toggle) {
            toggle.setAttribute('aria-checked', String(dark));
            toggle.querySelector('[data-theme-label]').textContent = dark ? 'Tema escuro' : 'Tema claro';
            toggle.querySelector('[data-theme-icon]').className = dark ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
        }
    }

    try { apply(localStorage.getItem(key)); } catch { apply(null); }
    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.querySelector('[data-theme-toggle]');
        if (!toggle) return;
        apply(root.dataset.theme);
        toggle.addEventListener('click', event => {
            event.stopPropagation();
            apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
            try { localStorage.setItem(key, root.dataset.theme); } catch { /* Apenas nesta página. */ }
        });
    });

    window.addEventListener('storage', event => {
        if (event.key === key || event.key === null) apply(event.newValue);
    });
})();
