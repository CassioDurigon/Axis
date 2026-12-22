import { SafeDOM } from '../shared/safe-dom.js';
import { profile } from './state.js';

export function renderizarTagsPerfil() {
    const container = document.getElementById('container-tags-perfil');
    if (!container) return;
    container.innerHTML = '';
    if (!profile.tags.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhuma tag configurada'));

    profile.tags.forEach((tag, index) => {
        const div = document.createElement('div');
        // Reusa estilo de lembrete, mas com cor dinâmica
        div.className = 'tag-lembrete';

        // Texto legível sobre a cor de fundo
        const cor = SafeDOM.color(tag.cor);
        div.style.borderLeft = `4px solid ${cor}`;
        const info = SafeDOM.element('div', 'tag-lembrete-info');
        info.classList.add('profile-tag-info');
        const swatch = SafeDOM.element('div');
        swatch.classList.add('profile-tag-swatch');
        swatch.style.background = cor;
        info.append(swatch, SafeDOM.element('strong', '', tag.nome));
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.title = 'Excluir Tag'; remove.onclick = () => removerTagPerfil(index);
        const icon = SafeDOM.element('i', 'fa-solid fa-trash-can');
        icon.classList.add('remove-icon'); remove.appendChild(icon);
        div.append(info, remove);
        container.appendChild(div);
    });
}

export function adicionarTagPerfil() {
    const inputNome = document.getElementById('temp-tag-nome');
    const inputCor = document.getElementById('temp-tag-cor');

    const nome = inputNome.value.trim();
    const cor = inputCor.value;

    if (!SafeDOM.hexColor(cor)) {
        alert('Selecione uma cor hexadecimal válida.');
        return;
    }

    if (!nome) {
        alert("Digite um nome para a tag.");
        return;
    }

    // Adiciona nova tag (sem ID, o backend vai criar)
    profile.tags.push({ id: null, nome: nome, cor: cor });

    renderizarTagsPerfil();
    inputNome.value = '';
    // Mantém a cor ou reseta, como preferir
}

export function removerTagPerfil(index) {
    // Se a tag já tem ID (veio do banco), alertar que pode sumir das tarefas
    if (profile.tags[index].id) {
        if(!confirm("Atenção: Ao excluir esta tag, ela será removida de todas as tarefas que a utilizam. Continuar?")) return;
    }
    profile.tags.splice(index, 1);
    renderizarTagsPerfil();
}
