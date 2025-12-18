<?php
require 'db_connect.php';

require 'session_config.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: login.php');
    exit;
}

?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu Perfil - Axis</title>
    <link rel="icon" href="/assets/img/logo.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600;700&display=swap"
        rel="stylesheet">
    <link rel="stylesheet" href="style.css">

    <style>
        /* Garante que o select do dia tenha espaço suficiente */
        .linha-horario {
            /* Alterado para dar tamanho fixo mínimo ao dia */
            grid-template-columns: minmax(110px, 2fr) 1fr auto 1fr auto !important;
        }

        /* Ajuste fino para o texto não colar na seta do select */
        .linha-horario select {
            padding-right: 25px;
            /* Espaço para a seta */
            text-overflow: ellipsis;
        }
    </style>
</head>

<body class="no-sidebar">

    <header class="top-header">
        <div class="brand-wrapper">
            <img src="/assets/img/logo.png" class="logo-icon-header" alt="Logo">
            <a href="index.php" class="brand-name">Axis</a>
        </div>
        <div class="header-actions">
            <a href="index.php" class="btn-header-rounded">
                <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                        d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                </svg>
                Voltar
            </a>
        </div>
    </header>

    <main class="centered-layout">

        <div class="content-simple-layout" style="width: 100%; max-width: 700px;">
            <h2 class="about-title">Meu Perfil e Horários</h2>

            <form id="form-perfil-complexo">
                <div class="form-group">
                    <label>Nome de Exibição</label>
                    <input type="text" id="p-nome" required>
                </div>

                <hr style="margin: 30px 0; border: 0; border-top: 1px solid #e2e8f0;">

                <label class="lbl-simple" style="margin-bottom: 15px;">Horários de Trabalho (Lembretes só funcionam
                    nestes períodos)</label>

                <div id="container-horarios" style="margin-bottom: 20px;">
                </div>

                <button type="button" class="btn-action btn-secondary" onclick="adicionarLinhaHorario()"
                    style="width: 100%; margin-bottom: 20px; border: 1px dashed #cbd5e1;">
                    + Adicionar Intervalo
                </button>

                <div style="text-align: right; display: flex; justify-content: flex-end; gap: 10px; margin-top: 30px;">
                    <a href="index.php" class="btn-action btn-secondary" style="text-decoration:none;">Cancelar</a>
                    <button type="submit" class="btn-new">Salvar Alterações</button>
                </div>
            </form>
        </div>

    </main>

    <script>
        const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

        document.addEventListener('DOMContentLoaded', () => {
            carregarDados();
        });

        function adicionarLinhaHorario(dia = 1, inicio = '08:00', fim = '18:00') {
            const container = document.getElementById('container-horarios');
            const div = document.createElement('div');
            div.className = 'linha-horario';

            let options = diasSemana.map((d, i) => `<option value="${i}" ${i == dia ? 'selected' : ''}>${d}</option>`).join('');

            div.innerHTML = `
            <select class="select-dia">${options}</select>
            <input type="time" class="input-inicio" value="${inicio}">
            <span class="span-ate" style="color:#64748b; font-weight:500; text-align:center">até</span>
            <input type="time" class="input-fim" value="${fim}">
            <button type="button" class="btn-remove-item" onclick="this.parentElement.remove()" title="Remover intervalo">
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
        `;
            container.appendChild(div);
        }

        function carregarDados() {
            fetch('api_perfil.php')
                .then(r => r.json())
                .then(data => {
                    document.getElementById('p-nome').value = data.nome || '';
                    const container = document.getElementById('container-horarios');
                    container.innerHTML = '';

                    if (data.horarios && data.horarios.length > 0) {
                        data.horarios.forEach(h => {
                            adicionarLinhaHorario(h.dia_semana, h.horario_inicio, h.horario_fim);
                        });
                    } else {
                        // Padrão se vazio (Segunda-feira)
                        adicionarLinhaHorario(1, '08:00', '18:00');
                    }
                })
                .catch(err => console.error("Erro ao carregar perfil:", err));
        }

        document.getElementById('form-perfil-complexo').addEventListener('submit', (e) => {
            e.preventDefault();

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
                        // Feedback visual simples
                        const btn = document.querySelector('.btn-new');
                        const originalText = btn.innerHTML;
                        btn.innerHTML = 'Salvo!';
                        btn.style.background = '#10b981'; // Verde
                        setTimeout(() => {
                            window.location.href = 'index.php';
                        }, 800);
                    } else {
                        alert('Erro ao salvar: ' + (res.message || 'Desconhecido'));
                    }
                });
        });
    </script>
</body>

</html>