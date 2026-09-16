<?php
require_once __DIR__.'/../core/security.php';
require_once __DIR__.'/../core/session_policy.php';

// Physical relocation is a deployment concern; never create or move directories here.
$sessPath = getenv('AXIS_SESSION_PATH') ?: dirname(__DIR__).'/sessions';
if (!is_dir($sessPath) || !is_writable($sessPath)) throw new RuntimeException('Session storage unavailable');
session_save_path($sessPath);
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
ini_set('session.use_trans_sid', '0');
ini_set('session.gc_probability', '1');
ini_set('session.gc_divisor', '100');
ini_set('session.gc_maxlifetime', (string)AXIS_SESSION_ABSOLUTE);
// Insecure cookies require both explicit local environment and explicit opt-out.
$secure = axisSessionSecureCookie();
session_set_cookie_params(['lifetime'=>AXIS_SESSION_ABSOLUTE, 'path'=>'/', 'domain'=>'',
    'secure'=>$secure, 'httponly'=>true, 'samesite'=>'Lax']);
if (!session_start()) throw new RuntimeException('Session unavailable');
$now = time();
if (isset($_SESSION['user_id'])) {
    if (axisSessionExpired($_SESSION, $now)) {
        axisInvalidateSession();
    } else {
        require_once __DIR__.'/db_connect.php';
        if (!$pdo) throw new RuntimeException('Database unavailable');
        $active = $pdo->prepare('SELECT id FROM usuarios WHERE id=?');
        $active->execute([$_SESSION['user_id']]);
        if (!$active->fetchColumn()) axisInvalidateSession();
        else {
            $_SESSION['AUTH_STARTED'] ??= $_SESSION['CREATED'] ?? $now;
            $_SESSION['LAST_ACTIVITY'] = $now;
        }
    }
}
// Expired accounts may land directly on login: OAuth needs a fresh anonymous session.
if (session_status() !== PHP_SESSION_ACTIVE) {
    session_id('');
    if (!session_start()) throw new RuntimeException('Session unavailable');
}
if (session_status() === PHP_SESSION_ACTIVE) {
    if ($now - ($_SESSION['CREATED'] ?? $now) >= 86400) {
        if (!session_regenerate_id(true)) throw new RuntimeException('Session unavailable');
        $_SESSION['CREATED'] = $now;
    }
    $_SESSION['CREATED'] ??= $now;
}
