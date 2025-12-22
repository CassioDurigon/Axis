// perfil.js
const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

document.addEventListener('DOMContentLoaded', () => {
    carregarDados();

    const form = document.getElementById('form-perfil-lista');
    if (form) {
        form.addEventListener('submit', salvarPerfil);
    }
});

function adicionarLinhaHorario(dia = 1, inicio = '08:00', fim = '18:00') {
    const container = document.getElementById('container-horarios');
    const div = document.createElement('div');
    div.className = 'linha-horario';

    let options = diasSemana.map((d, i) => `<option value="${i}" ${i == dia ? 'selected' : ''}>${d}</option>`).join('');

    div.innerHTML = `
        <select class="select-dia">${options}</select>
        <input type="time" class="input-inicio" value="${inicio}">
        <span class="span-ate">até</span>
        <input type="time" class="input-fim" value="${fim}">
        <button type="button" class="btn-remove-item" title="Remover">
            <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
    `;

    // Event Listener para remover (evita onclick inline)
    div.querySelector('.btn-remove-item').addEventListener('click', function () {
        this.parentElement.remove();
    });

    container.appendChild(div);
}

function carregarDados() {
    fetch('api_perfil.php')
        .then(r => r.json())
        .then(data => {
            const nomeInput = document.getElementById('p-nome');
            if (nomeInput) nomeInput.value = data.nome || '';

            const container = document.getElementById('container-horarios');
            if (container) {
                container.innerHTML = '';
                if (data.horarios && data.horarios.length > 0) {
                    data.horarios.forEach(h => {
                        adicionarLinhaHorario(h.dia_semana, h.horario_inicio, h.horario_fim);
                    });
                } else {
                    adicionarLinhaHorario(1, '08:00', '12:00');
                    adicionarLinhaHorario(1, '13:30', '18:00');
                }
            }
        })
        .catch(err => console.error("Erro ao carregar perfil:", err));
}

function salvarPerfil(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;
    btn.innerHTML = 'Salvando...';
    btn.disabled = true;

    const linhas = document.querySelectorAll('.linha-horario');
    const novosHorarios = Array.from(linhas).map(linha => ({
        dia_semana: linha.querySelector('.select-dia').value,
        horario_inicio: linha.querySelector('.input-inicio').value,
        horario_fim: linha.querySelector('.input-fim').value
    }));

    const dados = {
        nome: document.getElementById('p-nome').value,
        horarios: novosHorarios
    };

    fetch('api_perfil.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados)
    })
        .then(r => r.json())
        .then(res => {
            if (res.status === 'success') {
                btn.innerHTML = 'Salvo com Sucesso!';
                btn.style.background = '#10b981';
                setTimeout(() => { window.location.href = 'index.php'; }, 1000);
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
}