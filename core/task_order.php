<?php
require_once __DIR__.'/security.php';

// Called inside the creation transaction; newest task takes the first position.
function axisPrioritizeNewTasks(PDO $pdo, int $uid, array $createdIds): array {
    if (!$createdIds) return [];
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    $query = $pdo->prepare('SELECT tarefa_id FROM tarefa_participantes WHERE usuario_id = ? ORDER BY prioridade_pessoal, tarefa_id DESC FOR UPDATE');
    $query->execute([$uid]);
    $all = array_map('intval', $query->fetchAll(PDO::FETCH_COLUMN));
    $first = array_reverse(array_map('intval', $createdIds));
    if (array_diff($first, $all)) axisFail(403, 'INVALID_ORDER');
    $ordered = array_merge($first, array_values(array_diff($all, $first)));
    $update = $pdo->prepare('UPDATE tarefa_participantes SET prioridade_pessoal = ? WHERE usuario_id = ? AND tarefa_id = ?');
    $priorities = [];
    foreach ($ordered as $index => $id) {
        $update->execute([$index + 1, $uid, $id]);
        $priorities[$id] = $index + 1;
    }
    return $priorities;
}

function axisReorderTasks(PDO $pdo, int $uid, $requested): array {
    axisList($requested, 5000);
    $ids = array_map(fn($id) => axisInt($id), $requested);
    if (!$ids || count(array_unique($ids)) !== count($ids)) axisFail(422, 'INVALID_ORDER');
    try {
        $pdo->beginTransaction();
        $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id = ? FOR UPDATE');
        $lock->execute([$uid]);
        if (!$lock->fetchColumn()) axisFail(403, 'INVALID_ORDER');
        $query = $pdo->prepare('SELECT tarefa_id FROM tarefa_participantes WHERE usuario_id = ? ORDER BY prioridade_pessoal, tarefa_id DESC FOR UPDATE');
        $query->execute([$uid]);
        $all = array_map('intval', $query->fetchAll(PDO::FETCH_COLUMN));
        if (array_diff($ids, $all)) axisFail(403, 'INVALID_ORDER');
        // Occupy only the selected slots. Hidden tasks retain their positions.
        $selected = array_fill_keys($ids, true);
        $next = 0;
        foreach ($all as &$id) if (isset($selected[$id])) $id = $ids[$next++];
        unset($id);
        $update = $pdo->prepare('UPDATE tarefa_participantes SET prioridade_pessoal = ? WHERE usuario_id = ? AND tarefa_id = ?');
        $priorities = [];
        foreach ($all as $position => $id) {
            $update->execute([$position + 1, $uid, $id]);
            $priorities[$id] = $position + 1;
        }
        $pdo->commit();
        return $priorities;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
