<?php
require '../config/db_connect.php';
require '../config/session_config.php';
axisGuard(['GET','POST']);
header('Content-Type: application/json; charset=utf-8');
$uid = (int)$_SESSION['user_id'];
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare('SELECT * FROM lembretes WHERE usuario_id=? ORDER BY id DESC');
    $stmt->execute([$uid]);
    exit(json_encode($stmt->fetchAll()));
}
$data = axisJson();
axisActor($data, $uid);
$action = $data['action'] ?? null;
if (!in_array($action, ['create','update_time','delete'], true)) axisFail(422,'INVALID_ACTION');
if ($action === 'create') axisReminder($data);
else axisInt($data['id'] ?? null);
$pdo->beginTransaction();
// Serialize quota checks with profile writes for the same account.
$lock = $pdo->prepare('SELECT id FROM usuarios WHERE id=? FOR UPDATE');
$lock->execute([$uid]);
if ($action === 'create') {
    $count = $pdo->prepare('SELECT COUNT(*) FROM lembretes WHERE usuario_id=?');
    $count->execute([$uid]);
    if ((int)$count->fetchColumn() >= 100) axisFail(422,'REMINDER_LIMIT');
    $pdo->prepare('INSERT INTO lembretes (usuario_id,titulo,frequencia_valor,frequencia_tipo,ultimo_disparo) VALUES (?,?,?,?,NOW())')
        ->execute([$uid,$data['titulo'],$data['valor'],$data['tipo']]);
    $id = $pdo->lastInsertId();
} else {
    axisOwned($pdo,'lembretes',$data['id'],$uid);
    $sql = $action === 'delete' ? 'DELETE FROM lembretes WHERE id=? AND usuario_id=?' : 'UPDATE lembretes SET ultimo_disparo=NOW() WHERE id=? AND usuario_id=?';
    $pdo->prepare($sql)->execute([$data['id'],$uid]);
}
$pdo->commit();
echo json_encode(['status'=>'success','id'=>$id ?? $data['id']]);
