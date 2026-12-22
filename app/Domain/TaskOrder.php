<?php

namespace App\Domain;

use App\Http\ApiException;
use Illuminate\Support\Facades\DB;
use LogicException;
use PDO;

final class TaskOrder
{
    // Only completed tasks are excluded, regardless of the client's filters.
    public static function activeTaskIds(PDO $pdo, int $uid): array
    {
        if (! $pdo->inTransaction()) {
            throw new LogicException('Transaction required');
        }
        // Legacy owner tasks can be visible without a participant row. Match the
        // read API's access rule and create only this owner's missing personal data.
        $rows = self::activeRows($pdo, $uid);
        $insert = $pdo->prepare("INSERT INTO tarefa_participantes
        (tarefa_id, usuario_id, permissao, prioridade_pessoal) VALUES (?, ?, 'dono', ?)");
        foreach ($rows as $row) {
            if ($row['tarefa_id'] === null) {
                $insert->execute([$row['id'], $uid, $row['position']]);
            }
        }

        return array_map('intval', array_column($rows, 'id'));
    }

    public static function currentPriorities(PDO $pdo, int $uid): array
    {
        return array_column(self::activeRows($pdo, $uid), 'position', 'id');
    }

    private static function activeRows(PDO $pdo, int $uid): array
    {
        $closed = TaskStatus::taskClosedSql();
        $query = $pdo->prepare("SELECT t.id, tp.tarefa_id,
            COALESCE(tp.prioridade_pessoal, t.prioridade) AS position
        FROM tarefas t
        LEFT JOIN tarefa_participantes tp ON tp.tarefa_id = t.id AND tp.usuario_id = ?
        WHERE (t.usuario_id = ? OR tp.tarefa_id IS NOT NULL) AND $closed = 0
        ORDER BY position, t.id DESC FOR UPDATE");
        $query->execute([$uid, $uid]);

        return $query->fetchAll(PDO::FETCH_ASSOC);
    }

    public static function writeTaskOrder(PDO $pdo, int $uid, array $ordered): array
    {
        if (! $pdo->inTransaction()) {
            throw new LogicException('Transaction required');
        }
        // A posição no JSON já é a prioridade. Atualiza só o que mudou em uma ida ao banco.
        if (! $ordered) {
            return [];
        }
        $update = $pdo->prepare("UPDATE tarefa_participantes tp
        JOIN JSON_TABLE(?, '$[*]' COLUMNS (pos FOR ORDINALITY, task_id INT PATH '$')) AS new_order
          ON new_order.task_id = tp.tarefa_id
        SET tp.prioridade_pessoal = new_order.pos
        WHERE tp.usuario_id = ? AND NOT (tp.prioridade_pessoal <=> new_order.pos)");
        $update->execute([json_encode(array_values($ordered), JSON_THROW_ON_ERROR), $uid]);
        $priorities = array_combine($ordered, range(1, count($ordered)));

        return $priorities;
    }

    // Called inside sync's transaction, including completion/reopening and creation.
    public static function prioritizeNewTasks(PDO $pdo, int $uid, array $createdIds): array
    {
        if (! $pdo->inTransaction()) {
            throw new LogicException('Transaction required');
        }
        $all = self::activeTaskIds($pdo, $uid);
        // A task may be created already completed, or completed in the same sync.
        $first = array_values(array_intersect(array_reverse(array_map('intval', $createdIds)), $all));
        $ordered = array_merge($first, array_values(array_diff($all, $first)));

        return self::writeTaskOrder($pdo, $uid, $ordered);
    }

    public static function reorderTasks(PDO $pdo, int $uid, $requested): array
    {
        Input::list($requested, 5000);
        $ids = array_map(fn ($id) => Input::int($id), $requested);
        if (! $ids || count(array_unique($ids)) !== count($ids)) {
            throw new ApiException(422, 'INVALID_ORDER');
        }

        return DB::transaction(function () use ($pdo, $uid, $ids) {
            $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id = ? FOR UPDATE');
            $lock->execute([$uid]);
            if (! $lock->fetchColumn()) {
                throw new ApiException(403, 'INVALID_ORDER');
            }
            $all = self::activeTaskIds($pdo, $uid);
            if (array_diff($ids, $all)) {
                throw new ApiException(403, 'INVALID_ORDER');
            }
            // Occupy only the selected slots. Hidden tasks retain their positions.
            $selected = array_fill_keys($ids, true);
            $next = 0;
            foreach ($all as &$id) {
                if (isset($selected[$id])) {
                    $id = $ids[$next++];
                }
            }
            unset($id);

            return self::writeTaskOrder($pdo, $uid, $all);
        });
    }
}
