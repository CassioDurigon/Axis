<?php
// api/api_colaboradores.php
ini_set('display_errors', 0);
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json; charset=utf-8');

// 1. Verificações de segurança
if (!isset($_SESSION['user_id'])) {
    echo json_encode([]);
    exit;
}

$termo = $_GET['q'] ?? '';
$usuario_id = $_SESSION['user_id'];

if (strlen($termo) < 2) {
    echo json_encode([]);
    exit;
}

try {
    // 2. Descobre o domínio do usuário logado
    $stmtOrg = $pdo->prepare("SELECT dominio_org FROM usuarios WHERE id = ?");
    $stmtOrg->execute([$usuario_id]);
    $userOrg = $stmtOrg->fetch(PDO::FETCH_ASSOC);
    $meuDominio = $userOrg['dominio_org'] ?? null;

    // Se o usuário não tiver domínio (ex: gmail comum), não retorna ninguém 
    // ou retorna vazio para segurança corporativa.
    if (empty($meuDominio)) {
        echo json_encode([]);
        exit;
    }

    // 3. Query Filtrada por Domínio
    // Adicionamos "AND dominio_org = ?" para garantir que só traga colegas da mesma organização
    $sql = "SELECT id, nome, email, foto_url 
            FROM usuarios 
            WHERE (nome LIKE ? OR email LIKE ?) 
            AND id != ? 
            AND dominio_org = ? 
            LIMIT 5";

    $stmt = $pdo->prepare($sql);
    $likeTerm = "%" . $termo . "%";

    // Parâmetros: 1.Nome, 2.Email, 3.Eu mesmo (excluir), 4.Meu Domínio
    $stmt->execute([$likeTerm, $likeTerm, $usuario_id, $meuDominio]);

    $usuarios = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (!$usuarios) {
        $usuarios = [];
    }

    echo json_encode($usuarios);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
?>  