<?php

namespace App\Http\Controllers;

use App\Services\GoogleLogin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;
use RuntimeException;
use Throwable;

final class AuthController
{
    public function home(): RedirectResponse
    {
        return redirect('/views/index.php');
    }

    public function login(Request $request): View|RedirectResponse
    {
        if ($request->user()) {
            return $this->home();
        }
        if ($request->is('auth/logout.php')) {
            return redirect('/auth/login.php');
        }
        $callback = config('axis.google.redirect');

        return view('login', ['loginUrl' => substr($callback, 0, strrpos($callback, '/') + 1).'start_google.php']);
    }

    public function start(Request $request): RedirectResponse
    {
        if ($request->user()) {
            return $this->home();
        }
        $state = bin2hex(random_bytes(32));
        $request->session()->put('google_oauth_state', ['value' => $state, 'created_at' => time()]);

        return redirect()->away('https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
            'state' => $state,
            'client_id' => config('axis.google.client_id'),
            'redirect_uri' => config('axis.google.redirect'),
            'response_type' => 'code',
            'scope' => 'email profile https://www.googleapis.com/auth/calendar.readonly',
            'access_type' => 'offline',
            'prompt' => 'select_account',
        ]));
    }

    public function callback(Request $request, GoogleLogin $google): RedirectResponse|Response
    {
        $session = $request->session();
        $pending = $session->pull('google_oauth_state');
        $state = $request->query('state');
        $code = $request->query('code');
        try {
            if (! is_string($state) || ! is_string($pending['value'] ?? null) || ! hash_equals($pending['value'], $state)
                || ! is_int($pending['created_at'] ?? null) || $pending['created_at'] > time() || time() - $pending['created_at'] >= 300
                || $request->query->has('error') || ! is_string($code) || $code === '') {
                throw new RuntimeException('Tentativa OAuth inválida.');
            }

            [$id, $new] = $google->authenticate($code);
            $session->invalidate();
            $session->regenerateToken();
            $now = time();
            $session->put([
                'user_id' => $id, 'axis_tour_pending' => $new,
                'CREATED' => $now, 'AUTH_STARTED' => $now, 'LAST_ACTIVITY' => $now,
            ]);

            return redirect($new ? '/views/onboarding.php' : '/views/index.php');
        } catch (Throwable) {
            $session->invalidate();
            $session->regenerateToken();

            return response()->view('login-error', [], 400);
        }
    }

    public function csrf(Request $request): JsonResponse
    {
        return response()->json(['csrf_token' => $request->session()->token()]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['status' => 'success']);
    }
}
