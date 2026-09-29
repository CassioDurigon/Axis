<?php
require_once __DIR__.'/security.php';

function axisStatuses(PDO $pdo, int $uid): array {
    $q = $pdo->prepare('SELECT s.id,s.nome,s.fechado,s.cor, EXISTS(SELECT 1 FROM tarefas t WHERE t.usuario_id=s.usuario_id AND t.status=s.nome) AS em_uso FROM usuario_status s WHERE s.usuario_id=? ORDER BY s.ordem,s.id');
    $q->execute([$uid]);
    return array_map(function ($s) { $s['id'] = (int)$s['id']; $s['fechado'] = (bool)$s['fechado']; $s['em_uso'] = (bool)$s['em_uso']; return $s; }, $q->fetchAll(PDO::FETCH_ASSOC));
}

function axisSeedStatuses(PDO $pdo, int $uid): void {
    // Caller owns the user's row lock (or has just inserted the user).
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    if (axisStatuses($pdo,$uid)) return;
    $q = $pdo->prepare('INSERT INTO usuario_status (usuario_id,nome,fechado,ordem,cor) VALUES (?,?,?,?,?)');
    foreach (['Pendente','Em andamento','Aguardando terceiro','Concluída'] as $i=>$name) $q->execute([$uid,$name,(int)($i===3),$i,['amarelo','azul','cinza','verde'][$i]]);
}

function axisTaskClosedSql(string $alias = 't'): string {
    // Internal aliases only; never pass input from a request.
    return "COALESCE((SELECT s.fechado FROM usuario_status s WHERE s.usuario_id=$alias.usuario_id AND s.nome=$alias.status), 0)";
}

function axisResolveStatus(PDO $pdo, int $owner, $name): array {
    axisString($name,50,false);
    $q = $pdo->prepare('SELECT nome,fechado FROM usuario_status WHERE usuario_id=? AND nome=? FOR SHARE');
    $q->execute([$owner,$name]);
    $s = $q->fetch(PDO::FETCH_ASSOC);
    if (!$s) axisFail(422,'INVALID_TASK_STATUS');
    return ['nome'=>$s['nome'],'fechado'=>(bool)$s['fechado']];
}

function axisAttachStatuses(PDO $pdo, array &$tasks): void {
    $owners = [];
    foreach ($tasks as &$task) {
        $owner = (int)$task['usuario_id'];
        if (!isset($owners[$owner])) $owners[$owner] = axisStatuses($pdo,$owner);
        $task['status_disponiveis'] = $owners[$owner];
        $task['status_fechado'] = false;
        foreach ($owners[$owner] as $s) if ($s['nome'] === $task['status']) $task['status_fechado'] = $s['fechado'];
    }
}

function axisSaveStatuses(PDO $pdo, int $uid, $rows): void {
    if (!$pdo->inTransaction()) throw new LogicException('Transaction required');
    axisList($rows,30);
    if (!$rows) axisFail(422,'STATUS_OPEN_REQUIRED');
    $current = array_column(axisStatuses($pdo,$uid),null,'id');
    $seen = []; $open = false;
    foreach ($rows as &$row) {
        if (!is_array($row)) axisFail(422,'INVALID_STATUS');
        axisString($row['nome'] ?? null,50,false);
        $row['nome'] = preg_replace('/^\s+|\s+$/u','',$row['nome']);
        if ($row['nome'] === '' || preg_match('/[\p{Cc}\p{Cf}]/u',$row['nome'])) axisFail(422,'INVALID_STATUS_NAME');
        if (!is_bool($row['fechado'] ?? null)) axisFail(422,'INVALID_STATUS');
        $open = $open || !$row['fechado'];
        if (isset($row['id'])) {
            $id = axisInt($row['id']);
            if (!isset($current[$id]) || isset($seen[$id])) axisFail(422,'INVALID_STATUS_ID');
            $seen[$id] = true;
        }
        // Older clients may omit the color; preserve the saved selection.
        if (!array_key_exists('cor',$row)) $row['cor'] = $current[$row['id'] ?? 0]['cor'] ?? 'azul';
        if (!in_array($row['cor'],['amarelo','azul','cinza','verde','rosa','roxo','laranja','turquesa'],true)) axisFail(422,'INVALID_STATUS_COLOR');
    }
    unset($row);
    if (!$open) axisFail(422,'STATUS_OPEN_REQUIRED');
    // Validate names with the same collation used by the unique index.
    foreach ($rows as $i=>$row) foreach (array_slice($rows,0,$i) as $other) {
        $q = $pdo->prepare('SELECT CONVERT(? USING utf8mb4) COLLATE utf8mb4_0900_ai_ci = CONVERT(? USING utf8mb4) COLLATE utf8mb4_0900_ai_ci');
        $q->execute([$row['nome'],$other['nome']]);
        if ($q->fetchColumn()) axisFail(422,'DUPLICATE_STATUS_NAME');
    }
    foreach ($current as $id=>$old) if (!isset($seen[$id])) {
        $q = $pdo->prepare('SELECT id FROM tarefas WHERE usuario_id=? AND status=? LIMIT 1 FOR UPDATE');
        $q->execute([$uid,$old['nome']]);
        if ($q->fetchColumn()) axisFail(422,'STATUS_IN_USE');
        $pdo->prepare('DELETE FROM usuario_status WHERE id=? AND usuario_id=?')->execute([$id,$uid]);
    }
    // Temporary unique names allow exchanging two labels in one save.
    foreach ($seen as $id=>$_) $pdo->prepare('UPDATE usuario_status SET nome=? WHERE id=? AND usuario_id=?')->execute(['__axis_'.bin2hex(random_bytes(12)),$id,$uid]);
    $taskUpdates = [];
    foreach ($rows as $i=>$row) {
        if (isset($row['id'])) {
            $old = $current[$row['id']];
            $q = $pdo->prepare('SELECT id FROM tarefas WHERE usuario_id=? AND status=? FOR UPDATE');
            $q->execute([$uid,$old['nome']]);
            foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $taskId) $taskUpdates[] = [$taskId,$row,$old];
            $pdo->prepare('UPDATE usuario_status SET nome=?,fechado=?,ordem=?,cor=? WHERE id=? AND usuario_id=?')->execute([$row['nome'],(int)$row['fechado'],$i,$row['cor'],$row['id'],$uid]);
        } else $pdo->prepare('INSERT INTO usuario_status (usuario_id,nome,fechado,ordem,cor) VALUES (?,?,?,?,?)')->execute([$uid,$row['nome'],(int)$row['fechado'],$i,$row['cor']]);
    }
    $affected = [$uid=>true];
    foreach ($taskUpdates as [$taskId,$row,$old]) {
        $pdo->prepare('UPDATE tarefas SET status=?, data_conclusao=CASE WHEN ?=0 THEN NULL WHEN data_conclusao IS NULL THEN NOW() ELSE data_conclusao END WHERE id=?')->execute([$row['nome'],(int)$row['fechado'],$taskId]);
        if ($row['fechado'] !== $old['fechado']) {
            $q = $pdo->prepare('SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id=?'); $q->execute([$taskId]);
            foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $participant) $affected[(int)$participant] = true;
        }
    }
    require_once __DIR__.'/task_order.php';
    ksort($affected);
    foreach ($affected as $participant=>$_) axisPrioritizeNewTasks($pdo,(int)$participant,[]);
}
