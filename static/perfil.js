// perfil.js
const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
let alertasAgenda = [];
let lembretesArray = []; // Array para armazenar os cards de lembretes
let tagsArray = [];
let statusesArray = [];
let scheduleEditor;

function adicionarStatusPerfil() {
    if (statusesArray.length >= 30) { alert('O limite é de 30 status.'); return; }
    statusesArray.push({nome:'', fechado:false, cor:'azul'});
    renderizarStatusPerfil();
    document.querySelector('#container-status-perfil .status-config-row:last-child input')?.focus();
}

function moverStatusPerfil(index, offset) {
    const target = index + offset;
    if (index < 0 || index >= statusesArray.length || target < 0 || target >= statusesArray.length) return;
    const [status] = statusesArray.splice(index, 1);
    statusesArray.splice(target, 0, status);
    renderizarStatusPerfil();
    const row = document.querySelectorAll('#container-status-perfil .status-config-row')[target];
    (row?.querySelector('.status-move:not(:disabled)') || row?.querySelector('input'))?.focus();
}

function renderizarStatusPerfil() {
    const container = document.getElementById('container-status-perfil');
    if (!container) return;
    container.replaceChildren();
    statusesArray.forEach((status,index) => {
        const row = SafeDOM.element('div','tag-lembrete status-config-row');
        const moves = SafeDOM.element('div','status-order-controls');
        [-1,1].forEach(offset => {
            const move = SafeDOM.element('button','status-move',offset < 0 ? '▴' : '▾');
            move.type = 'button';
            move.disabled = offset < 0 ? index === 0 : index === statusesArray.length - 1;
            move.setAttribute('aria-label',(offset < 0 ? 'Subir status ' : 'Descer status ') + (status.nome || (index + 1)));
            move.title = offset < 0 ? 'Subir status' : 'Descer status';
            move.onclick = () => moverStatusPerfil(index,offset);
            moves.append(move);
        });
        const name = SafeDOM.element('input');
        name.type = 'text'; name.maxLength = 100; name.required = true; name.value = status.nome;
        name.setAttribute('aria-label','Nome do status ' + (index + 1));
        name.oninput = () => {
            status.nome = name.value;
            name.title = name.value;
            name.setCustomValidity([...name.value].length > 50 ? 'Use no máximo 50 caracteres.' : '');
        };
        name.oninput();
        const color = SafeDOM.element('select','status-color-select');
        color.setAttribute('aria-label','Cor do status ' + (status.nome || (index + 1)));
        Object.entries(StatusColors.palette).forEach(([value,text]) => {
            const option = SafeDOM.element('option','status-color-' + value,text);
            option.value = value; color.append(option);
        });
        color.value = StatusColors.key(status);
        const paint = () => {
            color.className = 'status-color-select ' + StatusColors.className({...status, cor:color.value});
            row.className = 'tag-lembrete status-config-row ' + StatusColors.className({...status, cor:color.value});
            color.title = 'Cor: ' + StatusColors.palette[color.value];
        };
        paint();
        color.onchange = () => { status.cor = color.value; paint(); };
        const label = SafeDOM.element('label');
        const closed = SafeDOM.element('input');
        closed.type = 'checkbox'; closed.checked = status.fechado;
        closed.onchange = () => status.fechado = closed.checked;
        label.append(closed, document.createTextNode(' Fechado'));
        const remove = SafeDOM.element('button','btn-close-tag status-remove');
        remove.append(SafeDOM.element('i', status.em_uso ? 'fa-solid fa-lock' : 'fa-solid fa-xmark'));
        remove.setAttribute('aria-label', status.em_uso ? 'Status em uso' : 'Excluir status');
        remove.type = 'button'; remove.disabled = Boolean(status.em_uso);
        remove.title = status.em_uso ? 'Altere o status das tarefas antes de excluir.' : 'Excluir status';
        remove.onclick = () => { statusesArray.splice(index,1); renderizarStatusPerfil(); };
        row.append(name,remove,moves,color,label); container.append(row);
    });
}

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
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then(data => {
            statusesArray = data.statuses || [];
            renderizarStatusPerfil();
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
            scheduleEditor = new AxisSchedule(document.getElementById('container-horarios'), data.horarios || [], { compact: true });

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
        }).catch(() => {
            scheduleEditor = null;
            alert('Não foi possível carregar o perfil. Recarregue a página antes de salvar.');
        });
}

function salvarPerfil(e) {
    e.preventDefault();
    const btn = document.getElementById('salvar-perfil');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Salvando...';
    btn.disabled = true;

    let novosHorarios;
    try {
        if (!scheduleEditor) throw new Error('Aguarde o carregamento do perfil.');
        novosHorarios = scheduleEditor.getValue();
    } catch (error) {
        alert(error.message); btn.innerHTML = originalText; btn.disabled = false; return;
    }

    // O array `lembretesArray` já está atualizado pelas funções de adicionar/remover cards

    const dados = {
        nome: document.getElementById('p-nome').value,
        alertas_agenda: document.getElementById('p-alertas').value,
        horarios: novosHorarios,
        lembretes: lembretesArray, // Envia o array de memória
        statuses: statusesArray,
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
    if (!lembretesArray.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhum lembrete configurado'));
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
    if (!alertasAgenda.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhuma notificação configurada'));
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
    if (!tagsArray.length) container.appendChild(SafeDOM.element('p', 'profile-empty-state', 'Nenhuma tag configurada'));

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
