<?php
require 'db_connect.php';

require 'session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    die(json_encode(['error' => 'Não autorizado']));
}

$usuario_id = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // CORREÇÃO: Filtra por usuario_id
    $stmt = $pdo->prepare("SELECT * FROM lembretes WHERE usuario_id = ? ORDER BY id DESC");
    $stmt->execute([$usuario_id]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    // Novo Lembrete
    if (isset($data['action']) && $data['action'] === 'create') {
        // CORREÇÃO: Insere usuario_id
        $stmt = $pdo->prepare("INSERT INTO lembretes (usuario_id, titulo, frequencia_valor, frequencia_tipo, ultimo_disparo) VALUES (?, ?, ?, ?, NOW())");
        $stmt->execute([$usuario_id, $data['titulo'], $data['valor'], $data['tipo']]);
        echo json_encode(['status' => 'success', 'id' => $pdo->lastInsertId()]);
        exit;
    }

    // Atualizar Tempo
    if (isset($data['action']) && $data['action'] === 'update_time') {
        // CORREÇÃO: Verifica dono
        $stmt = $pdo->prepare("UPDATE lembretes SET ultimo_disparo = NOW() WHERE id = ? AND usuario_id = ?");
        $stmt->execute([$data['id'], $usuario_id]);
        echo json_encode(['status' => 'success']);
        exit;
    }

    // Excluir
    if (isset($data['action']) && $data['action'] === 'delete') {
        // CORREÇÃO: Verifica dono ao deletar
        $stmt = $pdo->prepare("DELETE FROM lembretes WHERE id = ? AND usuario_id = ?");
        $stmt->execute([$data['id'], $usuario_id]);
        echo json_encode(['status' => 'success']);
        exit;
    }
}
?>