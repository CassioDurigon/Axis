import { AxisAPI } from '../shared/api-client.js';

export function configurarExclusaoConta() {
    const modal = document.getElementById('modal-excluir-conta');
    const abrir = document.getElementById('abrir-exclusao-conta');
    const cancelar = document.getElementById('cancelar-exclusao-conta');
    const confirmar = document.getElementById('confirmar-exclusao-conta');
    const input = document.getElementById('confirmacao-excluir-conta');
    const erro = document.getElementById('excluir-conta-erro');
    let excluindo = false;

    abrir.addEventListener('click', () => {
        input.value = '';
        erro.textContent = '';
        confirmar.disabled = true;
        modal.showModal();
    });
    cancelar.addEventListener('click', () => modal.close());
    modal.addEventListener('cancel', e => { if (excluindo) e.preventDefault(); });
    modal.addEventListener('close', () => abrir.focus());
    input.addEventListener('input', () => { confirmar.disabled = input.value !== 'EXCLUIR'; });
    document.getElementById('form-excluir-conta').addEventListener('submit', async e => {
        e.preventDefault();
        if (excluindo || input.value !== 'EXCLUIR') return;
        excluindo = true;
        confirmar.disabled = cancelar.disabled = input.disabled = true;
        confirmar.textContent = 'Excluindo...';
        erro.textContent = '';
        try {
            const resposta = await AxisAPI.fetch('../api/api_perfil.php', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': document.querySelector('meta[name="excluir-conta-csrf"]').content
                },
                body: JSON.stringify({ confirmacao: input.value })
            });
            const dados = await resposta.json();
            if (!resposta.ok || dados.status !== 'success') {
                throw new Error(dados.error || 'Não foi possível excluir a conta. Recarregue o perfil para tentar novamente.');
            }
            // A limpeza local não deve impedir a saída caso o navegador bloqueie o storage.
            try {
                for (const storage of [localStorage, sessionStorage]) {
                    Object.keys(storage).filter(key => key.startsWith('axis_') ||
                        ['filaNovas', 'filaEditadas', 'filaDeletadas', 'filaTimeLogs'].includes(key))
                        .forEach(key => storage.removeItem(key));
                }
            } catch (_) { /* A conta já foi excluída no servidor. */ }
            window.location.replace('../auth/login.php?conta_excluida=1');
        } catch (e) {
            erro.textContent = e.message || 'Falha de conexão. Recarregue a página para verificar sua conta.';
            excluindo = false;
            cancelar.disabled = input.disabled = false;
            confirmar.disabled = input.value !== 'EXCLUIR';
            confirmar.textContent = 'Excluir permanentemente';
        }
    });
}
