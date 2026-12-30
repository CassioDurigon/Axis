const { builtPage, serveAsset, loadModules } = require('./assets.cjs');
const { chromium } = require('playwright-core');
const { readFileSync, existsSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const executablePath = process.env.AXIS_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/chromium'].find(existsSync);
const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (serveAsset(url, res)) return;
    if (url.pathname.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json'); res.end('{}'); return;
    }
    const view = url.pathname.includes('perfil') ? 'perfil' : url.pathname.includes('onboarding') ? 'onboarding' : 'index';
    const html = builtPage(readFileSync(path.join(root, 'resources/views', view + '.blade.php'), 'utf8'))
        .replace(/\{\{.*?\}\}|@(?:if|foreach)\(.*\)|@(?:endif|else|endforeach)/g, '')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html);
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath, headless: true });
    try {
        const context = await browser.newContext({hasTouch:true, timezoneId:'Asia/Tokyo'});
        await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        const page = await context.newPage();
        const errors = []; page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin);
        await loadModules(page, 'app');
        const result = await page.evaluate(async () => {
            let calls = 0;
            let logouts = 0;
            AuthService.forceLogout = () => logouts++;
            const response = (status, data) => new Response(JSON.stringify(data), { status });
            AxisAPI.fetch = async () => { calls++; return response(200, []); };
            await Promise.all([AgendaService.events('a', 'b'), AgendaService.events('a', 'b')]);
            for (const code of ['GOOGLE_REAUTH_REQUIRED', 'UNAUTHORIZED']) {
                AxisAPI.fetch = async () => response(401, { code });
                await AgendaService.events('a', 'b').catch(() => {});
            }
            const sends = [];
            const task = {id: 2, titulo: 'Antes'};
            AppState.pendingTimeLogs.push({tarefa_id: 2, segundos: 30});
            const record = options => sends.push([options.headers['Idempotency-Key'], options.body]);
            AxisAPI.fetch = async (_, options) => { record(options); throw new Error('offline'); };
            await TaskManager.update(task, false);
            task.titulo = 'Depois';
            const queue = [];
            for (const status of [503, 200]) {
                AxisAPI.fetch = async (_, options) => { record(options); return response(status, {status: status === 200 ? 'success' : 'error'}); };
                await SyncService.retryNext();
                queue.push(AppState.failedSyncs.length);
            }
            await TaskManager.update(task, false);
            return {calls, logouts, queue, sends};
        });
        const { sends, ...summary } = result;
        assert.deepEqual(summary, {calls: 1, logouts: 1, queue: [1, 0]});
        assert.match(sends[0][0], /^[a-f0-9]{32}$/);
        assert.deepEqual(sends[0], sends[1]);
        assert.deepEqual(sends[1], sends[2]);
        assert.notEqual(sends[2][0], sends[3][0]);
        assert.equal(JSON.parse(sends[0][1]).time_logs.length, 1);
        assert.equal(JSON.parse(sends[3][1]).time_logs.length, 0);
        const replay = await page.evaluate(async () => {
            const id = AppState.user.id;
            AppState.user.id = 19;
            AxisAPI.fetch = async () => { throw new Error('offline'); };
            await TaskManager.update({id:2, descricao:'Primeira'}, false);
            await TaskManager.update({id:2, descricao:'Segunda'}, false);
            const original = JSON.parse(sessionStorage.getItem('axis-sync')).pending;
            const visible = !document.getElementById('sync-pending').hidden;
            AppState.failedSyncs = [];
            const sent = [];
            AxisAPI.fetch = async (_, opts) => {
                sent.push({key:opts.headers['Idempotency-Key'], body:opts.body});
                return new Response(JSON.stringify({status:'success'}));
            };
            await SyncService.restoreQueue();
            AppState.user.id = id;
            return {original, sent, visible, cleared:!sessionStorage.getItem('axis-sync')};
        });
        assert(replay.visible && replay.cleared);
        assert.equal(replay.original.length, 2);
        assert.deepEqual(replay.original, replay.sent);
        console.log('PASS: agenda, sessão e reenvio do lote original sem repetir tempos');
        const limited = await page.evaluate(async () => {
            const sent = [];
            AxisAPI.fetch = async (_, options) => {
                sent.push([options.headers['Idempotency-Key'], options.body]);
                return sent.length === 1
                    ? new Response('{}', {status: 429, headers: {'Retry-After': '45'}})
                    : new Response('{"status":"success"}');
            };
            await SyncService.syncNow({novas: []}, {silent: true});
            await SyncService.retryNext();
            const waiting = sent.length === 1 && SyncService.retryAfter - Date.now() > 40000;
            SyncService.retryAfter = 0;
            await SyncService.retryNext();
            return {waiting, sent};
        });
        assert(limited.waiting);
        assert.deepEqual(limited.sent[0], limited.sent[1]);
        await page.evaluate(() => {
            AxisAPI.fetch = async (url, options) => {
                if (window.failReorder) throw new Error('offline');
                window.lastOrder = JSON.parse(options.body).ids;
                return {ok: true, json: async () => ({status: 'success', prioridades: Object.fromEntries(window.lastOrder.map((id, i) => [id, i + 1]))})};
            };
            DashboardService.load = () => {};
            AppState.ui.filtrosAtivos = ['Pendente'];
            AppState.tarefas = [1,2,3].map(id => ({id, titulo: 'Tarefa ' + id + ' com um título longo para verificar a quebra de linha', prioridade: id, status: 'Pendente', sou_dono: true, usuario_id: 1, meu_tempo: 0, participantes: [], tags: []}));
            TaskUI.renderList();
        });
        assert.equal(await page.locator('#task-count').textContent(), '3');
        await page.evaluate(() => { AppState.ui.termoBusca = 'inexistente'; TaskUI.renderList(); });
        assert.equal(await page.locator('#task-count').textContent(), '0');
        assert.match(await page.locator('.tasks-empty').textContent(), /ajuste os filtros/);
        const emptyMessage = await page.evaluate(() => {
            const saved = AppState.tarefas;
            AppState.ui.termoBusca = '';
            AppState.tarefas = [];
            TaskUI.renderList();
            const message = document.querySelector('.tasks-empty').textContent;
            AppState.tarefas = saved;
            TaskUI.renderList();
            return message;
        });
        assert.match(emptyMessage, /primeira tarefa/);
        await page.evaluate(() => {
            const task = AppState.tarefas[0];
            task.data_prazo = Utils.formatDateISO(new Date(Date.now() - 60000));
            TaskUI.renderList();
            DashboardUI.render({});
        });
        assert.equal(await page.locator('#row-1 .prazo-vencido').count(), 1);
        assert.equal(await page.locator('.deadline-info .text-danger').textContent(), 'Prazo vencido');
        const statusButton = page.locator('#row-1 button.status-badge');
        await statusButton.press('Enter');
        assert.equal(await statusButton.getAttribute('aria-expanded'), 'true');
        assert(await page.locator('.status-floating button:focus').count());
        await page.keyboard.press('Escape');
        assert.equal(await statusButton.getAttribute('aria-expanded'), 'false');
        assert(await statusButton.evaluate(el => el === document.activeElement));
        console.log('PASS: contagem, lista vazia, busca sem resultados e status por teclado');
        await page.locator('#row-2 .task-move').first().click();
        await page.waitForFunction(() => window.lastOrder?.[0] === 2);
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [2,1,3]);
        assert(await page.evaluate(() => document.querySelector('.tarefa-row .col-prioridade').lastElementChild.classList.contains('priority-position')));
        await page.locator('#row-2 .task-drag-handle').focus(); await page.keyboard.press('ArrowDown');
        await page.waitForFunction(() => TaskOrder.ids()[0] === 1);
        // Pointer drag uses the real hit testing and event handlers.
        const from = await page.locator('#row-3 .task-drag-handle').boundingBox();
        const target = await page.locator('#row-1').boundingBox();
        await page.mouse.move(from.x + 10, from.y + 10); await page.mouse.down();
        await page.mouse.move(target.x + 100, target.y + 3, {steps: 8}); await page.mouse.up();
        await page.waitForFunction(() => TaskOrder.ids()[0] === 3);
        await page.evaluate(() => { window.failReorder = true; });
        await page.locator('#row-3 .task-move').last().click();
        await page.waitForFunction(() => !TaskOrder.busy);
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [3,1,2]);
        console.log('PASS: buttons, keyboard, pointer drag, failed save preserves order');
        await page.evaluate(() => {
            window.failReorder = false;
            AppState.tarefas.push({...AppState.tarefas[0], id: 4, status: 'Concluída', prioridade: 1});
            AppState.tarefas.push({...AppState.tarefas[0], id: 5, status: 'Aguardando terceiro', prioridade: 281});
            AppState.ui.filtrosAtivos = ['Pendente', 'Concluída'];
            TaskUI.renderList();
            AxisAPI.fetch = async (url, options) => {
                window.lastOrder = JSON.parse(options.body).ids;
                return {ok: true, json: async () => ({status:'success', prioridades:{1:1,3:2,2:3,5:4}})};
            };
        });
        assert.equal(await page.locator('#row-4 .task-drag-handle').count(), 0);
        assert.equal(await page.locator('#row-4 .priority-position').textContent(), '-');
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [3,1,2]);
        await page.locator('#row-3 .task-move').last().click();
        await page.waitForFunction(() => !TaskOrder.busy);
        assert.deepEqual(await page.evaluate(() => window.lastOrder), [1,3,2]);
        assert.equal(await page.evaluate(() => AppState.tarefas.find(t => t.id === 5).prioridade), 4);
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [1,3,2]);
        await page.evaluate(() => {
            AppState.tarefas = AppState.tarefas.filter(t => t.id <= 3);
            AppState.ui.filtrosAtivos = ['Pendente'];
            TaskUI.renderList();
        });
        console.log('PASS: completed tasks visible but excluded from movement; server updates hidden active priorities');
        await page.evaluate(async () => {
            AppState.tarefas.push({...AppState.tarefas[0], id: undefined, idTemp: 123, prioridade: 1});
            TaskUI.renderList();
            if (!TaskOrder.ids().includes(0)) throw new Error('Unsaved task must block reorder');
            AxisAPI.fetch = async () => ({ok:true, text:async () => JSON.stringify({
                status:'success', novos_ids:[{temp:123,real:6}], prioridades:{6:1,1:2,3:3,2:4}
            })});
            const response = await SyncService.syncNow({novas:[]});
            if (!response.ok) throw new Error('Sync failed');
        });
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [6,1,3,2]);
        assert.equal(await page.evaluate(() => AppState.tarefas.find(t => t.id === 6).idTemp), undefined);
        await page.evaluate(() => {
            AppState.tarefas = AppState.tarefas.filter(t => t.id !== 6);
            TaskUI.renderList();
        });
        console.log('PASS: sync maps new ID before applying authoritative priorities');
        await page.evaluate(async () => {
            const originalFetch = window.fetch;
            const tasks = AppState.tarefas.map(t => ({...t, prioridade:1, prioridade_exibicao: t.id === 2 ? 1 : t.id === 3 ? 2 : 3}));
            window.fetch = async () => ({ok:true, text:async () => JSON.stringify({tarefas:tasks,user_tags:[]})});
            try { await SyncService.fetchRemote(); } finally { window.fetch = originalFetch; }
        });
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [2,3,1]);
        assert.deepEqual(await page.evaluate(() => AppState.tarefas.map(t => t.prioridade).sort()), [1,2,3]);
        console.log('PASS: periodic refresh keeps personal priorities instead of legacy duplicates');
        await page.evaluate(() => {
            window.beforeStatusTasks = AppState.tarefas;
            AppState.statuses = [{nome:'Triagem',fechado:false},{nome:'Cancelada',fechado:false}];
            const ownerStatuses = [{nome:'Concluída',fechado:false,cor:'rosa'},{nome:'Cancelada',fechado:true,cor:'roxo'}];
            AppState.tarefas = [
                {...AppState.tarefas[0],id:21,status:'Concluída',status_disponiveis:ownerStatuses},
                {...AppState.tarefas[0],id:22,status:'Cancelada',status_disponiveis:ownerStatuses}
            ];
            AppState.ui.filtrosAtivos = ['Concluída','Cancelada'];
            TaskUI.renderList();
            ModalUI.openCreate();
        });
        assert.deepEqual(await page.locator('#task-status option').allTextContents(), ['Triagem','Cancelada']);
        await page.evaluate(() => { ModalUI.close(); StatusCatalog.select(AppState.tarefas[0]); });
        assert.deepEqual(await page.locator('#task-status option').allTextContents(), ['Concluída','Cancelada']);
        assert.deepEqual(await page.evaluate(() => TaskOrder.ids()), [21]);
        assert.equal(await page.locator('#row-22 .priority-position').textContent(), '-');
        assert.equal(await page.locator('#row-22 .task-drag-handle').count(), 0);
        assert.equal(await page.locator('#row-21 .task-drag-handle').count(), 1);
        for (const theme of ['light','dark']) {
            await page.evaluate(theme => document.documentElement.dataset.theme=theme,theme);
            assert.equal(await page.locator('#row-21 .status-badge').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(252, 231, 243)');
            assert.equal(await page.locator('#row-22 .status-badge').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(237, 233, 254)');
        }
        await page.evaluate(() => {
            AppState.tarefas = window.beforeStatusTasks; AppState.statuses = null;
            AppState.ui.filtrosAtivos = ['Pendente']; TaskUI.renderList();
        });
        console.log('PASS: shared tasks use owner catalog and closed flag, independent of names');
        for (const width of [320, 390, 768, 1024, 1280]) {
            await page.setViewportSize({width, height: 850});
            for (const theme of ['light','dark']) {
                await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'task overflow ' + width + theme);
                assert(await page.locator('.table-header .sortable').first().isVisible());
                assert(await page.locator('.main-content-card').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'task list overflow ' + width);
                await page.evaluate(() => ModalUI.openCreate());
                assert.equal(await page.locator('#task-prioridade').inputValue(), '1');
                assert.equal(await page.locator('#priority-help').count(), 0);
                assert(Math.abs(await page.locator('#task-descricao').evaluate(el => el.getBoundingClientRect().height) - 150) < 0.01);
                assert(await page.evaluate(() => document.getElementById('modal-box').getBoundingClientRect().right <= innerWidth), 'modal overflow');
                await page.evaluate(() => ModalUI.close());
                await page.evaluate(() => window.trocarAba('dashboard'));
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'dashboard overflow');
                await page.evaluate(() => { AppState.ui.agendaCarregada = true; window.trocarAba('agenda'); });
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'agenda overflow');
                await page.evaluate(() => window.trocarAba('tarefas'));
            }
        }
        console.log('PASS: tasks, modal, dashboard and agenda fit 320/390/768/1024/1280 in both themes');
        await page.evaluate(() => {
            AppState.redmine = true;
            const task = AppState.tarefas[0];
            Object.assign(task, {redmine_issue:123, redmine_saldo:60, meu_tempo:3600, meu_timer_status:'running',
                meu_timer_last_start: Utils.formatDateISO(new Date(Date.now() - 60000))});
            window.redmineRequests = [];
            AxisAPI.fetch = async (path, opts) => {
                const data = JSON.parse(opts.body);
                redmineRequests.push(data);
                const issue = {id:123, titulo:'<img src=x onerror=alert(1)>', projeto:'Teste', link:'https://redmine.test/issues/123', vinculo:'proof'};
                const result = data.action === 'lookup' ? issue : data.action === 'review'
                    ? {chamado:issue, dias:[{dia:'2026-12-29',segundos:120,ultimo:10}], conferir:[], atividades:[{id:3,nome:'Teste'}]}
                    : {status:'success',remoto:7};
                return new Response(JSON.stringify(result));
            };
            TaskUI.renderList();
            ModalUI.openCreate();
        });
        await page.locator('#redmine-issue').fill('#123');
        await page.locator('#redmine-lookup').click();
        await page.waitForFunction(() => !document.getElementById('redmine-lookup').disabled);
        assert.equal(await page.locator('#task-link').inputValue(), 'https://redmine.test/issues/123');
        assert.equal(await page.locator('#redmine-result img, #redmine-info img').count(), 0);
        const info = page.getByRole('button', {name:'Informações sobre o chamado do Redmine'});
        assert(await page.locator('#redmine-info').isHidden());
        assert(await page.locator('#redmine-issue').evaluate(el => el.maxLength === 11 && el.offsetWidth < 180));
        for (const width of [320, 1280]) {
            await page.setViewportSize({width,height:750});
            if (width === 320) await info.tap(); else await info.click();
            await page.locator('#redmine-info:popover-open').waitFor();
            assert.match(await page.locator('#redmine-info').textContent(), /Título e link ficam visíveis/);
            assert(await page.locator('#redmine-info').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
            assert(await page.locator('#redmine-link').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            await page.keyboard.press('Escape');
            assert(await page.locator('#redmine-info').isHidden());
        }
        await page.evaluate(async () => {
            const original = window.fetch;
            const data = {redmine:true, tarefas:AppState.tarefas, user_tags:[]};
            window.fetch = async () => new Response(JSON.stringify(data));
            try { await ModalUI.saveForm({preventDefault(){}}); } finally { window.fetch = original; }
        });
        assert.equal(await page.evaluate(() => redmineRequests[1].novas[0].redmine_alteracao.vinculo), 'proof');
        const clock = page.locator('#task-tempo-manual');
        const rowClock = page.locator('.redmine-timer .timer-display');
        await page.evaluate(() => {
            const task = AppState.tarefas[0];
            ModalUI.openView(task.id, false);
            ativarModoEdicao();
            task.meu_inicio_unix = Math.floor(Date.now() / 1000) - 62;
            TaskUI.updateTimers();
        });
        assert(await clock.isDisabled());
        assert.equal(await clock.inputValue(), '00:02:02');
        assert.equal(await rowClock.textContent(), await clock.inputValue());
        await page.evaluate(() => ModalUI.close());
        await page.locator('.redmine-launch').click();
        await page.locator('#redmine-send').waitFor();
        assert.deepEqual(await page.evaluate(() => redmineRequests.slice(2).map(r => r.action || r.editadas[0].meu_timer_status)), ['stopped','review']);
        assert.match(await page.locator('#redmine-days').textContent(), /00:02:00/);
        assert.equal(await page.locator('#redmine-subject img').count(), 0);
        for (const width of [320,390,1280]) {
            await page.setViewportSize({width,height:750});
            assert(await page.locator('#redmine-dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            assert(await page.locator('.redmine-timer').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        }
        await page.locator('#redmine-cancel').click();
        assert.equal(await page.locator('.redmine-timer .timer-display').textContent(), '00:02:00');
        await page.evaluate(() => ModalUI.openView(AppState.tarefas[0].id, false));
        assert.equal(await clock.inputValue(), '00:02:00');
        await page.locator('#redmine-review').click();
        await page.locator('#redmine-comment').fill('Ajustes');
        await page.locator('#redmine-send').click();
        await page.locator('#redmine-dialog').waitFor({state:'hidden'});
        assert.equal(await page.locator('.redmine-timer .timer-display').textContent(), '00:00:00');
        assert.equal(await page.evaluate(() => redmineRequests.filter(r => r.action === 'send').length), 1);
        assert(await page.evaluate(() => AppState.tarefas[0].meu_tempo >= 3660));
        await page.evaluate(() => {
            ModalUI.openView(AppState.tarefas[0].id, false);
            ativarModoEdicao();
        });
        assert(await clock.isEnabled());
        assert.equal(await clock.inputValue(), '00:00:00');
        await clock.fill('00:10:00');
        const adjustment = await page.evaluate(async () => {
            const original = window.fetch;
            window.fetch = async () => new Response(JSON.stringify({redmine:true, tarefas:AppState.tarefas}));
            try {
                await ModalUI.saveForm({preventDefault(){}});
                return redmineRequests.at(-1).editadas[0];
            } finally { window.fetch = original; }
        });
        assert.equal(adjustment.meu_tempo, 600);
        assert.equal(adjustment.saldo_anterior, 0);
        await page.evaluate(() => {
            const task = AppState.tarefas[1];
            task.meu_tempo = 1800;
            ModalUI.openView(task.id, false);
            ativarModoEdicao();
        });
        assert.equal(await clock.inputValue(), '00:30:00');
        await page.locator('#redmine-issue').fill('123');
        await page.locator('#redmine-lookup').click();
        await page.locator('#redmine-unlink').waitFor();
        assert.equal(await clock.inputValue(), '00:00:00');
        await page.locator('#redmine-unlink').click();
        assert.equal(await clock.inputValue(), '00:30:00');
        await page.evaluate(() => ModalUI.close());
        await page.evaluate(async () => {
            const [first, second] = AppState.tarefas;
            first.meu_timer_status = 'running';
            first.meu_timer_last_start = Utils.formatDateISO(new Date(Date.now() - 30000));
            await TaskManager.toggleTimer(second.id, false);
        });
        const swap = await page.evaluate(() => redmineRequests.at(-1));
        assert.equal(swap.editadas[0].meu_timer_status, 'running');
        assert.equal(swap.editadas[1].meu_timer_status, 'stopped');
        assert.equal(swap.time_logs[0].tarefa_id, swap.editadas[1].id);
        assert.equal(swap.time_logs.length, 1);
        const statusChange = await page.evaluate(async () => {
            const task = AppState.tarefas[0];
            task.versao = 12;
            const before = redmineRequests.length;
            await selecionarStatus(task.id, false, 'Pendente');
            return redmineRequests[before].editadas[0];
        });
        assert.deepEqual(Object.keys(statusChange).sort(), ['id','status','versao']);
        assert.equal(statusChange.versao, 12);
        const conflict = await page.evaluate(async () => {
            const task = AppState.tarefas[0];
            const remote = {...task, versao:14, descricao:'Versão do servidor'};
            const original = window.fetch;
            const previous = AxisAPI.fetch;
            let sent;
            try {
                AxisAPI.fetch = async (_, options) => {
                    sent = JSON.parse(options.body).editadas[0];
                    return new Response(JSON.stringify({code:'TASK_CHANGED'}), {status:409});
                };
                window.fetch = async () => new Response(JSON.stringify({tarefas:[remote],redmine:true}));
                ModalUI.openView(task.id, false);
                ativarModoEdicao();
                document.getElementById('task-descricao').value = 'Meu rascunho';
                await ModalUI.saveForm({preventDefault(){}});
                return {sent, description:document.getElementById('task-descricao').value,
                    server:document.getElementById('task-conflict').textContent};
            } finally { window.fetch = original; AxisAPI.fetch = previous; ModalUI.close(); }
        });
        assert.equal(conflict.description, 'Meu rascunho');
        assert.match(conflict.server, /Versão do servidor/);
        assert.equal(conflict.sent.meu_tempo, undefined);
        assert.equal(conflict.sent.participantes, undefined);
        console.log('PASS: Redmine import, timer pause, review, cancel, personal reset and mobile layout');
        await page.setViewportSize({width:390,height:850});
        await page.evaluate(() => document.documentElement.dataset.theme = 'light');
        await page.waitForTimeout(450);
        if (process.env.AXIS_SCREENSHOTS) await page.screenshot({path:path.join(__dirname,'mobile-review.png'),fullPage:true});
        await page.evaluate(() => { initial.axisTourPending = true; window.failReorder = false; AxisAPI.fetch = async () => ({ok:true}); });
        await page.evaluate(() => startTour());
        assert(await page.locator('.axis-tour').isVisible());
        for (let i=0;i<6;i++) await page.getByRole('button',{name:'Próximo',exact:true}).click();
        await page.getByRole('button',{name:'Começar a usar',exact:true}).click();
        await page.waitForFunction(() => !document.querySelector('.axis-tour'));
        console.log('PASS: first-login guide, seven steps and completion');
        for (const view of ['perfil','onboarding']) {
            await page.goto(origin + '/' + view);
            await loadModules(page, 'schedule');
            await page.evaluate(() => {
                window.editor = new AxisSchedule(document.getElementById('container-horarios'), [{dia_semana:1,horario_inicio:'08:00',horario_fim:'12:00'},{dia_semana:1,horario_inicio:'13:00',horario_fim:'18:00'}], {compact: !!document.getElementById('form-perfil-lista')});
            });
            for (const width of [320,390,768]) {
                await page.setViewportSize({width,height:850});
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), view + ' overflow ' + width);
            }
            if (view === 'perfil') {
                assert.equal(await page.locator('.schedule-day-compact[open]').count(), 0);
                assert.equal(await page.locator('[data-day="1"] .schedule-preview').textContent(), '08:00–12:00 · 13:00–18:00');
                await page.locator('[data-day="1"] summary').click();
            }
            await page.locator('[data-day="1"] .schedule-copy').click();
            await page.locator('.schedule-copy-picker input[value="2"]').check();
            await page.getByRole('button',{name:'Aplicar',exact:true}).click();
            assert.equal(await page.evaluate(() => editor.getValue().length),4);
            if (view === 'perfil') assert.equal(await page.locator('[data-day="2"] .schedule-preview').textContent(), '08:00–12:00 · 13:00–18:00');
            assert(await page.evaluate(() => {
                editor.add(document.querySelector('[data-day="1"]'), {horario_inicio:'11:00',horario_fim:'14:00'});
                try {editor.getValue();return false;} catch (_) {return true;}
            }));
            console.log('PASS: ' + view + ' responsive editor, copy, split shifts, overlap validation');
            if (view === 'perfil') {
                await loadModules(page, 'profile');
                const help = page.getByRole('button', {name:'Informações sobre lembretes recorrentes'});
                await help.focus();
                await page.keyboard.press('Enter');
                await page.locator('.info-panel:popover-open').waitFor();
                assert.match(await page.locator('.info-panel:popover-open').textContent(), /Dois turnos contam/);
                await page.locator('#p-nome').click();
                assert.equal(await page.locator('.info-panel:popover-open').count(), 0);
                await page.evaluate(() => {
                    configurarRedmine({servidor:'https://redmine.test',ativo:false});
                    AxisAPI.fetch = async (_, options) => {
                        const data = JSON.parse(options.body);
                        return new Response(JSON.stringify({servidor:'https://redmine.test',nome:'Ana',ativo:data.action === 'enable'}));
                    };
                });
                await page.locator('#redmine-key').fill('test-secret');
                await page.locator('#redmine-test').click();
                await page.getByText('Conexão validada com Ana.').waitFor();
                await page.locator('#redmine-enable').click();
                const connectionInfo = page.getByRole('button', {name:'Informações sobre a integração com o Redmine'});
                await page.locator('#redmine-disable').waitFor();
                assert(await page.locator('#redmine-server').isHidden());
                assert(await page.locator('#redmine-account').isHidden());
                await connectionInfo.click();
                await page.getByText('Ana · Integração ativa').waitFor();
                assert(await page.locator('#redmine-server').isVisible());
                await page.keyboard.press('Escape');
                assert.equal(await page.locator('#redmine-key').inputValue(), '');
                await page.locator('#redmine-disable').click();
                await connectionInfo.click();
                await page.getByText('Ana · Integração desativada').waitFor();
                await page.keyboard.press('Escape');
                await page.evaluate(() => {
                    window.profileCalls = [];
                    AxisAPI.fetch = async (_, options) => {
                        const {action} = JSON.parse(options.body);
                        profileCalls.push(action);
                        const result = {
                            links: {vinculos:[{tarefa_id:1, redmine_issue:3, saldo:360, arquivada:1}]},
                            history: {lancamentos:[{dia:'2026-12-28', chamado:3, remoto:31, segundos:300}]},
                            review: {
                                chamado:{titulo:'Teste'}, atividades:[{id:2,nome:'Dev'}],
                                dias:[{dia:'2026-12-28',segundos:300,ultimo:1},{dia:'2026-12-29',segundos:60,ultimo:2}],
                                conferir:[{dia:'2026-12-28',segundos:300,referencia:'abc',verificavel:true}]
                            },
                        };
                        return new Response(JSON.stringify(result[action] || {}));
                    };
                    configurarRedmine({servidor:'https://redmine.test',nome:'Ana',ativo:true});
                });
                assert.deepEqual(await page.evaluate(() => profileCalls), []);
                await page.locator('#redmine-history summary').click();
                await page.locator('#redmine-history .redmine-entry').waitFor();
                assert.match(await page.locator('#redmine-history').textContent(), /00:05:00/);
                assert.deepEqual(await page.evaluate(() => profileCalls), ['history']);
                await page.locator('#redmine-history summary').click();
                await page.locator('#redmine-links summary').click();
                await page.getByRole('button',{name:'Revisar',exact:true}).click();
                await page.locator('#redmine-send').waitFor();
                assert.match(await page.locator('#redmine-days .redmine-day').last().textContent(), /A enviar agora00:01:00/);
                await page.locator('#redmine-cancel').click();
                assert.deepEqual(await page.evaluate(() => profileCalls), ['history', 'links', 'review']);
                console.log('PASS: perfil Redmine, dados no i, histórico e saldos sob demanda');
                await page.evaluate(() => {
                    profile.statuses = [{id:1,nome:'Revisão',fechado:false,em_uso:true},{id:2,nome:'<svg onload=alert(1)>',fechado:true,em_uso:false}];
                    renderizarStatusPerfil();
                });
                assert(await page.locator('.status-config-row').first().locator('.status-remove').isDisabled());
                assert.equal(await page.locator('#container-status-perfil svg').count(), 0);
                await page.locator('.status-config-row').last().locator('.status-remove').click();
                assert.equal(await page.locator('.status-config-row').count(), 1);
                await page.getByRole('button',{name:'+ Adicionar status',exact:true}).click();
                const name = page.locator('.status-config-row').last().locator('input[type=text]');
                await name.fill('😀'.repeat(50));
                assert(await name.evaluate(el => el.checkValidity()));
                await name.fill('x'.repeat(51));
                assert.equal(await name.evaluate(el => el.checkValidity()), false);
                await name.fill('x'.repeat(50));
                await page.locator('.status-config-row').last().locator('input[type=checkbox]').check();
                assert.equal(await page.evaluate(() => profile.statuses[1].fechado), true);
                await page.locator('.status-color-select').last().selectOption('rosa');
                assert.equal(await page.evaluate(() => profile.statuses[1].cor),'rosa');
                assert(await page.locator('.status-move').first().isDisabled());
                assert(await page.locator('.status-move').last().isDisabled());
                await page.getByRole('button',{name:'Descer status Revisão',exact:true}).click();
                assert.equal(await page.evaluate(() => profile.statuses[1].nome), 'Revisão');
                assert.equal(await page.evaluate(() => profile.statuses[0].fechado), true);
                assert.equal(await page.evaluate(() => profile.statuses[0].cor),'rosa');
                assert.equal(await page.evaluate(() => profile.statuses[1].id), 1);
                await page.getByRole('button',{name:'Subir status Revisão',exact:true}).focus();
                await page.keyboard.press('Enter');
                assert.equal(await page.evaluate(() => profile.statuses[0].nome), 'Revisão');
                for (const width of [320,390,768,1280]) {
                    await page.setViewportSize({width,height:850});
                    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'status profile overflow '+width);
                }
                await page.evaluate(async () => {
                    window.alert = text => window.statusAlert = text;
                    profile.scheduleEditor = {getValue:()=>[]};
                    AxisAPI.fetch = async (url,opts) => {
                        window.savedStatusPayload = JSON.parse(opts.body);
                        return {json:async()=>({status:'error',message:'Este status está em uso por tarefas e não pode ser excluído.'})};
                    };
                    salvarPerfil({preventDefault(){}});
                });
                await page.waitForFunction(() => window.statusAlert);
                assert.match(await page.evaluate(() => window.statusAlert), /em uso/);
                assert.equal(await page.evaluate(() => window.savedStatusPayload.statuses[1].fechado), true);
                assert.equal(await page.evaluate(() => window.savedStatusPayload.statuses[1].cor),'rosa');
                console.log('PASS: status profile edits, used deletion disabled, Unicode limit, XSS, closed flag, API error and responsive layouts');
                await page.setViewportSize({width:390,height:850});
                if (process.env.AXIS_SCREENSHOTS) await page.screenshot({path:path.join(__dirname,'profile-review.png'),fullPage:true});
            }
        }
        // The deliberate DOMContentLoaded replay above initializes legacy app services;
        // network services are mocked by this harness, not backend integration.
        assert.deepEqual(errors, [], 'no browser exceptions');
    } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
