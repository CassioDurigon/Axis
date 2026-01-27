<?php
require '../config/db_connect.php';
require '../config/session_config.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    exit;
}

$meuId = $_SESSION['user_id'];

// Descobre minha organização
$stmt = $pdo->prepare("SELECT dominio_org FROM usuarios WHERE id = ?");
$stmt->execute([$meuId]);
$minhaOrg = $stmt->fetchColumn();

// Se eu não tenho organização (sou Gmail), não posso listar ninguém
if (!$minhaOrg) {
    echo json_encode([]);
    exit;
}

// Busca usuários da MESMA organização, exceto eu mesmo
$termo = $_GET['q'] ?? '';
$sql = "SELECT id, nome, foto_url FROM usuarios WHERE dominio_org = ? AND id != ? AND nome LIKE ? LIMIT 5";
$stmtBusca = $pdo->prepare($sql);
$stmtBusca->execute([$minhaOrg, $meuId, "%$termo%"]);

echo json_encode($stmtBusca->fetchAll());
?>