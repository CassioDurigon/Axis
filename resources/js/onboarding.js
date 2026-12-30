import './shared/info.js';
import { AxisAPI } from './shared/api-client.js';
import { AxisSchedule } from './shared/schedule-editor.js';

document.addEventListener('DOMContentLoaded', () => {
    const defaults = [1, 2, 3, 4, 5].flatMap(dia_semana => [
        { dia_semana, horario_inicio: '08:00', horario_fim: '12:00' },
        { dia_semana, horario_inicio: '13:00', horario_fim: '18:00' }
    ]);
    const editor = new AxisSchedule(document.getElementById('container-horarios'), defaults);
    document.getElementById('form-onboarding').addEventListener('submit', async event => {
        event.preventDefault();
        const button = event.target.querySelector('[type="submit"]');
        const error = document.getElementById('onboarding-error');
        error.textContent = '';
        try {
            const horarios = editor.getValue();
            button.disabled = true; button.textContent = 'Salvando…';
            const response = await AxisAPI.fetch('../api/api_perfil.php', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ horarios })
            });
            const data = await response.json();
            if (!response.ok || data.status !== 'success') throw new Error('Não foi possível salvar os horários. Revise e tente novamente.');
            window.location.href = 'index.php?tour=1';
        } catch (e) {
            error.textContent = e.message || 'Falha de conexão. Tente novamente.';
            button.disabled = false; button.textContent = 'Salvar e começar';
        }
    });
});
