// onboarding.js
let diasSelecionados = [1, 2, 3, 4, 5];

function toggleDay(element, diaIndex) {
    element.classList.toggle('selected');
    if (diasSelecionados.includes(diaIndex)) {
        diasSelecionados = diasSelecionados.filter(d => d !== diaIndex);
    } else {
        diasSelecionados.push(diaIndex);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = localStorage.getItem('axis_theme') || 'light';
    document.body.setAttribute('data-theme', savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
    const form = document.getElementById('form-onboarding');

    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();

            if (diasSelecionados.length === 0) {
                alert("Selecione pelo menos um dia da semana.");
                return;
            }

            const btn = e.target.querySelector('button[type="submit"]');
            const originalText = btn.innerHTML;
            btn.innerHTML = 'Configurando...';
            btn.disabled = true;

            const inicio = document.getElementById('ob-inicio').value;
            const almocoInicio = document.getElementById('ob-almoco-inicio').value;
            const almocoFim = document.getElementById('ob-almoco-fim').value;
            const fim = document.getElementById('ob-fim').value;

            let novosHorarios = [];

            diasSelecionados.forEach(dia => {
                novosHorarios.push({ dia_semana: dia, horario_inicio: inicio, horario_fim: almocoInicio });
                novosHorarios.push({ dia_semana: dia, horario_inicio: almocoFim, horario_fim: fim });
            });

            AxisAPI.fetch('../api/api_perfil.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ horarios: novosHorarios })
            })
                .then(r => r.json())
                .then(res => {
                    if (res.status === 'success') {
                        window.location.href = '../views/index.php';
                    } else {
                        alert('Erro: ' + (res.message || 'Desconhecido'));
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                    }
                })
                .catch(err => {
                    console.error(err);
                    alert('Erro de conexão');
                    btn.innerHTML = originalText;
                    btn.disabled = false;
                });
        });
    }
});