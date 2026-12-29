const { builtPage } = require('./assets.cjs');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const executablePath = process.env.AXIS_CHROME || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium'
].find(existsSync);
const origin = 'http://axis.test';

(async () => {
    const browser = await chromium.launch({ executablePath, headless: true });
    try {
        const context = await browser.newContext();
        const errors = [];
        const aboutCalls = [];
        context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname.startsWith('/api/')) {
                if (route.request().frame().url().includes('/sobre.php')) aboutCalls.push(url.pathname);
                return route.fulfill({json: url.pathname.includes('agenda') ? [] : {status: 'success'}});
            }
            if (/^\/build\/assets\/[\w.-]+\.(js|css)$/.test(url.pathname)) {
                return route.fulfill({path: path.join(root, 'public', url.pathname)});
            }
            const view = url.pathname.match(/^\/(?:views|auth)\/([\w-]+)\.php$/)?.[1];
            if (!view) return route.abort();
            const body = builtPage(readFileSync(path.join(root, 'resources/views', view + '.blade.php'), 'utf8'))
                .replace('@json($statusesIniciais)', '[{"nome":"Pendente","fechado":false}]')
                .replace(/@json\(\$tourPending\)/g, 'false').replace(/@json\([^)]*\)/g, '[]')
                .replace(/\{\{.*?\}\}/g, '1').replace(/@(?:if|foreach)\s*\(.*\)|@(?:endif|else|endforeach)/g, '');
            return route.fulfill({body, contentType: 'text/html; charset=utf-8'});
        });

        const page = await context.newPage();
        await page.goto(origin + '/views/index.php');
        const filters = page.locator('.btn-filter-icon');
        await filters.press('Enter');
        assert.equal(await filters.getAttribute('aria-expanded'), 'true');
        const pending = page.locator('#status-filters button[data-status="Pendente"]');
        await pending.press('Space');
        assert.equal(await pending.getAttribute('aria-pressed'), 'false');
        assert(await pending.evaluate(el => el === document.activeElement));
        await pending.press('Space');
        await page.keyboard.press('Escape');
        assert.equal(await filters.getAttribute('aria-expanded'), 'false');
        assert(await filters.evaluate(el => el === document.activeElement));
        await page.locator('.profile-trigger').first().click();
        const toggle = page.getByRole('switch', {name: 'Tema escuro'});
        const label = toggle.locator('[data-theme-label]');
        assert.equal(await toggle.getAttribute('aria-checked'), 'false');
        assert.equal(await label.innerText(), 'Tema claro');
        await toggle.press('Enter');
        assert.equal(await toggle.getAttribute('aria-checked'), 'true');
        assert.equal(await label.innerText(), 'Tema escuro');
        assert.equal(await toggle.locator('.fa-moon').count(), 1);
        await toggle.press('Space');
        assert.equal(await label.innerText(), 'Tema claro');
        assert.equal(await toggle.locator('.fa-sun').count(), 1);
        await toggle.click();
        assert.equal(await page.evaluate(() => localStorage.getItem('axis_theme')), 'dark');
        await page.reload();
        await page.locator('.profile-trigger').first().click();
        assert.equal(await toggle.getAttribute('aria-checked'), 'true');
        assert.equal(await label.innerText(), 'Tema escuro');
        const other = await context.newPage();
        for (const view of ['views/perfil', 'views/onboarding', 'views/politica', 'auth/login', 'auth/login-error', 'views/sobre']) {
            await other.goto(origin + '/' + view + '.php');
            assert.equal(await other.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark', view);
            if (view === 'auth/login') {
                assert.equal(await other.locator('.login-box').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(31, 41, 55)');
            }
        }
        assert.deepEqual(aboutCalls, []);
        await other.locator('button[data-action="abrir-modal-feedback"]').click();
        await other.fill('#msg-feedback', 'Teste');
        await other.locator('#form-feedback button[type=submit]').click();
        await other.locator('#global-toast.show').waitFor();
        assert.deepEqual(aboutCalls, ['/api/feedback.php']);
        await page.evaluate(() => document.querySelector('[data-theme-toggle]').click());
        await other.waitForFunction(() => document.documentElement.dataset.theme === 'light');
        await other.evaluate(() => localStorage.setItem('axis_theme', 'invalid'));
        await page.waitForFunction(() => document.querySelector('[data-theme-label]').textContent === 'Tema claro');
        assert.equal(await toggle.getAttribute('aria-checked'), 'false');
        await other.reload();
        assert.equal(await other.evaluate(() => document.documentElement.dataset.theme), 'light');
        await other.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {get() { throw new Error('Storage bloqueado'); }});
        });
        await other.goto(origin + '/views/index.php');
        await other.evaluate(() => document.querySelector('[data-theme-toggle]').click());
        assert.equal(await other.evaluate(() => document.documentElement.dataset.theme), 'dark');
        console.log('PASS: tema, teclado, persistência, abas, storage indisponível e feedback isolado');

        const reminders = await context.newPage();
        await reminders.clock.install({time: new Date('2026-12-21T11:59:00Z')});
        await reminders.clock.pauseAt(new Date('2026-12-21T11:59:45Z'));
        await reminders.addInitScript(() => {
            window.alerts = [];
            window.Notification = class {
                static permission = 'granted';
                constructor(title) { window.alerts.push(title); }
            };
        });
        let claims = 0;
        await reminders.route('**/api/api_perfil.php', route => route.fulfill({ json: {
            horarios: [{ dia_semana: 1, horario_inicio: '09:00', horario_fim: '12:00' }],
            proximo_dia: '2026-12-21',
            lembretes: [
                {id: 1, titulo: 'Revisão', frequencia_tipo: 'dias', frequencia_valor: 2},
                {id: 2, titulo: 'Pausa', frequencia_tipo: 'minutos', frequencia_valor: 1},
                {id: 3, titulo: 'Inativo', frequencia_tipo: 'minutos', frequencia_valor: 1, ativo: 0},
            ],
        }}));
        await reminders.route('**/api/api_lembretes.php', route => {
            assert.equal(route.request().postDataJSON().action, 'claim_days');
            claims++;
            return route.fulfill({json: {status: 'success', disparos: [{id: 1, titulo: 'Revisão'}], proximo_dia: '2027-01-04'}});
        });
        await reminders.goto(origin + '/views/index.php');
        await reminders.waitForLoadState('networkidle');
        assert.equal(claims, 0);
        await reminders.clock.runFor(30000);
        await reminders.waitForFunction(() => window.alerts.length === 1, null, {polling: 50});
        await reminders.clock.runFor(90000);
        assert.equal(claims, 1);
        assert.deepEqual(await reminders.evaluate(() => window.alerts), ['Revisão', 'Pausa']);
        await reminders.close();
        console.log('PASS: lembretes em dias e minutos, início do turno e lembretes inativos');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
