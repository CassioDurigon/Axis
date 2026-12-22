<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
