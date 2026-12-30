<?php

namespace App\Http\Controllers;

use App\Domain\Input;
use App\Http\ApiException;
use App\Services\Redmine;
use App\Services\RedmineTime;
use Illuminate\Http\Request;

final class RedmineController
{
    public function __invoke(Request $request): array
    {
        $uid = $request->user()->id;
        $data = $request->json()->all();
        Input::actor($data, $uid);
        $action = $data['action'] ?? '';
        if (in_array($action, ['test', 'enable', 'disable', 'remove'], true)) {
            return Redmine::configure($uid, $action, trim(Input::string($data['chave'] ?? '', 255)));
        }
        if ($action === 'links') {
            return Redmine::links($uid);
        }
        if ($action === 'history') {
            return Redmine::history($uid, isset($data['anterior']) ? Input::int($data['anterior']) : null);
        }
        if ($action === 'unlink') {
            return Redmine::unlink($uid, $data);
        }
        $api = Redmine::connected($uid);
        $issue = Input::int($data['chamado'] ?? null);
        if ($action === 'lookup') {
            return $api->lookup($uid, $issue);
        }
        $time = new RedmineTime($api, $uid, Input::int($data['tarefa_id'] ?? null), $issue);

        return match ($action) {
            'review' => $time->review(),
            'send' => $time->send($data),
            'release', 'confirm' => $time->resolve(Input::string($data['referencia'] ?? null, 16, false),
                $action === 'confirm' ? Input::int($data['remoto'] ?? null) : null),
            default => throw new ApiException(422, 'INVALID_ACTION'),
        };
    }
}
