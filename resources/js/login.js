window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const contaExcluida = urlParams.has('conta_excluida');
    if (contaExcluida || urlParams.has('logout')) {
        const toast = document.getElementById('toast-logout');
        document.getElementById('toast-auth-message').textContent = contaExcluida
            ? 'Sua conta foi excluída com sucesso.'
            : 'Você saiu com segurança. Até logo!';
        setTimeout(() => { toast.classList.add('show'); }, 100);
        setTimeout(() => {
            toast.classList.remove('show');
            window.history.replaceState({}, document.title, window.location.pathname);
        }, contaExcluida ? 6000 : 4000);
    }
});
