<?php
require 'db_connect.php';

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
    if (empty($data))
        return null;
    return str_replace('T', ' ', $data);
}

try {
    $pdo->beginTransaction();

    // Array para guardar o mapeamento: ID Temporário -> ID Real
    $novosIds = [];

    // 1. INSERIR NOVAS TAREFAS
    if (!empty($dados['novas'])) {
        $sqlInsert = "INSERT INTO tarefas (titulo, status, prioridade, descricao, link, data_prazo) 
                      VALUES (:titulo, :status, :prioridade, :descricao, :link, :data_prazo)";
        $stmtInsert = $pdo->prepare($sqlInsert);

        foreach ($dados['novas'] as $t) {
            $stmtInsert->execute([
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => formatarData($t['data_prazo'] ?? null)
            ]);

            // MÁGICA AQUI: Pega o ID que o banco acabou de criar
            $idGerado = $pdo->lastInsertId();

            // Se a tarefa tinha um ID temporário (vinda do JS), salva o par
            if (isset($t['idTemp'])) {
                $novosIds[] = [
                    'temp' => $t['idTemp'],
                    'real' => $idGerado
                ];
            }
        }
    }

    // 2. ATUALIZAR
    if (!empty($dados['editadas'])) {
        $sqlUpdate = "UPDATE tarefas SET 
                      titulo = :titulo, status = :status, prioridade = :prioridade, 
                      descricao = :descricao, link = :link, data_prazo = :data_prazo 
                      WHERE id = :id";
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
                    ':id' => $t['id']
                ]);
            }
        }
    }

    // 3. DELETAR
    if (!empty($dados['deletadas'])) {
        $ids = array_filter($dados['deletadas'], 'is_numeric');
        if (!empty($ids)) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $sqlDelete = "DELETE FROM tarefas WHERE id IN ($placeholders)";
            $stmtDelete = $pdo->prepare($sqlDelete);
            $stmtDelete->execute(array_values($ids));
        }
    }

    $pdo->commit();

    // Retorna sucesso E a lista de novos IDs
    echo json_encode(['status' => 'success', 'novos_ids' => $novosIds]);

} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction())
        $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>