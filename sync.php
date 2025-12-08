<?php
header('Content-Type: application/json');
require 'db_connect.php';

$json = file_get_contents('php://input');
$dados = json_decode($json, true);

if (!$dados) {
    echo json_encode(['status' => 'empty']);
    exit;
}

try {
    $pdo->beginTransaction();

    // 1. DELEÇÕES
    if (!empty($dados['deletadas'])) {
        $ids = implode(',', array_map('intval', $dados['deletadas']));
        $pdo->exec("DELETE FROM tarefas WHERE id IN ($ids)");
    }

    // 2. INSERÇÕES (Novas)
    if (!empty($dados['novas'])) {
        $sqlInsert = "INSERT INTO tarefas (titulo, descricao, link, status) VALUES (:titulo, :descricao, :link, :status)";
        $stmt = $pdo->prepare($sqlInsert);

        foreach ($dados['novas'] as $t) {
            if (!empty($t['titulo'])) {
                $stmt->bindValue(':titulo', $t['titulo']);
                $stmt->bindValue(':descricao', $t['descricao'] ?? '');
                $stmt->bindValue(':link', $t['link'] ?? '');
                $stmt->bindValue(':status', $t['status'] ?? 'Pendente');
                $stmt->execute();
            }
        }
    }

    // 3. EDIÇÕES (Updates)
    if (!empty($dados['editadas'])) {
        $sqlUpdate = "UPDATE tarefas SET titulo = :titulo, descricao = :descricao, link = :link, status = :status WHERE id = :id";
        $stmt = $pdo->prepare($sqlUpdate);

        foreach ($dados['editadas'] as $t) {
            $stmt->bindValue(':titulo', $t['titulo']);
            $stmt->bindValue(':descricao', $t['descricao'] ?? '');
            $stmt->bindValue(':link', $t['link'] ?? '');
            $stmt->bindValue(':status', $t['status']);
            $stmt->bindValue(':id', $t['id']);
            $stmt->execute();
        }
    }

    $pdo->commit();
    echo json_encode(['status' => 'success']);

} catch (Exception $e) {
    $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>