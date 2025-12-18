<?php
require 'db_connect.php';

require 'session_config.php';

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    die(json_encode(['error' => 'Não autorizado']));
}

$usuario_id = $_SESSION['user_id'];

header('Content-Type: application/json');
ini_set('display_errors', 0);

if (!$pdo) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Banco inacessível']);
    exit;
}

$json = file_get_contents('php://input');
$dados = json_decode($json, true);

if (!$dados) {
    echo json_encode(['status' => 'error', 'message' => 'Nenhum dado recebido']);
    exit;
}

function formatarData($data)
{
    if (empty($data)) return null;
    return str_replace('T', ' ', $data);
}

try {
    $pdo->beginTransaction();

    $novosIds = [];

    // 1. INSERIR (Adicionado usuario_id)
    if (!empty($dados['novas'])) {
        $sqlInsert = "INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo) 
                      VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo)";
        $stmtInsert = $pdo->prepare($sqlInsert);

        foreach ($dados['novas'] as $t) {
            $stmtInsert->execute([
                ':uid' => $usuario_id, // Vincula ao usuário logado
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => formatarData($t['data_prazo'] ?? null)
            ]);

            $idGerado = $pdo->lastInsertId();

            if (isset($t['idTemp'])) {
                $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
            }
        }
    }

    // 2. ATUALIZAR (Adicionado WHERE usuario_id para segurança)
    if (!empty($dados['editadas'])) {
        $sqlUpdate = "UPDATE tarefas SET 
                      titulo = :titulo, status = :status, prioridade = :prioridade, 
                      descricao = :descricao, link = :link, data_prazo = :data_prazo 
                      WHERE id = :id AND usuario_id = :uid";
        $stmtUpdate = $pdo->prepare($sqlUpdate);

        foreach ($dados['editadas'] as $t) {
            if (!empty($t['id'])) {
                $stmtUpdate->execute([
                    ':titulo' => $t['titulo'],
                    ':status' => $t['status'],
                    ':prioridade' => $t['prioridade'],
                    ':descricao' => $t['descricao'] ?? '',
                    ':link' => $t['link'] ?? '',
                    ':data_prazo' => formatarData($t['data_prazo'] ?? null),
                    ':id' => $t['id'],
                    ':uid' => $usuario_id // Garante que só edita as próprias
                ]);
            }
        }
    }

    // 3. DELETAR (Adicionado verificação de dono)
    if (!empty($dados['deletadas'])) {
        $ids = array_filter($dados['deletadas'], 'is_numeric');
        if (!empty($ids)) {
            // Cria placeholders ?,?,?
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            
            // Adiciona o ID do usuário como último parâmetro
            $sqlDelete = "DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?";
            
            $params = array_values($ids);
            $params[] = $usuario_id; // Adiciona o UID no final do array de params

            $stmtDelete = $pdo->prepare($sqlDelete);
            $stmtDelete->execute($params);
        }
    }

    $pdo->commit();

    echo json_encode(['status' => 'success', 'novos_ids' => $novosIds]);

} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>