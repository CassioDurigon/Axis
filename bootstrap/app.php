<?php

use App\Http\ApiException;
use App\Http\Middleware\AxisSession;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull;
use Illuminate\Foundation\Http\Middleware\TrimStrings;
use Illuminate\Http\Middleware\HandleCors;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;

require_once __DIR__.'/../config/version.php';

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(web: __DIR__.'/../routes/web.php')
    ->withMiddleware(function (Middleware $middleware) {
        // O contrato JSON diferencia strings vazias, null e campos ausentes.
        $middleware->remove([TrimStrings::class, ConvertEmptyStringsToNull::class, HandleCors::class]);
        $middleware->group('web', [
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
            AxisSession::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Erros HTTP recebem só metadados no log. Exceções podem conter SQL e tokens.
        $exceptions->report(fn (Throwable $error) => app()->runningInConsole() ? null : false);
        $exceptions->render(fn (Throwable $error, Request $request) => ApiException::response($error, $request));
    })->create();

// version.php é gerenciado manualmente e define constantes fora do cache de configuração.
return $app->useConfigPath(__DIR__.'/../config/laravel');
