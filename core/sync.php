<?php
// core/sync.php
require '../config/db_connect.php';
require '../config/session_config.php';
require_once '../core/output.php';
require_once __DIR__ . '/participantes.php';
require_once __DIR__ . '/task_order.php';
header('Content-Type: application/json; charset=utf-8');
ini_set('display_errors', 0);

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    die(json_encode(['status' => 'error', 'code' => 'UNAUTHORIZED', 'message' => 'Não autorizado']));
}

$usuario_id = $_SESSION['user_id'];

if (!$pdo) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'code' => 'SYNC_FAILED', 'message' => 'Não foi possível sincronizar.']);
    exit;
}

axisGuard(['POST']);
$dados = axisJson();
require_once __DIR__.'/input_limits.php';
axisSyncLimits($dados);

if (!is_array($dados)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'code' => 'INVALID_PAYLOAD', 'message' => 'Payload inválido.']);
    exit;
}

foreach (['novas', 'editadas', 'deletadas', 'time_logs'] as $grupo) {
    if (array_key_exists($grupo, $dados) && (!is_array($dados[$grupo]) || !array_is_list($dados[$grupo]))) {
        http_response_code(400);
        exit(json_encode(['status' => 'error', 'code' => 'INVALID_PAYLOAD', 'message' => 'Payload inválido.']));
    }
}

// Rejeita URLs executáveis; texto livre continua sendo salvo sem escaping de HTML.
foreach (['novas', 'editadas'] as $grupo) {
    foreach (($dados[$grupo] ?? []) as $tarefa) {
        if (!is_array($tarefa)) {
            http_response_code(400);
            exit(json_encode(['status' => 'error', 'code' => 'INVALID_PAYLOAD', 'message' => 'Payload inválido.']));
        }
        if (isset($tarefa['link']) && $tarefa['link'] !== '' && axisHttpUrl($tarefa['link']) === null) {
            http_response_code(422);
            exit(json_encode(['status' => 'error', 'code' => 'INVALID_URL', 'message' => 'Informe um link HTTP ou HTTPS válido.']));
        }
    }
}

// === FUNÇÕES AUXILIARES ===

function processarTags($pdo, $usuario_id, $tarefaId, $tagIds) {
    axisTaskAccess($pdo, $tarefaId, (int)$usuario_id);
    axisList($tagIds, 50);
    $seen = [];
    foreach ($tagIds as $tagId) {
        $tagId = axisInt($tagId);
        if (isset($seen[$tagId])) axisFail(422, 'DUPLICATE_TAG');
        $seen[$tagId] = true;
        axisOwned($pdo, 'tags', $tagId, (int)$usuario_id);
    }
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
    $snapshot = validarParticipantes($pdo, (int)$tarefaId, $participantes);
    aplicarParticipantes($pdo, (int)$tarefaId, $snapshot);
}

// === PROCESSAMENTO ===

// 1. Processar Logs de Tempo (NOVO)
function processarTimeLogs($pdo, $uid, $logs)
{
    if (empty($logs))
        return;
    $stmt = $pdo->prepare("INSERT INTO tarefa_time_logs (tarefa_id, usuario_id, segundos, data_log, origem) VALUES (?, ?, ?, NOW(), ?)");

    foreach ($logs as $log) {
        if (!is_array($log)) axisFail(422, 'INVALID_TIME_LOG');
        axisActor($log, (int)$uid);
        axisTaskAccess($pdo, $log['tarefa_id'] ?? null, (int)$uid);
        if (!is_int($log['segundos'] ?? null)) axisFail(422, 'INVALID_TIME_LOG');
        axisInt($log['segundos'], 1, 604800);
        if (!in_array($log['origem'] ?? 'timer', ['timer','manual'], true)) axisFail(422, 'INVALID_TIME_LOG');
        if (array_key_exists('id', $log)) axisFail(422, 'FORGED_LOG_ID');

        $stmt->execute([$log['tarefa_id'], $uid, $log['segundos'], $log['origem'] ?? 'timer']);
    }
}

function processarNovas($pdo, $uid, $listaTarefas, &$createdIds)
{
    if (empty($listaTarefas))
        return [];
    $novosIds = [];

    $sqlInsert = "INSERT INTO tarefas (usuario_id, titulo, status, prioridade, descricao, link, data_prazo, data_conclusao) 
                  VALUES (:uid, :titulo, :status, :prioridade, :descricao, :link, :data_prazo, :data_conclusao)";
    $stmt = $pdo->prepare($sqlInsert);
    $stmtSelf = $pdo->prepare("INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao, prioridade_pessoal, tempo_pessoal, timer_status, timer_last_start) VALUES (?, ?, 'dono', ?, ?, ?, ?)");

    foreach ($listaTarefas as $t) {
        $t['prioridade'] = 1;
        $status = axisResolveStatus($pdo,(int)$uid,$t['status']);
        $t['status'] = $status['nome'];
        $dataConclusao = $status['fechado'] ? date('Y-m-d H:i:s') : null;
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
        $createdIds[] = (int)$idGerado;

        $tempo = isset($t['meu_tempo']) ? intval($t['meu_tempo']) : 0;
        $tStatus = isset($t['meu_timer_status']) ? $t['meu_timer_status'] : 'stopped';
        $tLast = isset($t['meu_timer_last_start']) ? formatarData($t['meu_timer_last_start']) : null;

        $stmtSelf->execute([$idGerado, $uid, $t['prioridade'], $tempo, $tStatus, $tLast]);

        if (array_key_exists('participantes', $t))
            atualizarParticipantes($pdo, $idGerado, $t['participantes']);
        if (isset($t['tags_ids'])) {
            processarTags($pdo, $uid, $idGerado, $t['tags_ids']);
        }
        if (isset($t['idTemp']))
            $novosIds[] = ['temp' => $t['idTemp'], 'real' => $idGerado];
    }
    return $novosIds;
}

function processarEdicoes($pdo, $uid, $listaTarefas, &$statusUsers)
{
    if (empty($listaTarefas))
        return;
    $stmtCheck = $pdo->prepare("SELECT t.*, t.usuario_id as dono_id, tp.permissao, tp.prioridade_pessoal, tp.tempo_pessoal, tp.timer_status, tp.timer_last_start FROM tarefas t LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ? WHERE t.id = ? FOR UPDATE");

    $stmtOwner = $pdo->prepare("UPDATE tarefas SET titulo = :titulo, status = :status, prioridade = :prioridade, descricao = :descricao, link = :link, data_prazo = :data_prazo, data_conclusao = :conclusao WHERE id = :id");

    $stmtPartUpdate = $pdo->prepare("UPDATE tarefa_participantes SET prioridade_pessoal = ?, tempo_pessoal = ?, timer_status = ?, timer_last_start = ? WHERE tarefa_id = ? AND usuario_id = ?");
    $stmtDesc = $pdo->prepare("UPDATE tarefas SET descricao = ? WHERE id = ?");
    $stmtStatus = $pdo->prepare("UPDATE tarefas SET status = ?, data_conclusao = ? WHERE id = ?");

    foreach ($listaTarefas as $t) {
        if (empty($t['id'])) throw new DomainException('Tarefa inválida ou não permitida.');
        $stmtCheck->execute([$uid, $t['id']]);
        $meta = $stmtCheck->fetch(PDO::FETCH_ASSOC);
        if (!$meta) throw new DomainException('Tarefa inválida ou não permitida.');

        axisTaskAccess($pdo, $t['id'], (int)$uid);
        $isOwner = ($meta['dono_id'] == $uid);
        $permissao = $meta['permissao'] ?? 'leitor';
        $status = axisResolveStatus($pdo,(int)$meta['dono_id'], ($isOwner || $permissao === 'editor') ? ($t['status'] ?? $meta['status']) : $meta['status']);
        $previousStatus = axisResolveStatus($pdo,(int)$meta['dono_id'],$meta['status']);
        if ($status['fechado'] !== $previousStatus['fechado']) {
            $statusUsers[(int)$meta['dono_id']] = true;
            $participants = $pdo->prepare('SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id=?');
            $participants->execute([$t['id']]);
            foreach ($participants->fetchAll(PDO::FETCH_COLUMN) as $participant) $statusUsers[(int)$participant] = true;
        }
        $conclusao = $status['fechado'] ? ($meta['data_conclusao'] ?? date('Y-m-d H:i:s')) : null;
        if (isset($t['status']) && ($isOwner || $permissao === 'editor')) $t['status'] = $status['nome'];
        $snapshot = null;
        if (array_key_exists('participantes', $t)) {
            $snapshot = validarParticipantes($pdo, (int)$t['id'], $t['participantes']);
            if (!$isOwner) validarEdicaoParticipantes($pdo, (int)$t['id'], (int)$uid, $snapshot);
        }

        if (array_intersect(['prioridade','meu_tempo','meu_timer_status','meu_timer_last_start'], array_keys($t))) {
            // Priority is managed by ordering; modal/timer payloads may be stale.
            $prio = $meta['prioridade_pessoal'];
            $tempo = $t['meu_tempo'] ?? $meta['tempo_pessoal'];
            $tStatus = $t['meu_timer_status'] ?? $meta['timer_status'];
            $tLast = array_key_exists('meu_timer_last_start',$t) ? formatarData($t['meu_timer_last_start']) : $meta['timer_last_start'];
            $stmtPartUpdate->execute([$prio, $tempo, $tStatus, $tLast, $t['id'], $uid]);
        }
        
        if (isset($t['tags_ids'])) {
            processarTags($pdo, $uid, $t['id'], $t['tags_ids']);
        }

        if ($isOwner) {
            $t = array_merge($meta, $t);
            $stmtOwner->execute([
                ':titulo' => $t['titulo'],
                ':status' => $t['status'],
                ':conclusao' => $conclusao,
                ':prioridade' => $t['prioridade'],
                ':descricao' => $t['descricao'] ?? '',
                ':link' => $t['link'] ?? '',
                ':data_prazo' => formatarData($t['data_prazo'] ?? null),
                ':id' => $t['id']
            ]);
            if ($snapshot !== null) aplicarParticipantes($pdo, (int)$t['id'], $snapshot);
        } else {
            if ($snapshot !== null) {
                if (!array_key_exists((int)$uid, $snapshot['participantes']))
                    $pdo->prepare("DELETE FROM tarefa_participantes WHERE tarefa_id = ? AND usuario_id = ?")->execute([$t['id'], $uid]);
            }
            if ($permissao === 'editor') {
                if (isset($t['descricao']))
                    $stmtDesc->execute([$t['descricao'], $t['id']]);
                if (isset($t['status']))
                    $stmtStatus->execute([$t['status'], $conclusao, $t['id']]);
            }
        }
    }
}

function processarDelecoes($pdo, $uid, $listaIds)
{
    if (empty($listaIds))
        return;
    $ids = [];
    foreach ($listaIds as $id) {
        $meta = axisTaskAccess($pdo, $id, (int)$uid);
        if ((int)$meta['dono_id'] !== (int)$uid) axisFail(403, 'TASK_FORBIDDEN');
        $ids[] = axisInt($id);
    }
    if (empty($ids))
        return;
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $params = array_values($ids);
    $params[] = $uid;
    $pdo->prepare("DELETE FROM tarefas WHERE id IN ($placeholders) AND usuario_id = ?")->execute($params);
}

try {
    $pdo->beginTransaction();
    $createdIds = [];
    // Serialize edits against profile status renames/deletions of each owner.
    $owners = [(int)$usuario_id=>true];
    $findOwner = $pdo->prepare('SELECT usuario_id FROM tarefas WHERE id=?');
    foreach ($dados['editadas'] ?? [] as $task) {
        $findOwner->execute([$task['id']]);
        if ($owner = $findOwner->fetchColumn()) $owners[(int)$owner] = true;
    }
    ksort($owners);
    $lock = $pdo->prepare('SELECT id FROM usuarios WHERE id = ? FOR UPDATE');
    foreach ($owners as $owner=>$_) $lock->execute([$owner]);
    axisSeedStatuses($pdo,(int)$usuario_id);
    $novosIdsMap = processarNovas($pdo, $usuario_id, $dados['novas'] ?? [], $createdIds);
    processarTimeLogs($pdo, $usuario_id, $dados['time_logs'] ?? []); // NOVA CHAMADA
    $statusUsers = [];
    processarEdicoes($pdo, $usuario_id, $dados['editadas'] ?? [], $statusUsers);
    processarDelecoes($pdo, $usuario_id, $dados['deletadas'] ?? []);
    ksort($statusUsers);
    foreach ($statusUsers as $participant=>$_) {
        if ((int)$participant !== (int)$usuario_id) axisPrioritizeNewTasks($pdo,(int)$participant,[]);
    }
    $priorities = axisPrioritizeNewTasks($pdo, (int)$usuario_id, $createdIds);
    $pdo->commit();
    echo json_encode(['status' => 'success', 'novos_ids' => $novosIdsMap, 'prioridades' => $priorities]);
} catch (AxisRequestError $e) {
    axisError($e);
} catch (DomainException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(422);
    echo json_encode(['status' => 'error', 'code' => 'INVALID_PARTICIPANTS', 'message' => 'Participantes ou tarefa inválidos ou não permitidos.']);
} catch (Throwable $e) {
    axisError($e, 'SYNC_FAILED');
}
?>
