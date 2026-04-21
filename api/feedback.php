<?php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Usuário não autenticado']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);

    $tipo = $input['tipo'] ?? 'sugestao';
    $mensagem = $input['mensagem'] ?? '';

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
            echo json_encode(['error' => 'Administrador não encontrado no banco de dados.']);
            exit;
        }

        $icone = ($tipo === 'bug') ? '🐞' : '💡';
        $nomeTipo = ($tipo === 'sugestao') ? 'Sugestão' : 'Bug / Erro';
        
        // CORREÇÃO 1: Usando substr nativo, garantindo que não quebre em servidores sem mbstring
        $msgLimpa = trim($mensagem);
        $resumoMensagem = (strlen($msgLimpa) > 50) ? substr($msgLimpa, 0, 47) . '...' : $msgLimpa;
        
        $tituloTarefa = "$icone [Feedback] " . $nomeTipo . " - " . $resumoMensagem;

        $descricaoCompleta = "Relato enviado via sistema.\n";
        $descricaoCompleta .= "----------------\n";
        $descricaoCompleta .= "Enviado por: " . $remetenteNome . " (ID: " . $remetenteId . ")\n";
        $descricaoCompleta .= "Data: " . date('d/m/Y H:i') . "\n\n";
        $descricaoCompleta .= "Mensagem:\n" . $msgLimpa;

        // Inicia transação para garantir que a tarefa e o participante sejam criados juntos
        $pdo->beginTransaction();

        // Insere a Tarefa
        $sql = "INSERT INTO tarefas (usuario_id, titulo, descricao, status, prioridade) 
                VALUES (?, ?, ?, 'Pendente', 1)";
        $stmtInsert = $pdo->prepare($sql);
        $stmtInsert->execute([$adminId, $tituloTarefa, $descricaoCompleta]);
        
        $novaTarefaId = $pdo->lastInsertId();

        // CORREÇÃO 2: Insere na tabela pivô para respeitar a arquitetura do Axis
        $sqlPivot = "INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao) VALUES (?, ?, 'dono')";
        $stmtPivot = $pdo->prepare($sqlPivot);
        $stmtPivot->execute([$novaTarefaId, $adminId]);

        // CORREÇÃO 3: Remoção do vínculo engessado com a Tag ID 1. 
        // Se quiser marcar com uma tag, o ideal é o Admin aplicar a tag pessoalmente pela interface.

        $pdo->commit();

        echo json_encode(['status' => 'success']);

    // CORREÇÃO 4: \Throwable captura Erros Fatais do PHP (falta de extensões) e PDOExceptions
    } catch (\Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        
        // Retorna o erro exato para o Network no navegador (em produção, o ideal é gravar em log)
        http_response_code(200); // Mantemos 200 para o JS conseguir ler o JSON de erro
        echo json_encode(['error' => 'Erro interno: ' . $e->getMessage()]);
    }
}
?>