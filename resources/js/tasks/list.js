import { Utils } from '../shared/utils.js';
import { StatusCatalog } from './status.js';
import { AppState } from '../state.js';
import { requestReview } from './redmine.js';
import { closeStatusDropdown, toggleDropdown } from './dropdown.js';
import { TaskOrder } from './order.js';
import { StatusColors, SafeDOM } from '../shared/safe-dom.js';

export const TaskUI = {
    updateTimers() {
        const openId = document.getElementById('task-id')?.value;
        for (const task of AppState.tarefas) {
            if (task.meu_timer_status !== 'running') continue;
            const time = Utils.segundosParaHHMM(Utils.taskSeconds(task));
            const display = document.getElementById(`timer-txt-${task.id || task.idTemp}`);
            if (display) display.textContent = time;
            if (openId === String(task.id)) document.getElementById('task-tempo-manual').value = time;
        }
    },

    renderList: () => {
        StatusCatalog.filters();
        closeStatusDropdown();
        const listaEl = document.getElementById('lista-tarefas');
        if (!listaEl) return;

        listaEl.innerHTML = '';

        let visible = AppState.tarefas
            .filter(t => AppState.ui.filtrosAtivos.includes(t.status));

        // Filtro: Ocultar Terceiros
        if (AppState.ui.ocultarTerceiros) {
            visible = visible.filter(t => t.sou_dono === true || parseInt(t.usuario_id) === AppState.user.id);
        }

        // NOVO: Filtro por Tags
        if (AppState.ui.filtrosTags && AppState.ui.filtrosTags.length > 0) {
            visible = visible.filter(t => {
                // Se a tarefa não tem tags, esconde
                if (!t.tags || t.tags.length === 0) return false;

                // Verifica se a tarefa tem ALGUMA das tags selecionadas (Lógica OR)
                return t.tags.some(tag => AppState.ui.filtrosTags.includes(parseInt(tag.id)));
            });
        }

        // Filtro: Busca Texto
        if (AppState.ui.termoBusca) {
            visible = visible.filter(t => t.titulo.toLowerCase().includes(AppState.ui.termoBusca));
        }

        // Ordenação
        visible.sort((a, b) => {
            let valA, valB;
            if (AppState.ui.colOrdenacao === 'tag') {
                valA = (a.tags && a.tags.length > 0) ? a.tags[0].nome.toLowerCase() : 'zzz';
                valB = (b.tags && b.tags.length > 0) ? b.tags[0].nome.toLowerCase() : 'zzz';
            } else {
                valA = a[AppState.ui.colOrdenacao];
                valB = b[AppState.ui.colOrdenacao];
            }
            const res = (typeof valA === 'string') ? valA.localeCompare(valB) : valA - valB;

            // --- CORREÇÃO: CRITÉRIO DE DESEMPATE (SECUNDÁRIO) ---
            // Se empatou na ordenação principal (ex: mesma prioridade),
            // usa a regra do banco: ID decrescente (mais novas primeiro)
            if (res === 0) {
                // Se for tarefa nova, ela tem idTemp (que é um Date.now() gigante).
                // Se for do banco, tem o id real.
                const idA = a.id || a.idTemp || 0;
                const idB = b.id || b.idTemp || 0;
                return idB - idA;
            }

            return AppState.ui.ordemAsc ? res : -res;
        });

        document.querySelectorAll('.table-header .sortable').forEach(button => {
            const active = button.dataset.value === AppState.ui.colOrdenacao;
            button.classList.toggle('active', active);
            button.querySelector('.sort-icon').textContent = active ? (AppState.ui.ordemAsc ? '↑' : '↓') : '⇅';
        });
        const count = document.getElementById('task-count');
        if (count) count.textContent = visible.length;

        if (visible.length === 0) {
            const filtered = AppState.tarefas.length > 0 || AppState.ui.termoBusca;
            const empty = SafeDOM.element('li', 'tasks-empty');
            empty.append(
                SafeDOM.element('i', filtered ? 'fa-solid fa-magnifying-glass' : 'fa-regular fa-clipboard'),
                SafeDOM.element('strong', '', filtered ? 'Nenhuma tarefa encontrada' : 'Sua lista está vazia'),
                filtered ? 'Experimente outra busca ou ajuste os filtros.' : 'Use o botão + para criar sua primeira tarefa.'
            );
            listaEl.append(empty);
            return;
        }

        visible.forEach(t => {
            listaEl.appendChild(TaskUI.createRow(t));
        });
    },

    createRow: (t) => {
        const li = document.createElement('li');
        li.className = 'grid-row tarefa-row';

        const idRef = t.id || t.idTemp;
        const isTemp = !!t.idTemp;
        const domId = `row-${idRef}`;
        li.id = domId;
        li.dataset.taskId = t.id || '';

        const isRunning = t.meu_timer_status === 'running';
        const segundos = Utils.taskSeconds(t);

        const collaborators = TaskUI.buildTeam(t);
        const statusClass = StatusCatalog.style(t);

        let prazoTexto = '';
        let classPrazo = '';
        if (t.data_prazo) {
            const d = new Date(t.data_prazo.replace(' ', 'T'));
            prazoTexto = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            if (d < new Date() && !StatusCatalog.closed(t)) {
                classPrazo = 'prazo-vencido';
            }
        }

        const podeEditarStatus = t.sou_dono || t.minha_permissao === 'editor';
        const tagColumn = SafeDOM.element('div', 'col-tag');
        tagColumn.classList.add('ui-centered');
        if (t.tags && t.tags.length > 0) {
            const tag = t.tags[0];
            const cor = SafeDOM.color(tag.cor);
            const badge = SafeDOM.element('span', '', tag.nome);
            badge.classList.add('task-tag');
            badge.style.background = Utils.hexToRgbaSafe(cor, 0.12);
            badge.title = tag.nome;
            badge.style.borderColor = cor;
            tagColumn.appendChild(badge);
            if (t.tags.length > 1) {
                const more = SafeDOM.element('span', '', `+${t.tags.length - 1}`);
                more.classList.add('tag-count');
                tagColumn.appendChild(more);
            }
        } else {
            tagColumn.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        }

        const request = (action, status) => document.dispatchEvent(new CustomEvent(action, {detail: {idRef, isTemp, status}}));
        li.onclick = () => request('axis:open');
        li.tabIndex = 0;
        li.onkeydown = event => {
            if (event.target === li && ['Enter', ' '].includes(event.key)) {
                event.preventDefault(); request('axis:open');
            }
        };

        const prioridade = SafeDOM.element('div', 'col-prioridade');
        TaskOrder.controls(prioridade, li, t);
        const timer = SafeDOM.element('div', 'col-timer');
        timer.onclick = event => event.stopPropagation();
        const display = SafeDOM.element('div', `timer-display ${isRunning ? 'running' : ''}`, Utils.segundosParaHHMM(segundos));
        display.id = `timer-txt-${idRef}`;
        const button = SafeDOM.element('button', `btn-timer ${isRunning ? 'active' : ''}`);
        button.setAttribute('aria-label', (isRunning ? 'Pausar cronômetro: ' : 'Iniciar cronômetro: ') + t.titulo);
        button.onclick = () => request('axis:timer');
        button.appendChild(SafeDOM.element('i', isRunning ? 'fa-solid fa-pause' : 'fa-solid fa-play icon-timer-play'));
        timer.append(display, button);
        if (t.redmine_issue && AppState.redmine) {
            timer.classList.add('redmine-timer');
            const launch = SafeDOM.element('button', 'redmine-launch');
            launch.setAttribute('aria-label', 'Lançar no Redmine, chamado #' + t.redmine_issue);
            launch.setAttribute('aria-haspopup', 'dialog');
            const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('aria-hidden', 'true');
            const plane = document.createElementNS(icon.namespaceURI, 'path');
            plane.setAttribute('d', 'M21 3 3 10l7 4 4 7 7-18ZM10 14 21 3');
            icon.append(plane);
            launch.append(icon, 'Redmine');
            launch.type = 'button';
            launch.title = 'Lançar saldo no chamado #' + t.redmine_issue;
            launch.onclick = () => requestReview(t);
            timer.append(launch);
        }
        const team = SafeDOM.element('div', 'col-participantes');
        team.appendChild(collaborators);
        const prazo = SafeDOM.element('div', `col-prazo ${classPrazo}`);
        if (prazoTexto) prazo.textContent = prazoTexto;
        else prazo.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        if (classPrazo) {
            prazo.prepend(SafeDOM.element('i', 'fa-solid fa-circle-exclamation'));
            prazo.title = 'Prazo vencido';
            prazo.setAttribute('aria-label', 'Prazo vencido em ' + prazoTexto);
        }
        const linkColumn = SafeDOM.element('div', 'col-link');
        const url = SafeDOM.httpUrl(t.link);
        if (url) {
            const link = SafeDOM.element('a', 'tarefa-link', 'Link ↗');
            link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
            link.onclick = event => event.stopPropagation();
            linkColumn.appendChild(link);
        } else linkColumn.appendChild(SafeDOM.element('span', 'link-placeholder', '-'));
        const statusColumn = SafeDOM.element('div', 'col-status');
        const wrapper = SafeDOM.element('div', 'custom-select-wrapper');
        const status = SafeDOM.element(podeEditarStatus ? 'button' : 'span', `status-badge ${statusClass}`, t.status);
        status.title = t.status;
        status.classList.add(podeEditarStatus ? 'ui-clickable' : 'status-readonly');
        if (podeEditarStatus) {
            status.setAttribute('aria-expanded', 'false');
            status.setAttribute('aria-controls', `dd-${idRef}`);
            status.onclick = event => toggleDropdown(event, `dd-${idRef}`);
        }
        const dropdown = SafeDOM.element('div', 'dropdown-options');
        dropdown.id = `dd-${idRef}`;
        StatusCatalog.options(t).map(s => s.nome).forEach(s => {
            const option = SafeDOM.element('button', 'dropdown-item', s);
            const swatch = SafeDOM.element('span', 'status-color-dot ' + StatusColors.className(StatusCatalog.options(t).find(item => item.nome === s)));
            swatch.setAttribute('aria-hidden','true'); option.prepend(swatch);
            option.onclick = event => { event.stopPropagation(); closeStatusDropdown(); request('axis:status', s); };
            dropdown.appendChild(option);
        });
        wrapper.append(status, dropdown); statusColumn.appendChild(wrapper);
        li.append(prioridade, SafeDOM.element('div', 'col-nome tarefa-titulo', t.titulo), tagColumn, timer, team, prazo, linkColumn, statusColumn);
        return li;
    },

    buildTeam: (t) => {
        const team = SafeDOM.element('div', 'avatar-stack');
        // Dono
        if (t.dono_nome) {
            const isMe = parseInt(t.usuario_id) === AppState.user.id;
            team.appendChild(TaskUI.avatar(t.dono_nome, t.dono_foto, isMe ? { borderColor: '#4f46e5' } : {}));
        }
        // Participantes
        if (t.participantes) {
            t.participantes.forEach(p => {
                if (parseInt(p.id) !== parseInt(t.usuario_id)) {
                    team.appendChild(TaskUI.avatar(p.nome, p.foto_url));
                }
            });
        }
        return team;
    },

    avatar: (nome, foto, style = {}) => {
        const fragment = document.createDocumentFragment();
        const fallback = SafeDOM.element('div', 'avatar-placeholder', String(nome || '').charAt(0));
        Object.assign(fallback.style, style);
        const url = SafeDOM.httpUrl(foto);
        if (url) {
            const img = SafeDOM.element('img');
            img.src = url; img.referrerPolicy = 'no-referrer';
            Object.assign(img.style, style, { borderRadius: '50%' });
            fallback.style.display = 'none';
            img.onerror = () => { img.style.display = 'none'; fallback.style.display = 'flex'; };
            fragment.appendChild(img);
        }
        fragment.appendChild(fallback);
        return fragment;
    }
};
