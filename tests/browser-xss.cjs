const { builtPage, serveAsset, loadModules } = require('./assets.cjs');
const { chromium } = require('playwright-core');
const { readFileSync, existsSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const executablePath = process.env.AXIS_CHROME || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/google-chrome'
].find(existsSync);
const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (serveAsset(url, res)) return;
    const view = url.pathname === '/perfil' ? 'perfil' : 'index';
    if (url.pathname === '/' || url.pathname === '/perfil') {
        // PHP é testado na integração. Aqui usamos a estrutura HTML real e o JS real.
        const html = builtPage(readFileSync(path.join(root, 'resources/views', view + '.blade.php'), 'utf8'))
            .replace(/\{\{.*?\}\}|@(?:if|foreach)\(.*\)|@(?:endif|else|endforeach)/g, '')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(html);
    } else { res.statusCode = 404; res.end(); }
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const browser = await chromium.launch({ executablePath, headless: true });
    try {
        const context = await browser.newContext();
        // Nunca carregar URLs externas dos payloads ou recursos externos da página.
        await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(origin);
        await loadModules(page, 'app');
        const results = await page.evaluate(async () => {
            const results = [];
            const check = (ok, name) => { if (!ok) throw new Error(name); results.push(name); };
            const payload = '<svg/onload="document.body.dataset.axisAudit=1">';
            const task = {
                id: 42, usuario_id: 1, titulo: payload, status: payload, prioridade: 1,
                meu_tempo: 60, sou_dono: true, dono_nome: payload,
                dono_foto: 'javascript:document.body.dataset.axisAudit=1',
                participantes: [{ id: 2, nome: payload, foto_url: 'data:image/svg+xml,' + payload }],
                tags: [{ id: 1, nome: payload, cor: '#fff; background:url(javascript:1)' }],
                link: 'javascript:document.body.dataset.axisAudit=1'
            };
            const row = TaskUI.createRow(task);
            document.body.appendChild(row);
            check(row.querySelector('.tarefa-titulo').textContent === payload, 'título de tarefa exibido literalmente');
            check(row.querySelector('.status-badge').textContent === payload, 'status exibido literalmente');
            check(row.querySelector('.col-tag span').textContent === payload, 'tag da tarefa exibida literalmente');
            check(!row.querySelector('svg, script, img, a'), 'linha não cria elementos do payload nem URLs perigosas');
            check(row.querySelector('.col-tag span').style.borderColor === 'rgb(79, 70, 229)', 'cor inválida usa fallback seguro');
            AppState.user.id = 1;
            AppState.ui.tarefaEmEdicaoDono = { id: 1, nome: payload, foto: task.dono_foto, sou_dono: false };
            AppState.ui.participantesSelecionados = task.participantes;
            AppState.ui.modoEdicao = true;
            ModalUI.renderParticipants();
            const badges = document.querySelectorAll('#lista-participantes .collaborator-badge');
            check(badges[0].textContent.includes(payload), 'nome do dono exibido como texto');
            check(badges[1].textContent.includes(payload), 'nome do participante exibido como texto');
            check(!document.querySelector('#lista-participantes svg, #lista-participantes img'), 'participantes não criam HTML do payload');
            const select = badges[1].querySelector('select');
            select.value = 'leitor'; select.dispatchEvent(new Event('change'));
            check(AppState.ui.participantesSelecionados[0].permissao === 'leitor', 'seletor de permissão preservado');
            badges[1].querySelector('[title="Remover"]').click();
            check(AppState.ui.participantesSelecionados.length === 0, 'remoção de participante preservada');

            const invalid = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,test', 'vbscript:msgbox(1)', 'javascript%3Aalert(1)', 'javascript&#58;alert(1)', '&#106;avascript:alert(1)', '//example.test', 'https:\\example.test', 'https%3A%2F%2Fexample.test', 'https://', 'https://example.test\n'];
            invalid.forEach(url => check(SafeDOM.httpUrl(url) === null, `rejeita URL ${JSON.stringify(url)}`));
            ['#123456', '#AbC', '#ABCDEF'].forEach(cor => check(SafeDOM.hexColor(cor) === cor, `aceita cor ${cor}`));
            ['red', '#1234', '#12345678', '#fff" onload="1', 'url(javascript:1)', '#fff; color:red', '#fff\n'].forEach(cor => check(SafeDOM.hexColor(cor) === null, `rejeita cor ${JSON.stringify(cor)}`));
            const normal = { ...task, titulo: 'Planejar revisão & entrega', status: 'Pendente', dono_nome: 'Ana Silva', participantes: [], tags: [{ nome: 'Design', cor: '#6366f1' }], link: 'https://example.test/path?q=1&x=2' };
            const normalRow = TaskUI.createRow(normal);
            document.body.appendChild(normalRow);
            check(normalRow.querySelector('.tarefa-titulo').textContent === normal.titulo, 'texto normal e & preservados');
            check(normalRow.querySelector('.col-tag').textContent === 'Design', 'tag normal preservada');
            check(normalRow.querySelector('a').href === normal.link, 'link HTTPS preserva endereço e query');
            check(SafeDOM.httpUrl('http://example.test/path') === 'http://example.test/path', 'HTTP continua suportado');
            check(SafeDOM.httpUrl('HTTPS://example.test/path') === 'https://example.test/path', 'HTTPS com maiúsculas permitido');
            let opened = [];
            window.open = (...args) => opened.push(args);
            SafeDOM.openLink(task.link); SafeDOM.openLink(normal.link);
            check(opened.length === 1 && opened[0][0] === normal.link, 'somente link válido abre janela');
            let clicked = [];
            ModalUI.openView = (...args) => clicked.push(['row', ...args]);
            TaskManager.toggleTimer = (...args) => clicked.push(['timer', ...args]);
            normalRow.querySelector('.btn-timer').click();
            normalRow.querySelector('.tarefa-titulo').click();
            check(clicked.length === 2 && clicked[0][0] === 'timer' && clicked[1][0] === 'row', 'timer e clique na tarefa preservados');
            check(normalRow.querySelector('.timer-display').textContent === '00:01:00', 'formato do cronômetro preservado');

            const today = Utils.getLocalISODate();
            const event = { titulo: payload, origem: payload, inicio: '10:00', fim: '11:00', data_iso: today, cor: '#fff;position:fixed', link: task.link, estado: 'futuro', minutos_restantes: 65 };
            const list = document.getElementById('lista-agenda-hoje');
            AgendaService.renderTodayList([event], list);
            check(list.querySelector('.evento-titulo-texto').textContent === payload, 'título de evento diário exibido como texto');
            check(list.textContent.includes(payload) && !list.querySelector('svg'), 'origem do calendário exibida como texto');
            check(list.querySelector('.badge-tempo-restante').textContent === 'Em 65 min', 'badge de tempo preservado');
            list.querySelector('.evento-card-compact').click();
            check(opened.length === 1, 'agenda diária não abre javascript');
            const grid = document.getElementById('calendar-grid-days');
            const date = new Date();
            AgendaService.renderGrid([event], grid, date.getFullYear(), date.getMonth());
            check(grid.querySelector('.cal-event-dot > span').textContent === '10:00 ' + payload, 'título de evento mensal exibido como texto');
            check(grid.querySelector('.tooltip-header').textContent === payload && !grid.querySelector('svg'), 'tooltip seguro');
            grid.querySelector('.cal-event-dot').click();
            check(opened.length === 1, 'agenda mensal não abre javascript');
            event.link = normal.link; event.titulo = 'Reunião'; event.origem = 'Trabalho'; event.cor = '#123456';
            AgendaService.renderTodayList([event], list);
            list.querySelector('.evento-card-compact').click();
            check(opened.length === 2 && list.querySelector('.evento-titulo-texto').textContent === 'Reunião', 'evento normal e navegação preservados');

            AppState.userTags = task.tags;
            FilterUI.render(); ModalUI.renderTagsSelection([{ id: 1 }]);
            check(document.querySelector('.filter-tag-item').textContent === payload, 'filtro de tags seguro');
            check(document.querySelector('.tag-option-chip').textContent === payload && !document.querySelector('#modal-tags-selection svg'), 'seleção de tags segura');
            const chip = document.querySelector('.tag-option-chip'); chip.click();
            check(chip.dataset.selected === 'false', 'toggle de tag preservado');
            const due = { ...task, data_prazo: Utils.formatDateISO(new Date()) };
            AppState.tarefas = [due]; DashboardUI.render({ tempo: {} });
            check(document.querySelector('.deadline-info h5').textContent === payload && !document.querySelector('#dashboard-deadline-list svg'), 'prazo do dashboard e status seguros');
            AppState.tarefas = [{ ...due, status: 'Concluída', data_conclusao: Utils.formatDateISO(new Date()) }];
            DashboardUI.render({ tempo: {} }); window.renderListaModalConcluidas();
            check(document.querySelector('.tarefa-row-mini .t-nome').textContent === ' ' + payload, 'lista de concluídas segura');
            window.fetch = async () => ({ ok: true, status: 200, json: async () => task.participantes });
            window.buscarColaboradores('teste');
            await new Promise(resolve => setTimeout(resolve, 20));
            check(document.querySelector('#lista-sugestoes span').textContent === payload && !document.querySelector('#lista-sugestoes svg'), 'busca de colaboradores segura');
            await new Promise(resolve => setTimeout(resolve, 30));
            check(!document.body.dataset.axisAudit, 'nenhum marcador XSS executou');
            return results;
        });
        results.forEach(name => console.log('PASS: ' + name));
        const profile = await context.newPage();
        profile.on('pageerror', e => errors.push(e.message));
        await profile.goto(origin + '/perfil');
        await loadModules(profile, 'profile');
        const profileResults = await profile.evaluate(async () => {
            const results = [];
            const check = (ok, name) => { if (!ok) throw new Error(name); results.push(name); };
            const payload = '<img src=x onerror="document.body.dataset.axisAudit=1">';
            profile.lembretes = [{ titulo: payload, valor: 30, tipo: 'minutos' }];
            profile.tags = [{ nome: payload, cor: '#fff" onmouseover="1' }];
            renderizarCardsLembretes(); renderizarTagsPerfil();
            check(document.querySelector('#container-lembretes-cards strong').textContent === payload, 'lembrete exibido como texto');
            check(document.querySelector('#container-tags-perfil strong').textContent === payload, 'tag do perfil exibida como texto');
            check(!document.querySelector('#container-lembretes-cards img, #container-tags-perfil img'), 'perfil não cria HTML do payload');
            const editor = new AxisSchedule(document.getElementById('container-horarios'), [{dia_semana: 1, horario_inicio: '08:00', horario_fim: '18:00'}]);
            check(editor.getValue()[0].horario_inicio === '08:00', 'horários normais preservados');
            editor.add(document.querySelector('[data-day="2"]'), {horario_inicio: '"><img src=x onerror="document.body.dataset.axisAudit=1">', horario_fim: '18:00'});
            check(!document.querySelector('#container-horarios img'), 'horário não injeta atributos');
            profile.lembretes = [{ titulo: 'Beber água & alongar', valor: 30, tipo: 'minutos' }];
            profile.tags = [{ nome: 'Design', cor: '#6366f1' }];
            renderizarCardsLembretes(); renderizarTagsPerfil();
            check(document.querySelector('#container-lembretes-cards strong').textContent === 'Beber água & alongar', 'lembrete normal preservado');
            check(document.querySelector('#container-lembretes-cards span').textContent === 'A cada 30 minutos', 'frequência preservada');
            check(document.querySelector('#container-tags-perfil strong').textContent === 'Design', 'nome normal de tag preservado');
            check(document.querySelector('#container-tags-perfil .tag-lembrete').style.borderLeftColor === 'rgb(99, 102, 241)', 'cor normal preservada');
            document.querySelector('#container-lembretes-cards .btn-close-tag').click();
            check(profile.lembretes.length === 0, 'remover lembrete preservado');
            document.querySelector('#container-tags-perfil .btn-close-tag').click();
            check(profile.tags.length === 0, 'remover tag preservado');
            await new Promise(resolve => setTimeout(resolve, 30));
            check(!document.body.dataset.axisAudit, 'nenhum marcador XSS executou no perfil');
            return results;
        });
        profileResults.forEach(name => console.log('PASS: ' + name));
        assert.deepEqual(errors, [], 'sem erros JavaScript no navegador');
        console.log(`TOTAL: ${results.length + profileResults.length} verificações no Chrome aprovadas.`);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => server.close());
