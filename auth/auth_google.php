<?php
/* auth_google.php - ATUALIZADO */
require '../config/session_config.php';
require '../config/db_connect.php';
require '../config/config_google.php';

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
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true); // Mantenha true para segurança
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);
    $response = curl_exec($ch);
    curl_close($ch);

    $tokenData = json_decode($response, true);

    if (!isset($tokenData['access_token'])) {
        die('Erro ao conectar com Google: ' . ($tokenData['error_description'] ?? 'Erro desconhecido'));
    }

    // DADOS DO TOKEN
    $accessToken = $tokenData['access_token'];
    $refreshToken = $tokenData['refresh_token'] ?? null; // Google só manda na primeira vez
    $expiresIn = $tokenData['expires_in']; // Geralmente 3599 segundos
    $expiryDate = date('Y-m-d H:i:s', time() + $expiresIn);

    // 2. Pega os dados do Usuário
    $userInfoUrl = 'https://www.googleapis.com/oauth2/v1/userinfo?access_token=' . $accessToken;
    $userInfo = json_decode(file_get_contents($userInfoUrl), true);

    $googleId = $userInfo['id'];
    $email = $userInfo['email'];
    $nome = $userInfo['name'];
    $foto = $userInfo['picture'];

    // Lógica de Domínio (Mantida)
    $parts = explode('@', $email);
    $dominio = end($parts);
    $provedoresPublicos = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'yahoo.com.br', 'live.com', 'icloud.com'];
    $orgDomain = in_array(strtolower($dominio), $provedoresPublicos) ? null : strtolower($dominio);

    // 3. Verifica ou Cria no Banco (ATUALIZADO PARA SALVAR TOKENS)
    $stmt = $pdo->prepare("SELECT * FROM usuarios WHERE google_id = ?");
    $stmt->execute([$googleId]);
    $user = $stmt->fetch();

    $isNewUser = false;
    $userId = null;

    if (!$user) {
        $stmtEmail = $pdo->prepare("SELECT * FROM usuarios WHERE email = ?");
        $stmtEmail->execute([$email]);
        $userEmail = $stmtEmail->fetch();

        if ($userEmail) {
            // Atualiza usuário existente pelo email
            $sql = "UPDATE usuarios SET google_id=?, foto_url=?, google_access_token=?, token_expires_in=? WHERE id=?";
            $params = [$googleId, $foto, $accessToken, $expiryDate, $userEmail['id']];

            // Só atualiza refresh token se vier um novo
            if ($refreshToken) {
                $sql = "UPDATE usuarios SET google_id=?, foto_url=?, google_access_token=?, token_expires_in=?, google_refresh_token=? WHERE id=?";
                $params = [$googleId, $foto, $accessToken, $expiryDate, $refreshToken, $userEmail['id']];
            }

            $pdo->prepare($sql)->execute($params);
            $userId = $userEmail['id'];
        } else {
            // Cria Novo
            $stmtInsert = $pdo->prepare("INSERT INTO usuarios (nome, email, google_id, foto_url, dominio_org, google_access_token, google_refresh_token, token_expires_in) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $stmtInsert->execute([$nome, $email, $googleId, $foto, $orgDomain, $accessToken, $refreshToken, $expiryDate]);
            $userId = $pdo->lastInsertId();
            $isNewUser = true;
        }
    } else {
        // Atualiza usuário existente pelo Google ID
        $userId = $user['id'];

        $sql = "UPDATE usuarios SET foto_url=?, google_access_token=?, token_expires_in=? WHERE id=?";
        $params = [$foto, $accessToken, $expiryDate, $userId];

        if ($refreshToken) {
            $sql = "UPDATE usuarios SET foto_url=?, google_access_token=?, token_expires_in=?, google_refresh_token=? WHERE id=?";
            $params = [$foto, $accessToken, $expiryDate, $refreshToken, $userId];
        }

        $pdo->prepare($sql)->execute($params);
    }

    $_SESSION['user_id'] = $userId;
    $_SESSION['user_nome'] = $nome;
    $_SESSION['user_foto'] = $foto;

    if ($isNewUser) {
        header('Location: ../views/onboarding.php');
    } else {
        header('Location: ../views/index.php');
    }
    exit;
} else {
    header('Location: ../auth/login.php');
    exit;
}
?>