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
    if (empty($data))
        return null;
    return str_replace('T', ' ', $data);
}

// --- NOVO: Função para salvar participantes ---
function atualizarParticipantes($pdo, $tarefaId, $participantes)
{
    // 1. Limpa participantes antigos dessa tarefa
    $stmtDel = $pdo->prepare("DELETE FROM tarefa_participantes WHERE tarefa_id = ?");
    $stmtDel->execute([$tarefaId]);

    // 2. Insere os novos (se houver)
    if (!empty($participantes) && is_array($participantes)) {
        $stmtIns = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id) VALUES (?, ?)");
        foreach ($participantes as $pId) {
            // pId pode ser um objeto ou um ID direto, dependendo de como o JS manda.
            // Vamos assumir que o JS manda o ID (int).
            if (is_numeric($pId)) {
                $stmtIns->execute([$tarefaId, $pId]);
            } elseif (isset($pId['id'])) {
                $stmtIns->execute([$tarefaId, $pId['id']]);
            }
        }
    }
}
// ---------------------------------------------

try {
    $pdo->beginTransaction();

    $novosIds = [];

    // 1. INSERIR
    if (!empty($dados['novas'])) {
        $sqlInsert = "INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo) 
                      VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo)";
        $stmtInsert = $pdo->prepare($sqlInsert);

        foreach ($dados['novas'] as $t) {
            $stmtInsert->execute([
                ':uid' => $usuario_id,
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => formatarData($t['data_prazo'] ?? null)
            ]);

            $idGerado = $pdo->lastInsertId();

            // Salva participantes se houver
            if (isset($t['participantes'])) {
                atualizarParticipantes($pdo, $idGerado, $t['participantes']);
            }

            if (isset($t['idTemp'])) {
                $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
            }
        }
    }

    // 2. ATUALIZAR
    if (!empty($dados['editadas'])) {
        // ATUALIZADO: Inclui campos do Timer
        $sqlUpdate = "UPDATE tarefas SET 
                      titulo = :titulo, status = :status, prioridade = :prioridade, 
                      descricao = :descricao, link = :link, data_prazo = :data_prazo,
                      tempo_total = :tempo_total, timer_status = :timer_status, timer_last_start = :timer_last_start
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
                    // Novos campos do Timer:
                    ':tempo_total' => $t['tempo_total'] ?? 0,
                    ':timer_status' => $t['timer_status'] ?? 'stopped',
                    ':timer_last_start' => formatarData($t['timer_last_start'] ?? null),
                    ':id' => $t['id'],
                    ':uid' => $usuario_id
                ]);

                if (isset($t['participantes'])) {
                    atualizarParticipantes($pdo, $t['id'], $t['participantes']);
                }
            }
        }
    }

    // 3. DELETAR
    if (!empty($dados['deletadas'])) {
        $ids = array_filter($dados['deletadas'], 'is_numeric');
        if (!empty($ids)) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $sqlDelete = "DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?";
            $params = array_values($ids);
            $params[] = $usuario_id;
            $stmtDelete = $pdo->prepare($sqlDelete);
            $stmtDelete->execute($params);
        }
    }

    $pdo->commit();
    echo json_encode(['status' => 'success', 'novos_ids' => $novosIds]);

} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction())
        $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>