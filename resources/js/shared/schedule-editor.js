/* Shared weekly editor. Values use the API's Sunday=0 convention. */
export const AxisSchedule = class {
    constructor(container, rows = [], { compact = false } = {}) {
        this.container = container;
        this.compact = compact;
        this.days = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        this.render(rows);
    }
    button(text, action) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'btn-secondary'; button.textContent = text;
        button.addEventListener('click', action); return button;
    }
    render(rows) {
        this.container.replaceChildren();
        const help = document.createElement('p');
        help.className = 'schedule-help';
        help.textContent = 'Adicione faixas independentes por dia, incluindo pausas. Dias sem faixas são folgas. Até 28 faixas na semana; para virar a meia-noite, divida entre os dois dias.';
        if (this.compact) help.textContent = 'Clique em um dia para editar suas faixas ou copiá-las para outros dias.';
        this.container.append(help);
        [1, 2, 3, 4, 5, 6, 0].forEach(day => {
            const section = document.createElement(this.compact ? 'details' : 'section'); section.className = 'schedule-day'; section.dataset.day = day;
            if (this.compact) {
                section.classList.add('schedule-day-compact');
                section.name = 'axis-profile-schedule';
                const summary = document.createElement('summary');
                const dayName = document.createElement('strong'); dayName.textContent = this.days[day];
                const preview = document.createElement('span'); preview.className = 'schedule-preview';
                summary.append(dayName, preview); section.append(summary);
            }
            const header = document.createElement('div'); header.className = 'schedule-day-heading';
            const name = document.createElement('h4'); name.textContent = this.days[day];
            if (this.compact) name.textContent = 'Faixas de trabalho';
            const list = document.createElement('div'); list.className = 'schedule-ranges';
            header.append(name, this.button('+ Faixa', () => this.add(section)));
            section.append(header, list);
            const copy = this.button('Copiar para outros dias', () => this.copyPicker(section));
            copy.classList.add('schedule-copy'); section.append(copy);
            this.container.append(section);
            rows.filter(row => Number(row.dia_semana) === day).forEach(row => this.add(section, row));
            this.updateSummary(section);
        });
    }
    updateSummary(section) {
        const preview = section.querySelector('.schedule-preview');
        if (!preview) return;
        const rows = this.readDay(section).sort((a, b) => a.horario_inicio.localeCompare(b.horario_inicio));
        preview.textContent = rows.length ? rows.map(row => (row.horario_inicio || '…') + '–' + (row.horario_fim || '…')).join(' · ') : 'Folga';
    }
    add(section, values = {}) {
        if (this.container.querySelectorAll('.schedule-range').length >= 28) { alert('Use no máximo 28 faixas na semana.'); return; }
        const row = document.createElement('div'); row.className = 'schedule-range';
        ['horario_inicio', 'horario_fim'].forEach((key, index) => {
            const label = document.createElement('label'); label.textContent = index ? 'Até' : 'De';
            const input = document.createElement('input'); input.type = 'time'; input.required = true;
            input.dataset.field = key; input.value = (values[key] || (index ? '18:00' : '08:00')).slice(0, 5);
            input.setAttribute('aria-label', `${this.days[section.dataset.day]}: ${index ? 'fim' : 'início'} da faixa`);
            input.addEventListener('input', () => this.updateSummary(section));
            input.addEventListener('invalid', () => { if (this.compact) section.open = true; });
            label.append(input); row.append(label);
        });
        row.append(this.button('Remover', () => { row.remove(); this.updateSummary(section); }));
        section.querySelector('.schedule-ranges').append(row);
        this.updateSummary(section);
    }
    readDay(section) {
        return Array.from(section.querySelectorAll('.schedule-range'), row => ({
            dia_semana: Number(section.dataset.day),
            horario_inicio: row.querySelector('[data-field="horario_inicio"]').value,
            horario_fim: row.querySelector('[data-field="horario_fim"]').value
        }));
    }
    getValue() {
        const rows = Array.from(this.container.querySelectorAll('.schedule-day')).flatMap(section => this.readDay(section));
        for (const day of [0, 1, 2, 3, 4, 5, 6]) {
            const ranges = rows.filter(row => row.dia_semana === day).sort((a, b) => a.horario_inicio.localeCompare(b.horario_inicio));
            ranges.forEach((row, index) => {
                if (this.compact && (!row.horario_inicio || !row.horario_fim || row.horario_inicio >= row.horario_fim || (index && row.horario_inicio < ranges[index - 1].horario_fim))) {
                    this.container.querySelector(`[data-day="${day}"]`).open = true;
                }
                if (!row.horario_inicio || !row.horario_fim || row.horario_inicio >= row.horario_fim) throw new Error(`${this.days[day]}: o fim deve ser depois do início.`);
                if (index && row.horario_inicio < ranges[index - 1].horario_fim) throw new Error(`${this.days[day]}: as faixas não podem se sobrepor.`);
            });
        }
        return rows;
    }
    copyPicker(source) {
        source.querySelector('.schedule-copy-picker')?.remove();
        const picker = document.createElement('div'); picker.className = 'schedule-copy-picker';
        const title = document.createElement('p'); title.textContent = 'Substituir as faixas dos dias selecionados:'; picker.append(title);
        this.container.querySelectorAll('.schedule-day').forEach(target => {
            if (target === source) return;
            const label = document.createElement('label'); const check = document.createElement('input');
            check.type = 'checkbox'; check.value = target.dataset.day;
            label.append(check, document.createTextNode(this.days[target.dataset.day])); picker.append(label);
        });
        picker.append(this.button('Aplicar', () => {
            try { this.getValue(); } catch (error) { alert(error.message); return; }
            const rows = this.readDay(source);
            const targets = Array.from(picker.querySelectorAll('input:checked'), input => this.container.querySelector(`[data-day="${input.value}"]`));
            const total = this.container.querySelectorAll('.schedule-range').length + targets.reduce((n, target) => n + rows.length - this.readDay(target).length, 0);
            if (total > 28) { alert('A cópia excede 28 faixas na semana.'); return; }
            targets.forEach(target => { target.querySelector('.schedule-ranges').replaceChildren(); rows.forEach(row => this.add(target, row)); this.updateSummary(target); });
            picker.remove();
        }), this.button('Cancelar', () => picker.remove()));
        source.append(picker);
    }
};
