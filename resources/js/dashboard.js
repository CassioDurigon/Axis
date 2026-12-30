import { Utils } from './shared/utils.js';
import { StatusCatalog } from './tasks/status.js';
import { AppState } from './state.js';
import { SafeDOM } from './shared/safe-dom.js';
import { AxisPreferences } from './shared/preferences.js';

export const DashboardService = {
    load: async () => {
        try {
            const res = await fetch('../api/dashboard_stats.php');
            const data = await res.json();
            DashboardUI.render(data);
        } catch (e) {
            console.error("Erro dashboard", e);
        }
    }
};

export const DashboardUI = {
    render: (data) => {
        const toHHMM = (segs) => {
            if (!segs || isNaN(segs)) return "00:00";
            const h = Math.floor(segs / 3600);
            const m = Math.floor((segs % 3600) / 60);
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        };

        // 1. KPI: Concluídas na Semana (Calculado dinamicamente)
        const kpiCount = document.getElementById('kpi-concluidas-semana');
        const listaHtml = document.getElementById('lista-concluidas-semana');
        const diaFiltro = parseInt(AxisPreferences.get('axis_filtro_semana')) || 1;
        const { start, end } = Utils.getWeekRange(diaFiltro);

        const concluidasFiltradas = AppState.tarefas.filter(t => {
            if (!StatusCatalog.closed(t) || !t.data_conclusao) return false;
            const d = new Date(t.data_conclusao.replace(' ', 'T'));
            return d >= start && d <= end;
        });

        if (kpiCount) kpiCount.textContent = concluidasFiltradas.length;

        if (listaHtml) {
            listaHtml.innerHTML = '';
            const limit = 2;

            if (concluidasFiltradas.length === 0) {
                listaHtml.innerHTML = '<li class="summary-empty">Nenhuma tarefa.</li>';
            } else {
                for (let i = 0; i < Math.min(concluidasFiltradas.length, limit); i++) {
                    const t = concluidasFiltradas[i];
                    const item = SafeDOM.element('li', '', `✓ ${t.titulo}`);
                    item.classList.add('truncate');
                    item.title = t.titulo;
                    listaHtml.appendChild(item);
                }
            }

            if (concluidasFiltradas.length > limit) {
                const more = SafeDOM.element('li', 'btn-ver-mais-concluidas', `+ ${concluidasFiltradas.length - limit} mais...`);
                more.onclick = () => document.dispatchEvent(new Event('axis:history'));
                listaHtml.appendChild(more);
            }
        }

        // 2. KPI: Tempo Focado (Vem do backend porque soma relatórios de tempo antigos)
        if (data && data.tempo) {
            document.getElementById('kpi-tempo-hoje').textContent = toHHMM(data.tempo.hoje);
            document.getElementById('kpi-tempo-semana').textContent = toHHMM(data.tempo.semana);
            document.getElementById('kpi-tempo-total').textContent = toHHMM(data.tempo.total);
        }

        // 3. KPI: Alta Prioridade (Corrigido: Lê direto do AppState)
        const altaPrioCount = AppState.tarefas.filter(t => !StatusCatalog.closed(t) && parseInt(t.prioridade) === 1).length;
        document.getElementById('kpi-alta-prio').textContent = altaPrioCount;

        // 4. Gráfico de Barras (Corrigido: Conta diretamente pelo data_conclusao das tarefas)
        const chartContainer = document.getElementById('chart-week-bars');
        chartContainer.innerHTML = '';

        const labels = [];
        const chartData = {};
        const today = new Date();

        // Monta a estrutura dos últimos 7 dias zerados
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const offsetMs = d.getTimezoneOffset() * 60000;
            const dateStr = new Date(d.getTime() - offsetMs).toISOString().split('T')[0];
            labels.push(dateStr);
            chartData[dateStr] = 0;
        }

        // Preenche com as tarefas concluídas
        AppState.tarefas.forEach(t => {
            if (StatusCatalog.closed(t) && t.data_conclusao) {
                const dateStr = t.data_conclusao.split(' ')[0];
                if (chartData[dateStr] !== undefined) {
                    chartData[dateStr]++;
                }
            }
        });

        const maxVal = Math.max(...Object.values(chartData), 5); // Escala mínima de 5

        labels.forEach(dateStr => {
            const qtd = chartData[dateStr];
            const heightPct = (qtd / maxVal) * 100;
            const [, mes, dia] = dateStr.split('-');
            const diaMes = `${dia}/${mes}`;

            const group = SafeDOM.element('div', 'bar-group');
            const value = SafeDOM.element('span', 'bar-value', qtd);
            value.style.opacity = qtd > 0 ? '1' : '0';
            const bar = SafeDOM.element('div', 'bar');
            bar.style.height = `${heightPct}%`;
            group.append(value, bar, SafeDOM.element('span', 'bar-label', diaMes));
            chartContainer.appendChild(group);
        });

        // 5. Lista de Prazos Imediatos (Corrigido: Lê direto do AppState)
        const list = document.getElementById('dashboard-deadline-list');
        list.innerHTML = '';

        // Filtra, ordena por data mais próxima e pega os 5 primeiros
        let proximos = AppState.tarefas.filter(t => !StatusCatalog.closed(t) && t.data_prazo);
        proximos.sort((a, b) => new Date(a.data_prazo.replace(' ', 'T')) - new Date(b.data_prazo.replace(' ', 'T')));
        proximos = proximos.slice(0, 5);

        if (proximos.length === 0) {
            list.innerHTML = '<li class="deadline-empty">Nenhuma tarefa com prazo.</li>';
        } else {
            proximos.forEach(t => {
                const dateObj = new Date(t.data_prazo.replace(' ', 'T'));
                const dia = String(dateObj.getDate()).padStart(2, '0');
                const mes = dateObj.toLocaleString('pt-BR', { month: 'short' }).replace('.', '');

                const agora = new Date();
                agora.setHours(0, 0, 0, 0);
                const dataPrazoZero = new Date(dateObj);
                dataPrazoZero.setHours(0, 0, 0, 0);

                const diffDays = Math.ceil((dataPrazoZero - agora) / (1000 * 60 * 60 * 24));

                const vencido = dateObj < today;
                const prazoTexto = vencido ? 'Prazo vencido' : (diffDays === 0 ? 'Vence hoje' : (diffDays === 1 ? 'Amanhã' : `Em ${diffDays} dias`));
                const prazoClass = vencido ? 'text-danger' : (diffDays === 0 ? 'text-warning' : '');

                // Formata a classe da tag de status do CSS
                const statusClass = StatusCatalog.style(t);

                const item = SafeDOM.element('li', 'deadline-item');
                item.classList.add('ui-clickable');
                item.onclick = () => document.dispatchEvent(new CustomEvent('axis:open', {detail: {idRef: t.id || t.idTemp, isTemp: !!t.idTemp}}));
                const content = SafeDOM.element('div');
                content.classList.add('deadline-header');
                const date = SafeDOM.element('div', 'deadline-date-box');
                date.append(SafeDOM.element('span', 'deadline-day', dia), SafeDOM.element('span', 'deadline-month', mes));
                const info = SafeDOM.element('div', 'deadline-info');
                info.append(SafeDOM.element('h5', '', t.titulo), SafeDOM.element('p', prazoClass, prazoTexto));
                content.append(date, info);
                const status = SafeDOM.element('span', `status-badge ${statusClass}`, t.status);
                status.classList.add('deadline-status');
                item.append(content, status);
                list.appendChild(item);
            });
        }
    }
};
