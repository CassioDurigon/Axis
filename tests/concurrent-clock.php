<?php

use App\Http\ApiException;
use App\Services\TaskSync;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
restore_exception_handler();
if (PHP_SAPI !== 'cli' || ! $app->environment('testing') || DB::connection()->getDatabaseName() !== 'axis_clock_test') {
    throw new RuntimeException('Use axis_clock_test descartável com as migrations aplicadas.');
}

$sync = new TaskSync;
if (isset($argv[1])) {
    $start = (int) $argv[2];
    try {
        $sync->apply(1, [
            'editadas' => [['id' => 1, 'meu_timer_status' => 'stopped']],
            'time_logs' => [['tarefa_id' => 1, 'segundos' => 600, 'origem' => 'timer',
                'inicio' => date('Y-m-d H:i:s', $start), 'inicio_unix' => $start]],
        ], $argv[1]);
        echo 'ok';
    } catch (ApiException $e) {
        echo $e->getMessage();
    }
    exit;
}

if (DB::table('usuarios')->exists()) {
    throw new RuntimeException('O banco de teste deve estar vazio.');
}
config(['axis.redmine_url' => 'https://redmine.test']);
DB::table('usuarios')->insert(['id' => 1, 'nome' => 'Teste', 'email' => 'clock@axis.test']);
DB::table('tarefas')->insert(['id' => 1, 'usuario_id' => 1, 'titulo' => 'Teste', 'status' => 'Pendente']);
$start = time() - 650;
DB::table('tarefa_participantes')->insert(['usuario_id' => 1, 'tarefa_id' => 1, 'permissao' => 'dono',
    'timer_status' => 'running', 'timer_last_start' => date('Y-m-d H:i:s', $start),
    'redmine_issue' => 123, 'redmine_inicio' => date('Y-m-d H:i:s', $start)]);
DB::table('redmine_integracoes')->insert(['usuario_id' => 1, 'servidor' => 'https://redmine.test',
    'conta' => 1, 'nome' => 'Teste', 'ativo' => true, 'chave' => 'fake']);

DB::beginTransaction();
DB::table('usuarios')->lockForUpdate()->find(1);
$workers = [];
foreach (['a', 'b'] as $key) {
    $worker = new Process([PHP_BINARY, __FILE__, str_repeat($key, 20), $start], null, ['REDMINE_BASE_URL' => 'https://redmine.test']);
    $worker->start();
    $workers[] = $worker;
}
for ($i = 0; $i < 100; $i++) {
    $waiting = DB::table('performance_schema.data_lock_waits')->distinct()->count('REQUESTING_ENGINE_TRANSACTION_ID');
    if ($waiting >= 2) {
        break;
    }
    usleep(50000);
}
DB::commit();
foreach ($workers as $worker) {
    $worker->wait();
    $results[] = $worker->getOutput();
}
sort($results);
if ($waiting < 2 || $results !== ['TASK_CHANGED', 'ok']
    || (int) DB::table('tarefa_time_logs')->where('redmine_issue', 123)->sum('segundos') !== 600
    || DB::table('tarefa_participantes')->value('tempo_pessoal') !== 600) {
    throw new RuntimeException('Falha na pausa concorrente. '.json_encode([$waiting, $results]));
}
echo "OK duas pausas simultâneas, um intervalo de 600 segundos.\n";
