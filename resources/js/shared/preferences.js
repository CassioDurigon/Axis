// Preferências locais opcionais. Bloqueio de storage não deve impedir o uso do Axis.
export const AxisPreferences = {
    get(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    },
    set(key, value) {
        try { localStorage.setItem(key, value); } catch { /* Apenas nesta página. */ }
    },
    list(key, fallback) {
        try {
            const value = JSON.parse(this.get(key));
            return Array.isArray(value) ? value : fallback;
        } catch { return fallback; }
    }
};
