<?php

use App\Services\GoogleTokens;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
restore_exception_handler();
if (! $app->environment('testing') || DB::connection()->getDatabaseName() !== 'axis_upgrade_test'
    || DB::select('SHOW TABLES')) {
    throw new RuntimeException('Use axis_upgrade_test vazio e descartável em APP_ENV=testing.');
}

function verifyUpgrade(bool $ok, string $message): void
{
    if (! $ok) {
        throw new RuntimeException($message);
    }
    echo "OK $message\n";
}

$files = glob(database_path('migrations/*.php'));
(require $files[0])->up();
DB::table('usuarios')->insert([
    ['id' => 1, 'nome' => 'Ana', 'email' => 'ana@axis.test'],
    ['id' => 2, 'nome' => 'Admin', 'email' => 'admin@axis.test'],
]);
config(['axis.feedback_email' => 'admin@axis.test']);
DB::table('usuarios')->where('id', 1)->update(['google_refresh_token' => 'legacy-token']);
DB::table('tarefas')->insert(['id' => 30, 'usuario_id' => 1, 'titulo' => 'Legada', 'status' => 'Em revisão']);
DB::table('tarefas')->insert(['id' => 31, 'usuario_id' => 2, 'titulo' => '[Feedback] Antigo',
    'descricao' => "Relato enviado via sistema.\n----------------\nEnviado por: Ana (ID: 1)\nData: 12/04/2026"]);
DB::statement('INSERT INTO tarefa_time_logs (tarefa_id, usuario_id, segundos) VALUES (30,1,15),(30,1,0),(30,1,-4),(999,1,1),(30,999,1)');
foreach ($files as $file) {
    (require $file)->up();
}
verifyUpgrade(DB::table('tarefa_time_logs_quarentena')->count() === 4 && (int) DB::table('tarefa_time_logs')->sum('segundos') === 15, 'logs válidos e quarentena');
$encrypted = DB::table('usuarios')->where('id', 1)->value('google_refresh_token');
verifyUpgrade($encrypted !== 'legacy-token' && GoogleTokens::decrypt($encrypted) === 'legacy-token', 'cifra e leitura do token legado');
verifyUpgrade(DB::table('tarefas')->where('id', 31)->value('feedback_autor_id') === 1, 'autoria legada');
verifyUpgrade(DB::table('usuario_status')->where('nome', 'Em revisão')->where('usuario_id', 1)->exists(), 'status legado');
DB::table('usuario_status')->where('usuario_id', 1)->where('nome', 'Pendente')->delete();
DB::table('usuario_status')->where('usuario_id', 1)->where('nome', 'Em revisão')->update(['cor' => 'rosa']);
foreach ($files as $file) {
    (require $file)->up();
}
verifyUpgrade(DB::table('usuario_status')->where('usuario_id', 1)->count() === 4
    && DB::table('usuario_status')->where('nome', 'Em revisão')->value('cor') === 'rosa', 'reexecução preserva catálogo e cores');
verifyUpgrade(DB::table('usuarios')->where('id', 1)->value('google_refresh_token') === $encrypted, 'reexecução não cifra duas vezes');
DB::table('tarefas')->where('id', 30)->delete();
verifyUpgrade(! DB::table('tarefa_time_logs')->exists(), 'exclusão em cascata de logs');
