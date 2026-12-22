// Texto entra no DOM como texto. URLs e cores têm validação própria de contexto.
export const StatusColors = {
    palette: {amarelo:'Amarelo', azul:'Azul', cinza:'Cinza', verde:'Verde', rosa:'Rosa', roxo:'Roxo', laranja:'Laranja', turquesa:'Turquesa'},
    key(status) {
        if (Object.hasOwn(this.palette, status?.cor)) return status.cor;
        if (status?.fechado) return 'verde';
        if (status?.nome === 'Pendente') return 'amarelo';
        if (status?.nome === 'Aguardando terceiro') return 'cinza';
        return 'azul';
    },
    className(status) { return 'status-color-' + this.key(status); }
};

export const SafeDOM = {
    element(tag, className = '', text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    },
    httpUrl(value) {
        if (typeof value !== 'string' || /[\u0000-\u0020\u007f\\]/.test(value) || !/^https?:\/\//i.test(value)) return null;
        try {
            const url = new URL(value);
            return ['https:', 'http:'].includes(url.protocol) && url.hostname ? url.href : null;
        } catch (_) { return null; }
    },
    hexColor(value) {
        // Color picker/Google usam #rrggbb; o renderizador legado também aceita #rgb.
        return typeof value === 'string' && /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value) ? value : null;
    },
    color(value) { return SafeDOM.hexColor(value) || '#4f46e5'; },
    openLink(value) {
        const url = SafeDOM.httpUrl(value);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
    }
};
