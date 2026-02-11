<?php
// core/sync.php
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

// === FUNÇÕES AUXILIARES ===

function processarTags($pdo, $usuario_id, $tarefaId, $tagIds) {
    // 1. Remove vínculos anteriores DESTE usuário para esta tarefa
    // (Isso permite desmarcar tags no front)
    $stmtClean = $pdo->prepare("
        DELETE tt FROM tarefa_tags tt 
        JOIN tags tg ON tt.tag_id = tg.id 
        WHERE tt.tarefa_id = ? AND tg.usuario_id = ?
    ");
    $stmtClean->execute([$tarefaId, $usuario_id]);

    if (empty($tagIds) || !is_array($tagIds)) return;

    // 2. Insere os novos vínculos
    // O SELECT verifica se a tag realmente pertence ao usuário (Segurança)
    $stmtLink = $pdo->prepare("
        INSERT INTO tarefa_tags (tarefa_id, tag_id) 
        SELECT ?, id FROM tags WHERE id = ? AND usuario_id = ?
    ");

    foreach ($tagIds as $tid) {
        $stmtLink->execute([$tarefaId, $tid, $usuario_id]);
    }
}

function formatarData($data)
{
    if (empty($data))
        return null;
    return str_replace('T', ' ', $data);
}

function atualizarParticipantes($pdo, $tarefaId, $participantes)
{
    $novosIds = [];
    $permissoes = [];
    if (!empty($participantes) && is_array($participantes)) {
        foreach ($participantes as $p) {
            $uid = is_array($p) ? $p['id'] : $p;
            $perm = is_array($p) ? ($p['permissao'] ?? 'editor') : 'editor';
            $novosIds[] = $uid;
            $permissoes[$uid] = $perm;
        }
    }
    $stmtGet = $pdo->prepare("SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id = ?");
    $stmtGet->execute([$tarefaId]);
    $atuais = $stmtGet->fetchAll(PDO::FETCH_COLUMN);

    $remover = array_diff($atuais, $novosIds);
    if (!empty($remover)) {
        $placeholders = implode(',', array_fill(0, count($remover), '?'));
        $stmtDel = $pdo->prepare("DELETE FROM tarefa_participantes WHERE tarefa_id = ? AND usuario_id IN ($placeholders) AND permissao != 'dono'");
        $stmtDel->execute(array_merge([$tarefaId], $remover));
    }
    $stmtUpsert = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE permissao = VALUES(permissao)");
    foreach ($novosIds as $uid) {
        $stmtUpsert->execute([$tarefaId, $uid, $permissoes[$uid]]);
    }
}

// === PROCESSAMENTO ===

// 1. Processar Logs de Tempo (NOVO)
function processarTimeLogs($pdo, $uid, $logs)
{
    if (empty($logs))
        return;
    $stmt = $pdo->prepare("INSERT INTO tarefa_time_logs (tarefa_id, usuario_id, segundos, data_log, origem) VALUES (?, ?, ?, NOW(), ?)");

    foreach ($logs as $log) {
        // Validação básica
        if (!isset($log['tarefa_id']) || !isset($log['segundos']))
            continue;

        // Se for ID temporário, tentamos mapear (mas idealmente o log só vem de tarefa criada)
        // Por segurança, ignoramos logs de tarefas que ainda não têm ID real aqui, 
        // mas o App.js garante o sync de criação antes.
        if (!is_numeric($log['tarefa_id']))
            continue;

        $stmt->execute([$log['tarefa_id'], $uid, $log['segundos'], $log['origem'] ?? 'timer']);
    }
}

function processarNovas($pdo, $uid, $listaTarefas)
{
    if (empty($listaTarefas))
        return [];
    $novosIds = [];

    $sqlInsert = "INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo, data_conclusao) 
                  VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo, :data_conclusao)";
    $stmt = $pdo->prepare($sqlInsert);
    $stmtSelf = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao, prioridade_pessoal, tempo_pessoal, timer_status, timer_last_start) VALUES (?, ?, 'dono', ?, ?, ?, ?)");

    foreach ($listaTarefas as $t) {
        $dataConclusao = ($t['status'] === 'Concluída') ? date('Y-m-d H:i:s') : null;
        $stmt->execute([
            ':uid' => $uid,
            ':titulo' => $t['titulo'],
            ':status' => $t['status'],
            ':prioridade' => $t['prioridade'],
            ':descricao' => $t['descricao'] ?? '',
            ':link' => $t['link'] ?? '',
            ':data_prazo' => formatarData($t['data_prazo'] ?? null),
            ':data_conclusao' => $dataConclusao
        ]);
        $idGerado = $pdo->lastInsertId();
        if (!$idGerado)
            continue;

        $tempo = isset($t['meu_tempo']) ? intval($t['meu_tempo']) : 0;
        $tStatus = isset($t['meu_timer_status']) ? $t['meu_timer_status'] : 'stopped';
        $tLast = isset($t['meu_timer_last_start']) ? formatarData($t['meu_timer_last_start']) : null;

        $stmtSelf->execute([$idGerado, $uid, $t['prioridade'], $tempo, $tStatus, $tLast]);

        if (isset($t['participantes']))
            atualizarParticipantes($pdo, $idGerado, $t['participantes']);
        if (isset($t['tags_ids'])) {
            processarTags($pdo, $uid, $idGerado, $t['tags_ids']);
        }
        if (isset($t['idTemp']))
            $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
    }
    return $novosIds;
}

function processarEdicoes($pdo, $uid, $listaTarefas)
{
    if (empty($listaTarefas))
        return;
    $stmtCheck = $pdo->prepare("SELECT t.usuario_id as dono_id, tp.permissao FROM tarefas t LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ? WHERE t.id = ?");

    $stmtOwner = $pdo->prepare("UPDATE tarefas SET titulo = :titulo, status = :status, prioridade = :prioridade, descricao = :descricao, link = :link, data_prazo = :data_prazo, data_conclusao = CASE WHEN :status2 = 'Concluída' AND (status != 'Concluída' OR data_conclusao IS NULL) THEN NOW() WHEN :status3 != 'Concluída' THEN NULL ELSE data_conclusao END WHERE id = :id");

    $stmtPartUpdate = $pdo->prepare("UPDATE tarefa_participantes SET prioridade_pessoal = ?, tempo_pessoal = ?, timer_status = ?, timer_last_start = ? WHERE tarefa_id = ? AND usuario_id = ?");
    $stmtDesc = $pdo->prepare("UPDATE tarefas SET descricao = ? WHERE id = ?");
    $stmtStatus = $pdo->prepare("UPDATE tarefas SET status = ?, data_conclusao = CASE WHEN ? = 'Concluída' AND (status != 'Concluída' OR data_conclusao IS NULL) THEN NOW() WHEN ? != 'Concluída' THEN NULL ELSE data_conclusao END WHERE id = ?");

    foreach ($listaTarefas as $t) {
        if (empty($t['id']))
            continue;
        $stmtCheck->execute([$uid, $t['id']]);
        $meta = $stmtCheck->fetch(PDO::FETCH_ASSOC);
        if (!$meta)
            continue;

        $isOwner = ($meta['dono_id'] == $uid);
        $permissao = $meta['permissao'] ?? 'leitor';

        if (isset($t['prioridade']) || isset($t['meu_tempo'])) {
            $prio = isset($t['prioridade']) ? $t['prioridade'] : 1;
            $tempo = isset($t['meu_tempo']) ? intval($t['meu_tempo']) : 0;
            $tStatus = isset($t['meu_timer_status']) ? $t['meu_timer_status'] : 'stopped';
            $tLast = isset($t['meu_timer_last_start']) ? formatarData($t['meu_timer_last_start']) : null;
            $stmtPartUpdate->execute([$prio, $tempo, $tStatus, $tLast, $t['id'], $uid]);
        }
        
        if (isset($t['tags_ids'])) {
            processarTags($pdo, $uid, $t['id'], $t['tags_ids']);
        }

        if ($isOwner) {
            $stmtOwner->execute([
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':status2' => $t['status'],
                ':status3' => $t['status'],
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => formatarData($t['data_prazo'] ?? null),
                ':id' => $t['id']
            ]);
            if (isset($t['participantes']))
                atualizarParticipantes($pdo, $t['id'], $t['participantes']);
        } else {
            if (isset($t['participantes']) && is_array($t['participantes'])) {
                $idsEnviados = array_map(function ($p) {
                    return is_array($p) ? $p['id'] : $p; }, $t['participantes']);
                if (!in_array($uid, $idsEnviados))
                    $pdo->prepare("DELETE FROM tarefa_participantes WHERE tarefa_id = ? AND usuario_id = ?")->execute([$t['id'], $uid]);
            }
            if ($permissao === 'editor') {
                if (isset($t['descricao']))
                    $stmtDesc->execute([$t['descricao'], $t['id']]);
                if (isset($t['status']))
                    $stmtStatus->execute([$t['status'], $t['status'], $t['status'], $t['id']]);
            }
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
    $params = array_values($ids);
    $params[] = $uid;
    $pdo->prepare("DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?")->execute($params);
}

try {
    $pdo->beginTransaction();
    $novosIdsMap = processarNovas($pdo, $usuario_id, $dados['novas'] ?? []);
    processarTimeLogs($pdo, $usuario_id, $dados['time_logs'] ?? []); // NOVA CHAMADA
    processarEdicoes($pdo, $usuario_id, $dados['editadas'] ?? []);
    processarDelecoes($pdo, $usuario_id, $dados['deletadas'] ?? []);
    $pdo->commit();
    echo json_encode(['status' => 'success', 'novos_ids' => $novosIdsMap]);
} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction())
        $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>