<?php
// api/dashboard_stats.php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    exit;
}

$uid = $_SESSION['user_id'];
$stats = [];

try {
    // 1. Tarefas Concluídas
    $stmtConcluidas = $pdo->prepare("
        SELECT 
            COUNT(*) as total_concluidas,
            SUM(CASE WHEN YEARWEEK(data_conclusao, 1) = YEARWEEK(CURDATE(), 1) THEN 1 ELSE 0 END) as concluidas_semana
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? AND t.status = 'Concluída'
    ");
    $stmtConcluidas->execute([$uid]);
    $stats['conclusao'] = $stmtConcluidas->fetch(PDO::FETCH_ASSOC);

    $stmtListaConcluidas = $pdo->prepare("
        SELECT t.titulo, t.data_conclusao
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ?
          AND t.status = 'Concluída'
          AND YEARWEEK(t.data_conclusao, 1) = YEARWEEK(CURDATE(), 1)
        ORDER BY t.data_conclusao DESC
    ");
    $stmtListaConcluidas->execute([$uid]);
    $stats['lista_concluidas_semana'] = $stmtListaConcluidas->fetchAll(PDO::FETCH_ASSOC);

    // 2. TEMPO FOCADO DETALHADO (Hoje, Semana, Total)
    // Tempo Hoje (via Logs)
    $stmtHoje = $pdo->prepare("SELECT SUM(segundos) FROM tarefa_time_logs WHERE usuario_id = ? AND DATE(data_log) = CURDATE()");
    $stmtHoje->execute([$uid]);
    $hoje = $stmtHoje->fetchColumn() ?: 0;

    // Tempo Semana (via Logs)
    $stmtSemana = $pdo->prepare("SELECT SUM(segundos) FROM tarefa_time_logs WHERE usuario_id = ? AND YEARWEEK(data_log, 1) = YEARWEEK(CURDATE(), 1)");
    $stmtSemana->execute([$uid]);
    $semana = $stmtSemana->fetchColumn() ?: 0;

    // Tempo Total (Mantemos da tabela de participantes para histórico legado)
    $stmtTotal = $pdo->prepare("SELECT SUM(tempo_pessoal) FROM tarefa_participantes WHERE usuario_id = ?");
    $stmtTotal->execute([$uid]);
    $total = $stmtTotal->fetchColumn() ?: 0;

    $stats['tempo'] = [
        'hoje' => (int) $hoje,
        'semana' => (int) $semana,
        'total' => (int) $total
    ];

    // 3. Próximos Prazos
    $stmtPrazos = $pdo->prepare("
        SELECT t.id, t.titulo, t.data_prazo, t.prioridade, t.status
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? 
          AND t.status NOT IN ('Concluída') 
          AND t.data_prazo IS NOT NULL
          AND t.data_prazo >= CURDATE()
        ORDER BY t.data_prazo ASC
        LIMIT 5
    ");
    $stmtPrazos->execute([$uid]);
    $stats['proximos_prazos'] = $stmtPrazos->fetchAll(PDO::FETCH_ASSOC);

    // 4. Gráfico
    $stmtGrafico = $pdo->prepare("
        SELECT DATE(data_conclusao) as dia, COUNT(*) as qtd
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? 
          AND t.status = 'Concluída' 
          AND data_conclusao >= DATE(NOW()) - INTERVAL 6 DAY
        GROUP BY DATE(data_conclusao)
        ORDER BY dia ASC
    ");
    $stmtGrafico->execute([$uid]);
    $stats['grafico_semana'] = $stmtGrafico->fetchAll(PDO::FETCH_ASSOC);

    // 5. Prioridade
    $stmtPrio = $pdo->prepare("
        SELECT t.prioridade, COUNT(*) as qtd
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? AND t.status != 'Concluída'
        GROUP BY t.prioridade
    ");
    $stmtPrio->execute([$uid]);
    $stats['por_prioridade'] = $stmtPrio->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode($stats);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
?>