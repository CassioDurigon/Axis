<?php

namespace App\Domain;

use App\Http\ApiException;
use LogicException;
use PDO;

final class TaskStatus
{
    public static function statuses(PDO $pdo, int $uid): array
    {
        return self::catalogs($pdo, [$uid])[$uid] ?? [];
    }

    public static function catalogs(PDO $pdo, array $owners): array
    {
        $catalogs = [];
        foreach (array_chunk($owners, 500) as $ids) {
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $q = $pdo->prepare("SELECT s.usuario_id, s.id, s.nome, s.fechado, s.cor,
            EXISTS(SELECT 1 FROM tarefas t WHERE t.usuario_id=s.usuario_id AND t.status=s.nome) AS em_uso
            FROM usuario_status s WHERE s.usuario_id IN ($marks) ORDER BY s.ordem, s.id");
            $q->execute($ids);
            while ($row = $q->fetch(PDO::FETCH_ASSOC)) {
                $owner = $row['usuario_id'];
                unset($row['usuario_id']);
                $row['id'] = (int) $row['id'];
                $row['fechado'] = (bool) $row['fechado'];
                $row['em_uso'] = (bool) $row['em_uso'];
                $catalogs[$owner][] = $row;
            }
        }

        return $catalogs;
    }

    public static function seedStatuses(PDO $pdo, int $uid): void
    {
        // Caller owns the user's row lock (or has just inserted the user).
        if (! $pdo->inTransaction()) {
            throw new LogicException('Transaction required');
        }
        $hasStatuses = $pdo->prepare('SELECT 1 FROM usuario_status WHERE usuario_id=? LIMIT 1 FOR SHARE');
        $hasStatuses->execute([$uid]);
        if ($hasStatuses->fetchColumn()) {
            return;
        }
        $q = $pdo->prepare('INSERT INTO usuario_status (usuario_id,nome,fechado,ordem,cor) VALUES (?,?,?,?,?)');
        foreach (['Pendente', 'Em andamento', 'Aguardando terceiro', 'Concluída'] as $i => $name) {
            $q->execute([$uid, $name, (int) ($i === 3), $i, ['amarelo', 'azul', 'cinza', 'verde'][$i]]);
        }
    }

    public static function taskClosedSql(string $alias = 't'): string
    {
        // Internal aliases only; never pass input from a request.
        return "COALESCE((SELECT s.fechado FROM usuario_status s WHERE s.usuario_id=$alias.usuario_id AND s.nome=$alias.status), 0)";
    }

    public static function resolveStatus(PDO $pdo, int $owner, $name): array
    {
        Input::string($name, 50, false);
        $q = $pdo->prepare('SELECT nome,fechado FROM usuario_status WHERE usuario_id=? AND nome=? FOR SHARE');
        $q->execute([$owner, $name]);
        $s = $q->fetch(PDO::FETCH_ASSOC);
        if (! $s) {
            throw new ApiException(422, 'INVALID_TASK_STATUS');
        }

        return ['nome' => $s['nome'], 'fechado' => (bool) $s['fechado']];
    }

    public static function saveStatuses(PDO $pdo, int $uid, $rows): void
    {
        if (! $pdo->inTransaction()) {
            throw new LogicException('Transaction required');
        }
        Input::list($rows, 30);
        if (! $rows) {
            throw new ApiException(422, 'STATUS_OPEN_REQUIRED');
        }
        $current = array_column(self::statuses($pdo, $uid), null, 'id');
        $seen = [];
        $open = false;
        foreach ($rows as &$row) {
            if (! is_array($row)) {
                throw new ApiException(422, 'INVALID_STATUS');
            }
            Input::string($row['nome'] ?? null, 50, false);
            $row['nome'] = preg_replace('/^\s+|\s+$/u', '', $row['nome']);
            if ($row['nome'] === '' || preg_match('/[\p{Cc}\p{Cf}]/u', $row['nome'])) {
                throw new ApiException(422, 'INVALID_STATUS_NAME');
            }
            if (! is_bool($row['fechado'] ?? null)) {
                throw new ApiException(422, 'INVALID_STATUS');
            }
            $open = $open || ! $row['fechado'];
            if (isset($row['id'])) {
                $id = Input::int($row['id']);
                if (! isset($current[$id]) || isset($seen[$id])) {
                    throw new ApiException(422, 'INVALID_STATUS_ID');
                }
                $seen[$id] = true;
            }
            // Older clients may omit the color; preserve the saved selection.
            if (! array_key_exists('cor', $row)) {
                $row['cor'] = $current[$row['id'] ?? 0]['cor'] ?? 'azul';
            }
            if (! in_array($row['cor'], ['amarelo', 'azul', 'cinza', 'verde', 'rosa', 'roxo', 'laranja', 'turquesa'], true)) {
                throw new ApiException(422, 'INVALID_STATUS_COLOR');
            }
        }
        unset($row);
        if (! $open) {
            throw new ApiException(422, 'STATUS_OPEN_REQUIRED');
        }
        // Validate names with the same collation used by the unique index.
        $q = $pdo->prepare("SELECT COUNT(DISTINCT nome) FROM JSON_TABLE(?, '$[*]' COLUMNS (nome VARCHAR(50) COLLATE utf8mb4_0900_ai_ci PATH '$')) AS nomes");
        $q->execute([json_encode(array_column($rows, 'nome'), JSON_THROW_ON_ERROR)]);
        if ((int) $q->fetchColumn() !== count($rows)) {
            throw new ApiException(422, 'DUPLICATE_STATUS_NAME');
        }
        foreach ($current as $id => $old) {
            if (! isset($seen[$id])) {
                $q = $pdo->prepare('SELECT id FROM tarefas WHERE usuario_id=? AND status=? LIMIT 1 FOR UPDATE');
                $q->execute([$uid, $old['nome']]);
                if ($q->fetchColumn()) {
                    throw new ApiException(422, 'STATUS_IN_USE');
                }
                $pdo->prepare('DELETE FROM usuario_status WHERE id=? AND usuario_id=?')->execute([$id, $uid]);
            }
        }
        // Temporary unique names allow exchanging two labels in one save.
        foreach ($seen as $id => $_) {
            $pdo->prepare('UPDATE usuario_status SET nome=? WHERE id=? AND usuario_id=?')->execute(['__axis_'.bin2hex(random_bytes(12)), $id, $uid]);
        }
        $taskUpdates = [];
        foreach ($rows as $i => $row) {
            if (isset($row['id'])) {
                $old = $current[$row['id']];
                if ($old['nome'] !== $row['nome'] || $old['fechado'] !== $row['fechado']) {
                    $q = $pdo->prepare('SELECT id FROM tarefas WHERE usuario_id=? AND status=? FOR UPDATE');
                    $q->execute([$uid, $old['nome']]);
                    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $taskId) {
                        $taskUpdates[] = [$taskId, $row, $old];
                    }
                }
                $pdo->prepare('UPDATE usuario_status SET nome=?,fechado=?,ordem=?,cor=? WHERE id=? AND usuario_id=?')->execute([$row['nome'], (int) $row['fechado'], $i, $row['cor'], $row['id'], $uid]);
            } else {
                $pdo->prepare('INSERT INTO usuario_status (usuario_id,nome,fechado,ordem,cor) VALUES (?,?,?,?,?)')->execute([$uid, $row['nome'], (int) $row['fechado'], $i, $row['cor']]);
            }
        }
        $affected = [];
        foreach ($taskUpdates as [$taskId,$row,$old]) {
            $pdo->prepare('UPDATE tarefas SET status=?, versao=versao+1, data_conclusao=CASE WHEN ?=0 THEN NULL WHEN data_conclusao IS NULL THEN NOW() ELSE data_conclusao END WHERE id=?')->execute([$row['nome'], (int) $row['fechado'], $taskId]);
            if ($row['fechado'] !== $old['fechado']) {
                $affected[$uid] = true;
                $q = $pdo->prepare('SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id=?');
                $q->execute([$taskId]);
                foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $participant) {
                    $affected[(int) $participant] = true;
                }
            }
        }

        ksort($affected);
        foreach ($affected as $participant => $_) {
            TaskOrder::prioritizeNewTasks($pdo, (int) $participant, []);
        }
    }
}
