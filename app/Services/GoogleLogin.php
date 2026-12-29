<?php

namespace App\Services;

use App\Domain\TaskStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class GoogleLogin
{
    public function authenticate(string $code): array
    {
        $client = Http::acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout(15);
        $tokens = (clone $client)->asForm()->post('https://oauth2.googleapis.com/token', [
            'code' => $code,
            'client_id' => config('axis.google.client_id'),
            'client_secret' => config('axis.google.client_secret'),
            'redirect_uri' => config('axis.google.redirect'),
            'grant_type' => 'authorization_code',
        ]);
        $access = $tokens['access_token'] ?? null;
        $expires = $tokens['expires_in'] ?? null;
        $refresh = $tokens['refresh_token'] ?? null;
        if (! $tokens->successful() || isset($tokens['error']) || ! is_string($access)
            || ! preg_match('/\A[A-Za-z0-9._~+\/-]+={0,2}\z/', $access)
            || ! is_int($expires) || $expires <= 0 || $expires > PHP_INT_MAX - time()
            || (isset($tokens['token_type']) && (! is_string($tokens['token_type']) || strcasecmp($tokens['token_type'], 'Bearer') !== 0))
            || ($refresh !== null && ! is_string($refresh))) {
            throw new RuntimeException('Resposta OAuth inválida.');
        }

        $response = $client->withToken($access)->get('https://www.googleapis.com/oauth2/v1/userinfo');
        $identity = $response->json();
        if (! $response->successful() || ! is_array($identity) || isset($identity['error'])
            || ! is_string($identity['id'] ?? null) || $identity['id'] === ''
            || ! is_string($identity['email'] ?? null) || ! filter_var($identity['email'], FILTER_VALIDATE_EMAIL)
            || (isset($identity['name']) && ! is_string($identity['name']))
            || (isset($identity['picture']) && ! is_string($identity['picture']))) {
            throw new RuntimeException('Identidade inválida.');
        }
        $flags = array_intersect_key($identity, ['verified_email' => true, 'email_verified' => true]);
        if (! $flags || array_filter($flags, fn ($value) => $value !== true)) {
            throw new RuntimeException('E-mail não verificado.');
        }

        return DB::transaction(function () use ($identity, $access, $refresh, $expires) {
            $user = DB::table('usuarios')->where('google_id', $identity['id'])->lockForUpdate()->first(['id', 'google_id']);
            if (($user && $user->google_id !== $identity['id'])
                || (! $user && DB::table('usuarios')->where('email', $identity['email'])->exists())) {
                throw new RuntimeException('Vínculo Google não confirmado.');
            }
            $fields = [
                'google_id' => $identity['id'],
                'foto_url' => $identity['picture'] ?? null,
                'google_access_token' => GoogleTokens::encrypt($access),
                'token_expires_in' => date('Y-m-d H:i:s', time() + $expires),
            ];
            if ($refresh) {
                $fields['google_refresh_token'] = GoogleTokens::encrypt($refresh);
            }

            if ($user) {
                $id = $user->id;
                DB::table('usuarios')->where('id', $id)->update($fields);
            } else {
                $domain = strtolower(substr(strrchr($identity['email'], '@'), 1));
                $public = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'yahoo.com.br', 'live.com', 'icloud.com'];
                $id = DB::table('usuarios')->insertGetId($fields + [
                    'nome' => $identity['name'] ?? 'Usuário',
                    'email' => $identity['email'],
                    'dominio_org' => in_array($domain, $public, true) ? null : $domain,
                ]);
            }

            TaskStatus::seedStatuses(DB::connection()->getPdo(), $id);

            return [$id, ! $user];
        });
    }
}
