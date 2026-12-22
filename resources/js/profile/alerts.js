import { SafeDOM } from '../shared/safe-dom.js';
import { profile } from './state.js';

export function renderizarTagsAlertas() {
    const container = document.getElementById('container-tags-alertas');
    const inputHidden = document.getElementById('p-alertas');
    if (!container || !inputHidden) return;

    container.innerHTML = '';
    profile.alertasAgenda.sort((a, b) => a - b);

    profile.alertasAgenda.forEach(minutos => {
        const div = document.createElement('div');
        div.className = 'tag-alerta';
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.onclick = () => removerTagAlerta(minutos);
        const icon = SafeDOM.element('i', 'fa-solid fa-xmark');
        icon.classList.add('remove-icon'); remove.appendChild(icon);
        div.append(SafeDOM.element('span', '', `${minutos} min antes`), remove);
        container.appendChild(div);
    });
    inputHidden.value = profile.alertasAgenda.join(',');
    if (!profile.alertasAgenda.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhuma notificação configurada'));
}

export function adicionarTagAlerta() {
    const inputTemp = document.getElementById('temp-alerta-input');
    const valor = parseInt(inputTemp.value);

    if (!valor || valor <= 0) {
        alert("Digite um tempo válido.");
        return;
    }
    if (profile.alertasAgenda.includes(valor)) {
        alert("Já adicionado.");
        inputTemp.value = '';
        return;
    }
    profile.alertasAgenda.push(valor);
    renderizarTagsAlertas();
    inputTemp.value = '';
    inputTemp.focus();
}

export function removerTagAlerta(valor) {
    profile.alertasAgenda = profile.alertasAgenda.filter(t => t !== valor);
    renderizarTagsAlertas();
}
