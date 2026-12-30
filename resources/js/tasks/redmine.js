import { AppState } from '../state.js';
import { redmine } from '../shared/redmine.js';
import { Utils } from '../shared/utils.js';

const field = name => document.getElementById('redmine-' + name);
let selected;

export function requestReview(task) {
    document.dispatchEvent(new CustomEvent('axis:review', {detail: task}));
}

function explain(text = '') {
    const info = field('info');
    if (info.matches(':popover-open')) info.hidePopover();
    info.textContent = text;
    info.previousElementSibling.hidden = !text;
}

export function showLink(task, editing) {
    const section = field('link');
    selected = null;
    field('lookup').onclick = null;
    section.hidden = !AppState.redmine || (!editing && !task?.redmine_issue);
    if (section.hidden) return;
    const input = field('issue');
    const message = field('result');
    const lookup = field('lookup');
    const unlink = field('unlink');
    const review = field('review');
    const id = task?.redmine_issue;
    const time = document.getElementById('task-tempo-manual');
    field('label').textContent = !task ? 'Importar do Redmine' : 'Meu chamado no Redmine';
    input.value = id || '';
    input.disabled = !editing || task?.meu_timer_status === 'running';
    lookup.hidden = input.disabled;
    unlink.hidden = input.disabled || !id;
    unlink.textContent = 'Desvincular';
    review.hidden = editing || !id;
    review.onclick = () => requestReview(task);
    message.textContent = '';
    explain(id ? 'O tempo a lançar inclui ajustes manuais. Acréscimos entram hoje e reduções descontam primeiro dos dias mais recentes.' : '');
    if (editing && input.disabled) message.textContent = 'Pause o cronômetro para alterar o vínculo.';
    input.oninput = () => {
        explain();
        if (task && selected) time.value = Utils.segundosParaHHMM(Utils.taskSeconds(task));
        selected = null;
        message.textContent = '';
        unlink.hidden = !id;
    };
    input.onkeydown = event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            lookup.click();
        }
    };
    unlink.onclick = () => {
        explain();
        if (task) time.value = Utils.segundosParaHHMM(task.meu_tempo);
        input.value = '';
        selected = {id: null, vinculo: ''};
        message.textContent = id ? 'O vínculo será removido ao salvar.' : '';
        unlink.hidden = true;
    };
    lookup.disabled = false;
    lookup.onclick = async function search() {
        const issue = input.value.trim().replace(/^#/, '');
        if (!/^[1-9]\d{0,9}$/.test(issue)) {
            message.textContent = 'Informe o número do chamado.';
            return;
        }
        explain();
        lookup.disabled = true;
        message.textContent = 'Buscando chamado…';
        const valid = () => lookup.onclick === search && input.value.trim().replace(/^#/, '') === issue;
        try {
            const result = await redmine('lookup', {chamado: issue});
            if (!valid()) return;
            selected = result;
            input.value = result.id;
            message.textContent = '';
            let details = result.projeto + ' · ' + result.titulo;
            unlink.hidden = false;
            if (!task) {
                document.getElementById('task-titulo').value = Array.from(result.titulo).slice(0, 255).join('');
                document.getElementById('task-link').value = result.link;
                details += ' · Título e link ficam visíveis aos participantes.';
            }
            if (task && id !== result.id && time.value === Utils.segundosParaHHMM(Utils.taskSeconds(task))) {
                time.value = '00:00:00';
            }
            if (!task || id !== result.id) details += ' · O tempo informado será incluído no saldo do chamado.';
            explain(details);
        } catch (error) {
            if (valid()) message.textContent = error.message;
        } finally {
            if (lookup.onclick === search) lookup.disabled = false;
        }
    };
}

export function linkChange(task) {
    if (field('link').hidden) return;
    const old = task?.redmine_issue ?? null;
    if (!selected && field('issue').value.trim() !== String(old ?? '')) {
        field('result').textContent = 'Clique em Buscar ou Desvincular antes de salvar.';
        field('issue').focus();
        return false;
    }
    if (!selected || selected.id === old) return;
    if (task?.redmine_saldo && !confirm('Descartar o saldo pendente do Redmine? O histórico de tempo no Axis será mantido.')) return false;
    return {anterior: old, vinculo: selected.vinculo, ultimo: task?.redmine_ultimo, descartar: Boolean(task?.redmine_saldo)};
}
