import { trocarAba } from './navigation.js';
import { AxisAPI } from './shared/api-client.js';
import { initial } from './shared/data.js';

/* Native dialog keeps keyboard focus inside the guide and supports Escape. */
export function startTour() {
    const replay = new URLSearchParams(location.search).get('tour') === '1';
    if (!initial.axisTourPending && !replay) return;
    const steps = [
        ['tarefas', '.add-container', 'Seu trabalho começa aqui', 'Crie uma tarefa com título, prazo, descrição, link e tags. Clique em um cartão para ver os detalhes e editar.'],
        ['tarefas', '.main-content-card', 'Escolha o que vem primeiro', 'Arraste a alça ⠿ ou use as setas para organizar suas prioridades. A ordem é individual, inclusive nas tarefas compartilhadas. Os filtros preservam a posição das tarefas ocultas.'],
        ['tarefas', '.main-content-card', 'Acompanhe tempo e colaboração', 'Use ▶ para iniciar seu cronômetro e pause ao terminar. Cada participante registra seu próprio tempo. Ao editar, adicione pessoas da sua organização como editoras ou leitoras.'],
        ['tarefas', '.search-wrapper', 'Encontre o que precisa', 'Pesquise pelo título e filtre por status, tags ou apenas tarefas suas. As tags são pessoais e podem ser criadas no perfil.'],
        ['dashboard', '.dashboard-kpi-grid', 'Veja seu progresso', 'O Dashboard reúne conclusões, tempo focado, prioridades e próximos prazos. Abra o histórico de concluídas para consultar sua semana.'],
        ['agenda', '.agenda-dashboard-grid', 'Consulte sua agenda', 'Acompanhe os eventos do Google Calendar e os compromissos do dia. O Axis consulta os eventos; as alterações continuam sendo feitas no Google Calendar.'],
        ['tarefas', '.profile-trigger', 'Deixe o Axis com a sua cara', 'No menu do perfil, alterne o tema. Em Meu Perfil, personalize horários por dia, lembretes, tags e alertas. Use “Conheça o Axis” no cabeçalho do perfil para rever este guia quando quiser.']
    ];
    let index = 0, target;
    const previousFocus = document.activeElement;
    const dialog = document.createElement('dialog'); dialog.className = 'axis-tour';
    dialog.setAttribute('aria-labelledby', 'axis-tour-title');
    const progress = document.createElement('p'); progress.className = 'tour-progress';
    const title = document.createElement('h2'); title.id = 'axis-tour-title';
    const description = document.createElement('p'); description.id = 'axis-tour-description';
    dialog.setAttribute('aria-describedby', description.id);
    const actions = document.createElement('div'); actions.className = 'tour-actions';
    const button = (text, action) => {
        const el = document.createElement('button'); el.type = 'button'; el.textContent = text;
        el.className = 'btn-secondary'; el.onclick = action; return el;
    };
    const finish = async () => {
        try {
            const response = await AxisAPI.fetch('../api/tour.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
            if (!response.ok) throw new Error();
            initial.axisTourPending = false;
        } catch (_) { /* Guide remains pending for the next page load. */ }
        dialog.close();
        const url = new URL(location.href); url.searchParams.delete('tour'); history.replaceState(null, '', url);
    };
    const skip = button('Agora não', finish);
    const back = button('Voltar', () => { index--; render(); });
    const next = button('Próximo', () => { if (index === steps.length - 1) finish(); else { index++; render(); } });
    next.className = 'btn-new';
    actions.append(skip, back, next); dialog.append(progress, title, description, actions); document.body.append(dialog);
    function render() {
        target?.classList.remove('tour-highlight');
        const [tab, selector, heading, text] = steps[index];
        trocarAba(tab);
        target = document.querySelector(selector); target?.classList.add('tour-highlight');
        target?.scrollIntoView({ block: 'center', behavior: 'instant' });
        progress.textContent = `${index + 1} de ${steps.length} · Conheça o Axis`;
        title.textContent = heading; description.textContent = text;
        back.disabled = index === 0; next.textContent = index === steps.length - 1 ? 'Começar a usar' : 'Próximo';
        next.focus();
    }
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); });
    dialog.addEventListener('close', () => { target?.classList.remove('tour-highlight'); previousFocus?.focus(); dialog.remove(); });
    dialog.showModal(); render();
}
