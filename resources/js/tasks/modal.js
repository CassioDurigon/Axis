import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { SyncService } from './sync.js';
import { DashboardService } from '../dashboard.js';
import { TaskManager } from './manager.js';
import { TaskUI } from './list.js';
import { alterarPermissaoColab, removerParticipante } from './participants.js';
import { SafeDOM } from '../shared/safe-dom.js';

export const ModalUI = {
    resetDescriptionSize: () => {
        document.getElementById('task-descricao').style.removeProperty('height');
    },
    openCreate: () => {
        const form = document.getElementById('modal-form');
        form.reset();
        StatusCatalog.select();
        ModalUI.resetDescriptionSize();
        document.getElementById('modal-title').textContent = 'Nova Tarefa';
        document.getElementById('task-id').value = '';
        document.getElementById('task-prioridade').value = '1';

        AppState.ui.tarefaEmEdicaoDono = {
            id: AppState.user.id,
            nome: AppState.user.nome,
            foto: AppState.user.foto,
            sou_dono: true
        };
        AppState.ui.minhaPermissaoAtual = 'dono';
        AppState.ui.participantesSelecionados = [];
        AppState.ui.modoEdicao = true;

        ModalUI.toggleFields(false); // Desbloqueia tudo
        ModalUI.renderParticipants();
        ModalUI.setButtons('create');

        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) timerBadge.style.display = 'none';

        document.getElementById('modal-overlay').style.display = 'flex';
        ModalUI.renderTagsSelection([]);
    },

    renderTagsSelection: (tagsDaTarefa = []) => {
        const container = document.getElementById('modal-tags-selection');
        if (!container) return;

        if (!AppState.userTags || AppState.userTags.length === 0) {
            container.innerHTML = '<span class="tags-empty">Nenhuma tag criada no perfil.</span>';
            return;
        }

        container.innerHTML = '';
        // Cria lista de IDs que a tarefa já possui
        const idsSelecionados = tagsDaTarefa.map(t => parseInt(t.id));

        AppState.userTags.forEach(tag => {
            const cor = SafeDOM.color(tag.cor);
            const isSelected = idsSelecionados.includes(parseInt(tag.id));
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'tag-option-chip';
            el.style.setProperty('--tag-color', cor);
            el.textContent = tag.nome;
            const select = selected => {
                el.dataset.selected = String(selected);
                el.setAttribute('aria-pressed', String(selected));
            };
            select(isSelected);
            el.onclick = () => select(el.dataset.selected !== 'true');
            el.dataset.tagId = tag.id;

            container.appendChild(el);
        });
    },

    openView: (id, isTemp) => {
        if (isTemp) return SyncService.showToast('Aguarde a sincronização da tarefa.', 'error');
        const t = TaskManager.getById(id, isTemp);
        if (!t) return;

        // CORREÇÃO: Reseta o modo de edição ANTES de desenhar a tela
        AppState.ui.modoEdicao = false;

        // Agora sim preenche os dados (o renderParticipants vai ler 'false' e não mostrará o X)
        ModalUI.fillData(t, isTemp);

        document.getElementById('modal-title').textContent = 'Detalhes';
        ModalUI.toggleFields(true); // Bloqueia tudo
        ModalUI.setButtons('view');

        document.getElementById('modal-overlay').style.display = 'flex';
    },

    close: () => {
        document.getElementById('modal-overlay').style.display = 'none';
    },

    fillData: (t, isTemp) => {
        ModalUI.resetDescriptionSize();
        const taskId = isTemp ? t.idTemp : t.id;

        AppState.ui.tarefaEmEdicaoDono = {
            id: t.usuario_id,
            nome: t.dono_nome || 'Usuário',
            foto: t.dono_foto,
            sou_dono: (parseInt(t.usuario_id) === AppState.user.id) || t.sou_dono
        };

        // Define a permissão atual baseada no dado vindo do banco
        AppState.ui.minhaPermissaoAtual = t.sou_dono ? 'dono' : (t.minha_permissao || 'leitor');

        document.getElementById('task-id').value = isTemp ? 'TEMP_' + taskId : taskId;
        document.getElementById('task-titulo').value = t.titulo;
        StatusCatalog.select(t);
        document.getElementById('task-prioridade').value = t.prioridade;
        document.getElementById('task-descricao').value = t.descricao;
        document.getElementById('task-link').value = t.link;
        document.getElementById('task-data').value = t.data_prazo ? t.data_prazo.replace(' ', 'T') : '';

        // *** AJUSTE AQUI: Lendo o MEU tempo pessoal, não o total da tarefa ***
        const inputTempo = document.getElementById('task-tempo-manual');
        const meuTempoAtual = parseInt(t.meu_tempo || 0);

        if (inputTempo) {
            inputTempo.value = Utils.segundosParaHHMM(meuTempoAtual);
        }

        // *** AJUSTE AQUI: Badge do Timer agora olha para o MEU status ***
        const timerBadge = document.getElementById('modal-timer-badge');
        if (timerBadge) {
            timerBadge.style.display = 'inline-block';
            let segs = meuTempoAtual;

            // Verifica se o MEU timer está rodando
            if (t.meu_timer_status === 'running' && t.meu_timer_last_start) {
                timerBadge.classList.add('running');

                const start = new Date(t.meu_timer_last_start.replace(' ', 'T'));
                const diff = Math.floor((new Date() - start) / 1000);

                if (!isNaN(diff)) segs += diff;

                timerBadge.textContent = '⏱ ' + Utils.segundosParaHHMM(segs);
            } else {
                timerBadge.classList.remove('running');
                timerBadge.style.display = 'none';
            }

            timerBadge.dataset.taskId = taskId;
            timerBadge.dataset.isTemp = isTemp;
        }

        AppState.ui.participantesSelecionados = t.participantes || [];
        ModalUI.renderParticipants();
        ModalUI.renderTagsSelection(t.tags || []);
    },

    // LÓGICA CRÍTICA DE PERMISSÃO
    toggleFields: (blocked) => {
        const { minhaPermissaoAtual } = AppState.ui;
        const modalBox = document.getElementById('modal-box');
        const form = document.getElementById('modal-form');

        // 1. Lógica do Banner de Aviso (NOVO)
        const bannerId = 'perm-alert-banner';
        let banner = document.getElementById(bannerId);

        // Cria o banner se não existir
        if (!banner) {
            banner = document.createElement('div');
            banner.id = bannerId;
            banner.classList.add('permission-banner');
            form.insertBefore(banner, form.firstChild);
        }

        // Exibe mensagem se estiver editando e não for dono
        if (!blocked && minhaPermissaoAtual !== 'dono') {
            const role = minhaPermissaoAtual.charAt(0).toUpperCase() + minhaPermissaoAtual.slice(1);
            const icon = SafeDOM.element('i', 'fa-solid fa-circle-info');
            banner.replaceChildren(icon, ' ', SafeDOM.element('strong', '', `Você é ${role}.`),
                document.createElement('br'), 'Para alterar título, prazo ou adicionar colaboradores, contate o proprietário.');
            banner.style.display = 'block';
        } else {
            banner.style.display = 'none';
        }

        // 2. Lógica de Bloqueio de Campos (Mantida)
        const fieldsOwnerOnly = ['task-titulo', 'task-data', 'task-link', 'busca-colab'];
        const fieldsEditor = ['task-descricao', 'task-status'];
        const fieldsPersonal = ['task-prioridade'];

        const allInputs = document.querySelectorAll('#modal-form input, #modal-form textarea, #modal-form select');

        allInputs.forEach(f => {
            if (f.id === 'task-id') return;

            if (blocked) {
                f.disabled = true;
            } else {
                if (fieldsPersonal.includes(f.id)) {
                    f.disabled = false;
                } else if (minhaPermissaoAtual === 'dono') {
                    f.disabled = false;
                } else if (minhaPermissaoAtual === 'editor') {
                    f.disabled = !fieldsEditor.includes(f.id);
                } else {
                    f.disabled = true;
                }
            }
        });

        blocked ? modalBox.classList.remove('editing-mode') : modalBox.classList.add('editing-mode');

        const divBusca = document.getElementById('container-busca-colab');
        if (divBusca) {
            const showBusca = !blocked && minhaPermissaoAtual === 'dono';
            divBusca.style.display = showBusca ? 'block' : 'none';
            if (!showBusca) document.getElementById('lista-sugestoes').style.display = 'none';
        }

        const inputTempo = document.getElementById('task-tempo-manual');
        if (inputTempo) inputTempo.style.background = blocked ? 'transparent' : 'var(--bg-card)';
    },

    renderParticipants: () => {
        const container = document.getElementById('lista-participantes');
        if (!container) return;
        container.innerHTML = '';

        const { tarefaEmEdicaoDono, participantesSelecionados, modoEdicao, minhaPermissaoAtual } = AppState.ui;
        // Eu só posso remover participantes se eu for o DONO e estiver editando
        const souDonoDaTarefa = minhaPermissaoAtual === 'dono';
        const meuId = AppState.user.id; // Pega meu ID

        if (tarefaEmEdicaoDono) {
            const div = document.createElement('div');
            div.className = 'collaborator-badge is-owner';
            const ownerLabel = SafeDOM.element('span', '', '(Dono)');
            ownerLabel.classList.add('owner-label');
            div.append(TaskUI.avatar(tarefaEmEdicaoDono.nome, tarefaEmEdicaoDono.foto),
                ` ${tarefaEmEdicaoDono.sou_dono ? 'Você' : tarefaEmEdicaoDono.nome.split(' ')[0]} `, ownerLabel);
            container.appendChild(div);
        }

        participantesSelecionados.forEach(u => {
            if (tarefaEmEdicaoDono && parseInt(u.id) === parseInt(tarefaEmEdicaoDono.id)) return;

            const div = document.createElement('div');
            div.className = 'collaborator-badge';

            // CORREÇÃO: Permite remover se for Dono OU se for o próprio usuário (Sair da tarefa)
            const ehVoce = parseInt(u.id) === parseInt(meuId);
            const podeRemover = (modoEdicao && (souDonoDaTarefa || ehVoce));

            div.append(TaskUI.avatar(u.nome, u.foto_url), ` ${u.nome.split(' ')[0]} `);
            if (souDonoDaTarefa && modoEdicao) {
                const p = u.permissao || 'editor';
                const select = SafeDOM.element('select', 'mini-select-perm');
                for (const [value, label] of [['editor', 'Editor'], ['leitor', 'Leitor']]) {
                    const option = SafeDOM.element('option', '', label);
                    option.value = value; select.appendChild(option);
                }
                select.value = p === 'leitor' ? 'leitor' : 'editor';
                select.onchange = () => alterarPermissaoColab(u.id, select.value);
                select.onclick = event => event.stopPropagation();
                div.appendChild(select);
            }
            if (podeRemover) {
                const remove = SafeDOM.element('span', '', '×');
                remove.classList.add('remove-member');
                remove.title = ehVoce ? 'Sair da tarefa' : 'Remover';
                remove.onclick = () => removerParticipante(u.id);
                div.append(' ', remove);
            }
            container.appendChild(div);
        });
    },


    saveForm: async (e) => {
        e.preventDefault();
        const idVal = document.getElementById('task-id').value;
        const isTemp = idVal.startsWith('TEMP_');
        const realId = isTemp ? parseInt(idVal.replace('TEMP_', '')) : parseInt(idVal);

        const inputTempo = document.getElementById('task-tempo-manual').value;
        let segundosPessoais = inputTempo ? Utils.HHMMpoParaSegundos(inputTempo) : 0;
        const original = idVal ? TaskManager.getById(realId, isTemp) : null;

        const titulo = document.getElementById('task-titulo').value;
        const status = document.getElementById('task-status').value;
        const linkInput = document.getElementById('task-link');
        if (linkInput.value && !SafeDOM.httpUrl(linkInput.value)) {
            SyncService.showToast('Informe um link HTTP ou HTTPS válido.', 'error');
            return;
        }

        // --- COLETA DOS IDs DAS TAGS SELECIONADAS ---
        const tagsChips = document.querySelectorAll('#modal-tags-selection .tag-option-chip');
        const selectedTagIds = Array.from(tagsChips)
            .filter(el => el.dataset.selected === 'true')
            .map(el => parseInt(el.dataset.tagId));
        // --------------------------------------------

        const newTaskData = {
            titulo: titulo,
            status: status,
            prioridade: parseInt(document.getElementById('task-prioridade').value || 1),
            descricao: document.getElementById('task-descricao').value,
            link: document.getElementById('task-link').value,
            data_prazo: document.getElementById('task-data').value,
            meu_tempo: segundosPessoais,
            meu_timer_status: original ? original.meu_timer_status : 'stopped',
            meu_timer_last_start: original ? original.meu_timer_last_start : null,
            participantes: AppState.ui.participantesSelecionados.map(p => ({
                id: p.id,
                nome: p.nome,
                foto_url: p.foto_url,
                permissao: p.permissao || 'editor'
            })),
            // Envia a lista de IDs para o backend fazer o vínculo
            tags_ids: selectedTagIds
        };

        if (!idVal) {
            const dataConclusaoVisual = (StatusCatalog.closed({status})) ? Utils.formatDateISO(new Date()) : null;

            // Recria o array de objetos de tags visualmente para a UI atualizar sem refresh
            // Filtra de AppState.userTags os que foram selecionados
            const tagsVisuais = AppState.userTags.filter(t => selectedTagIds.includes(parseInt(t.id)));

            const nova = {
                ...newTaskData,
                id: null,
                idTemp: Date.now(),
                sou_dono: true,
                dono_nome: AppState.user.nome,
                dono_foto: AppState.user.foto,
                minha_permissao: 'dono',
                data_conclusao: dataConclusaoVisual,
                criado_em: Utils.formatDateISO(new Date()),
                tags: tagsVisuais // Atualização otimista da UI
            };
            AppState.tarefas.push(nova);
            await TaskManager.update(nova, true);
        } else {
            const idx = isTemp
                ? AppState.tarefas.findIndex(t => t.idTemp == realId)
                : AppState.tarefas.findIndex(t => t.id == realId);

            if (idx !== -1) {
                let dataConclusaoVisual = AppState.tarefas[idx].data_conclusao;
                if (StatusCatalog.closed(AppState.tarefas[idx],status) && !StatusCatalog.closed(AppState.tarefas[idx])) {
                    dataConclusaoVisual = Utils.formatDateISO(new Date());
                } else if (!StatusCatalog.closed(AppState.tarefas[idx],status)) {
                    dataConclusaoVisual = null;
                }

                // Recria o array de objetos de tags visualmente
                const tagsVisuais = AppState.userTags.filter(t => selectedTagIds.includes(parseInt(t.id)));

                const tarefaAtualizada = {
                    ...AppState.tarefas[idx],
                    ...newTaskData,
                    data_conclusao: dataConclusaoVisual,
                    tags: tagsVisuais // Atualização otimista da UI
                };
                AppState.tarefas[idx] = tarefaAtualizada;
                await TaskManager.update(tarefaAtualizada, isTemp);
            }
        }

        TaskUI.renderList();
        ModalUI.close();
        if (document.getElementById('view-dashboard').style.display !== 'none') {
            DashboardService.load();
        }
    },

    setButtons: (mode) => {
        const btnDelete = document.getElementById('btn-delete');
        const btnSave = document.getElementById('btn-save');
        const btnEdit = document.getElementById('btn-enable-edit');

        // Pega a permissão atual salva no estado (definida no fillData)
        const { minhaPermissaoAtual } = AppState.ui;

        if (mode === 'create' || mode === 'edit') {
            if (btnDelete) btnDelete.style.display = mode === 'edit' ? 'block' : 'none';
            if (btnSave) btnSave.style.display = 'block';
            if (btnEdit) btnEdit.style.display = 'none';
        } else {
            // Modo Visualização (View)
            if (btnDelete) btnDelete.style.display = 'none';
            if (btnSave) btnSave.style.display = 'none';

            // CORREÇÃO: Mostra o botão "Editar" para TODOS (Dono, Editor e Leitor)
            // O Leitor precisa disso para poder remover a si mesmo da tarefa.
            // A função toggleFields() já garante que ele não conseguirá alterar título/descrição.
            if (btnEdit) {
                btnEdit.style.display = 'block';
            }
        }
    }
};
