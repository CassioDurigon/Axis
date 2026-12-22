<?php

namespace App\Services;

use App\Domain\Input;
use App\Domain\Participants;
use App\Domain\TaskOrder;
use App\Domain\TaskStatus;
use App\Http\ApiException;
use DomainException;
use Illuminate\Support\Facades\DB;
use PDO;

final class TaskSync
{
    private static function processarTags(PDO $pdo, int $usuario_id, int $tarefaId, array $tagIds): void
    {
        Input::taskAccess($pdo, $tarefaId, (int) $usuario_id);
        Input::list($tagIds, 50);
        $seen = [];
        foreach ($tagIds as $tagId) {
            $tagId = Input::int($tagId);
            if (isset($seen[$tagId])) {
                throw new ApiException(422, 'DUPLICATE_TAG');
            }
            $seen[$tagId] = true;
            Input::owned($pdo, 'tags', $tagId, (int) $usuario_id);
        }
        // 1. Remove vínculos anteriores DESTE usuário para esta tarefa
        // (Isso permite desmarcar tags no front)
        $stmtClean = $pdo->prepare('
        DELETE tt FROM tarefa_tags tt 
        JOIN tags tg ON tt.tag_id = tg.id 
        WHERE tt.tarefa_id = ? AND tg.usuario_id = ?
    ');
        $stmtClean->execute([$tarefaId, $usuario_id]);

        if (empty($tagIds) || ! is_array($tagIds)) {
            return;
        }

        // 2. Insere os novos vínculos
        // O SELECT verifica se a tag realmente pertence ao usuário (Segurança)
        $stmtLink = $pdo->prepare('
        INSERT INTO tarefa_tags (tarefa_id, tag_id) 
        SELECT ?, id FROM tags WHERE id = ? AND usuario_id = ?
    ');

        foreach ($tagIds as $tid) {
            $stmtLink->execute([$tarefaId, $tid, $usuario_id]);
        }
    }

    private static function formatarData(?string $data): ?string
    {
        if (empty($data)) {
            return null;
        }

        return str_replace('T', ' ', $data);
    }

    private static function atualizarParticipantes(PDO $pdo, int $tarefaId, array $participantes): void
    {
        $snapshot = Participants::validarParticipantes($pdo, (int) $tarefaId, $participantes);
        Participants::aplicarParticipantes($pdo, (int) $tarefaId, $snapshot);
    }

    // === PROCESSAMENTO ===

    // 1. Processar Logs de Tempo
    private static function processarTimeLogs(PDO $pdo, int $uid, array $logs): void
    {
        if (empty($logs)) {
            return;
        }
        $stmt = $pdo->prepare('INSERT INTO tarefa_time_logs (tarefa_id, usuario_id, segundos, data_log, origem) VALUES (?, ?, ?, NOW(), ?)');

        foreach ($logs as $log) {
            if (! is_array($log)) {
                throw new ApiException(422, 'INVALID_TIME_LOG');
            }
            Input::actor($log, (int) $uid);
            Input::taskAccess($pdo, $log['tarefa_id'] ?? null, (int) $uid);
            if (! is_int($log['segundos'] ?? null)) {
                throw new ApiException(422, 'INVALID_TIME_LOG');
            }
            Input::int($log['segundos'], 1, 604800);
            if (! in_array($log['origem'] ?? 'timer', ['timer', 'manual'], true)) {
                throw new ApiException(422, 'INVALID_TIME_LOG');
            }
            if (array_key_exists('id', $log)) {
                throw new ApiException(422, 'FORGED_LOG_ID');
            }

            $stmt->execute([$log['tarefa_id'], $uid, $log['segundos'], $log['origem'] ?? 'timer']);
        }
    }

    private static function processarNovas(PDO $pdo, int $uid, array $listaTarefas, array &$createdIds): array
    {
        if (empty($listaTarefas)) {
            return [];
        }
        $novosIds = [];

        $sqlInsert = 'INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo, data_conclusao) 
                  VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo, :data_conclusao)';
        $stmt = $pdo->prepare($sqlInsert);
        $stmtSelf = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao, prioridade_pessoal, tempo_pessoal, timer_status, timer_last_start) VALUES (?, ?, 'dono', ?, ?, ?, ?)");

        foreach ($listaTarefas as $t) {
            $t['prioridade'] = 1;
            $status = TaskStatus::resolveStatus($pdo, (int) $uid, $t['status']);
            $t['status'] = $status['nome'];
            $dataConclusao = $status['fechado'] ? date('Y-m-d H:i:s') : null;
            $stmt->execute([
                ':uid' => $uid,
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => self::formatarData($t['data_prazo'] ?? null),
                ':data_conclusao' => $dataConclusao,
            ]);
            $idGerado = $pdo->lastInsertId();
            if (! $idGerado) {
                continue;
            }
            $createdIds[] = (int) $idGerado;

            $tempo = isset($t['meu_tempo']) ? intval($t['meu_tempo']) : 0;
            $tStatus = isset($t['meu_timer_status']) ? $t['meu_timer_status'] : 'stopped';
            $tLast = isset($t['meu_timer_last_start']) ? self::formatarData($t['meu_timer_last_start']) : null;

            $stmtSelf->execute([$idGerado, $uid, $t['prioridade'], $tempo, $tStatus, $tLast]);

            if (array_key_exists('participantes', $t)) {
                self::atualizarParticipantes($pdo, $idGerado, $t['participantes']);
            }
            if (isset($t['tags_ids'])) {
                self::processarTags($pdo, $uid, $idGerado, $t['tags_ids']);
            }
            if (isset($t['idTemp'])) {
                $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
            }
        }

        return $novosIds;
    }

    private static function processarEdicoes(PDO $pdo, int $uid, array $listaTarefas, array &$statusUsers): void
    {
        if (empty($listaTarefas)) {
            return;
        }
        $stmtCheck = $pdo->prepare('SELECT t.*, t.usuario_id as dono_id, tp.permissao, tp.prioridade_pessoal, tp.tempo_pessoal, tp.timer_status, tp.timer_last_start FROM tarefas t LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ? WHERE t.id = ? FOR UPDATE');

        $stmtOwner = $pdo->prepare('UPDATE tarefas SET titulo = :titulo, status = :status, prioridade = :prioridade, descricao = :descricao, link = :link, data_prazo = :data_prazo, data_conclusao = :conclusao WHERE id = :id');

        $stmtPartUpdate = $pdo->prepare('UPDATE tarefa_participantes SET prioridade_pessoal = ?, tempo_pessoal = ?, timer_status = ?, timer_last_start = ? WHERE tarefa_id = ? AND usuario_id = ?');
        $stmtDesc = $pdo->prepare('UPDATE tarefas SET descricao = ? WHERE id = ?');
        $stmtStatus = $pdo->prepare('UPDATE tarefas SET status = ?, data_conclusao = ? WHERE id = ?');

        foreach ($listaTarefas as $t) {
            if (empty($t['id'])) {
                throw new DomainException('Tarefa inválida ou não permitida.');
            }
            $stmtCheck->execute([$uid, $t['id']]);
            $meta = $stmtCheck->fetch(PDO::FETCH_ASSOC);
            if (! $meta) {
                throw new DomainException('Tarefa inválida ou não permitida.');
            }

            Input::taskAccess($pdo, $t['id'], (int) $uid);
            $isOwner = ($meta['dono_id'] == $uid);
            $permissao = $meta['permissao'] ?? 'leitor';
            $status = TaskStatus::resolveStatus($pdo, (int) $meta['dono_id'], ($isOwner || $permissao === 'editor') ? ($t['status'] ?? $meta['status']) : $meta['status']);
            $previousStatus = TaskStatus::resolveStatus($pdo, (int) $meta['dono_id'], $meta['status']);
            if ($status['fechado'] !== $previousStatus['fechado']) {
                $statusUsers[(int) $meta['dono_id']] = true;
                $participants = $pdo->prepare('SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id=?');
                $participants->execute([$t['id']]);
                foreach ($participants->fetchAll(PDO::FETCH_COLUMN) as $participant) {
                    $statusUsers[(int) $participant] = true;
                }
            }
            $conclusao = $status['fechado'] ? ($meta['data_conclusao'] ?? date('Y-m-d H:i:s')) : null;
            if (isset($t['status']) && ($isOwner || $permissao === 'editor')) {
                $t['status'] = $status['nome'];
            }
            $snapshot = null;
            if (array_key_exists('participantes', $t)) {
                $snapshot = Participants::validarParticipantes($pdo, (int) $t['id'], $t['participantes']);
                if (! $isOwner) {
                    Participants::validarEdicaoParticipantes($pdo, (int) $t['id'], (int) $uid, $snapshot);
                }
            }

            if (array_intersect(['prioridade', 'meu_tempo', 'meu_timer_status', 'meu_timer_last_start'], array_keys($t))) {
                // Priority is managed by ordering; modal/timer payloads may be stale.
                $prio = $meta['prioridade_pessoal'];
                $tempo = $t['meu_tempo'] ?? $meta['tempo_pessoal'];
                $tStatus = $t['meu_timer_status'] ?? $meta['timer_status'];
                $tLast = array_key_exists('meu_timer_last_start', $t) ? self::formatarData($t['meu_timer_last_start']) : $meta['timer_last_start'];
                $stmtPartUpdate->execute([$prio, $tempo, $tStatus, $tLast, $t['id'], $uid]);
            }

            if (isset($t['tags_ids'])) {
                self::processarTags($pdo, $uid, $t['id'], $t['tags_ids']);
            }

            if ($isOwner) {
                $t = array_merge($meta, $t);
                $stmtOwner->execute([
                    ':titulo' => $t['titulo'],
                    ':status' => $t['status'],
                    ':conclusao' => $conclusao,
                    ':prioridade' => $t['prioridade'],
                    ':descricao' => $t['descricao'] ?? '',
                    ':link' => $t['link'] ?? '',
                    ':data_prazo' => self::formatarData($t['data_prazo'] ?? null),
                    ':id' => $t['id'],
                ]);
                if ($snapshot !== null) {
                    Participants::aplicarParticipantes($pdo, (int) $t['id'], $snapshot);
                }
            } else {
                if ($snapshot !== null) {
                    if (! array_key_exists((int) $uid, $snapshot['participantes'])) {
                        $pdo->prepare('DELETE FROM tarefa_participantes WHERE tarefa_id = ? AND usuario_id = ?')->execute([$t['id'], $uid]);
                    }
                }
                if ($permissao === 'editor') {
                    if (isset($t['descricao'])) {
                        $stmtDesc->execute([$t['descricao'], $t['id']]);
                    }
                    if (isset($t['status'])) {
                        $stmtStatus->execute([$t['status'], $conclusao, $t['id']]);
                    }
                }
            }
        }
    }

    private static function processarDelecoes(PDO $pdo, int $uid, array $listaIds): void
    {
        if (empty($listaIds)) {
            return;
        }
        $ids = [];
        foreach ($listaIds as $id) {
            $meta = Input::taskAccess($pdo, $id, (int) $uid);
            if ((int) $meta['dono_id'] !== (int) $uid) {
                throw new ApiException(403, 'TASK_FORBIDDEN');
            }
            $ids[] = Input::int($id);
        }
        if (empty($ids)) {
            return;
        }
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $params = array_values($ids);
        $params[] = $uid;
        $pdo->prepare("DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?")->execute($params);
    }

    public function apply(int $usuario_id, array $dados, ?string $key = null): array
    {
        Input::syncLimits($dados);
        if ($key !== null && ! preg_match('/\A[a-zA-Z0-9_-]{16,64}\z/', $key)) {
            throw new ApiException(422, 'INVALID_SYNC_ID');
        }
        foreach (['novas', 'editadas'] as $group) {
            foreach ($dados[$group] ?? [] as $task) {
                if (isset($task['link']) && $task['link'] !== '' && Input::httpUrl($task['link']) === null) {
                    throw new ApiException(422, 'INVALID_URL');
                }
            }
        }
        try {
            return DB::transaction(function () use ($usuario_id, $dados, $key) {
                $pdo = DB::connection()->getPdo();
                $createdIds = [];
                // Serialize edits against profile status renames/deletions of each owner.
                $owners = [(int) $usuario_id => true];
                $findOwner = $pdo->prepare('SELECT usuario_id FROM tarefas WHERE id=?');
                foreach ($dados['editadas'] ?? [] as $task) {
                    $findOwner->execute([$task['id']]);
                    if ($owner = $findOwner->fetchColumn()) {
                        $owners[(int) $owner] = true;
                    }
                }
                ksort($owners);
                $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id = ? FOR UPDATE');
                foreach ($owners as $owner => $_) {
                    $lock->execute([$owner]);
                }
                // O bloqueio do usuário serializa tentativas concorrentes, inclusive a primeira.
                if ($key !== null) {
                    $identity = ['usuario_id' => $usuario_id, 'sync_id' => $key];
                    $hash = hash('sha256', json_encode($dados, JSON_THROW_ON_ERROR));
                    $receipt = DB::table('sync_receipts')->where($identity)->lockForUpdate()->first();
                    if ($receipt) {
                        if ($receipt->payload_hash !== $hash) {
                            throw new ApiException(409, 'SYNC_ID_CONFLICT');
                        }

                        return [
                            'status' => 'success',
                            'novos_ids' => json_decode($receipt->novos_ids, true, flags: JSON_THROW_ON_ERROR),
                            'prioridades' => TaskOrder::currentPriorities($pdo, $usuario_id),
                        ];
                    }
                }
                TaskStatus::seedStatuses($pdo, (int) $usuario_id);
                $novosIdsMap = self::processarNovas($pdo, $usuario_id, $dados['novas'] ?? [], $createdIds);
                self::processarTimeLogs($pdo, $usuario_id, $dados['time_logs'] ?? []);
                $statusUsers = [];
                self::processarEdicoes($pdo, $usuario_id, $dados['editadas'] ?? [], $statusUsers);
                self::processarDelecoes($pdo, $usuario_id, $dados['deletadas'] ?? []);
                ksort($statusUsers);
                foreach ($statusUsers as $participant => $_) {
                    if ((int) $participant !== (int) $usuario_id) {
                        TaskOrder::prioritizeNewTasks($pdo, (int) $participant, []);
                    }
                }
                $priorities = TaskOrder::prioritizeNewTasks($pdo, (int) $usuario_id, $createdIds);

                if ($key !== null) {
                    DB::table('sync_receipts')->insert($identity + [
                        'payload_hash' => $hash,
                        'novos_ids' => json_encode($novosIdsMap, JSON_THROW_ON_ERROR),
                    ]);
                }

                return ['status' => 'success', 'novos_ids' => $novosIdsMap, 'prioridades' => $priorities];
            }, attempts: 3);
        } catch (DomainException) {
            throw new ApiException(422, 'INVALID_PARTICIPANTS');
        }
    }
}
