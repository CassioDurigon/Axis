import { Utils } from './shared/utils.js';
import { StatusCatalog } from './tasks/status.js';
import { AppState } from './state.js';
import { AgendaService } from './agenda.js';
import { AxisAPI } from './shared/api-client.js';

export const NotificationService = {

    init: () => {
        if ("Notification" in window && Notification.permission !== "granted") {
            Notification.requestPermission();
        }
        // Verifica a cada 30 segundos para garantir precisão no minuto
        setInterval(NotificationService.checkAll, 30000);
    },

    send: (title, body, tag, icon = null) => {
        if ("Notification" in window && Notification.permission === "granted") {
            new Notification(title, {
                body: body,
                icon: icon || '../assets/img/logo_axis.png',
                tag: tag,
                requireInteraction: true
            });
        }
    },

    clock: new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }),

    workTime: (now = new Date()) => {
        const { year, month, day, hour, minute } = Object.fromEntries(
            NotificationService.clock.formatToParts(now).map(part => [part.type, part.value])
        );
        const date = [year, month, day].join('-');
        const time = [hour, minute].join(':');
        return { date, time, weekday: new Date(date + 'T00:00:00Z').getUTCDay() };
    },

    getCurrentWorkShift: (work = NotificationService.workTime()) => {
        if (!AppState.user.horarios?.length) return true;
        return AppState.user.horarios.find(h => Number(h.dia_semana) === work.weekday &&
            work.time >= h.horario_inicio && work.time < h.horario_fim);
    },

    claiming: false,

    daily: async date => {
        const user = AppState.user;
        if (!user.proximo_dia || date < user.proximo_dia || NotificationService.claiming ||
            window.Notification?.permission !== 'granted') return;

        NotificationService.claiming = true;
        try {
            const response = await AxisAPI.fetch('../api/api_lembretes.php', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'claim_days' })
            });
            if (!response.ok) return;
            const data = await response.json();
            user.proximo_dia = data.proximo_dia;
            for (const reminder of data.disparos) {
                NotificationService.send(reminder.titulo, 'Lembrete Recorrente do Axis', 'dia_' + reminder.id + '_' + date);
            }
        } catch (error) {
            console.warn('Erro ao consultar lembretes', error);
        } finally {
            NotificationService.claiming = false;
        }
    },

    recurring: (shift, work) => {
        if (shift === true) return;
        const minutes = value => {
            const [hour, minute] = value.split(':').map(Number);
            return hour * 60 + minute;
        };
        const elapsed = minutes(work.time) - minutes(shift.horario_inicio);
        if (elapsed <= 0) return;

        for (const reminder of AppState.user.lembretes || []) {
            const interval = { minutos: 1, horas: 60 }[reminder.tipo] * reminder.valor;
            if (!interval || elapsed % interval !== 0) continue;
            const tag = ['lembrete', reminder.id, work.date, work.time].join('_');
            if (!AppState.ui.notificacoesEnviadas.includes(tag)) {
                NotificationService.send(reminder.titulo, 'Lembrete Recorrente do Axis', tag);
                AppState.ui.notificacoesEnviadas.push(tag);
            }
        }
    },

    checkAll: async () => {
        const agora = new Date();
        const work = NotificationService.workTime(agora);
        const shift = NotificationService.getCurrentWorkShift(work);
        if (!shift) return;
        if (shift !== true) {
            void NotificationService.daily(work.date);
            NotificationService.recurring(shift, work);
        }

        const jaNotificados = AppState.ui.notificacoesEnviadas;

        // --- 2. TAREFAS (Exatamente na hora) ---
        AppState.tarefas.forEach(t => {
            if (t.data_prazo && !StatusCatalog.closed(t)) {
                const prazo = new Date(t.data_prazo.replace(' ', 'T'));
                const diffMs = prazo - agora;
                const diffMin = Math.floor(diffMs / 60000);

                const idRef = `task_prazo_${t.id || t.idTemp}_${prazo.getTime()}`;

                if (diffMin === 0 && !jaNotificados.includes(idRef)) {
                    NotificationService.send("⏰ Prazo de Tarefa", `A tarefa "${t.titulo}" vence agora!`, idRef);
                    AppState.ui.notificacoesEnviadas.push(idRef);
                }
            }
        });

        // --- 3. AGENDA (X minutos antes) ---
        try {
            const hojeIso = Utils.getLocalISODate();
            const eventos = await AgendaService.events(hojeIso, hojeIso + ' 23:59:59');

            const alertasConfig = AppState.user.alertas_agenda
                ? AppState.user.alertas_agenda.split(',').map(n => parseInt(n))
                : [10];

            eventos.forEach(ev => {
                if (ev.estado !== 'encerrado') {
                    let minutos = ev.minutos_restantes;
                    if (minutos === undefined) minutos = AgendaService.calcularMinutosReais(ev);

                    if (alertasConfig.includes(minutos)) {
                        const idRef = `agenda_${ev.id}_${minutos}min`;

                        if (!jaNotificados.includes(idRef)) {
                            NotificationService.send("📅 " + ev.titulo, `Começa em ${minutos} minutos.`, idRef);
                            AppState.ui.notificacoesEnviadas.push(idRef);
                        }
                    }
                }
            });
        } catch (e) { console.warn("Erro notify agenda", e); }

    }
};
