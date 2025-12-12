<?php
require 'db_connect.php';
header('Content-Type: application/json');

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Listar Lembretes
    $stmt = $pdo->query("SELECT * FROM lembretes WHERE ativo = 1 ORDER BY id DESC");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    // Novo Lembrete
    if (isset($data['action']) && $data['action'] === 'create') {
        $stmt = $pdo->prepare("INSERT INTO lembretes (titulo, frequencia_valor, frequencia_tipo, ultimo_disparo) VALUES (?, ?, ?, NOW())");
        $stmt->execute([$data['titulo'], $data['valor'], $data['tipo']]);
        echo json_encode(['status' => 'success', 'id' => $pdo->lastInsertId()]);
        exit;
    }

    // Atualizar "Último Disparo" (resetar o timer)
    if (isset($data['action']) && $data['action'] === 'update_time') {
        $stmt = $pdo->prepare("UPDATE lembretes SET ultimo_disparo = NOW() WHERE id = ?");
        $stmt->execute([$data['id']]);
        echo json_encode(['status' => 'success']);
        exit;
    }

    // Excluir (Desativar)
    if (isset($data['action']) && $data['action'] === 'delete') {
        $stmt = $pdo->prepare("UPDATE lembretes SET ativo = 0 WHERE id = ?");
        $stmt->execute([$data['id']]);
        echo json_encode(['status' => 'success']);
        exit;
    }
}