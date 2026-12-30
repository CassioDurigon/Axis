<?php

namespace App\Services;

use App\Domain\Input;
use App\Http\ApiException;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class RedmineTime
{
    private array $where;

    public function __construct(private RedmineTransport $api, int $uid, int $task, private int $issue)
    {
        $this->where = ['usuario_id' => $uid, 'tarefa_id' => $task];
    }

    private function checkTask(bool $lock = false): void
    {
        if ($lock) {
            $integration = DB::table('redmine_integracoes')->where('usuario_id', $this->where['usuario_id'])->lockForUpdate()->first();
            if (! $integration?->ativo || $integration->conta !== $this->api->account || $integration->servidor !== RedmineTransport::url()) {
                throw new ApiException(409, 'REDMINE_ACCOUNT');
            }
        }
        $query = DB::table('tarefa_participantes')->where($this->where);
        $row = ($lock ? $query->lockForUpdate() : $query)->first();
        if (! $row) {
            $query = DB::table('tempos_arquivados')->where($this->where);
            $row = ($lock ? $query->lockForUpdate() : $query)->first();
        }
        if (! $row || $row->redmine_issue !== $this->issue || ($row->timer_status ?? 'stopped') !== 'stopped') {
            throw new ApiException(409, 'REDMINE_CHANGED');
        }
    }

    private function pending(): Builder
    {
        return Redmine::pending($this->where)->where('redmine_issue', $this->issue);
    }

    private function unresolved(): Builder
    {
        return DB::table('redmine_lancamentos')->where($this->where)->where('chamado', $this->issue)
            ->where('conta', $this->api->account)->whereNull('remoto');
    }

    public function review(): array
    {
        $this->checkTask();
        $issue = $this->api->issue($this->issue);
        $waiting = [];
        foreach ($this->unresolved()->get() as $entry) {
            $checkable = strtotime($entry->criado_em) <= time() - 30;
            $waiting[] = ['segundos' => $entry->segundos, 'dia' => $entry->dia, 'referencia' => $entry->referencia, 'verificavel' => $checkable];
        }
        $days = $this->pending()->selectRaw('DATE(data_log) as dia, SUM(segundos) as segundos, MAX(id) as ultimo')
            ->groupBy('dia')->orderBy('dia')->get();

        return ['chamado' => $issue, 'dias' => $days, 'conferir' => $waiting,
            'atividades' => $days->isNotEmpty() ? $this->api->activities($issue['projeto_id']) : []];
    }

    public function send(array $data): array
    {
        $day = Input::date($data['dia'] ?? null);
        if (strlen($day ?? '') !== 10) {
            throw new ApiException(422, 'INVALID_DATE');
        }
        $activity = Input::int($data['atividade'] ?? null);
        $comment = trim(Input::string($data['comentario'] ?? '', 255));
        $last = Input::int($data['ultimo'] ?? null);
        // Reserve somente os intervalos revisados. Nunca mantenha o bloqueio durante a chamada externa.
        $entry = DB::transaction(function () use ($day, $activity, $last) {
            $this->checkTask(true);
            $logs = $this->pending()->whereDate('data_log', $day);
            $rows = (clone $logs)->lockForUpdate()->get(['id', 'segundos', 'redmine_lancamento']);
            if ($rows->max('id') !== $last || $rows->contains(fn ($row) => $row->redmine_lancamento !== null)) {
                throw new ApiException(409, 'REDMINE_CHANGED');
            }
            $seconds = $rows->sum('segundos');
            $id = DB::table('redmine_lancamentos')->insertGetId($this->where + [
                'chamado' => $this->issue, 'conta' => $this->api->account, 'dia' => $day,
                'segundos' => $seconds, 'atividade' => $activity, 'referencia' => bin2hex(random_bytes(8)),
            ]);
            $logs->update(['redmine_lancamento' => $id]);

            return (object) ['id' => $id, 'segundos' => $seconds];
        });

        try {
            $response = $this->api->post([
                'issue_id' => $this->issue, 'spent_on' => $day, 'hours' => $entry->segundos / 3600,
                'activity_id' => $activity, ...($comment === '' ? [] : ['comments' => $comment]),
            ]);
        } catch (ApiException) {
            throw new ApiException(409, 'REDMINE_UNCERTAIN');
        }
        $remote = $response->json('time_entry.id');
        if ($response->created() && is_int($remote) && $remote > 0) {
            $this->finish($entry->id, $remote);

            return ['remoto' => $remote];
        }
        if (in_array($response->status(), [400, 401, 403, 404, 422, 429], true)) {
            $this->finish($entry->id, null);
            throw new ApiException(422, match ($response->status()) {
                401 => 'REDMINE_KEY', 403, 404 => 'REDMINE_ACCESS', default => 'REDMINE_REJECTED',
            });
        }
        throw new ApiException(409, 'REDMINE_UNCERTAIN');
    }

    private function finish(int $id, ?int $remote): void
    {
        DB::transaction(function () use ($id, $remote) {
            $entry = $this->unresolved()->where('id', $id);
            if (! $entry->lockForUpdate()->first()) {
                return;
            }
            $logs = $this->pending()->where('redmine_lancamento', $id);
            if ($remote === null) {
                $logs->update(['redmine_lancamento' => null]);
                $entry->delete();
            } else {
                $entry->update(['remoto' => $remote]);
                $logs->update(['redmine_issue' => null]);
            }
        });
    }

    public function resolve(string $reference, ?int $remote): array
    {
        $this->checkTask();
        $entry = $this->unresolved()->where('referencia', $reference)->first();
        if (! $entry || strtotime($entry->criado_em) > time() - 30) {
            throw new ApiException(409, 'REDMINE_UNCERTAIN');
        }
        if ($remote !== null) {
            $item = $this->api->get("time_entries/$remote")['time_entry'] ?? [];
            if (($item['id'] ?? null) !== $remote || ($item['issue']['id'] ?? null) !== $this->issue
                || ($item['user']['id'] ?? null) !== $this->api->account || ($item['spent_on'] ?? null) !== $entry->dia
                || ($item['activity']['id'] ?? null) !== $entry->atividade || ! is_numeric($item['hours'] ?? null)
                || round((float) $item['hours'], 2) !== round($entry->segundos / 3600, 2)) {
                throw new ApiException(409, 'REDMINE_MISMATCH');
            }
        }
        DB::transaction(function () use ($entry, $remote) {
            $this->checkTask(true);
            if ($remote !== null && DB::table('redmine_lancamentos')->where('usuario_id', $entry->usuario_id)
                ->where('conta', $entry->conta)->where('remoto', $remote)->exists()) {
                throw new ApiException(409, 'REDMINE_MISMATCH');
            }
            $this->finish($entry->id, $remote);
        }, attempts: 3);

        return ['status' => 'success'];
    }
}
