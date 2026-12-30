<?php

namespace App\Services;

use App\Domain\Input;
use App\Http\ApiException;
use Illuminate\Support\Facades\DB;
use PDO;

final class TaskClock
{
    public static function log(PDO $pdo, int $uid, array $logs): array
    {
        $paused = [];
        foreach ($logs as $log) {
            if (! is_array($log) || ! is_int($log['segundos'] ?? null)
                || ! in_array($log['origem'] ?? 'timer', ['timer', 'manual'], true)) {
                throw new ApiException(422, 'INVALID_TIME_LOG');
            }
            if (array_key_exists('id', $log)) {
                throw new ApiException(422, 'FORGED_LOG_ID');
            }
            Input::actor($log, $uid);
            Input::taskAccess($pdo, $log['tarefa_id'] ?? null, $uid);
            $task = (int) $log['tarefa_id'];
            $where = ['usuario_id' => $uid, 'tarefa_id' => $task];
            $row = DB::table('tarefa_participantes')->where($where)->lockForUpdate()->first();
            if (! $row) {
                throw new ApiException(409, 'TASK_CHANGED');
            }
            $timer = ($log['origem'] ?? '') === 'timer' && isset($log['fim_unix']);
            $seconds = Input::int($log['segundos'], $timer ? 0 : 1, 604800);
            // Clientes legados registravam ajustes sem sessão. Nunca compõem o saldo externo.
            if (($log['origem'] ?? '') === 'manual' || (! isset($log['inicio']) && ! isset($log['inicio_unix'])
                && ! isset($log['origem']) && ! $row->redmine_issue && $row->timer_status !== 'running')) {
                self::manual($where, $seconds, null);

                continue;
            }
            $start = strtotime($row->timer_last_start ?? '');
            $end = Input::int($log['fim_unix'] ?? $start + $seconds, 1, PHP_INT_MAX);
            if ($row->timer_status !== 'running' || ! $start || ($log['inicio'] ?? null) !== $row->timer_last_start
                || ($log['inicio_unix'] ?? null) !== $start || $end - $start !== $seconds || $end > time() + 300) {
                throw new ApiException(409, 'TASK_CHANGED');
            }
            self::stop($row, $end);
            $paused[$task] = true;
        }

        return $paused;
    }

    public static function stop(object $row, int $end): void
    {
        $where = ['usuario_id' => $row->usuario_id, 'tarefa_id' => $row->tarefa_id];
        $start = strtotime($row->timer_last_start ?? '');
        if (! $start || $end < $start) {
            throw new ApiException(409, 'TASK_CHANGED');
        }
        $issue = $row->redmine_issue && Redmine::active($row->usuario_id)
            && $start >= strtotime($row->redmine_inicio ?? '') - 300 ? $row->redmine_issue : null;
        for ($cursor = $start; $cursor < $end; $cursor = $next) {
            $next = min($end, strtotime('tomorrow', $cursor));
            DB::table('tarefa_time_logs')->insert($where + [
                'segundos' => $next - $cursor, 'data_log' => date('Y-m-d H:i:s', $cursor),
                'origem' => 'timer', 'redmine_issue' => $issue,
            ]);
        }
        DB::table('tarefa_participantes')->where($where)->update([
            'timer_status' => 'stopped', 'timer_last_start' => null,
            'tempo_pessoal' => $row->tempo_pessoal + $end - $start, 'versao_pessoal' => $row->versao_pessoal + 1,
        ]);
    }

    public static function manual(array $where, int $seconds, ?int $issue): void
    {
        DB::table('tarefa_time_logs')->insert($where + [
            'segundos' => $seconds, 'origem' => 'manual', 'data_log' => now(), 'redmine_issue' => $issue,
        ]);
    }

    private static function adjustBalance(array $where, int $issue, int $before, int $after): void
    {
        $logs = Redmine::pending($where)->where('redmine_issue', $issue)
            ->orderByDesc('data_log')->orderByDesc('id')->lockForUpdate()->get();
        if ($logs->sum('segundos') !== $before) {
            throw new ApiException(409, 'TASK_CHANGED');
        }
        if ($logs->contains(fn ($log) => $log->redmine_lancamento !== null)) {
            throw new ApiException(409, 'REDMINE_UNCERTAIN');
        }
        if ($after > $before) {
            self::manual($where, $after - $before, $issue);

            return;
        }

        $cut = $before - $after;
        $removed = [];
        foreach ($logs as $log) {
            if ($cut <= 0) {
                break;
            }
            $removed[] = $log->id;
            if ($cut < $log->segundos) {
                // Um novo ID invalida revisões abertas antes da correção do intervalo.
                DB::table('tarefa_time_logs')->insert($where + [
                    'segundos' => $log->segundos - $cut, 'data_log' => $log->data_log,
                    'origem' => $log->origem, 'redmine_issue' => $issue,
                ]);
            }
            $cut -= $log->segundos;
        }
        DB::table('tarefa_time_logs')->whereIntegerInRaw('id', $removed)->delete();
    }

    public static function edit(int $uid, array $task, bool $paused): void
    {
        if ($paused || (! isset($task['meu_timer_status']) && ! isset($task['meu_tempo']))) {
            return;
        }
        $where = ['usuario_id' => $uid, 'tarefa_id' => $task['id']];
        $query = DB::table('tarefa_participantes')->where($where);
        $row = $query->lockForUpdate()->first();
        if ($row->timer_status === 'running') {
            if (($task['meu_timer_status'] ?? '') !== 'stopped') {
                throw new ApiException(409, 'TASK_CHANGED');
            }
            self::stop($row, time());

            return;
        }
        if (($task['meu_timer_status'] ?? '') === 'running') {
            $start = isset($task['meu_inicio_unix']) ? Input::int($task['meu_inicio_unix'], 1, PHP_INT_MAX)
                : strtotime($task['meu_timer_last_start'] ?? '');
            if (! $start || $start > time() + 300 || $start < time() - 604800) {
                throw new ApiException(422, 'INVALID_TIMER');
            }
            foreach (DB::table('tarefa_participantes')->where('usuario_id', $uid)
                ->where('timer_status', 'running')->lockForUpdate()->get() as $other) {
                self::stop($other, $start);
            }
            $query->update(['timer_status' => 'running', 'timer_last_start' => date('Y-m-d H:i:s', $start),
                'versao_pessoal' => $row->versao_pessoal + 1]);
        } elseif (isset($task['meu_tempo']) && ! isset($task['meu_timer_status'])) {
            if (! isset($task['versao_pessoal']) && $row->versao_pessoal > 0) {
                throw new ApiException(409, 'TASK_CHANGED');
            }
            $seconds = Input::int($task['meu_tempo'], 0);
            $linked = $row->redmine_issue && Redmine::active($uid);
            if ($linked !== isset($task['saldo_anterior'])) {
                throw new ApiException(409, 'TASK_CHANGED');
            }
            if ($linked) {
                $before = Input::int($task['saldo_anterior'], 0);
                self::adjustBalance($where, $row->redmine_issue, $before, $seconds);
                $seconds += max(0, $row->tempo_pessoal - $before);
            }
            $query->update(['tempo_pessoal' => Input::int($seconds, 0), 'versao_pessoal' => $row->versao_pessoal + 1]);
        }
    }
}
