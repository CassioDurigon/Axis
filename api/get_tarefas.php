<?php
// api/get_tarefas.php
require '../config/db_connect.php';
require_once '../core/task_status.php';
require '../config/session_config.php';
axisGuard(['GET']);

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode([]);
    exit;
}

$usuario_id = $_SESSION['user_id'];

try {
    // 1. Busca TODAS as tags disponíveis do usuário (para o Modal e Filtros)
    $stmtTags = $pdo->prepare("SELECT id, nome, cor FROM tags WHERE usuario_id = ? ORDER BY nome ASC");
    $stmtTags->execute([$usuario_id]);
    $userTags = $stmtTags->fetchAll(PDO::FETCH_ASSOC);

    // 2. Query Principal das Tarefas (Mantida a lógica original de tempo/permissão)
    $sql = "
        SELECT t.*, 
               u.nome AS dono_nome, 
               u.foto_url AS dono_foto,
               (t.usuario_id = ?) AS sou_dono,
               MAX(tp_user.permissao) AS minha_permissao,
               COALESCE(MAX(tp_user.prioridade_pessoal), t.prioridade) AS prioridade_exibicao,
               COALESCE(MAX(tp_user.tempo_pessoal), 0) AS meu_tempo,
               COALESCE(MAX(tp_user.timer_status), 'stopped') AS meu_timer_status,
               MAX(tp_user.timer_last_start) AS meu_timer_last_start
        FROM tarefas t
        JOIN usuarios u ON t.usuario_id = u.id
        LEFT JOIN tarefa_participantes tp_user ON t.id = tp_user.tarefa_id AND tp_user.usuario_id = ?
        LEFT JOIN tarefa_participantes tp_acesso ON t.id = tp_acesso.tarefa_id
        WHERE t.usuario_id = ? OR tp_acesso.usuario_id = ?
        GROUP BY t.id
        ORDER BY prioridade_exibicao ASC, t.id DESC
    ";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([$usuario_id, $usuario_id, $usuario_id, $usuario_id]);
    $tarefas = $stmt->fetchAll(PDO::FETCH_ASSOC);
    axisAttachStatuses($pdo,$tarefas);

    // 3. Loop para anexar Participantes E Tags em cada tarefa
    foreach ($tarefas as &$t) {
        // Participantes
        $stmtPart = $pdo->prepare("
            SELECT u.id, u.nome, u.foto_url, tp.permissao 
            FROM tarefa_participantes tp 
            JOIN usuarios u ON tp.usuario_id = u.id 
            WHERE tp.tarefa_id = ?
        ");
        $stmtPart->execute([$t['id']]);
        $t['participantes'] = $stmtPart->fetchAll(PDO::FETCH_ASSOC);

        // Tags desta tarefa (somente as tags criadas por este usuário ou visíveis a ele)
        // Nota: Como tags são pessoais, aqui mostramos as tags que coincidem com a lista do usuário
        $stmtTaskTags = $pdo->prepare("
            SELECT tg.id, tg.nome, tg.cor 
            FROM tarefa_tags tt
            JOIN tags tg ON tt.tag_id = tg.id
            WHERE tt.tarefa_id = ? AND tg.usuario_id = ?
        ");
        $stmtTaskTags->execute([$t['id'], $usuario_id]);
        $t['tags'] = $stmtTaskTags->fetchAll(PDO::FETCH_ASSOC);
    }

    // MUDANÇA IMPORTANTE: Retorna objeto com chaves separadas
    echo json_encode([
        'tarefas' => $tarefas,
        'statuses' => axisStatuses($pdo,(int)$usuario_id),
        'user_tags' => $userTags
    ]);

 } catch (Throwable $e) {
    axisError($e);
}
