const { readFileSync } = require('node:fs');
const path = require('node:path');
const manifest = require('../public/build/manifest.json');

function builtPage(html) {
    const asset = key => '/build/' + manifest[key].file;
    return html.replace("@include('redmine-dialog')", () => readFileSync(path.join(__dirname, '../resources/views/redmine-dialog.blade.php'), 'utf8'))
        .replace(/\{\{ Vite::asset\('([^']+)'\) \}\}/g, (_, key) => asset(key))
        .replace(/@vite\(\[(.*?)\]\)/g, (_, entries) => entries.split(', ').map(entry => {
            const key = entry.slice(1, -1);
            return key.endsWith('.css') ? '<link rel="stylesheet" href="' + asset(key) + '">'
                : '<script type="module" src="' + asset(key) + '"></script>';
        }).join('\n'));
}

function serveAsset(url, res) {
    if (/^\/resources\/js\/[\w/-]+\.js$/.test(url.pathname)) {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(readFileSync(path.join(__dirname, '..', url.pathname)));
        return true;
    }
    if (/^\/build\/assets\/[\w-]+\.css$/.test(url.pathname)) {
        res.setHeader('Content-Type', 'text/css');
        res.end(readFileSync(path.join(__dirname, '../public', url.pathname)));
        return true;
    }
    return false;
}

// Os testes de componentes importam os módulos depois de DOMContentLoaded para controlar os dados.
async function loadModules(page, area) {
    const names = {
        app: ['app', 'state', 'dashboard', 'agenda', 'navigation', 'notifications', 'tour', 'shared/data',
            'shared/utils', 'shared/auth', 'shared/api-client', 'shared/safe-dom', 'tasks/status', 'tasks/list',
            'tasks/filters', 'tasks/manager', 'tasks/order', 'tasks/sync', 'tasks/modal', 'tasks/actions', 'tasks/participants'],
        profile: ['perfil', 'profile/state', 'profile/status', 'profile/tags', 'profile/reminders',
            'shared/api-client', 'shared/schedule-editor'],
        schedule: ['shared/schedule-editor'],
    };
    await page.evaluate(async files => {
        for (const file of files) Object.assign(window, await import('/resources/js/' + file + '.js'));
    }, names[area]);
}

module.exports = { builtPage, serveAsset, loadModules };
