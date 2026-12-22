<?php

namespace App\Http\Middleware;

use App\Http\ApiException;
use Closure;
use Illuminate\Http\Request;
use JsonException;
use Symfony\Component\HttpFoundation\Response;

final class RequireUser
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()) {
            if ($request->is('views/*')) {
                return redirect('/auth/login.php');
            }

            throw new ApiException(401, 'UNAUTHORIZED');
        }

        if (! $request->isMethodSafe()) {
            $this->validateMutation($request);
        }

        return $next($request);
    }

    private function validateMutation(Request $request): void
    {
        if ((int) $request->header('Content-Length') > 1048576 || strlen($request->getContent()) > 1048576) {
            throw new ApiException(413, 'PAYLOAD_TOO_LARGE');
        }
        if (strtolower(trim(explode(';', $request->header('Content-Type', ''))[0])) !== 'application/json') {
            throw new ApiException(415, 'UNSUPPORTED_MEDIA_TYPE');
        }

        $token = $request->header('X-CSRF-Token');
        if (! is_string($token) || ! hash_equals($request->session()->token(), $token)) {
            throw new ApiException(403, 'CSRF_INVALID');
        }
        $origin = $request->header('Origin');
        $expected = config('axis.origin') ?: $request->getSchemeAndHttpHost();
        $invalidOrigin = $origin === null
            ? $request->header('Sec-Fetch-Site') === 'cross-site'
            : ! preg_match('~\Ahttps?://[a-z0-9.\[\]:-]+\z~iD', $origin) || strcasecmp($origin, rtrim($expected, '/')) !== 0;
        if ($invalidOrigin) {
            throw new ApiException(403, 'ORIGIN_INVALID');
        }

        try {
            json_decode($request->getContent(), true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ApiException(400, 'INVALID_JSON');
        }
        if (! str_starts_with(ltrim($request->getContent()), '{')) {
            throw new ApiException(400, 'INVALID_PAYLOAD');
        }
    }
}
