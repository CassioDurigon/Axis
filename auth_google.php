<?php
require 'session_config.php'; // Sessão segura
require 'db_connect.php';
require 'config_google.php';

if (isset($_GET['code'])) {
    $code = $_GET['code'];

    // 1. Troca o código pelo Token
    $tokenUrl = 'https://oauth2.googleapis.com/token';
    $postData = [
        'code' => $code,
        'client_id' => GOOGLE_CLIENT_ID,
        'client_secret' => GOOGLE_CLIENT_SECRET,
        'redirect_uri' => GOOGLE_REDIRECT_URL,
        'grant_type' => 'authorization_code'
    ];

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $tokenUrl);
    curl_setopt($ch, CURLOPT_POST, 1);
    curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($postData));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    $response = curl_exec($ch);
    curl_close($ch);

    $tokenData = json_decode($response, true);

    if (!isset($tokenData['access_token'])) {
        die('Erro ao conectar com Google. Tente novamente.');
    }

    // 2. Pega os dados do Usuário
    $userInfoUrl = 'https://www.googleapis.com/oauth2/v1/userinfo?access_token=' . $tokenData['access_token'];
    $userInfo = json_decode(file_get_contents($userInfoUrl), true);

    $googleId = $userInfo['id'];
    $email = $userInfo['email'];
    $nome = $userInfo['name'];
    $foto = $userInfo['picture'];

    // 3. Verifica ou Cria no Banco
    $stmt = $pdo->prepare("SELECT * FROM usuarios WHERE google_id = ?");
    $stmt->execute([$googleId]);
    $user = $stmt->fetch();

    $isNewUser = false; // Flag de controle

    if (!$user) {
        $stmtEmail = $pdo->prepare("SELECT * FROM usuarios WHERE email = ?");
        $stmtEmail->execute([$email]);
        $userEmail = $stmtEmail->fetch();

        if ($userEmail) {
            // Atualiza (não é novo de verdade, só vinculou conta)
            $stmtUpdate = $pdo->prepare("UPDATE usuarios SET google_id = ?, foto_url = ? WHERE id = ?");
            $stmtUpdate->execute([$googleId, $foto, $userEmail['id']]);
            $userId = $userEmail['id'];
        } else {
            // CRIOU NOVO: Aqui ativamos o Onboarding
            $stmtInsert = $pdo->prepare("INSERT INTO usuarios (nome, email, google_id, foto_url) VALUES (?, ?, ?, ?)");
            $stmtInsert->execute([$nome, $email, $googleId, $foto]);
            $userId = $pdo->lastInsertId();
            $isNewUser = true;
        }
    } else {
        $userId = $user['id'];
        $pdo->prepare("UPDATE usuarios SET foto_url = ? WHERE id = ?")->execute([$foto, $userId]);
    }

    // 4. Salva Sessão
    $_SESSION['user_id'] = $userId;
    $_SESSION['user_nome'] = $nome;
    $_SESSION['user_foto'] = $foto;

    // 5. Redirecionamento Inteligente
    if ($isNewUser) {
        header('Location: onboarding.php');
    } else {
        header('Location: index.php');
    }
    exit;
} else {
    header('Location: login.php');
    exit;
}
?>