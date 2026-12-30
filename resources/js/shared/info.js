// O popover nativo cuida de Escape, clique externo e retorno do foco.
document.querySelectorAll('[data-info]').forEach((note, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'info-trigger';
    button.setAttribute('aria-label', 'Informações sobre ' + note.dataset.info);
    button.textContent = 'i';
    note.id ||= 'axis-info-' + index;
    note.classList.add('info-panel');
    note.popover = 'auto';
    button.popoverTargetElement = note;
    button.setAttribute('aria-controls', note.id);
    button.setAttribute('aria-expanded', 'false');
    note.before(button);
    const position = () => {
        const rect = button.getBoundingClientRect();
        const left = Math.min(rect.left, innerWidth - note.offsetWidth - 12);
        const above = rect.top - note.offsetHeight - 6;
        note.style.left = Math.max(12, left) + 'px';
        note.style.top = (rect.bottom + note.offsetHeight + 18 > innerHeight && above > 12
            ? above : Math.max(12, Math.min(rect.bottom + 6, innerHeight - note.offsetHeight - 12))) + 'px';
    };
    note.addEventListener('toggle', () => {
        const open = note.matches(':popover-open');
        button.setAttribute('aria-expanded', String(open));
        if (open) {
            position();
            window.addEventListener('resize', position);
            window.addEventListener('scroll', position, true);
        } else {
            window.removeEventListener('resize', position);
            window.removeEventListener('scroll', position, true);
        }
    });
});
