<?php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    die(json_encode(['error' => 'Não autorizado']));
}

$usuario_id = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // 1. Busca Dados Básicos e Alertas
    $stmtUser = $pdo->prepare("SELECT nome, foto_url, alertas_agenda FROM usuarios WHERE id = ?");
    $stmtUser->execute([$usuario_id]);
    $user = $stmtUser->fetch(PDO::FETCH_ASSOC);

    // 2. Busca Horários
    $stmtHorarios = $pdo->prepare("SELECT dia_semana, horario_inicio, horario_fim FROM horarios_trabalho WHERE usuario_id = ? ORDER BY dia_semana, horario_inicio");
    $stmtHorarios->execute([$usuario_id]);
    $horarios = $stmtHorarios->fetchAll(PDO::FETCH_ASSOC);
    foreach ($horarios as &$h) {
        $h['horario_inicio'] = substr($h['horario_inicio'], 0, 5);
        $h['horario_fim'] = substr($h['horario_fim'], 0, 5);
    }

    // 3. [NOVO] Busca Lembretes
    $stmtLembretes = $pdo->prepare("SELECT id, titulo, frequencia_valor, frequencia_tipo FROM lembretes WHERE usuario_id = ? ORDER BY id DESC");
    $stmtLembretes->execute([$usuario_id]);
    $lembretes = $stmtLembretes->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'nome' => $user['nome'],
        'foto' => $user['foto_url'],
        'alertas_agenda' => $user['alertas_agenda'] ?? '5',
        'horarios' => $horarios,
        'lembretes' => $lembretes // Retorna junto
    ]);
    exit;
}

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    try {
        $pdo->beginTransaction();

        // 1. Atualiza Usuário (Nome e Alertas)
        if (isset($data['nome'])) {
            $alertas = isset($data['alertas_agenda']) ? $data['alertas_agenda'] : '5';
            $alertas = preg_replace('/[^0-9,]/', '', $alertas);

            $stmt = $pdo->prepare("UPDATE usuarios SET nome = ?, alertas_agenda = ? WHERE id = ?");
            $stmt->execute([$data['nome'], $alertas, $usuario_id]);
        }

        // 2. Atualiza Horários (Limpa e Recria)
        if (isset($data['horarios']) && is_array($data['horarios'])) {
            $pdo->prepare("DELETE FROM horarios_trabalho WHERE usuario_id = ?")->execute([$usuario_id]);
            $stmtInsertH = $pdo->prepare("INSERT INTO horarios_trabalho (usuario_id, dia_semana, horario_inicio, horario_fim) VALUES (?, ?, ?, ?)");
            foreach ($data['horarios'] as $h) {
                $stmtInsertH->execute([$usuario_id, $h['dia_semana'], $h['horario_inicio'], $h['horario_fim']]);
            }
        }

        // 3. [NOVO] Atualiza Lembretes (Limpa e Recria)
        // Isso garante que a lista salva seja exatamente a que o usuário vê
        if (isset($data['lembretes']) && is_array($data['lembretes'])) {
            $pdo->prepare("DELETE FROM lembretes WHERE usuario_id = ?")->execute([$usuario_id]);

            $stmtInsertL = $pdo->prepare("INSERT INTO lembretes (usuario_id, titulo, frequencia_valor, frequencia_tipo, ultimo_disparo, ativo) VALUES (?, ?, ?, ?, NOW(), 1)");

            foreach ($data['lembretes'] as $l) {
                // Inserimos com NOW() para reiniciar o ciclo a partir do salvamento
                $stmtInsertL->execute([$usuario_id, $l['titulo'], $l['valor'], $l['tipo']]);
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