import { SafeDOM } from './safe-dom.js';

export const CONSTANTS = {
    VERSION_CHECK_INTERVAL: 60000,
    STORAGE_KEYS: {
        LAST_TAB: 'axis_ultima_aba',
        FILTERS: 'axis_filtros'
    }
};

export const Utils = {
    segundosParaHHMM: (totalSegundos) => {
        if (isNaN(totalSegundos) || totalSegundos < 0) return "00:00:00";
        const h = Math.floor(totalSegundos / 3600);
        const m = Math.floor((totalSegundos % 3600) / 60);
        const s = Math.floor(totalSegundos % 60);
        return [h, m, s].map(v => v.toString().padStart(2, '0')).join(':');
    },
    HHMMpoParaSegundos: (texto) => {
        if (!texto || !texto.includes(':')) return 0;
        const parts = texto.split(':').map(Number);
        let h = 0, m = 0, s = 0;
        if (parts.length === 2) [h, m] = parts;
        if (parts.length === 3) [h, m, s] = parts;
        return (h * 3600) + (m * 60) + s;
    },
    hexToRgbaSafe: (hex, alpha) => {
        if (!hex || !/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) return `rgba(79, 70, 229, ${alpha})`;
        let c = hex.substring(1).split('');
        if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
        const num = parseInt(c.join(''), 16);
        return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
    },
    getReadableTextColor: (hex) => {
        if (!SafeDOM.hexColor(hex)) return '#1e293b';
        hex = hex.replace('#', '');
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        let r = parseInt(hex.substring(0, 2), 16) / 255;
        let g = parseInt(hex.substring(2, 4), 16) / 255;
        let b = parseInt(hex.substring(4, 6), 16) / 255;
        let max = Math.max(r, g, b), min = Math.min(r, g, b);
        let h, s, l = (max + min) / 2;
        if (max === min) { h = s = 0; }
        else {
            let d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = (g - b) / d + (g < b ? 6 : 0); break;
                case g: h = (b - r) / d + 2; break;
                case b: h = (r - g) / d + 4; break;
            }
            h /= 6;
        }
        l = Math.min(l, 0.35);
        s = Math.max(s, 0.8);
        return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    },
    clockStart: task => task.meu_inicio_unix
        ? new Date(task.meu_inicio_unix * 1000)
        : new Date(task.meu_timer_last_start?.replace(' ', 'T')),
    taskSeconds: task => {
        const saved = Number(task.redmine_saldo ?? task.meu_tempo ?? 0);
        if (task.meu_timer_status !== 'running') return saved;
        const elapsed = Math.floor((Date.now() - Utils.clockStart(task)) / 1000);
        return saved + Math.max(0, elapsed || 0);
    },
    formatDateISO: (dateObj) => {
        const offsetMs = dateObj.getTimezoneOffset() * 60000;
        return new Date(dateObj.getTime() - offsetMs).toISOString().slice(0, 19).replace('T', ' ');
    },

    getLocalISODate: () => {
        const d = new Date();
        const offsetMs = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offsetMs).toISOString().split('T')[0];
    },

    // Adicione logo após Utils.getLocalISODate()
    getWeekRange: (targetDayOfWeek) => {
        const now = new Date();
        const currentDay = now.getDay(); // 0 = Dom, 1 = Seg, 2 = Ter...

        // Calcula a diferença para voltar ao dia selecionado mais recente
        const diff = currentDay >= targetDayOfWeek ? currentDay - targetDayOfWeek : 7 - (targetDayOfWeek - currentDay);

        const start = new Date(now);
        start.setDate(now.getDate() - diff);
        start.setHours(0, 0, 0, 0);

        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);

        return { start, end };
    }
};
