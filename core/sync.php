<?php
require '../config/db_connect.php';
require '../config/session_config.php';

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

// ========================================================
// FUNÇÕES AUXILIARES (CLEAN CODE)
// ========================================================

function formatarData($data)
{
    if (empty($data))
        return null;
    return str_replace('T', ' ', $data);
}

function atualizarParticipantes($pdo, $tarefaId, $participantes)
{
    // 1. Limpa participantes antigos
    $stmtDel = $pdo->prepare("DELETE FROM tarefa_participantes WHERE tarefa_id = ?");
    $stmtDel->execute([$tarefaId]);

    // 2. Insere novos
    if (!empty($participantes) && is_array($participantes)) {
        $stmtIns = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id) VALUES (?, ?)");
        foreach ($participantes as $pId) {
            if (is_numeric($pId)) {
                $stmtIns->execute([$tarefaId, $pId]);
            } elseif (isset($pId['id'])) {
                $stmtIns->execute([$tarefaId, $pId['id']]);
            }
        }
    }
}

function processarNovas($pdo, $uid, $listaTarefas)
{
    if (empty($listaTarefas))
        return [];

    $novosIds = [];
    $sqlInsert = "INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo) 
                  VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo)";
    $stmt = $pdo->prepare($sqlInsert);

    foreach ($listaTarefas as $t) {
        $stmt->execute([
            ':uid' => $uid,
            ':titulo' => $t['titulo'],
            ':status' => $t['status'],
            ':prioridade' => $t['prioridade'],
            ':descricao' => $t['descricao'] ?? '',
            ':link' => $t['link'] ?? '',
            ':data_prazo' => formatarData($t['data_prazo'] ?? null)
        ]);

        $idGerado = $pdo->lastInsertId();

        if (isset($t['participantes'])) {
            atualizarParticipantes($pdo, $idGerado, $t['participantes']);
        }

        if (isset($t['idTemp'])) {
            $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
        }
    }
    return $novosIds;
}

function processarEdicoes($pdo, $uid, $listaTarefas)
{
    if (empty($listaTarefas))
        return;

    $sqlUpdate = "UPDATE tarefas SET 
                  titulo = :titulo, status = :status, prioridade = :prioridade, 
                  descricao = :descricao, link = :link, data_prazo = :data_prazo,
                  tempo_total = :tempo_total, timer_status = :timer_status, timer_last_start = :timer_last_start
                  WHERE id = :id AND usuario_id = :uid";
    $stmt = $pdo->prepare($sqlUpdate);

    foreach ($listaTarefas as $t) {
        if (empty($t['id']))
            continue;

        $stmt->execute([
            ':titulo' => $t['titulo'],
            ':status' => $t['status'],
            ':prioridade' => $t['prioridade'],
            ':descricao' => $t['descricao'] ?? '',
            ':link' => $t['link'] ?? '',
            ':data_prazo' => formatarData($t['data_prazo'] ?? null),
            ':tempo_total' => $t['tempo_total'] ?? 0,
            ':timer_status' => $t['timer_status'] ?? 'stopped',
            ':timer_last_start' => formatarData($t['timer_last_start'] ?? null),
            ':id' => $t['id'],
            ':uid' => $uid
        ]);

        if (isset($t['participantes'])) {
            atualizarParticipantes($pdo, $t['id'], $t['participantes']);
        }
    }
}

function processarDelecoes($pdo, $uid, $listaIds)
{
    if (empty($listaIds))
        return;

    $ids = array_filter($listaIds, 'is_numeric');
    if (empty($ids))
        return;

    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $sqlDelete = "DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?";

    $params = array_values($ids);
    $params[] = $uid; // Adiciona o ID do usuário no final para segurança

    $stmt = $pdo->prepare($sqlDelete);
    $stmt->execute($params);
}

// ========================================================
// FLUXO PRINCIPAL
// ========================================================

try {
    $pdo->beginTransaction();

    // 1. Processa Novas
    $novosIdsMap = processarNovas($pdo, $usuario_id, $dados['novas'] ?? []);

    // 2. Processa Edições
    processarEdicoes($pdo, $usuario_id, $dados['editadas'] ?? []);

    // 3. Processa Deleções
    processarDelecoes($pdo, $usuario_id, $dados['deletadas'] ?? []);

    $pdo->commit();
    echo json_encode(['status' => 'success', 'novos_ids' => $novosIdsMap]);

} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>