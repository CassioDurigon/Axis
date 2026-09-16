// perfil.js
const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
let alertasAgenda = [];
let lembretesArray = []; // Array para armazenar os cards de lembretes
let tagsArray = [];

document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = localStorage.getItem('axis_theme') || 'light';
    document.body.setAttribute('data-theme', savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
    carregarDados();

    const form = document.getElementById('form-perfil-lista');
    if (form) form.addEventListener('submit', salvarPerfil);
    configurarExclusaoConta();
});

function configurarExclusaoConta() {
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

// =============================================
// LÓGICA DE DADOS (Carregar e Salvar)
// =============================================

function carregarDados() {
    fetch('../api/api_perfil.php')
        .then(r => r.json())
        .then(data => {
            // 1. Nome
            const nomeInput = document.getElementById('p-nome');
            if (nomeInput) nomeInput.value = data.nome || '';

            // 2. Alertas
            if (data.alertas_agenda) {
                alertasAgenda = data.alertas_agenda.split(',').map(t => parseInt(t.trim())).filter(n => !isNaN(n));
            } else {
                alertasAgenda = [];
            }
            renderizarTagsAlertas();

            // 3. Horários
            const containerH = document.getElementById('container-horarios');
            if (containerH) {
                containerH.innerHTML = '';
                if (data.horarios && data.horarios.length > 0) {
                    data.horarios.forEach(h => adicionarLinhaHorario(h.dia_semana, h.horario_inicio, h.horario_fim));
                }
            }

            // 4. Tags (NOVO)
            if (data.tags && Array.isArray(data.tags)) {
                tagsArray = data.tags; // [{id, nome, cor}, ...]
                renderizarTagsPerfil();
            }

            // 4. Lembretes (Popula o array e renderiza cards)
            if (data.lembretes && Array.isArray(data.lembretes)) {
                // Mapeia para o formato interno
                lembretesArray = data.lembretes.map(l => ({
                    titulo: l.titulo,
                    valor: l.frequencia_valor,
                    tipo: l.frequencia_tipo
                }));
                renderizarCardsLembretes();
            }
        });
}

function salvarPerfil(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Salvando...';
    btn.disabled = true;

    // Coletar Horários
    const linhasH = document.querySelectorAll('.linha-horario');
    const novosHorarios = Array.from(linhasH).map(linha => ({
        dia_semana: linha.querySelector('.select-dia').value,
        horario_inicio: linha.querySelector('.input-inicio').value,
        horario_fim: linha.querySelector('.input-fim').value
    }));

    // O array `lembretesArray` já está atualizado pelas funções de adicionar/remover cards

    const dados = {
        nome: document.getElementById('p-nome').value,
        alertas_agenda: document.getElementById('p-alertas').value,
        horarios: novosHorarios,
        lembretes: lembretesArray, // Envia o array de memória
        tags: tagsArray
    };

    AxisAPI.fetch('../api/api_perfil.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados)
    })
        .then(r => r.json())
        .then(res => {
            if (res.status === 'success') {
                btn.innerHTML = '<i class="fa-solid fa-check"></i> Salvo com Sucesso!';
                btn.style.background = '#10b981';
                setTimeout(() => { window.location.href = '../views/index.php'; }, 1000);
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

// =============================================
// LÓGICA VISUAL: LEMBRETES (CARDS)
// =============================================

function renderizarCardsLembretes() {
    const container = document.getElementById('container-lembretes-cards');
    if (!container) return;

    container.innerHTML = '';

    lembretesArray.forEach((lembrete, index) => {
        const div = document.createElement('div');
        div.className = 'tag-lembrete';
        const info = SafeDOM.element('div', 'tag-lembrete-info');
        info.append(SafeDOM.element('strong', '', lembrete.titulo), SafeDOM.element('span', '', `A cada ${lembrete.valor} ${lembrete.tipo}`));
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.onclick = () => window.removerLembreteCard(index);
        const icon = SafeDOM.element('i', 'fa-solid fa-xmark');
        icon.style.fontSize = '10px';
        remove.appendChild(icon);
        div.append(info, remove);
        container.appendChild(div);
    });
}

window.adicionarLembreteCard = function () {
    const tituloInput = document.getElementById('temp-lembrete-titulo');
    const valorInput = document.getElementById('temp-lembrete-valor');
    const tipoInput = document.getElementById('temp-lembrete-tipo');

    const titulo = tituloInput.value.trim();
    const valor = valorInput.value;
    const tipo = tipoInput.value;

    if (!titulo) {
        alert("Digite o que deve ser lembrado.");
        return;
    }
    if (!valor || parseInt(valor) <= 0) {
        alert("Digite uma frequência válida.");
        return;
    }

    // Adiciona ao array em memória
    lembretesArray.push({
        titulo: titulo,
        valor: valor,
        tipo: tipo
    });

    renderizarCardsLembretes();

    // Limpa campos (mantendo valor padrão 30 min)
    tituloInput.value = '';
    valorInput.value = '30';
    tipoInput.value = 'minutos';
    tituloInput.focus();
}

window.removerLembreteCard = function (index) {
    lembretesArray.splice(index, 1);
    renderizarCardsLembretes();
}


// =============================================
// LÓGICA VISUAL: HORÁRIOS (LINHAS)
// =============================================
window.adicionarLinhaHorario = function (dia = 1, inicio = '08:00', fim = '18:00') {
    const container = document.getElementById('container-horarios');
    const div = document.createElement('div');
    div.className = 'linha-horario';

    const select = SafeDOM.element('select', 'select-dia');
    select.style.flex = '2';
    diasSemana.forEach((nome, i) => {
        const option = SafeDOM.element('option', '', nome);
        option.value = i; option.selected = i == dia;
        select.appendChild(option);
    });
    const start = SafeDOM.element('input', 'input-inicio');
    start.type = 'time'; start.value = inicio; start.style.flex = '1';
    const end = SafeDOM.element('input', 'input-fim');
    end.type = 'time'; end.value = fim; end.style.flex = '1';
    const remove = SafeDOM.element('button', 'btn-remove-item');
    remove.type = 'button'; remove.onclick = () => div.remove();
    remove.appendChild(SafeDOM.element('i', 'fa-solid fa-trash-can'));
    div.append(select, start, SafeDOM.element('span', 'span-ate', 'até'), end, remove);
    container.appendChild(div);
}

// =============================================
// LÓGICA VISUAL: ALERTAS DA AGENDA (TAGS)
// =============================================
function renderizarTagsAlertas() {
    const container = document.getElementById('container-tags-alertas');
    const inputHidden = document.getElementById('p-alertas');
    if (!container || !inputHidden) return;

    container.innerHTML = '';
    alertasAgenda.sort((a, b) => a - b);

    alertasAgenda.forEach(minutos => {
        const div = document.createElement('div');
        div.className = 'tag-alerta';
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.onclick = () => window.removerTagAlerta(minutos);
        const icon = SafeDOM.element('i', 'fa-solid fa-xmark');
        icon.style.fontSize = '10px'; remove.appendChild(icon);
        div.append(SafeDOM.element('span', '', `${minutos} min antes`), remove);
        container.appendChild(div);
    });
    inputHidden.value = alertasAgenda.join(',');
}

window.adicionarTagAlerta = function () {
    const inputTemp = document.getElementById('temp-alerta-input');
    const valor = parseInt(inputTemp.value);

    if (!valor || valor <= 0) {
        alert("Digite um tempo válido.");
        return;
    }
    if (alertasAgenda.includes(valor)) {
        alert("Já adicionado.");
        inputTemp.value = '';
        return;
    }
    alertasAgenda.push(valor);
    renderizarTagsAlertas();
    inputTemp.value = '';
    inputTemp.focus();
}

window.removerTagAlerta = function (valor) {
    alertasAgenda = alertasAgenda.filter(t => t !== valor);
    renderizarTagsAlertas();
}

// =============================================
// LÓGICA VISUAL: TAGS DE TAREFAS
// =============================================
function renderizarTagsPerfil() {
    const container = document.getElementById('container-tags-perfil');
    if (!container) return;
    container.innerHTML = '';

    tagsArray.forEach((tag, index) => {
        const div = document.createElement('div');
        // Reusa estilo de lembrete, mas com cor dinâmica
        div.className = 'tag-lembrete'; 
        
        // Texto legível sobre a cor de fundo
        const cor = SafeDOM.color(tag.cor);
        div.style.borderLeft = `4px solid ${cor}`;
        const info = SafeDOM.element('div', 'tag-lembrete-info');
        info.style.cssText = 'flex-direction:row; align-items:center; gap:10px;';
        const swatch = SafeDOM.element('div');
        swatch.style.cssText = 'width:16px; height:16px; border-radius:4px;';
        swatch.style.background = cor;
        info.append(swatch, SafeDOM.element('strong', '', tag.nome));
        const remove = SafeDOM.element('div', 'btn-close-tag');
        remove.title = 'Excluir Tag'; remove.onclick = () => window.removerTagPerfil(index);
        const icon = SafeDOM.element('i', 'fa-solid fa-trash-can');
        icon.style.fontSize = '12px'; remove.appendChild(icon);
        div.append(info, remove);
        container.appendChild(div);
    });
}

window.adicionarTagPerfil = function() {
    const inputNome = document.getElementById('temp-tag-nome');
    const inputCor = document.getElementById('temp-tag-cor');
    
    const nome = inputNome.value.trim();
    const cor = inputCor.value;

    if (!SafeDOM.hexColor(cor)) {
        alert('Selecione uma cor hexadecimal válida.');
        return;
    }

    if (!nome) {
        alert("Digite um nome para a tag.");
        return;
    }

    // Adiciona nova tag (sem ID, o backend vai criar)
    tagsArray.push({ id: null, nome: nome, cor: cor });
    
    renderizarTagsPerfil();
    inputNome.value = '';
    // Mantém a cor ou reseta, como preferir
}

window.removerTagPerfil = function(index) {
    // Se a tag já tem ID (veio do banco), alertar que pode sumir das tarefas
    if (tagsArray[index].id) {
        if(!confirm("Atenção: Ao excluir esta tag, ela será removida de todas as tarefas que a utilizam. Continuar?")) return;
    }
    tagsArray.splice(index, 1);
    renderizarTagsPerfil();
}
