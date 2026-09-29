<?php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Usuário não autenticado']);
    exit;
}

axisGuard(['POST']);
require_once '../core/feedback_limit.php';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = axisJson();

    $tipo = $input['tipo'] ?? 'sugestao';
    $mensagem = $input['mensagem'] ?? '';
    axisString($mensagem, 5000, false);
    if (!in_array($tipo, ['bug','sugestao'], true)) axisFail(422,'INVALID_FEEDBACK');
    axisActor($input, (int)$_SESSION['user_id']);

    $remetenteNome = $_SESSION['user_nome'] ?? 'Anônimo';
    $remetenteId = $_SESSION['user_id'];

    if (empty($mensagem)) {
        echo json_encode(['error' => 'A mensagem não pode estar vazia.']);
        exit;
    }

    try {
        // 1. Definição do Admin. 
        // ATENÇÃO: Se a coluna 'email' não existe, mude a query para buscar pelo seu ID (ex: WHERE id = 1)
        $emailAdmin = 'admin@example.com';
        $stmtUser = $pdo->prepare("SELECT id FROM usuarios WHERE email = ? LIMIT 1");
        $stmtUser->execute([$emailAdmin]);
        $adminId = $stmtUser->fetchColumn();

        if (!$adminId) {
            throw new RuntimeException('Feedback destination unavailable');
        }

        $icone = ($tipo === 'bug') ? '🐞' : '💡';
        $nomeTipo = ($tipo === 'sugestao') ? 'Sugestão' : 'Bug / Erro';
        
        // CORREÇÃO 1: Usando substr nativo, garantindo que não quebre em servidores sem mbstring
        $msgLimpa = trim($mensagem);
        preg_match_all('/./us', $msgLimpa, $characters);
        $resumoMensagem = count($characters[0]) > 50 ? implode('',array_slice($characters[0],0,47)).'...' : $msgLimpa;
        
        $tituloTarefa = "$icone [Feedback] " . $nomeTipo . " - " . $resumoMensagem;

        $descricaoCompleta = "Relato enviado via sistema.\n";
        $descricaoCompleta .= "----------------\n";
        $descricaoCompleta .= "Enviado por: " . $remetenteNome . " (ID: " . $remetenteId . ")\n";
        $descricaoCompleta .= "Data: " . date('d/m/Y H:i') . "\n\n";
        $descricaoCompleta .= "Mensagem:\n" . $msgLimpa;

        // Inicia transação para garantir que a tarefa e o participante sejam criados juntos
        $pdo->beginTransaction();
        axisFeedbackLimit($pdo, (int)$remetenteId);

        require_once '../core/task_status.php';
        require_once '../core/task_order.php';
        $pdo->prepare('SELECT id FROM usuarios WHERE id=? FOR UPDATE')->execute([$adminId]);
        axisSeedStatuses($pdo,(int)$adminId);
        $openStatuses = array_values(array_filter(axisStatuses($pdo,(int)$adminId),fn($s)=>!$s['fechado']));
        $initialStatus = $openStatuses[0]['nome'];
        // Insere a Tarefa
        $sql = "INSERT INTO tarefas (usuario_id, titulo, descricao, status, prioridade, feedback_autor_id)
                VALUES (?, ?, ?, ?, 1, ?)";
        $stmtInsert = $pdo->prepare($sql);
        $stmtInsert->execute([$adminId, $tituloTarefa, $descricaoCompleta, $initialStatus, $remetenteId]);
        
        $novaTarefaId = $pdo->lastInsertId();

        // CORREÇÃO 2: Insere na tabela pivô para respeitar a arquitetura do Axis
        $sqlPivot = "INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao) VALUES (?, ?, 'dono')";
        $stmtPivot = $pdo->prepare($sqlPivot);
        $stmtPivot->execute([$novaTarefaId, $adminId]);

        // CORREÇÃO 3: Remoção do vínculo engessado com a Tag ID 1. 
        // Se quiser marcar com uma tag, o ideal é o Admin aplicar a tag pessoalmente pela interface.

        axisPrioritizeNewTasks($pdo,(int)$adminId,[(int)$novaTarefaId]);
        $pdo->commit();

        echo json_encode(['status' => 'success']);

    // CORREÇÃO 4: \Throwable captura Erros Fatais do PHP (falta de extensões) e PDOExceptions
    } catch (\Throwable $e) {
        axisError($e);
    }
}
