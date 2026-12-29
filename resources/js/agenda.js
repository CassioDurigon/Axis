import { Utils } from './shared/utils.js';
import { AuthService } from './shared/auth.js';
import { AppState } from './state.js';
import { SafeDOM } from './shared/safe-dom.js';
import { AxisAPI } from './shared/api-client.js';

export const AgendaService = {
    init: () => {
        AppState.calendarDate.setDate(1);
        AgendaService.startUpdateLoop();
    },

    startUpdateLoop: () => {
        if (AppState.timers.agendaUpdate) clearInterval(AppState.timers.agendaUpdate);

        AppState.timers.agendaUpdate = setInterval(() => {
            const agendaView = document.getElementById('view-agenda');
            if (agendaView && agendaView.style.display !== 'none') {
                AgendaService.loadToday();
            }
        }, 60000);
    },

    loadVisual: () => {
        const container = document.getElementById('calendar-grid-days');
        if (!container) return;
        AgendaService.loadToday();
        AgendaService.loadMonthGrid();
    },

    pending: new Map(),

    events: (start, end) => {
        const params = new URLSearchParams({ start, end }).toString();
        if (!AgendaService.pending.has(params)) {
            const request = AxisAPI.fetch('../api/api_agenda.php?' + params, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
            }).then(async response => {
                const data = await response.json();
                if (response.status === 401 && data.code !== 'GOOGLE_REAUTH_REQUIRED') {
                    AuthService.forceLogout();
                }
                if (!response.ok || !Array.isArray(data)) throw new Error(data.code || 'AGENDA_FAILED');
                return data;
            }).finally(() => AgendaService.pending.delete(params));
            AgendaService.pending.set(params, request);
        }
        return AgendaService.pending.get(params);
    },

    loadToday: () => {
        const container = document.getElementById('lista-agenda-hoje');
        if (!container) return;

        const hojeIso = Utils.getLocalISODate();

        AgendaService.events(hojeIso, hojeIso + ' 23:59:59')
            .then(eventos => AgendaService.renderTodayList(eventos, container))
            .catch(err => {
                console.error("Erro Agenda Hoje:", err);
                container.innerHTML = '<div class="agenda-error">Erro ao carregar.</div>';
            });
    },

    renderTodayList: (eventos, container) => {
        const fragment = document.createDocumentFragment();
        const hojeIso = Utils.getLocalISODate();

        // Filtro mais flexível para garantir match da data
        const filtered = eventos.filter(e => e.data_iso === hojeIso);

        if (filtered.length === 0) {
            container.innerHTML = `
                <div id="agenda-hoje-vazia">
                    <p class="agenda-empty">Nenhum evento para hoje.</p>
                    <a class="calendar-link btn-secondary" target="_blank" rel="noopener noreferrer" href="https://calendar.google.com">Abrir Google Agenda</a>
                </div>`;
            return;
        }

        filtered.forEach(ev => {
            const div = document.createElement('div');
            div.className = 'evento-card-compact';
            // Fallback para cor se vier nula
            const cor = SafeDOM.color(ev.cor);
            const corTexto = Utils.getReadableTextColor(cor);

            div.style.setProperty('--event-color', cor);
            div.onclick = () => SafeDOM.openLink(ev.link);

            // Lógica de estado visual (encerrado/pendente)
            if (ev.estado === 'encerrado') div.classList.add('encerrado');

            const header = SafeDOM.element('div');
            header.classList.add('event-heading');
            const hora = SafeDOM.element('span', 'evento-hora-texto', ev.is_all_day ? 'Dia todo' : ev.inicio);
            hora.style.color = ev.estado === 'encerrado' ? 'inherit' : corTexto;
            header.appendChild(hora);
            const status = AgendaService.getStatusBadge(ev, cor, corTexto);
            if (status) header.appendChild(status);
            const origem = SafeDOM.element('div', '', ev.origem || 'Agenda');
            origem.classList.add('event-source');
            div.append(header, SafeDOM.element('div', 'evento-titulo-texto', ev.titulo), origem);
            fragment.appendChild(div);
        });

        container.innerHTML = '';
        container.appendChild(fragment);
    },

    calcularMinutosReais: (ev) => {
        if (!ev.data_iso || !ev.inicio) return 0;
        // Tratamento simples para evitar erro de split em dados inválidos
        try {
            const [ano, mes, dia] = ev.data_iso.split('-').map(Number);
            const [hora, min] = ev.inicio.split(':').map(Number);
            const dataEvento = new Date(ano, mes - 1, dia, hora, min, 0);
            const agora = new Date();
            const diffMs = dataEvento - agora;
            return Math.ceil(diffMs / 60000);
        } catch (e) { return 0; }
    },

    getStatusBadge: (ev, cor, corTexto) => {
        if (ev.estado === 'encerrado') return SafeDOM.element('span', 'badge-encerrado', 'Encerrado');

        let minutos = 0;
        if (!ev.is_all_day) {
            // Garante o cálculo correto
            minutos = (ev.minutos_restantes !== undefined) ? parseInt(ev.minutos_restantes) : AgendaService.calcularMinutosReais(ev);
        }

        // REGRA 1: FUTURO (Se falta 1 minuto ou mais)
        // Alterado de > 2 para > 0. Assim, "Falta 1 min" aparece como tempo, não como "Agora".
        if (!ev.is_all_day && minutos > 0) {
            // REGRA 2: SEMPRE MINUTOS
            // Removemos a conversão de horas. Vai mostrar "Em 65 min", "Em 120 min", etc.
            let tempoTexto = `Em ${minutos} min`;

            // Mantém o visual de tag colorida
            const badge = SafeDOM.element('span', 'badge-tempo-restante', tempoTexto);
            badge.classList.add('event-label');
            badge.style.color = corTexto;
            badge.style.background = Utils.hexToRgbaSafe(cor, 0.15);
            badge.style.borderColor = Utils.hexToRgbaSafe(cor, 0.2);
            return badge;
        }

        // REGRA 3: AGORA
        // Só exibe "Agora" se minutos <= 0 (chegou a hora ou passou um pouco)
        // Mantemos a verificação do backend 'ocorrendo' como fallback, mas respeitamos o cálculo matemático primeiro.
        if (ev.estado === 'ocorrendo' || (!ev.is_all_day && minutos <= 0 && minutos > -60)) {
            const badge = SafeDOM.element('span', 'status-badge bg-em-andamento', 'Agora');
            badge.classList.add('event-state');
            return badge;
        }

        return '';
    },
    loadMonthGrid: () => {
        const container = document.getElementById('calendar-grid-days');
        const title = document.getElementById('calendar-current-month');
        if (!container) return;

        const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
        if (title) title.textContent = `${months[AppState.calendarDate.getMonth()]} ${AppState.calendarDate.getFullYear()}`;

        container.innerHTML = `<div class="loading-state-calendar"><div class="spinner-calendar"></div><span>Carregando...</span></div>`;

        const y = AppState.calendarDate.getFullYear();
        const m = AppState.calendarDate.getMonth();
        const last = new Date(y, m + 1, 0);

        const strStart = `${y}-${String(m + 1).padStart(2, '0')}-01`;
        const strEnd = `${y}-${String(m + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;

        AgendaService.events(strStart, strEnd)
            .then(eventos => AgendaService.renderGrid(eventos, container, y, m))
            .catch(err => {
                console.error("Erro Grid Agenda:", err);
                container.innerHTML = '<div class="calendar-error text-center text-danger">Não foi possível carregar a agenda.</div>';
            });
    },

    renderGrid: (eventos, container, y, m) => {
        container.innerHTML = '';
        const firstDayIdx = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const totalCells = Math.ceil((daysInMonth + firstDayIdx) / 7) * 7;
        const hoje = new Date();

        for (let i = 0; i < totalCells; i++) {
            const cell = document.createElement('div');
            cell.className = 'calendar-day-cell';
            const dayNum = i - firstDayIdx + 1;

            if (dayNum > 0 && dayNum <= daysInMonth) {
                if (hoje.getFullYear() === y && hoje.getMonth() === m && hoje.getDate() === dayNum) {
                    cell.classList.add('is-today');
                }

                cell.appendChild(SafeDOM.element('div', 'day-number', dayNum));

                // Formatação segura da data para comparação
                const diaIso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

                // Filtra eventos deste dia
                const eventosDoDia = eventos.filter(e => e.data_iso === diaIso);
                const MAX_EVENTOS = 5;

                // Função auxiliar para renderizar a bolinha do evento (reutilizando a lógica existente)
                const renderEventDot = (ev) => {
                    const dot = document.createElement('div');
                    dot.className = 'cal-event-dot';
                    const cor = SafeDOM.color(ev.cor);

                    dot.style.setProperty('--event-color', cor);
                    dot.style.backgroundColor = Utils.hexToRgbaSafe(cor, 0.15);
                    dot.style.borderLeftColor = cor;

                    dot.appendChild(SafeDOM.element('span', '', ev.is_all_day ? ev.titulo : ev.inicio + ' ' + ev.titulo));

                    const tooltipClass = i < 7 ? 'tooltip-down' : '';
                    const timeTxt = ev.is_all_day ? 'Dia todo' : `${ev.inicio} ${ev.fim ? '- ' + ev.fim : ''}`;

                    const tooltip = document.createElement('div');
                    tooltip.className = `custom-event-tooltip ${tooltipClass}`;
                    tooltip.append(SafeDOM.element('div', 'tooltip-header', ev.titulo), SafeDOM.element('div', 'tooltip-time', timeTxt));

                    dot.appendChild(tooltip);
                    dot.onclick = (e) => {
                        e.stopPropagation();
                        SafeDOM.openLink(ev.link);
                    };
                    return dot;
                };

                // Nova Lógica de Limite Visível
                if (eventosDoDia.length <= MAX_EVENTOS) {
                    // Se tiver até 5, renderiza todos normalmente
                    eventosDoDia.forEach(ev => cell.appendChild(renderEventDot(ev)));
                } else {
                    // Se tiver mais de 5, renderiza os 4 primeiros
                    for (let j = 0; j < 4; j++) {
                        cell.appendChild(renderEventDot(eventosDoDia[j]));
                    }
                    // Adiciona o indicador de excedente
                    const btnMore = document.createElement('div');
                    btnMore.className = 'cal-event-more';
                    btnMore.textContent = `+ ${eventosDoDia.length - 4} mais`;
                    cell.appendChild(btnMore);
                }
            } else {
                cell.style.background = 'var(--bg-secondary)'; // Dias de outros meses
                // Se passou do total de dias do mês e já preencheu a grade visual, para.
                if (dayNum > daysInMonth && i >= 35) {
                    // Opcional: Break se quiser grid variável, mas fixo 42 é melhor pro layout
                }
            }
            container.appendChild(cell);
        }
    },

    changeMonth: (delta) => {
        AppState.calendarDate.setDate(1);
        AppState.calendarDate.setMonth(AppState.calendarDate.getMonth() + delta);
        AgendaService.loadMonthGrid();
    },

};
