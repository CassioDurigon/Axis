<?php

namespace App\Services;

use App\Domain\Input;
use App\Http\ApiException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

final class RedmineTransport
{
    public function __construct(private string $key, public readonly int $account = 0) {}

    public function encryptedKey(): string
    {
        return Credentials::encrypt($this->key);
    }

    public static function url(): string
    {
        $url = config('axis.redmine_url');
        if (! $url || strlen($url) > 255 || ! filter_var($url, FILTER_VALIDATE_URL)
            || parse_url($url, PHP_URL_SCHEME) !== 'https'
            || array_intersect(['user', 'pass', 'query', 'fragment'], array_keys(parse_url($url)))) {
            return '';
        }

        return $url;
    }

    private function request(string $path, ?array $entry = null): Response
    {
        if (! self::url()) {
            throw new ApiException(409, 'REDMINE_DISABLED');
        }
        $http = Http::acceptJson()->withHeaders(['X-Redmine-API-Key' => $this->key])
            ->withoutRedirecting()->connectTimeout(4)->timeout(12);
        $url = self::url().'/'.$path;
        try {
            return $entry === null ? $http->get($url) : $http->post($url, ['time_entry' => $entry]);
        } catch (ConnectionException) {
            throw new ApiException(502, 'REDMINE_UNAVAILABLE');
        }
    }

    public function get(string $path, array $params = []): array
    {
        $response = $this->request($path.'.json'.($params ? '?'.http_build_query($params) : ''));
        if ($response->unauthorized()) {
            throw new ApiException(422, 'REDMINE_KEY');
        }
        if ($response->forbidden() || $response->notFound()) {
            throw new ApiException(403, 'REDMINE_ACCESS');
        }
        if (! $response->ok() || ! is_array($response->json())) {
            throw new ApiException(502, 'REDMINE_UNAVAILABLE');
        }

        return $response->json();
    }

    public function issue(int $id): array
    {
        $issue = $this->get("issues/$id")['issue'] ?? [];
        if (($issue['id'] ?? null) !== $id || ! is_string($issue['subject'] ?? null)) {
            throw new ApiException(502, 'REDMINE_UNAVAILABLE');
        }

        return ['id' => $id, 'titulo' => $issue['subject'], 'projeto' => $issue['project']['name'] ?? '',
            'projeto_id' => Input::int($issue['project']['id'] ?? null), 'link' => self::url()."/issues/$id"];
    }

    public function lookup(int $uid, int $id): array
    {
        // Comprovante da consulta para salvar o vínculo sem HTTP dentro da transação do Axis.
        return $this->issue($id) + ['vinculo' => Crypt::encryptString(json_encode([$uid, $this->account, self::url(), $id]))];
    }

    public function activities(int $project): array
    {
        $data = $this->get("projects/$project", ['include' => 'time_entry_activities']);
        $list = [];
        foreach ($data['project']['time_entry_activities'] ?? [] as $item) {
            if (($item['active'] ?? true) && isset($item['id'], $item['name'])) {
                $list[] = ['id' => Input::int($item['id']), 'nome' => $item['name']];
            }
        }
        if (! $list) {
            throw new ApiException(422, 'REDMINE_ACTIVITIES');
        }

        return $list;
    }

    public function post(array $entry): Response
    {
        return $this->request('time_entries.json', $entry);
    }
}
