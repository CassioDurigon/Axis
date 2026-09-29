<?php
require '../config/db_connect.php';
require_once '../core/task_status.php';
require '../config/session_config.php';

header('Content-Type: application/json');
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    die(json_encode(['error' => 'Não autorizado']));
}

$usuario_id = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];
axisGuard(['GET','POST','DELETE']);

if ($method === 'DELETE') {
    header('Cache-Control: no-store');
    $data = axisJson();
    if (!is_array($data) || ($data['confirmacao'] ?? null) !== 'EXCLUIR') {
        http_response_code(400);
        exit(json_encode(['error' => 'Digite EXCLUIR para confirmar.']));
    }
    require_once '../core/excluir_conta.php';
    try {
        excluirConta($pdo, (int) $usuario_id);
    } catch (Throwable $e) {
        axisError($e);
    }
    axisInvalidateSession();
    echo json_encode(['status' => 'success']);
    exit;
}

if ($method === 'GET') {
    // ... (Queries de User e Horarios mantidas) ...
    $stmtUser = $pdo->prepare("SELECT nome, foto_url, alertas_agenda FROM usuarios WHERE id = ?");
    $stmtUser->execute([$usuario_id]);
    $user = $stmtUser->fetch(PDO::FETCH_ASSOC);

    $stmtHorarios = $pdo->prepare("SELECT dia_semana, horario_inicio, horario_fim FROM horarios_trabalho WHERE usuario_id = ? ORDER BY dia_semana, horario_inicio");
    $stmtHorarios->execute([$usuario_id]);
    $horarios = $stmtHorarios->fetchAll(PDO::FETCH_ASSOC);
    foreach ($horarios as &$h) {
        $h['horario_inicio'] = substr($h['horario_inicio'], 0, 5);
        $h['horario_fim'] = substr($h['horario_fim'], 0, 5);
    }

    // Busca Lembretes
    $stmtLembretes = $pdo->prepare("SELECT id, titulo, frequencia_valor, frequencia_tipo FROM lembretes WHERE usuario_id = ? ORDER BY id DESC");
    $stmtLembretes->execute([$usuario_id]);
    $lembretes = $stmtLembretes->fetchAll(PDO::FETCH_ASSOC);

    // [NOVO] Busca Tags
    $stmtTags = $pdo->prepare("SELECT id, nome, cor FROM tags WHERE usuario_id = ? ORDER BY nome ASC");
    $stmtTags->execute([$usuario_id]);
    $tags = $stmtTags->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'nome' => $user['nome'],
        'foto' => $user['foto_url'],
        'alertas_agenda' => $user['alertas_agenda'] ?? '',
        'horarios' => $horarios,
        'lembretes' => $lembretes,
        'statuses' => axisStatuses($pdo,(int)$usuario_id),
        'tags' => $tags
    ]);
    exit;
}

if ($method === 'POST') {
    $data = axisJson();
    require_once '../core/output.php';
    require_once '../core/input_limits.php';
    axisProfileLimits($data);
    foreach (($data['tags'] ?? []) as $tag) {
        if (!axisHexColor($tag['cor'] ?? null)) {
            http_response_code(422);
            exit(json_encode(['status' => 'error', 'message' => 'Cor inválida. Use #RGB ou #RRGGBB.']));
        }
    }

    try {
        $pdo->beginTransaction();
        $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id=? FOR UPDATE');
        $lock->execute([$usuario_id]);

        if (array_key_exists('statuses',$data)) axisSaveStatuses($pdo,(int)$usuario_id,$data['statuses']);

        // 1. Atualiza Usuário
        if (isset($data['nome'])) {
            $alertas = isset($data['alertas_agenda']) ? $data['alertas_agenda'] : '';
            $alertas = preg_replace('/[^0-9,]/', '', $alertas);
            $stmt = $pdo->prepare("UPDATE usuarios SET nome = ?, alertas_agenda = ? WHERE id = ?");
            $stmt->execute([$data['nome'], $alertas, $usuario_id]);
        }

        // 2. Atualiza Horários (Delete All + Insert - Seguro pois não tem FK externa importante)
        if (isset($data['horarios']) && is_array($data['horarios'])) {
            $pdo->prepare("DELETE FROM horarios_trabalho WHERE usuario_id = ?")->execute([$usuario_id]);
            $stmtInsertH = $pdo->prepare("INSERT INTO horarios_trabalho (usuario_id, dia_semana, horario_inicio, horario_fim) VALUES (?, ?, ?, ?)");
            foreach ($data['horarios'] as $h) {
                $stmtInsertH->execute([$usuario_id, $h['dia_semana'], $h['horario_inicio'], $h['horario_fim']]);
            }
        }

        // 3. Atualiza Lembretes (Delete All + Insert)
        if (isset($data['lembretes']) && is_array($data['lembretes'])) {
            $pdo->prepare("DELETE FROM lembretes WHERE usuario_id = ?")->execute([$usuario_id]);
            $stmtInsertL = $pdo->prepare("INSERT INTO lembretes (usuario_id, titulo, frequencia_valor, frequencia_tipo, ultimo_disparo, ativo) VALUES (?, ?, ?, ?, NOW(), 1)");
            foreach ($data['lembretes'] as $l) {
                $stmtInsertL->execute([$usuario_id, $l['titulo'], $l['valor'], $l['tipo']]);
            }
        }

        // 4. [NOVO] Atualiza Tags (Lógica Diferencial para preservar IDs)
        if (isset($data['tags']) && is_array($data['tags'])) {
            // IDs que vieram do front (os que devem permanecer)
            $idsMantidos = [];

            $stmtUpdateTag = $pdo->prepare("UPDATE tags SET nome = ?, cor = ? WHERE id = ? AND usuario_id = ?");
            $stmtInsertTag = $pdo->prepare("INSERT INTO tags (usuario_id, nome, cor) VALUES (?, ?, ?)");

            foreach ($data['tags'] as $tag) {
                if (!empty($tag['id'])) {
                    axisOwned($pdo, 'tags', $tag['id'], (int)$usuario_id);
                    // Atualiza existente
                    $stmtUpdateTag->execute([$tag['nome'], $tag['cor'], $tag['id'], $usuario_id]);
                    $idsMantidos[] = $tag['id'];
                } else {
                    // Cria nova
                    $stmtInsertTag->execute([$usuario_id, $tag['nome'], $tag['cor']]);
                    $idsMantidos[] = $pdo->lastInsertId();
                }
            }

            // Exclui tags que estavam no banco mas não vieram no JSON (usuário removeu)
            // Isso aciona o ON DELETE CASCADE nas tarefas_tags automaticamente
            if (!empty($idsMantidos)) {
                $placeholders = implode(',', array_fill(0, count($idsMantidos), '?'));
                // Deleta tags do usuario que NÃO estão na lista de mantidos
                $sqlDel = "DELETE FROM tags WHERE usuario_id = ? AND id NOT IN ($placeholders)";
                $params = array_merge([$usuario_id], $idsMantidos);
                $pdo->prepare($sqlDel)->execute($params);
            } else {
                // Se array veio vazio, deleta tudo
                $pdo->prepare("DELETE FROM tags WHERE usuario_id = ?")->execute([$usuario_id]);
            }
        }

        $pdo->commit();
        echo json_encode(['status' => 'success']);
    } catch (Throwable $e) {
        axisError($e);
    }
    exit;
}
?>
