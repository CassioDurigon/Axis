<?php

namespace App\Services;

use App\Domain\TaskStatus;
use Illuminate\Support\Facades\DB;
use PDO;

final class TaskList
{
    public function forUser(int $uid): array
    {
        $pdo = DB::connection()->getPdo();
        $active = Redmine::active($uid);
        $balances = $active ? DB::table('tarefa_time_logs')->where('usuario_id', $uid)
            ->whereNotNull('tarefa_id')->whereNotNull('redmine_issue')->groupBy('tarefa_id', 'redmine_issue')
            ->selectRaw('tarefa_id, redmine_issue, SUM(segundos) AS saldo, MAX(id) AS ultimo')->get()->keyBy('tarefa_id') : [];
        $tags = DB::table('tags')->where('usuario_id', $uid)->orderBy('nome')->get(['id', 'nome', 'cor']);
        $query = $pdo->prepare("
            SELECT t.*, u.nome AS dono_nome, u.foto_url AS dono_foto,
                (t.usuario_id = ?) AS sou_dono, tp.permissao AS minha_permissao,
                COALESCE(tp.prioridade_pessoal, t.prioridade) AS prioridade_exibicao,
                COALESCE(tp.tempo_pessoal, 0) AS meu_tempo,
                tp.redmine_issue, tp.versao_pessoal,
                COALESCE(tp.timer_status, 'stopped') AS meu_timer_status,
                tp.timer_last_start AS meu_timer_last_start
            FROM tarefas t
            JOIN usuarios u ON t.usuario_id = u.id
            LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ?
            WHERE t.usuario_id = ? OR tp.tarefa_id IS NOT NULL
            ORDER BY prioridade_exibicao ASC, t.id DESC
        ");
        $query->execute([$uid, $uid, $uid]);
        $tasks = $query->fetchAll(PDO::FETCH_ASSOC);
        $owners = array_unique([$uid, ...array_column($tasks, 'usuario_id')]);
        $catalogs = TaskStatus::catalogs($pdo, $owners);

        // A consulta periódica e o HTML inicial usam os mesmos lotes, sem consultas por tarefa.
        foreach (array_chunk(array_column($tasks, 'id'), 500) as $batch => $ids) {
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $people = $pdo->prepare("SELECT tp.tarefa_id, u.id, u.nome, u.foto_url, tp.permissao
                FROM tarefa_participantes tp JOIN usuarios u ON tp.usuario_id = u.id
                WHERE tp.tarefa_id IN ($marks)");
            $people->execute($ids);
            $participants = $people->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);
            $links = $pdo->prepare("SELECT tt.tarefa_id, tg.id, tg.nome, tg.cor
                FROM tarefa_tags tt JOIN tags tg ON tt.tag_id = tg.id
                WHERE tg.usuario_id = ? AND tt.tarefa_id IN ($marks)");
            $links->execute([$uid, ...$ids]);
            $personal = $links->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);

            foreach ($ids as $offset => $id) {
                $task = &$tasks[$batch * 500 + $offset];
                if ($task['meu_timer_last_start']) {
                    $task['meu_inicio_unix'] = strtotime($task['meu_timer_last_start']);
                }
                if ($active && $task['redmine_issue']) {
                    $balance = $balances[$id] ?? null;
                    $task['redmine_ultimo'] = $balance?->ultimo;
                    $task['redmine_saldo'] = $balance?->redmine_issue === $task['redmine_issue'] ? (int) $balance->saldo : 0;
                } else {
                    unset($task['redmine_issue']);
                }
                $task['participantes'] = $participants[$id] ?? [];
                $task['tags'] = $personal[$id] ?? [];
                $options = $catalogs[$task['usuario_id']] ?? [];
                if (! $task['sou_dono']) {
                    $task['status_disponiveis'] = $options;
                }
                $task['status_fechado'] = false;
                foreach ($options as $status) {
                    if ($status['nome'] === $task['status']) {
                        $task['status_fechado'] = $status['fechado'];
                        break;
                    }
                }
                unset($task);
            }
        }

        return ['tarefas' => $tasks, 'statuses' => $catalogs[$uid] ?? [], 'user_tags' => $tags, 'redmine' => $active];
    }
}
