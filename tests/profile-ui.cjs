const assert = require('node:assert/strict');
class Element {
    constructor() { this.listeners = {}; this.value = ''; this.disabled = false; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    fire(name) { return this.listeners[name]?.({ preventDefault() {} }); }
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
    focus() { this.focused = true; }
}
const elements = new Map();
const get = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
const storage = { axis_filtros: 'x', unrelated: 'keep' };
Object.defineProperty(storage, 'removeItem', { value(key) { delete this[key]; } });
let calls = [], redirect;
let respond = async () => ({ ok: true, json: async () => ({ status: 'success' }) });
Object.assign(globalThis, {
    document: { addEventListener() {}, getElementById: get, querySelector: () => ({ content: 'test-csrf' }) },
    URL,
    window: { location: { href:'https://axis.test/views/perfil.php', origin:'https://axis.test', replace: url => { redirect = url; } } },
    localStorage: storage, sessionStorage: storage,
    fetch: async (...args) => { calls.push(args); return respond(); }
});
const { configurarExclusaoConta } = require('../resources/js/profile/account.js');
configurarExclusaoConta();
(async () => {
    get('abrir-exclusao-conta').fire('click');
    assert.equal(get('modal-excluir-conta').open, true);
    assert.equal(get('confirmar-exclusao-conta').disabled, true);
    get('cancelar-exclusao-conta').fire('click');
    assert.equal(calls.length, 0);
    assert.equal(get('abrir-exclusao-conta').focused, true);
    console.log('PASS: abrir, cancelar, foco e nenhuma exclusão acidental');
    get('abrir-exclusao-conta').fire('click');
    await get('form-excluir-conta').fire('submit');
    assert.equal(calls.length, 0);
    get('confirmacao-excluir-conta').value = 'EXCLUIR';
    get('confirmacao-excluir-conta').fire('input');
    assert.equal(get('confirmar-exclusao-conta').disabled, false);
    console.log('PASS: confirmação exata exigida');
    respond = async () => ({ ok: false, json: async () => ({ error: 'Falha simulada' }) });
    await get('form-excluir-conta').fire('submit');
    assert.equal(get('excluir-conta-erro').textContent, 'Falha simulada');
    assert.equal(get('cancelar-exclusao-conta').disabled, false);
    assert.equal(redirect, undefined);
    console.log('PASS: erro permite tentar novamente e mantém modal');
    let resolve;
    respond = () => new Promise(done => { resolve = done; });
    const pending = get('form-excluir-conta').fire('submit');
    await get('form-excluir-conta').fire('submit');
    assert.equal(calls.length, 2);
    let prevented = false;
    get('modal-excluir-conta').listeners.cancel({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    resolve({ ok: true, json: async () => ({ status: 'success' }) });
    await pending;
    assert.equal(calls[1][1].method, 'DELETE');
    assert.equal(calls[1][1].headers['X-CSRF-Token'], 'test-csrf');
    assert.equal(redirect, '../auth/login.php?conta_excluida=1');
    assert.equal(storage.axis_filtros, undefined);
    assert.equal(storage.unrelated, 'keep');
    console.log('PASS: bloqueia duplicação e Escape durante envio; envia CSRF, limpa dados locais e redireciona');
})().catch(e => { console.error(e); process.exitCode = 1; });
