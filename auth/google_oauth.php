<?php

const AXIS_OAUTH_STATE_TTL = 300;

function axisOAuthStart(array &$session): string
{
    $state = bin2hex(random_bytes(32));
    $session['google_oauth_state'] = ['value' => $state, 'created_at' => time()];
    return $state;
}

function axisOAuthConsumeState(array &$session, $received): void
{
    $pending = $session['google_oauth_state'] ?? null;
    unset($session['google_oauth_state']); // Consome antes de chamar o provedor, inclusive em falhas.
    $now = time();
    if (!is_array($pending) || !is_string($received) ||
        !is_string($pending['value'] ?? null) || !is_int($pending['created_at'] ?? null) ||
        $pending['created_at'] > $now || $now - $pending['created_at'] >= AXIS_OAUTH_STATE_TTL ||
        !preg_match('/\A[a-f0-9]{64}\z/', $received) || !hash_equals($pending['value'], $received)) {
        throw new RuntimeException('Tentativa OAuth inválida.');
    }
}

final class AxisGoogleOAuth
{
    private $transport;

    // Injeção por código PHP para testes; nunca por parâmetro HTTP/configuração pública.
    public function __construct(?callable $transport = null)
    {
        $this->transport = $transport ?? [self::class, 'request'];
    }

    private static function request(string $url, string $method, array $headers, ?string $body): array
    {
        $ch = curl_init($url);
        try {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_HTTPHEADER => $headers, CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15,
            ]);
            if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
            $raw = curl_exec($ch);
            $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            if ($raw === false || $status < 200 || $status >= 300) throw new RuntimeException('Provedor indisponível.');
            $data = json_decode($raw, true);
            if (!is_array($data) || isset($data['error'])) throw new RuntimeException('Resposta OAuth inválida.');
            return $data;
        } finally { curl_close($ch); }
    }

    public function identity(string $code): array
    {
        $tokens = ($this->transport)('https://oauth2.googleapis.com/token', 'POST',
            ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json'],
            http_build_query(['code' => $code, 'client_id' => GOOGLE_CLIENT_ID,
                'client_secret' => GOOGLE_CLIENT_SECRET, 'redirect_uri' => GOOGLE_REDIRECT_URL,
                'grant_type' => 'authorization_code']));
        $accessToken = $tokens['access_token'] ?? null;
        $expires = $tokens['expires_in'] ?? null;
        if (!is_string($accessToken) || !preg_match('/\A[A-Za-z0-9._~+\/-]+={0,2}\z/', $accessToken) ||
            !is_int($expires) || $expires <= 0 || $expires > PHP_INT_MAX - time() ||
            (isset($tokens['token_type']) && (!is_string($tokens['token_type']) || strcasecmp($tokens['token_type'], 'Bearer') !== 0)) ||
            (isset($tokens['refresh_token']) && !is_string($tokens['refresh_token']))) {
            throw new RuntimeException('Resposta OAuth inválida.');
        }
        $user = ($this->transport)('https://www.googleapis.com/oauth2/v1/userinfo', 'GET',
            ['Authorization: Bearer ' . $accessToken, 'Accept: application/json'], null);
        $verified = false;
        foreach (['verified_email', 'email_verified'] as $field) {
            if (array_key_exists($field, $user)) {
                if ($user[$field] !== true) throw new RuntimeException('Identidade não verificada.');
                $verified = true;
            }
        }
        if (!$verified || !is_string($user['id'] ?? null) || $user['id'] === '' ||
            !is_string($user['email'] ?? null) || !filter_var($user['email'], FILTER_VALIDATE_EMAIL) ||
            (isset($user['name']) && !is_string($user['name'])) ||
            (isset($user['picture']) && !is_string($user['picture']))) {
            throw new RuntimeException('Identidade não verificada.');
        }
        return ['user' => $user, 'access_token' => $accessToken,
            'refresh_token' => $tokens['refresh_token'] ?? null,
            'expiry' => date('Y-m-d H:i:s', time() + $expires)];
    }
}

/** Fluxo compartilhado pelo callback HTTP e testes com transporte simulado. */
function axisGoogleLogin(?PDO $pdo, array $query, ?AxisGoogleOAuth $client = null): string
{
    try {
        axisOAuthConsumeState($_SESSION, $query['state'] ?? null);
        if (isset($query['error']) || !is_string($query['code'] ?? null) || $query['code'] === '') throw new RuntimeException('Autorização recusada.');
        $identity = ($client ?? new AxisGoogleOAuth())->identity($query['code']);
        $_SESSION = [];
        if (!session_regenerate_id(true)) throw new RuntimeException('Falha ao renovar sessão.');
        $_SESSION['CREATED'] = time();
        if (!$pdo) throw new RuntimeException('Banco indisponível.');
        $userInfo = $identity['user'];
        $googleId = $userInfo['id'];
        $email = $userInfo['email'];
        $nome = $userInfo['name'] ?? 'Usuário';
        $foto = $userInfo['picture'] ?? null;
        $accessToken = $identity['access_token'];
        $refreshToken = $identity['refresh_token'];
        $expiryDate = $identity['expiry'];

        // Regra de domínio existente, preservada.
        $parts = explode('@', $email);
        $dominio = end($parts);
        $provedoresPublicos = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'yahoo.com.br', 'live.com', 'icloud.com'];
        $orgDomain = in_array(strtolower($dominio), $provedoresPublicos) ? null : strtolower($dominio);

        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT * FROM usuarios WHERE google_id = ?');
        $stmt->execute([$googleId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        $isNewUser = false;
        if (!$user) {
            $stmtEmail = $pdo->prepare('SELECT * FROM usuarios WHERE email = ?');
            $stmtEmail->execute([$email]);
            $userEmail = $stmtEmail->fetch(PDO::FETCH_ASSOC);
            if ($userEmail) {
                $sql = 'UPDATE usuarios SET google_id=?, foto_url=?, google_access_token=?, token_expires_in=? WHERE id=?';
                $params = [$googleId, $foto, $accessToken, $expiryDate, $userEmail['id']];
                if ($refreshToken) {
                    $sql = 'UPDATE usuarios SET google_id=?, foto_url=?, google_access_token=?, token_expires_in=?, google_refresh_token=? WHERE id=?';
                    $params = [$googleId, $foto, $accessToken, $expiryDate, $refreshToken, $userEmail['id']];
                }
                $pdo->prepare($sql)->execute($params);
                $userId = $userEmail['id'];
            } else {
                $stmtInsert = $pdo->prepare('INSERT INTO usuarios (nome, email, google_id, foto_url, dominio_org, google_access_token, google_refresh_token, token_expires_in) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
                $stmtInsert->execute([$nome, $email, $googleId, $foto, $orgDomain, $accessToken, $refreshToken, $expiryDate]);
                $userId = $pdo->lastInsertId();
                $isNewUser = true;
            }
        } else {
            $userId = $user['id'];
            $sql = 'UPDATE usuarios SET foto_url=?, google_access_token=?, token_expires_in=? WHERE id=?';
            $params = [$foto, $accessToken, $expiryDate, $userId];
            if ($refreshToken) {
                $sql = 'UPDATE usuarios SET foto_url=?, google_access_token=?, token_expires_in=?, google_refresh_token=? WHERE id=?';
                $params = [$foto, $accessToken, $expiryDate, $refreshToken, $userId];
            }
            $pdo->prepare($sql)->execute($params);
        }
        require_once __DIR__.'/../core/task_status.php';
        axisSeedStatuses($pdo,(int)$userId);
        $pdo->commit();
        $_SESSION['axis_tour_pending'] = $isNewUser || !empty($_SESSION['axis_tour_pending']);
        $_SESSION['user_id'] = $userId;
        $_SESSION['user_nome'] = $nome;
        $_SESSION['user_foto'] = $foto;
        return $isNewUser ? '../views/onboarding.php' : '../views/index.php';
    } catch (Throwable $e) {
        $_SESSION = [];
        if ($pdo && $pdo->inTransaction()) $pdo->rollBack();
        // Não propagar resposta bruta, parâmetros ou causa da exceção.
        throw new RuntimeException('Não foi possível entrar. Inicie uma nova tentativa de login.');
    }
}
