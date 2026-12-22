import { AxisAPI } from './shared/api-client.js';
import { AxisSchedule } from './shared/schedule-editor.js';
import { profile } from './profile/state.js';
import { adicionarStatusPerfil, renderizarStatusPerfil } from './profile/status.js';
import { configurarExclusaoConta } from './profile/account.js';
import { renderizarCardsLembretes, adicionarLembreteCard } from './profile/reminders.js';
import { renderizarTagsAlertas, adicionarTagAlerta } from './profile/alerts.js';
import { renderizarTagsPerfil, adicionarTagPerfil } from './profile/tags.js';
import { bind } from './shared/bindings.js';

export function carregarDados() {
    fetch('../api/api_perfil.php')
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(data => {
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
