import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { SyncService } from './sync.js';
import { DashboardService } from '../dashboard.js';
import { TaskManager } from './manager.js';
import { TaskUI } from './list.js';
import { SafeDOM } from '../shared/safe-dom.js';
import { showLink, linkChange } from './redmine.js';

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
        document.getElementById('task-conflict').hidden = true;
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
        document.getElementById('task-descricao').value = t.descricao ?? '';
        document.getElementById('task-link').value = t.link ?? '';
        document.getElementById('task-data').value = t.data_prazo ? t.data_prazo.replace(' ', 'T') : '';

        document.getElementById('task-tempo-manual').value = Utils.segundosParaHHMM(Utils.taskSeconds(t));

        ModalUI.original = structuredClone(t);
        AppState.ui.participantesSelecionados = structuredClone(t.participantes || []);
        ModalUI.renderParticipants();
        ModalUI.renderTagsSelection(t.tags || []);
    },

    // LÓGICA CRÍTICA DE PERMISSÃO
    toggleFields: (blocked) => {
        const { minhaPermissaoAtual } = AppState.ui;
        const modalBox = document.getElementById('modal-box');
        const form = document.getElementById('modal-form');

        const banner = document.getElementById('perm-alert-banner');
        banner.hidden = blocked || minhaPermissaoAtual === 'dono';
        banner.querySelector('strong').textContent = 'Você é ' + minhaPermissaoAtual + '.';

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
        const id = document.getElementById('task-id').value;
        showLink(id ? TaskManager.getById(Number(id), false) : null, !blocked);

        const divBusca = document.getElementById('container-busca-colab');
        if (divBusca) {
            const showBusca = !blocked && minhaPermissaoAtual === 'dono';
            divBusca.style.display = showBusca ? 'block' : 'none';
            if (!showBusca) document.getElementById('lista-sugestoes').style.display = 'none';
        }

        const inputTempo = document.getElementById('task-tempo-manual');
        const running = Boolean(id && ModalUI.original?.meu_timer_status === 'running');
        inputTempo.disabled = blocked || running;
        inputTempo.required = Boolean(id);
        inputTempo.classList.toggle('running', running);
        inputTempo.labels[0].textContent = running ? 'Tempo em andamento' : 'Tempo (HH:MM:SS)';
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
                select.onchange = () => { u.permissao = select.value; };
                select.onclick = event => event.stopPropagation();
                div.appendChild(select);
            }
            if (podeRemover) {
                const remove = SafeDOM.element('span', '', '×');
                remove.classList.add('remove-member');
                remove.title = ehVoce ? 'Sair da tarefa' : 'Remover';
                remove.onclick = () => {
                    AppState.ui.participantesSelecionados = participantesSelecionados.filter(item => item.id !== u.id);
                    ModalUI.renderParticipants();
                };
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
        const segundosPessoais = inputTempo ? Utils.HHMMpoParaSegundos(inputTempo) : 0;
        const original = idVal ? ModalUI.original : null;
        const change = linkChange(original);
        if (change === false) return;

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
            meu_timer_status: 'stopped',
            meu_timer_last_start: null,
            participantes: AppState.ui.participantesSelecionados.map(p => ({
                id: p.id,
                nome: p.nome,
                foto_url: p.foto_url,
                permissao: p.permissao || 'editor'
            })),
            // Envia a lista de IDs para o backend fazer o vínculo
            tags_ids: selectedTagIds
        };

        if (original || change) {
            const task = original ? {id: realId} : {...newTaskData, idTemp: Date.now()};
            if (original) {
                for (const key of ['titulo', 'status', 'descricao', 'link', 'data_prazo']) {
                    const before = key === 'data_prazo'
                        ? (original[key] || '').replace(' ', 'T').replace(/(T\d\d:\d\d):00$/, '$1')
                        : original[key] ?? '';
                    if (before !== newTaskData[key]) task[key] = newTaskData[key];
                }
                const members = list => (list || []).map(p => p.id + '/' + p.permissao).sort().join(',');
                if (members(original.participantes) !== members(newTaskData.participantes)) task.participantes = newTaskData.participantes;
                if (Object.keys(task).length > 1) task.versao = original.versao;
                if (selectedTagIds.slice().sort().join() !== (original.tags || []).map(tag => tag.id).sort().join()) {
                    task.tags_ids = selectedTagIds;
                }
                const previousSeconds = change
                    ? (change.vinculo ? 0 : Number(original.meu_tempo || 0))
                    : Utils.taskSeconds(original);
                if (original.meu_timer_status === 'running' && task.status && StatusCatalog.closed(original, status)) {
                    TaskManager.pause({...original});
                    task.meu_timer_status = 'stopped';
                } else if (original.meu_timer_status !== 'running' && segundosPessoais !== previousSeconds) {
                    task.meu_tempo = segundosPessoais;
                    if (change?.vinculo || (!change && original.redmine_issue)) {
                        task.saldo_anterior = previousSeconds;
                    }
                }
                if (change || task.meu_timer_status || task.meu_tempo != null) task.versao_pessoal = original.versao_pessoal;
            }
            if (change) task.redmine_alteracao = change;
            const result = await TaskManager.update(task, !idVal);
            if (!result.ok && !result.queued) {
                await SyncService.fetchRemote(true);
                if (result.result?.code === 'TASK_CHANGED') {
                    const latest = TaskManager.getById(realId, false);
                    if (latest) {
                        const draft = document.getElementById('task-descricao').value;
                        const title = document.getElementById('task-titulo').value;
                        ModalUI.fillData(latest, false);
                        ModalUI.toggleFields(false);
                        if (task.descricao != null) document.getElementById('task-descricao').value = draft;
                        if (task.titulo != null) document.getElementById('task-titulo').value = title;
                        const warning = document.getElementById('task-conflict');
                        warning.hidden = false;
                        warning.textContent = 'A tarefa mudou. Confira antes de salvar. Versão atual no servidor · ' + latest.titulo + ' · ' + (latest.descricao || 'Sem descrição');
                    }
                }
                return;
            }
            ModalUI.close();
            await SyncService.fetchRemote(true);
            return;
        }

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
                versao: 0,
                versao_pessoal: 0,
                dono_nome: AppState.user.nome,
                dono_foto: AppState.user.foto,
                minha_permissao: 'dono',
                data_conclusao: dataConclusaoVisual,
                criado_em: Utils.formatDateISO(new Date()),
                tags: tagsVisuais // Atualização otimista da UI
            };
            AppState.tarefas.push(nova);
            const result = await TaskManager.update(nova, true);
            if (!result.ok && !result.queued) {
                AppState.tarefas = AppState.tarefas.filter(t => t !== nova);
                return;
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
