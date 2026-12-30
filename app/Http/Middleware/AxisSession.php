<?php

namespace App\Http\Middleware;

use App\Http\ApiException;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

final class AxisSession
{
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $now = time();
        $user = null;
        if ($session->has('user_id')) {
            $start = $session->get('AUTH_STARTED');
            $last = $session->get('LAST_ACTIVITY');
            if (is_int($start) && is_int($last) && $now >= $last && $last >= $start &&
                $now - $start < 604800 && $now - $last < 86400) {
                $user = DB::table('usuarios')->find($session->get('user_id'), ['id', 'nome', 'foto_url', 'dominio_org']);
            }
            if (! $user) {
                $session->invalidate();
                $session->regenerateToken();
            } else {
                if ($now - $session->get('CREATED', $start) >= 86400) {
                    $session->migrate(true);
                    $session->put('CREATED', $now);
                }
                $session->put('LAST_ACTIVITY', $now);
            }
        }

        $request->setUserResolver(fn () => $user);
        $path = $request->route()->uri();
        $limit = match ($path) {
            'auth/start_google.php', 'auth/auth_google.php' => 30,
            'api/api_agenda.php', 'api/redmine.php' => 60,
            'core/sync.php' => 180,
            default => null,
        };
        if ($limit !== null) {
            $key = $path.':'.($user ? 'user:'.$user->id : 'ip:'.$request->ip());
            if (RateLimiter::tooManyAttempts($key, $limit)) {
                throw new ApiException(429, 'RATE_LIMIT', ['Retry-After' => RateLimiter::availableIn($key)]);
            }
            RateLimiter::hit($key);
        }

        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
