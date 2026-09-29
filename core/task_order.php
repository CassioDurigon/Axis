<?php
require_once __DIR__.'/security.php';
require_once __DIR__.'/task_status.php';

// Only completed tasks are excluded, regardless of the client's filters.
function axisActiveTaskIds(PDO $pdo, int $uid): array {
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    // Legacy owner tasks can be visible without a participant row. Match the
    // read API's access rule and create only this owner's missing personal data.
    $closed = axisTaskClosedSql();
    $query = $pdo->prepare("SELECT t.id, tp.tarefa_id,
            COALESCE(tp.prioridade_pessoal, t.prioridade) AS position
        FROM tarefas t
        LEFT JOIN tarefa_participantes tp ON tp.tarefa_id = t.id AND tp.usuario_id = ?
        WHERE (t.usuario_id = ? OR tp.tarefa_id IS NOT NULL) AND $closed = 0
        ORDER BY position, t.id DESC FOR UPDATE");
    $query->execute([$uid, $uid]);
    $rows = $query->fetchAll(PDO::FETCH_ASSOC);
    $insert = $pdo->prepare("INSERT INTO tarefa_participantes
        (tarefa_id, usuario_id, permissao, prioridade_pessoal) VALUES (?, ?, 'dono', ?)");
    foreach ($rows as $row) {
        if ($row['tarefa_id'] === null) $insert->execute([$row['id'], $uid, $row['position']]);
    }
    return array_map('intval', array_column($rows, 'id'));
}

function axisWriteTaskOrder(PDO $pdo, int $uid, array $ordered): array {
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    $update = $pdo->prepare('UPDATE tarefa_participantes SET prioridade_pessoal = ? WHERE usuario_id = ? AND tarefa_id = ?');
    $priorities = [];
    foreach ($ordered as $index => $id) {
        $update->execute([$index + 1, $uid, $id]);
        $priorities[$id] = $index + 1;
    }
    return $priorities;
}

// Called inside sync's transaction, including completion/reopening and creation.
function axisPrioritizeNewTasks(PDO $pdo, int $uid, array $createdIds): array {
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    $all = axisActiveTaskIds($pdo, $uid);
    // A task may be created already completed, or completed in the same sync.
    $first = array_values(array_intersect(array_reverse(array_map('intval', $createdIds)), $all));
    $ordered = array_merge($first, array_values(array_diff($all, $first)));
    return axisWriteTaskOrder($pdo, $uid, $ordered);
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
        $all = axisActiveTaskIds($pdo, $uid);
        if (array_diff($ids, $all)) axisFail(403, 'INVALID_ORDER');
        // Occupy only the selected slots. Hidden tasks retain their positions.
        $selected = array_fill_keys($ids, true);
        $next = 0;
        foreach ($all as &$id) if (isset($selected[$id])) $id = $ids[$next++];
        unset($id);
        $priorities = axisWriteTaskOrder($pdo, $uid, $all);
        $pdo->commit();
        return $priorities;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
