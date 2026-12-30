<?php

namespace App\Services;

use App\Domain\Input;
use App\Http\ApiException;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class Redmine
{
    public static function active(int $uid): bool
    {
        $url = RedmineTransport::url();

        return $url && DB::table('redmine_integracoes')->where('usuario_id', $uid)
            ->where('ativo', true)->whereNotNull('chave')->value('servidor') === $url;
    }

    public static function pending(array $where): Builder
    {
        return DB::table('tarefa_time_logs')->where('usuario_id', $where['usuario_id'])
            ->where(fn ($q) => $q->where('tarefa_id', $where['tarefa_id'])->orWhere('tarefa_arquivada', $where['tarefa_id']))
            ->whereNotNull('redmine_issue');
    }

    public static function profile(int $uid): ?array
    {
        $url = RedmineTransport::url();
        $row = DB::table('redmine_integracoes')->where('usuario_id', $uid)->first();
        if (! $url && ! $row) {
            return null;
        }
        $same = $row && $row->servidor === $url && $row->chave;

        return ['servidor' => $url, 'ativo' => $same && $row->ativo, 'chave_salva' => (bool) $row?->chave,
            'nome' => $same ? $row->nome : null,
            'origem' => $row && ! $same ? "$row->nome (#$row->conta) · $row->servidor" : null];
    }

    public static function links(int $uid): array
    {
        $links = DB::table('tarefa_participantes')->where('usuario_id', $uid)->whereNotNull('redmine_issue')
            ->selectRaw('tarefa_id, redmine_issue, 0 as arquivada')
            ->unionAll(DB::table('tempos_arquivados')->where('usuario_id', $uid)->whereNotNull('redmine_issue')
                ->selectRaw('tarefa_id, redmine_issue, 1 as arquivada'))->get();
        $balances = DB::table('tarefa_time_logs')->where('usuario_id', $uid)->whereNotNull('redmine_issue')
            ->selectRaw('COALESCE(tarefa_id, tarefa_arquivada) AS tarefa, SUM(segundos) AS saldo, MAX(id) AS ultimo')
            ->groupBy('tarefa')->get()->keyBy('tarefa');
        foreach ($links as $link) {
            $balance = $balances[$link->tarefa_id] ?? null;
            $link->saldo = (int) ($balance->saldo ?? 0);
            $link->ultimo = $balance->ultimo ?? null;
        }

        return ['vinculos' => $links];
    }

    public static function history(int $uid, ?int $before): array
    {
        $entries = DB::table('redmine_lancamentos')->where('usuario_id', $uid)
            ->when($before, fn ($query) => $query->where('id', '<', $before))
            ->orderByDesc('id')->limit(21)->get(['id', 'chamado', 'dia', 'segundos', 'remoto']);

        return ['lancamentos' => $entries->take(20), 'anterior' => $entries->count() > 20 ? $entries[19]->id : null];
    }

    public static function unlink(int $uid, array $data): array
    {
        DB::transaction(function () use ($uid, $data) {
            DB::table('usuarios')->lockForUpdate()->find($uid, ['id']);
            self::bind($uid, Input::int($data['tarefa_id'] ?? null), [
                'anterior' => Input::int($data['chamado'] ?? null), 'vinculo' => '',
                'descartar' => $data['descartar'] ?? false, 'ultimo' => $data['ultimo'] ?? null,
            ]);
        });

        return self::profile($uid) ?? [];
    }

    public static function connected(int $uid, bool $allowDisabled = false): RedmineTransport
    {
        $row = DB::table('redmine_integracoes')->where('usuario_id', $uid)->first();
        if (! RedmineTransport::url() || ! $row?->chave || $row->servidor !== RedmineTransport::url() || (! $allowDisabled && ! $row->ativo)) {
            throw new ApiException(409, 'REDMINE_DISABLED');
        }

        return new RedmineTransport(Credentials::decrypt($row->chave), $row->conta);
    }

    public static function configure(int $uid, string $action, string $key): array
    {
        $rows = DB::table('redmine_integracoes')->where('usuario_id', $uid);
        if ($action === 'remove' || $action === 'disable') {
            $rows->update($action === 'remove' ? ['chave' => null, 'ativo' => false] : ['ativo' => false]);

            return self::profile($uid) ?? [];
        }
        if ($key !== '' && ! preg_match('/\A[!-~]{1,255}\z/', $key)) {
            throw new ApiException(422, 'REDMINE_KEY');
        }
        $api = $key === '' ? self::connected($uid, true) : new RedmineTransport($key);
        $user = $api->get('users/current')['user'] ?? [];
        $account = Input::int($user['id'] ?? null);
        $name = trim(($user['firstname'] ?? '').' '.($user['lastname'] ?? '')) ?: ($user['login'] ?? "#$account");
        if ($action === 'test') {
            return ['nome' => $name];
        }
        DB::transaction(function () use ($uid, $rows, $api, $account, $name) {
            DB::table('usuarios')->lockForUpdate()->find($uid, ['id']);
            $old = $rows->lockForUpdate()->first();
            if ($old && ($old->conta !== $account || $old->servidor !== RedmineTransport::url())
                && (DB::table('tarefa_participantes')->where('usuario_id', $uid)->whereNotNull('redmine_issue')->exists()
                    || DB::table('tempos_arquivados')->where('usuario_id', $uid)->whereNotNull('redmine_issue')->exists()
                    || DB::table('tarefa_time_logs')->where('usuario_id', $uid)->whereNotNull('redmine_issue')->exists())) {
                throw new ApiException(409, 'REDMINE_ACCOUNT');
            }
            DB::table('redmine_integracoes')->updateOrInsert(['usuario_id' => $uid], [
                'servidor' => RedmineTransport::url(), 'conta' => $account, 'nome' => mb_substr($name, 0, 255),
                'ativo' => true, 'chave' => $api->encryptedKey(),
            ]);
        });

        return self::profile($uid);
    }

    public static function bind(int $uid, int $task, array $change, int $initialSeconds = 0): void
    {
        $where = ['usuario_id' => $uid, 'tarefa_id' => $task];
        $table = 'tarefa_participantes';
        $participant = DB::table($table)->where($where)->lockForUpdate()->first();
        if (! $participant && ($change['vinculo'] ?? '') === '') {
            $table = 'tempos_arquivados';
            $participant = DB::table($table)->where($where)->lockForUpdate()->first();
        }
        if (! $participant || ($participant->timer_status ?? null) === 'running'
            || ($change['anterior'] ?? null) !== $participant->redmine_issue) {
            throw new ApiException(409, 'REDMINE_CHANGED');
        }
        $issue = null;
        if (($change['vinculo'] ?? '') !== '') {
            $api = self::connected($uid);
            try {
                $proof = json_decode(Crypt::decryptString(Input::string($change['vinculo'], 2048)), true);
            } catch (DecryptException) {
                throw new ApiException(422, 'REDMINE_ACCESS');
            }
            $issue = Input::int($proof[3] ?? null);
            if ($proof !== [$uid, $api->account, RedmineTransport::url(), $issue]) {
                throw new ApiException(403, 'REDMINE_ACCESS');
            }
        }
        if ($participant->redmine_issue === $issue) {
            return;
        }
        $pending = self::pending($where);
        $logs = (clone $pending)->lockForUpdate()->get(['id', 'redmine_lancamento']);
        if ($logs->isNotEmpty()) {
            if (($change['descartar'] ?? false) !== true || ($change['ultimo'] ?? null) !== $logs->max('id')
                || $logs->contains(fn ($log) => $log->redmine_lancamento !== null)) {
                throw new ApiException(409, 'REDMINE_PENDING');
            }
            $pending->update(['redmine_issue' => null]);
        }
        DB::table($table)->where($where)->update([
            'versao_pessoal' => $participant->versao_pessoal + 1,
            'redmine_issue' => $issue, 'redmine_inicio' => $issue ? now() : null,
        ]);
        if ($issue && $initialSeconds) {
            TaskClock::manual($where, $initialSeconds, $issue);
        }
    }
}
