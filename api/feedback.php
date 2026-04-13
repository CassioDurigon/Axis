<?php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['error' => 'Usuário não autenticado']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);

    $tipo = $input['tipo'] ?? 'sugestao';
    $mensagem = $input['mensagem'] ?? '';

    // Dados do Remetente
    $remetenteNome = $_SESSION['user_nome'] ?? 'Anônimo';
    $remetenteId = $_SESSION['user_id'];

    if (empty($mensagem)) {
        echo json_encode(['error' => 'A mensagem não pode estar vazia.']);
        exit;
    }

    try {
        // --- CONFIGURAÇÃO ---
        // O e-mail do admin que receberá a tarefa
        $emailAdmin = 'admin@example.com';

        // Busca ID do admin
        $stmtUser = $pdo->prepare("SELECT id FROM usuarios WHERE email = ? LIMIT 1");
        $stmtUser->execute([$emailAdmin]);
        $adminId = $stmtUser->fetchColumn();

        if (!$adminId) {
            echo json_encode(['error' => 'Administrador não encontrado.']);
            exit;
        }

        // Monta a Tarefa
        $icone = ($tipo === 'bug') ? '🐞' : '💡';
        $nomeTipo = ($tipo === 'sugestao') ? 'Sugestão' : 'Bug / Erro';
        
        // Pega os primeiros 50 caracteres da mensagem para o título não ficar gigante
        $resumoMensagem = mb_strimwidth(trim($mensagem), 0, 50, '...');
        
        $tituloTarefa = "$icone [Feedback] " . $nomeTipo . " - " . $resumoMensagem;

        $descricaoCompleta = "Relato enviado via sistema.";
        $descricaoCompleta .= "\n----------------\n";
        $descricaoCompleta .= "Enviado por: " . $remetenteNome . " (ID: " . $remetenteId . ")\n";
        $descricaoCompleta .= "Data: " . date('d/m/Y H:i');

       // Cria a tarefa
        $sql = "INSERT INTO tarefas (usuario_id, titulo, descricao, status, prioridade) 
        VALUES (?, ?, ?, 'Pendente', 1)";

        $stmtInsert = $pdo->prepare($sql);
        $stmtInsert->execute([$adminId, $tituloTarefa, $descricaoCompleta]);
        $novaTarefaId = $pdo->lastInsertId();
        $sqlTag = "INSERT INTO tarefa_tags (tarefa_id, tag_id) VALUES (?, ?)";
        $stmtTag = $pdo->prepare($sqlTag);
        $stmtTag->execute([$novaTarefaId, 1]);

        echo json_encode(['status' => 'success']);

    } catch (Exception $e) {
        error_log($e->getMessage());
        echo json_encode(['error' => 'Erro interno ao processar.']);
    }
}
?>