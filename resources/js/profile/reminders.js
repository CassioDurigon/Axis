import { SafeDOM } from '../shared/safe-dom.js';
import { profile } from './state.js';

export function renderizarCardsLembretes() {
    const container = document.getElementById('container-lembretes-cards');
    if (!container) return;

    container.innerHTML = '';

    profile.lembretes.forEach((lembrete, index) => {
        const div = document.createElement('div');
        div.className = 'tag-lembrete';
        const info = SafeDOM.element('div', 'tag-lembrete-info');
        const unit = lembrete.tipo === 'dias' ? (Number(lembrete.valor) === 1 ? 'dia de expediente' : 'dias de expediente') : lembrete.tipo;
        info.append(SafeDOM.element('strong', '', lembrete.titulo), SafeDOM.element('span', '', `A cada ${lembrete.valor} ${unit}`));
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.onclick = () => removerLembreteCard(index);
        const icon = SafeDOM.element('i', 'fa-solid fa-xmark');
        icon.classList.add('remove-icon');
        remove.appendChild(icon);
        div.append(info, remove);
        container.appendChild(div);
    });
    if (!profile.lembretes.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhum lembrete configurado'));
}

export function adicionarLembreteCard() {
    const tituloInput = document.getElementById('temp-lembrete-titulo');
    const valorInput = document.getElementById('temp-lembrete-valor');
    const tipoInput = document.getElementById('temp-lembrete-tipo');

    const titulo = tituloInput.value.trim();
    const valor = Number(valorInput.value);
    const tipo = tipoInput.value;

    if (!titulo) {
        alert("Digite o que deve ser lembrado.");
        return;
    }
    const limit = { minutos: 525600, horas: 8760, dias: 365 }[tipo];
    if (!Number.isInteger(valor) || valor < 1 || valor > limit) {
        alert('Use uma frequência entre 1 e ' + limit + ' ' + tipo + '.');
        return;
    }

    // Adiciona ao array em memória
    profile.lembretes.push({
        titulo: titulo,
        valor: valor,
        tipo: tipo
    });

    renderizarCardsLembretes();

    // Limpa campos (mantendo valor padrão 30 min)
    tituloInput.value = '';
    valorInput.value = '30';
    tipoInput.value = 'minutos';
    tituloInput.focus();
}

export function removerLembreteCard(index) {
    profile.lembretes.splice(index, 1);
    renderizarCardsLembretes();
}
