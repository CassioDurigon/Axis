import './shared/info.js';
import { openReview } from './tasks/review.js';
import { Utils } from './shared/utils.js';
import { AxisAPI } from './shared/api-client.js';
import { AxisSchedule } from './shared/schedule-editor.js';
import { profile } from './profile/state.js';
import { adicionarStatusPerfil, renderizarStatusPerfil } from './profile/status.js';
import { configurarExclusaoConta } from './profile/account.js';
import { renderizarCardsLembretes, adicionarLembreteCard } from './profile/reminders.js';
import { renderizarTagsAlertas, adicionarTagAlerta } from './profile/alerts.js';
import { renderizarTagsPerfil, adicionarTagPerfil } from './profile/tags.js';
import { bind } from './shared/bindings.js';
import { redmine } from './shared/redmine.js';

function onExpand(id, visible, load) {
    const details = document.getElementById(id);
    const list = details.querySelector('div');
    details.hidden = !visible;
    details.open = false;
    list.replaceChildren();
    details.ontoggle = () => {
        list.replaceChildren();
        if (!details.open || details.hidden) return;
        const content = document.createElement('div');
        list.append(content);
        content.textContent = 'Carregando…';
        load(content).catch(error => { content.textContent = error.message; });
    };
}

async function loadHistory(list, before = null) {
    const {lancamentos, anterior} = await redmine('history', {anterior: before});
    if (!before) list.replaceChildren();
    if (!lancamentos.length && !before) list.textContent = 'Nenhum lançamento registrado pelo Axis.';
    for (const entry of lancamentos) {
        const row = document.createElement('div');
        row.className = 'redmine-entry';
        const duration = document.createElement('strong');
        duration.textContent = Utils.segundosParaHHMM(entry.segundos);
        const state = document.createElement('span');
        state.textContent = entry.remoto ? 'Lançado' : 'A conferir';
        row.append(entry.dia.split('-').reverse().join('/') + ' · #' + entry.chamado, duration, state);
        list.append(row);
    }
    if (anterior) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'btn-secondary';
        more.textContent = 'Ver anteriores';
        more.onclick = async () => {
            more.disabled = true;
            try {
                await loadHistory(list, anterior);
                more.remove();
            } catch (error) {
                more.textContent = error.message + ' Tentar novamente';
                more.disabled = false;
            }
        };
        list.append(more);
    }
}

async function loadLinks(list, active, feedback) {
    const {vinculos: items} = await redmine('links');
    list.textContent = items.length ? '' : 'Nenhum chamado vinculado.';
    for (const item of items) {
        const row = document.createElement('div');
        row.className = 'redmine-actions';
        const label = document.createElement('span');
        const show = (total, last = item.ultimo) => {
            item.ultimo = last;
            item.saldo = total;
            label.textContent = '#' + item.redmine_issue + (item.arquivada ? ' · Arquivado' : '') + ' · ' + Utils.segundosParaHHMM(total);
        };
        show(item.saldo);
        row.append(label);
        if (active && item.saldo) {
            const review = document.createElement('button');
            review.type = 'button';
            review.className = 'btn-secondary';
            review.textContent = 'Revisar';
            review.onclick = () => openReview({id: item.tarefa_id, redmine_issue: item.redmine_issue, titulo: 'Saldo pessoal'},
                show, message => { feedback.textContent = message; });
            row.append(review);
        }
        const unlink = document.createElement('button');
        unlink.type = 'button';
        unlink.className = 'btn-secondary';
        unlink.textContent = 'Desvincular';
        unlink.onclick = async () => {
            const discard = item.saldo ? ' Descartar ' + Utils.segundosParaHHMM(item.saldo) + ' pendentes? O histórico no Axis será mantido.' : '';
            if (!confirm('Desvincular o chamado #' + item.redmine_issue + '?' + discard)) return;
            unlink.disabled = true;
            try {
                configurarRedmine(await redmine('unlink', {tarefa_id: item.tarefa_id, chamado: item.redmine_issue,
                    descartar: Boolean(item.saldo), ultimo: item.ultimo}));
                feedback.textContent = 'Chamado desvinculado.';
            } catch (error) {
                feedback.textContent = error.message;
            } finally { unlink.disabled = false; }
        };
        row.append(unlink);
        list.append(row);
    }
}

export function configurarRedmine(data) {
    const section = document.getElementById('redmine-profile');
    if (!section || !data) return;
    section.hidden = !data.servidor && !data.chave_salva && !data.origem;
    const key = document.getElementById('redmine-key');
    const feedback = document.getElementById('redmine-feedback');
    document.getElementById('redmine-server').textContent = data.servidor;
    document.getElementById('redmine-account').textContent = data.nome
        ? data.nome + (data.ativo ? ' · Integração ativa' : ' · Integração desativada')
        : '';
    document.getElementById('redmine-origin').textContent = data.origem ? 'Conta anterior · ' + data.origem : '';
    const connectedBefore = Boolean(data.nome || data.origem || data.chave_salva);
    onExpand('redmine-links', connectedBefore, list => loadLinks(list, data.ativo, feedback));
    onExpand('redmine-history', connectedBefore, loadHistory);
    key.value = '';
    for (const field of section.querySelectorAll('label, input, #redmine-test, #redmine-enable')) field.hidden = !data.servidor;
    key.placeholder = data.nome ? 'Chave salva. Preencha para substituir.' : 'Cole a chave da sua conta no Redmine';
    document.getElementById('redmine-disable').hidden = !data.ativo;
    document.getElementById('redmine-remove').hidden = !(data.chave_salva ?? data.nome);
    document.getElementById('redmine-enable').textContent = data.ativo ? 'Atualizar chave' : 'Ativar integração';
    key.onkeydown = event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            document.getElementById('redmine-test').click();
        }
    };
    for (const button of section.querySelectorAll('.redmine-actions > button[id]')) {
        button.onclick = async () => {
            const action = button.id.slice(8);
            if (action === 'remove' && !confirm('Remover a chave do Axis? Os lançamentos e vínculos serão preservados.')) return;
            if (['enable', 'test'].includes(action) && !key.value.trim() && !data.nome) return key.focus();
            feedback.textContent = 'Aguarde…';
            section.querySelectorAll('button, input').forEach(el => el.disabled = true);
            try {
                const result = await redmine(action, ['test', 'enable'].includes(action) ? {chave: key.value.trim()} : {});
                if (action === 'test') feedback.textContent = 'Conexão validada com ' + result.nome + '.';
                else {
                    configurarRedmine(result);
                    feedback.textContent = action === 'remove' ? 'Chave removida.' : 'Configuração salva.';
                }
            } catch (error) {
                feedback.textContent = error.message;
            } finally {
                section.querySelectorAll('button, input').forEach(el => el.disabled = false);
            }
        };
    }
}

export function carregarDados() {
    fetch('../api/api_perfil.php')
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(data => {
            configurarRedmine(data.redmine);
            profile.statuses = data.statuses || [];
            renderizarStatusPerfil();
            // 1. Nome
            const nomeInput = document.getElementById('p-nome');
            if (nomeInput) nomeInput.value = data.nome || '';

            // 2. Alertas
            if (data.alertas_agenda) {
                profile.alertasAgenda = data.alertas_agenda.split(',').map(t => parseInt(t.trim())).filter(n => !isNaN(n));
            } else {
                profile.alertasAgenda = [];
            }
            renderizarTagsAlertas();

            // 3. Horários
            profile.scheduleEditor = new AxisSchedule(document.getElementById('container-horarios'), data.horarios || [], { compact: true });

            // 4. Tags (NOVO)
            if (data.tags && Array.isArray(data.tags)) {
                profile.tags = data.tags; // [{id, nome, cor}, ...]
                renderizarTagsPerfil();
            }

            // 4. Lembretes (Popula o array e renderiza cards)
            if (data.lembretes && Array.isArray(data.lembretes)) {
                // Mapeia para o formato interno
                profile.lembretes = data.lembretes.map(l => ({
                    id: l.id,
                    titulo: l.titulo,
                    valor: l.frequencia_valor,
                    tipo: l.frequencia_tipo
                }));
                renderizarCardsLembretes();
            }
        }).catch(() => {
            profile.scheduleEditor = null;
            alert('Não foi possível carregar o perfil. Recarregue a página antes de salvar.');
        });
}

export function salvarPerfil(e) {
    e.preventDefault();
    const btn = document.getElementById('salvar-perfil');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Salvando...';
    btn.disabled = true;

    let novosHorarios;
    try {
        if (!profile.scheduleEditor) throw new Error('Aguarde o carregamento do perfil.');
        novosHorarios = profile.scheduleEditor.getValue();
    } catch (error) {
        alert(error.message); btn.innerHTML = originalText; btn.disabled = false; return;
    }

    // O array `profile.lembretes` já está atualizado pelas funções de adicionar/remover cards

    const dados = {
        nome: document.getElementById('p-nome').value,
        alertas_agenda: document.getElementById('p-alertas').value,
        horarios: novosHorarios,
        lembretes: profile.lembretes, // Envia o array de memória
        statuses: profile.statuses,
        tags: profile.tags
    };

    AxisAPI.fetch('../api/api_perfil.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados)
    })
        .then(r => r.json())
        .then(res => {
            if (res.status === 'success') {
                btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvo com Sucesso!';
                btn.style.background = '#10b981';
                setTimeout(() => { window.location.href = '../views/index.php'; }, 1000);
            } else {
                alert('Erro: ' + (res.message || 'Desconhecido'));
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        })
        .catch(err => {
            console.error(err);
            alert('Erro de conexão');
            btn.innerHTML = originalText;
            btn.disabled = false;
        });
}

document.addEventListener('DOMContentLoaded', () => {
    carregarDados();

    const form = document.getElementById('form-perfil-lista');
    if (form) form.addEventListener('submit', salvarPerfil);
    configurarExclusaoConta();
});

bind('adicionar-lembrete-card', adicionarLembreteCard);
bind('adicionar-tag-perfil', adicionarTagPerfil);
bind('adicionar-status-perfil', adicionarStatusPerfil);
bind('adicionar-tag-alerta', adicionarTagAlerta);
