import { Utils } from '../shared/utils.js';
import { AppState } from '../state.js';
import { TaskUI } from './list.js';
import { SafeDOM } from '../shared/safe-dom.js';
import { AxisPreferences } from '../shared/preferences.js';

export const FilterUI = {
    render: () => {
        const container = document.getElementById('filter-tags-container');
        if (!container) return;

        if (!AppState.userTags || AppState.userTags.length === 0) {
            container.innerHTML = '<span class="filter-empty">Nenhuma tag criada</span>';
            return;
        }

        container.innerHTML = '';

        AppState.userTags.forEach(tag => {
            const cor = SafeDOM.color(tag.cor);
            const isActive = AppState.ui.filtrosTags.includes(parseInt(tag.id));
            const el = document.createElement('div');
            el.className = `filter-tag-item ${isActive ? 'active' : ''}`;

            // Estilo dinâmico baseado na cor da tag
            const bgColor = isActive ? cor : Utils.hexToRgbaSafe(cor, 0.15);
            const txtColor = isActive ? '#fff' : Utils.getReadableTextColor(cor);

            el.style.backgroundColor = bgColor;
            el.style.color = txtColor;
            if (!isActive) el.style.border = `1px solid ${cor}`;

            el.textContent = tag.nome;

            el.onclick = (e) => {
                e.stopPropagation(); // Não fecha o menu
                FilterUI.toggle(tag.id);
            };

            container.appendChild(el);
        });
    },

    toggle: (tagId) => {
        const id = parseInt(tagId);
        const idx = AppState.ui.filtrosTags.indexOf(id);

        if (idx > -1) {
            AppState.ui.filtrosTags.splice(idx, 1); // Remove
        } else {
            AppState.ui.filtrosTags.push(id); // Adiciona
        }

        // --- ADICIONE ESTA LINHA PARA SALVAR NO CACHE ---
        AxisPreferences.set('axis_filtros_tags', JSON.stringify(AppState.ui.filtrosTags));

        FilterUI.render(); // Atualiza visual dos botões
        TaskUI.renderList(); // Atualiza a lista de tarefas
    }
};
