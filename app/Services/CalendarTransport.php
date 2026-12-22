<?php

namespace App\Services;

use App\Http\ApiException;
use CurlHandle;
use RuntimeException;

class CalendarTransport
{
    // Mesmo limite para listagem, atualização de token e eventos em paralelo.
    private function handle(string $url, ?string $token, ?string &$body): CurlHandle
    {
        $handle = curl_init($url);
        $body = '';
        curl_setopt_array($handle, [
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_HTTPHEADER => $token === null ? [] : ['Authorization: Bearer '.$token],
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                if (strlen($body) + strlen($chunk) > 2097152) {
                    return 0;
                }
                $body .= $chunk;

                return strlen($chunk);
            },
        ]);

        return $handle;
    }

    private function decode(CurlHandle $handle, string $body): array
    {
        $status = curl_getinfo($handle, CURLINFO_HTTP_CODE);
        if ($status === 401) {
            throw new ApiException(401, 'GOOGLE_REAUTH_REQUIRED');
        }
        if (curl_errno($handle) !== 0 || $status !== 200) {
            throw new RuntimeException('Calendar transport failed');
        }
        $value = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
        if (! is_array($value)) {
            throw new RuntimeException('Calendar payload invalid');
        }

        return $value;
    }

    public function refresh(string $refreshToken): array
    {
        $handle = $this->handle('https://oauth2.googleapis.com/token', null, $body);
        curl_setopt($handle, CURLOPT_POSTFIELDS, http_build_query([
            'client_id' => config('axis.google.client_id'),
            'client_secret' => config('axis.google.client_secret'),
            'refresh_token' => $refreshToken, 'grant_type' => 'refresh_token',
        ]));
        curl_exec($handle);

        return $this->decode($handle, $body);
    }

    public function calendars(string $token): array
    {
        $handle = $this->handle('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=100', $token, $body);
        curl_exec($handle);

        return $this->decode($handle, $body);
    }

    public function events(string $token, array $calendars, string $start, string $end): iterable
    {
        $query = http_build_query([
            'timeMin' => $start, 'timeMax' => $end,
            'singleEvents' => 'true', 'orderBy' => 'startTime', 'maxResults' => 250,
        ]);
        $multi = curl_multi_init();
        $handles = $bodies = [];
        try {
            foreach ($calendars as $key => $calendar) {
                $url = 'https://www.googleapis.com/calendar/v3/calendars/'.urlencode($calendar['id']).'/events?'.$query;
                $handles[$key] = $this->handle($url, $token, $bodies[$key]);
                curl_multi_add_handle($multi, $handles[$key]);
            }
            do {
                if (curl_multi_exec($multi, $active) !== CURLM_OK) {
                    throw new RuntimeException('Calendar transport failed');
                }
                if ($active && curl_multi_select($multi, 0.2) === -1) {
                    usleep(10000);
                }
            } while ($active);

            foreach ($handles as $key => $handle) {
                yield $key => $this->decode($handle, $bodies[$key]);
                unset($bodies[$key]);
            }
        } finally {
            foreach ($handles as $handle) {
                curl_multi_remove_handle($multi, $handle);
            }
            curl_multi_close($multi);
        }
    }
}
