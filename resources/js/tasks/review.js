import { redmine } from '../shared/redmine.js';
import { Utils } from '../shared/utils.js';
import { SafeDOM } from '../shared/safe-dom.js';

const field = name => document.getElementById('redmine-' + name);
const dateLabel = day => day.split('-').reverse().join('/');

export async function openReview(task, update, success, pause) {
    const dialog = field('dialog');
    if (dialog.open) return;
    const target = {tarefa_id: task.id, chamado: task.redmine_issue};
    const message = field('message');
    const activity = field('activity');
    const send = field('send');
    const cancel = field('cancel');
    const fields = field('fields');
    const days = field('days');
    const waiting = field('waiting');
    field('form').onsubmit = event => event.preventDefault();
    let busy = false;
    const lock = value => {
        busy = value;
        for (const el of dialog.querySelectorAll('button, input, textarea, select')) el.disabled = value;
    };
    dialog.oncancel = e => { if (busy) e.preventDefault(); };
    cancel.onclick = () => dialog.close();
    field('comment').value = '';
    field('subject').textContent = '#' + target.chamado + ' · ' + task.titulo;
    activity.replaceChildren();
    days.replaceChildren();
    waiting.replaceChildren();
    fields.hidden = send.hidden = true;
    dialog.showModal();

    async function refresh() {
        const data = await redmine('review', target);
        const total = data.dias.reduce((sum, row) => sum + Number(row.segundos), 0);
        const remainingDays = new Map(data.dias.map(row => [row.dia, row.ultimo]));
        const balance = seconds => update(seconds, remainingDays.size ? Math.max(...remainingDays.values()) : null);
        balance(total);
        field('subject').textContent = '#' + target.chamado + ' · ' + data.chamado.titulo;
        days.replaceChildren();
        for (const row of [...data.dias, {dia: null, segundos: total}]) {
            const line = SafeDOM.element('div', 'redmine-day');
            line.append(row.dia ? dateLabel(row.dia) : 'Total', SafeDOM.element('span', '', Utils.segundosParaHHMM(row.segundos)));
            days.append(line);
        }
        waiting.replaceChildren();
        for (const item of data.conferir) {
            const note = SafeDOM.element('p', '', dateLabel(item.dia) + ' · ' + Utils.segundosParaHHMM(item.segundos)
                + ' sem confirmação. Confira o lançamento no Redmine antes de continuar.');
            waiting.append(note);
            if (!item.verificavel) {
                note.append(' Reabra em 30 segundos.');
                continue;
            }
            const actions = SafeDOM.element('div', 'redmine-actions');
            const number = SafeDOM.element('input');
            number.inputMode = 'numeric';
            number.maxLength = 10;
            number.placeholder = 'Nº do lançamento no Redmine';
            number.setAttribute('aria-label', number.placeholder + ' de ' + dateLabel(item.dia));
            const confirmEntry = SafeDOM.element('button', 'btn-secondary', 'Confirmar pelo número');
            const release = SafeDOM.element('button', 'btn-secondary', 'Não foi lançado');
            confirmEntry.type = release.type = 'button';
            async function resolve(action) {
                if (busy) return;
                if (action === 'confirm' && !/^[1-9]\d{0,9}$/.test(number.value.trim())) {
                    message.textContent = 'Informe o número do lançamento no Redmine.';
                    return number.focus();
                }
                if (action === 'release' && !confirm('Confirma que o lançamento não existe no Redmine? Liberar sem conferir pode duplicar as horas.')) return;
                lock(true);
                try {
                    await redmine(action, {...target, referencia: item.referencia, remoto: number.value.trim()});
                    await refresh();
                } catch (error) {
                    message.textContent = error.message;
                } finally { lock(false); }
            }
            number.onkeydown = event => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    confirmEntry.click();
                }
            };
            confirmEntry.onclick = () => resolve('confirm');
            release.onclick = () => resolve('release');
            actions.append(number, confirmEntry, release);
            waiting.append(actions);
        }
        const ready = data.dias.filter(day => !data.conferir.some(row => row.dia === day.dia));
        if (data.conferir.length) {
            const subtotal = ready.reduce((sum, row) => sum + Number(row.segundos), 0);
            const line = SafeDOM.element('div', 'redmine-day');
            line.append('A enviar agora', SafeDOM.element('span', '', Utils.segundosParaHHMM(subtotal)));
            days.append(line);
        }
        fields.hidden = send.hidden = !ready.length;
        message.textContent = !total ? 'Não há horas pendentes.' : data.conferir.length ? 'Datas em conferência não serão reenviadas.' : '';
        const previous = activity.value;
        activity.replaceChildren(new Option('Selecione a atividade', ''));
        for (const option of data.atividades) activity.add(new Option(option.nome, option.id));
        if (previous) activity.value = previous;
        if (data.atividades.length === 1) activity.selectedIndex = 1;
        field('form').onsubmit = async event => {
            event.preventDefault();
            if (busy || !ready.length) return;
            lock(true);
            let sent = 0, remaining = total;
            try {
                for (const row of ready) {
                    message.textContent = 'Enviando ' + dateLabel(row.dia) + '…';
                    await redmine('send', {...target, dia: row.dia, ultimo: row.ultimo,
                        atividade: activity.value, comentario: field('comment').value});
                    sent++;
                    remaining -= row.segundos;
                    remainingDays.delete(row.dia);
                    balance(remaining);
                }
                dialog.close();
                success('Horas lançadas no Redmine.');
            } catch (error) {
                send.hidden = true;
                try { await refresh(); } catch { /* A mensagem abaixo mantém a falha original. */ }
                const progress = sent === 1 ? 'Um dia confirmado. ' : sent ? sent + ' dias confirmados. ' : '';
                message.textContent = progress + error.message;
            } finally { lock(false); }
        };
    }

    lock(true);
    message.textContent = 'Preparando lançamento…';
    try {
        if (task.meu_timer_status === 'running' && !(await pause())?.ok) {
            throw new Error('Não foi possível confirmar a pausa. Verifique a sincronização.');
        }
        await refresh();
    } catch (error) {
        message.textContent = error.message;
    } finally {
        lock(false);
        (fields.hidden ? cancel : activity).focus();
    }
}
