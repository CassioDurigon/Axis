<?php
const AXIS_SESSION_ABSOLUTE = 604800;
const AXIS_SESSION_IDLE = 86400;
function axisSessionSecureCookie(): bool {
    return !(getenv('APP_ENV') === 'local' && getenv('SESSION_COOKIE_SECURE') === 'false');
}
function axisInvalidateSession(): void {
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE) {
        $cookie = session_get_cookie_params();
        unset($cookie['lifetime']);
        setcookie(session_name(), '', array_merge($cookie, ['expires'=>time()-3600]));
        session_destroy();
    }
}
function axisSessionExpired(array $session, int $now): bool {
    $start = $session['AUTH_STARTED'] ?? $session['CREATED'] ?? $now;
    $last = $session['LAST_ACTIVITY'] ?? $start;
    return !is_int($start) || !is_int($last) || $start > $now || $last > $now ||
        $now - $start >= AXIS_SESSION_ABSOLUTE || $now - $last >= AXIS_SESSION_IDLE;
}
