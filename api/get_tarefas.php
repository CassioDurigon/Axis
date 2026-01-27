<?php
// api/get_tarefas.php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode([]);
    exit;
}

$usuario_id = $_SESSION['user_id'];

try {
    // A mesma query poderosa do seu index.php
    $sql = "
        SELECT t.*, 
               u.nome AS dono_nome, 
               u.foto_url AS dono_foto,
               (t.usuario_id = ?) AS sou_dono
        FROM tarefas t
        JOIN usuarios u ON t.usuario_id = u.id
        LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE t.usuario_id = ? OR tp.usuario_id = ?
        GROUP BY t.id
        ORDER BY t.prioridade ASC, t.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([$usuario_id, $usuario_id, $usuario_id]);
    $tarefas = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Busca os participantes de cada tarefa para manter a estrutura igual
    foreach ($tarefas as &$t) {
        $stmtPart = $pdo->prepare("SELECT u.id, u.nome, u.foto_url FROM tarefa_participantes tp JOIN usuarios u ON tp.usuario_id = u.id WHERE tp.tarefa_id = ?");
        $stmtPart->execute([$t['id']]);
        $t['participantes'] = $stmtPart->fetchAll(PDO::FETCH_ASSOC);
    }

    echo json_encode($tarefas);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Erro ao buscar tarefas']);
}
?>