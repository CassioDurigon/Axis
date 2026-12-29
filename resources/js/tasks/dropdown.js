let activeStatusDropdown = null;
export function closeStatusDropdown() {
    if (!activeStatusDropdown) return;
    const { menu, parent, trigger } = activeStatusDropdown;
    trigger.setAttribute('aria-expanded', 'false');
    if (menu.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    menu.classList.remove('show', 'status-floating');
    menu.removeAttribute('style');
    if (parent.isConnected) parent.appendChild(menu);
    else menu.remove();
    activeStatusDropdown = null;
}
export const toggleDropdown = (e, ddId) => {
    e.stopPropagation();
    const wasOpen = activeStatusDropdown?.menu.id === ddId;
    closeStatusDropdown();
    if (wasOpen) return;
    const menu = document.getElementById(ddId);
    if (!menu) return;
    const parent = menu.parentElement;
    const anchor = e.currentTarget.getBoundingClientRect();
    activeStatusDropdown = { menu, parent, trigger: e.currentTarget };
    e.currentTarget.setAttribute('aria-expanded', 'true');
    document.body.appendChild(menu);
    menu.classList.add('show', 'status-floating');
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0;
    const top = viewport?.offsetTop || 0;
    const width = viewport?.width || document.documentElement.clientWidth;
    const height = viewport?.height || window.innerHeight;
    const below = Math.max(0, top + height - anchor.bottom - 8);
    const above = Math.max(0, anchor.top - top - 8);
    const openAbove = menu.offsetHeight > below && above > below;
    menu.style.maxHeight = (openAbove ? above : below) + 'px';
    menu.style.left = Math.max(left + 8, Math.min(anchor.left, left + width - menu.offsetWidth - 8)) + 'px';
    menu.style.top = (openAbove ? anchor.top - menu.offsetHeight - 4 : anchor.bottom + 4) + 'px';
    if (e.detail === 0) menu.querySelector('button')?.focus({ preventScroll: true });
};
window.addEventListener('click', closeStatusDropdown);
window.addEventListener('resize', closeStatusDropdown);
window.addEventListener('scroll', event => {
    if (!activeStatusDropdown?.menu.contains(event.target)) closeStatusDropdown();
}, true);
window.addEventListener('keydown', event => { if (event.key === 'Escape') closeStatusDropdown(); });
window.visualViewport?.addEventListener('resize', closeStatusDropdown);
window.visualViewport?.addEventListener('scroll', closeStatusDropdown);
