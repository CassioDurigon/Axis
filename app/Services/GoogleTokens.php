<?php

namespace App\Services;

use Illuminate\Encryption\Encrypter;
use RuntimeException;

final class GoogleTokens
{
    private static function cipher(): Encrypter
    {
        $key = config('axis.google.token_key');
        if (! $key && app()->environment('local', 'testing')) {
            return app('encrypter');
        }
        if (! is_string($key) || ! str_starts_with($key, 'base64:')) {
            throw new RuntimeException('Configure AXIS_TOKEN_KEY antes de migrar.');
        }

        return new Encrypter(base64_decode(substr($key, 7), true), 'aes-256-cbc');
    }

    public static function encrypt(string $token): string
    {
        return 'v1:'.self::cipher()->encryptString($token);
    }

    public static function decrypt(string $value): string
    {
        if (! str_starts_with($value, 'v1:')) {
            throw new RuntimeException('Formato de token desconhecido.');
        }

        return self::cipher()->decryptString(substr($value, 3));
    }
}
