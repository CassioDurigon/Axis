export function bind(action, handler, event = 'click') {
    document.querySelectorAll('[data-action="' + action + '"]').forEach(el => el.addEventListener(event, handler));
}
