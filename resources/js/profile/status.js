import { StatusColors, SafeDOM } from '../shared/safe-dom.js';
import { profile } from './state.js';

export function adicionarStatusPerfil() {
    if (profile.statuses.length >= 30) { alert('O limite é de 30 status.'); return; }
    profile.statuses.push({nome:'', fechado:false, cor:'azul'});
    renderizarStatusPerfil();
    document.querySelector('#container-status-perfil .status-config-row:last-child input')?.focus();
}

export function moverStatusPerfil(index, offset) {
    const target = index + offset;
    if (index < 0 || index >= profile.statuses.length || target < 0 || target >= profile.statuses.length) return;
    const [status] = profile.statuses.splice(index, 1);
    profile.statuses.splice(target, 0, status);
    renderizarStatusPerfil();
    const row = document.querySelectorAll('#container-status-perfil .status-config-row')[target];
    (row?.querySelector('.status-move:not(:disabled)') || row?.querySelector('input'))?.focus();
}

export function renderizarStatusPerfil() {
    const container = document.getElementById('container-status-perfil');
    if (!container) return;
    container.replaceChildren();
    profile.statuses.forEach((status,index) => {
        const row = SafeDOM.element('div','tag-lembrete status-config-row');
        const moves = SafeDOM.element('div','status-order-controls');
        [-1,1].forEach(offset => {
            const move = SafeDOM.element('button','status-move',offset < 0 ? '▴' : '▾');
            move.type = 'button';
            move.disabled = offset < 0 ? index === 0 : index === profile.statuses.length - 1;
            move.setAttribute('aria-label',(offset < 0 ? 'Subir status ' : 'Descer status ') + (status.nome || (index + 1)));
            move.title = offset < 0 ? 'Subir status' : 'Descer status';
            move.onclick = () => moverStatusPerfil(index,offset);
            moves.append(move);
        });
        const name = SafeDOM.element('input');
        name.type = 'text'; name.maxLength = 100; name.required = true; name.value = status.nome;
        name.setAttribute('aria-label','Nome do status ' + (index + 1));
        name.oninput = () => {
            status.nome = name.value;
            name.title = name.value;
            name.setCustomValidity([...name.value].length > 50 ? 'Use no máximo 50 caracteres.' : '');
        };
        name.oninput();
        const color = SafeDOM.element('select','status-color-select');
        color.setAttribute('aria-label','Cor do status ' + (status.nome || (index + 1)));
        Object.entries(StatusColors.palette).forEach(([value,text]) => {
            const option = SafeDOM.element('option','status-color-' + value,text);
            option.value = value; color.append(option);
        });
        color.value = StatusColors.key(status);
        const paint = () => {
            color.className = 'status-color-select ' + StatusColors.className({...status, cor:color.value});
            row.className = 'tag-lembrete status-config-row ' + StatusColors.className({...status, cor:color.value});
            color.title = 'Cor: ' + StatusColors.palette[color.value];
        };
        paint();
        color.onchange = () => { status.cor = color.value; paint(); };
        const label = SafeDOM.element('label');
        const closed = SafeDOM.element('input');
        closed.type = 'checkbox'; closed.checked = status.fechado;
        closed.onchange = () => status.fechado = closed.checked;
        label.append(closed, document.createTextNode(' Fechado'));
        const remove = SafeDOM.element('button','btn-close-tag status-remove');
        remove.append(SafeDOM.element('i', status.em_uso ? 'fa-solid fa-lock' : 'fa-solid fa-xmark'));
        remove.setAttribute('aria-label', status.em_uso ? 'Status em uso' : 'Excluir status');
        remove.type = 'button'; remove.disabled = Boolean(status.em_uso);
        remove.title = status.em_uso ? 'Altere o status das tarefas antes de excluir.' : 'Excluir status';
        remove.onclick = () => { profile.statuses.splice(index,1); renderizarStatusPerfil(); };
        row.append(name,remove,moves,color,label); container.append(row);
    });
}
