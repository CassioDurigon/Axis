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
    // CORREÇÃO: Busca foto_url também
    $stmtUser = $pdo->prepare("SELECT nome, foto_url FROM usuarios WHERE id = ?");
    $stmtUser->execute([$usuario_id]);
    $user = $stmtUser->fetch(PDO::FETCH_ASSOC);

    // Busca horários detalhados
    $stmtHorarios = $pdo->prepare("SELECT dia_semana, horario_inicio, horario_fim FROM horarios_trabalho WHERE usuario_id = ? ORDER BY dia_semana, horario_inicio");
    $stmtHorarios->execute([$usuario_id]);
    $horarios = $stmtHorarios->fetchAll(PDO::FETCH_ASSOC);

    // Formata HH:MM
    foreach ($horarios as &$h) {
        $h['horario_inicio'] = substr($h['horario_inicio'], 0, 5);
        $h['horario_fim'] = substr($h['horario_fim'], 0, 5);
    }

    // Retorna foto_url no JSON
    echo json_encode([
        'nome' => $user['nome'], 
        'foto' => $user['foto_url'], 
        'horarios' => $horarios
    ]);
    exit;
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    try {
        $pdo->beginTransaction();

        // Atualiza Nome (Não atualizamos foto aqui, pois vem do Google)
        if (isset($data['nome'])) {
            $stmt = $pdo->prepare("UPDATE usuarios SET nome = ? WHERE id = ?");
            $stmt->execute([$data['nome'], $usuario_id]);
        }

        // Atualiza Horários
        if (isset($data['horarios']) && is_array($data['horarios'])) {
            $pdo->prepare("DELETE FROM horarios_trabalho WHERE usuario_id = ?")->execute([$usuario_id]);
            
            $stmtInsert = $pdo->prepare("INSERT INTO horarios_trabalho (usuario_id, dia_semana, horario_inicio, horario_fim) VALUES (?, ?, ?, ?)");
            
            foreach ($data['horarios'] as $h) {
                $stmtInsert->execute([$usuario_id, $h['dia_semana'], $h['horario_inicio'], $h['horario_fim']]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
    }
    exit;
}
?>