import { AxisAPI } from './api-client.js';

export async function redmine(action, data = {}) {
    let response, result;
    try {
        response = await AxisAPI.fetch('../api/redmine.php', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({action, ...data})
        });
        result = await response.json();
    } catch {
        throw new Error(action === 'send' ? 'Resposta perdida. Reabra a revisão para conferir o saldo.'
            : 'Falha na conexão com o Axis. Tente novamente.');
    }
    if (!response.ok) throw new Error(result.message || 'Não foi possível acessar o Redmine.');
    return result;
}
