import { AppState } from '../state.js';
import { TaskUI } from './list.js';
import { ModalUI } from './modal.js';
import { SafeDOM } from '../shared/safe-dom.js';

export const alterarPermissaoColab = (idUser, novaPermissao) => {
    const p = AppState.ui.participantesSelecionados.find(u => u.id == idUser);
    if (p) {
        p.permissao = novaPermissao;
        // Não precisa re-renderizar tudo, pois é um select nativo
    }
};

// Search & Colabs
export const buscarColaboradores = (termo) => {
    const lista = document.getElementById('lista-sugestoes');
    if (!lista) return;

    if (termo.length < 2) {
        lista.style.display = 'none';
        return;
    }

    // Usa encodeURIComponent para permitir buscas com acentos e espaços
    fetch(`../api/api_colaboradores.php?q=${encodeURIComponent(termo)}`)
        .then(r => {
            // Se o servidor der erro 500, lemos o texto do erro
            if (!r.ok) return r.json().then(err => { throw new Error(err.error || 'Erro no servidor'); });
            return r.json();
        })
        .then(users => {
            // SEGURANÇA: Verifica se recebemos uma lista real
            if (!Array.isArray(users)) {
                console.warn("A resposta não é uma lista:", users);
                return;
            }

            lista.innerHTML = '';

            const disponiveis = users.filter(u =>
                !AppState.ui.participantesSelecionados.some(p => p.id == u.id)
            );

            if (disponiveis.length > 0) {
                lista.style.display = 'block';
                disponiveis.forEach(u => {
                    const div = document.createElement('div');
                    div.classList.add('suggestion-item');
                    const nome = SafeDOM.element('span', '', u.nome);
                    nome.classList.add('suggestion-name');
                    div.append(TaskUI.avatar(u.nome, u.foto_url, { width: '24px', height: '24px', fontSize: '10px' }), nome);
                    div.onclick = (e) => {
                        e.stopPropagation();
                        AppState.ui.participantesSelecionados.push(u);
                        ModalUI.renderParticipants();
                        const input = document.getElementById('busca-colab');
                        input.value = '';
                        input.focus();
                        lista.style.display = 'none';
                    };
                    lista.appendChild(div);
                });
            } else {
                lista.style.display = 'none';
            }
        })
        .catch(err => {
            console.error("Erro na busca (Veja a aba Network para detalhes):", err);
            lista.style.display = 'none';
        });
};

export const removerParticipante = (id) => {
    AppState.ui.participantesSelecionados = AppState.ui.participantesSelecionados.filter(u => u.id != id);
    ModalUI.renderParticipants();
};
