<?php
function axisFeedbackLimit(PDO $pdo, int $uid): void {
    // Account-scoped, durable across cookies and processes; called in feedback transaction.
    $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id=? FOR UPDATE');
    $lock->execute([$uid]);
    $stmt = $pdo->prepare('SELECT quantidade, TIMESTAMPDIFF(SECOND,inicio,NOW()) AS idade FROM feedback_limits WHERE usuario_id=? FOR UPDATE');
    $stmt->execute([$uid]);
    $row = $stmt->fetch();
    if ($row && (int)$row['idade'] < 3600 && (int)$row['quantidade'] >= 5) {
        header('Retry-After: '.max(1,3600-(int)$row['idade']));
        axisFail(429,'FEEDBACK_LIMIT');
    }
    if (!$row) $pdo->prepare('INSERT INTO feedback_limits (usuario_id,inicio,quantidade) VALUES (?,NOW(),1)')->execute([$uid]);
    elseif ((int)$row['idade'] >= 3600) $pdo->prepare('UPDATE feedback_limits SET inicio=NOW(),quantidade=1 WHERE usuario_id=?')->execute([$uid]);
    else $pdo->prepare('UPDATE feedback_limits SET quantidade=quantidade+1 WHERE usuario_id=?')->execute([$uid]);
}
