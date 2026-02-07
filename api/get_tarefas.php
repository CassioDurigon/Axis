<?php
// api/get_tarefas.php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode([]);
    exit;
}

$usuario_id = $_SESSION['user_id'];

try {
    // A query agora pega timer_status e timer_last_start da tabela DE RELACIONAMENTO (tp_user)
    $sql = "
        SELECT t.*, 
               u.nome AS dono_nome, 
               u.foto_url AS dono_foto,
               (t.usuario_id = ?) AS sou_dono,
               MAX(tp_user.permissao) AS minha_permissao,
               COALESCE(MAX(tp_user.prioridade_pessoal), t.prioridade) AS prioridade_exibicao,
               
               -- NOVAS COLUNAS DE TEMPO INDIVIDUAL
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

    // Busca participantes (mantido igual)
    foreach ($tarefas as &$t) {
        $stmtPart = $pdo->prepare("
            SELECT u.id, u.nome, u.foto_url, tp.permissao 
            FROM tarefa_participantes tp 
            JOIN usuarios u ON tp.usuario_id = u.id 
            WHERE tp.tarefa_id = ?
        ");
        $stmtPart->execute([$t['id']]);
        $t['participantes'] = $stmtPart->fetchAll(PDO::FETCH_ASSOC);
    }

    echo json_encode($tarefas);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Erro SQL: ' . $e->getMessage()]);
}
?>