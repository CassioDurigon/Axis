<?php

namespace App\Services;

use App\Domain\Input;
use App\Domain\TaskStatus;
use App\Http\ApiException;
use Illuminate\Support\Facades\DB;

final class Profile
{
    public function save(int $uid, array $data): void
    {
        Input::actor($data, $uid);
        Input::profileLimits($data);
        foreach ($data['tags'] ?? [] as $tag) {
            if (! Input::hexColor($tag['cor'] ?? null)) {
                throw new ApiException(422, 'INVALID_COLOR');
            }
        }

        DB::transaction(function () use ($uid, $data) {
            $user = DB::table('usuarios')->where('id', $uid);
            (clone $user)->lockForUpdate()->first(['id']);
            if (array_key_exists('statuses', $data)) {
                TaskStatus::saveStatuses(DB::connection()->getPdo(), $uid, $data['statuses']);
            }
            if (isset($data['nome'])) {
                $user->update([
                    'nome' => $data['nome'],
                    'alertas_agenda' => preg_replace('/[^0-9,]/', '', $data['alertas_agenda'] ?? ''),
                ]);
            }
            if (isset($data['horarios'])) {
                DB::table('horarios_trabalho')->where('usuario_id', $uid)->delete();
                DB::table('horarios_trabalho')->insert(array_map(fn ($h) => [
                    'usuario_id' => $uid, 'dia_semana' => $h['dia_semana'],
                    'horario_inicio' => $h['horario_inicio'], 'horario_fim' => $h['horario_fim'],
                ], $data['horarios']));
            }
            if (isset($data['lembretes'])) {
                $this->saveReminders($uid, $data['lembretes']);
            }
            if (isset($data['tags'])) {
                $keep = [];
                foreach ($data['tags'] as $tag) {
                    $fields = ['nome' => $tag['nome'], 'cor' => $tag['cor']];
                    if (isset($tag['id'])) {
                        Input::owned(DB::connection()->getPdo(), 'tags', $tag['id'], $uid);
                        DB::table('tags')->where('usuario_id', $uid)->where('id', $tag['id'])->update($fields);
                        $keep[] = $tag['id'];
                    } else {
                        $keep[] = DB::table('tags')->insertGetId($fields + ['usuario_id' => $uid]);
                    }
                }
                DB::table('tags')->where('usuario_id', $uid)->whereNotIn('id', $keep)->delete();
            }
        });
    }

    private function saveReminders(int $uid, array $rows): void
    {
        $query = DB::table('lembretes')->where('usuario_id', $uid);
        $existing = (clone $query)->lockForUpdate()->get()->keyBy('id');
        $keep = [];
        foreach ($rows as $row) {
            if (! isset($row['id'])) {
                $keep[] = $query->insertGetId($this->reminder($uid, $row));

                continue;
            }

            $id = Input::int($row['id']);
            $current = $existing->get($id);
            if (! $current) {
                throw new ApiException(403, 'RESOURCE_FORBIDDEN');
            }
            if (in_array($id, $keep, true)) {
                throw new ApiException(422, 'DUPLICATE_REMINDER');
            }

            $fields = ['titulo' => $row['titulo'], 'frequencia_valor' => $row['valor'], 'frequencia_tipo' => $row['tipo']];
            if ($current->frequencia_valor != $row['valor'] || $current->frequencia_tipo !== $row['tipo']) {
                $fields['ultimo_disparo'] = now();
            }
            (clone $query)->where('id', $id)->update($fields);
            $keep[] = $id;
        }
        $query->whereNotIn('id', $keep)->delete();
    }

    private function reminder(int $uid, array $row): array
    {
        return ['usuario_id' => $uid, 'titulo' => $row['titulo'], 'frequencia_valor' => $row['valor'],
            'frequencia_tipo' => $row['tipo'], 'ultimo_disparo' => now(), 'ativo' => 1];
    }

    public function changeReminder(int $uid, array $data): int|string
    {
        Input::actor($data, $uid);
        $action = $data['action'] ?? null;
        if (! in_array($action, ['create', 'update_time', 'delete'], true)) {
            throw new ApiException(422, 'INVALID_ACTION');
        }

        return DB::transaction(function () use ($uid, $data, $action) {
            DB::table('usuarios')->lockForUpdate()->find($uid, ['id']);
            $query = DB::table('lembretes')->where('usuario_id', $uid);
            if ($action === 'create') {
                Input::reminder($data);
                if ($query->count() >= 100) {
                    throw new ApiException(422, 'REMINDER_LIMIT');
                }

                return (string) $query->insertGetId($this->reminder($uid, $data));
            }

            $id = Input::int($data['id'] ?? null);
            Input::owned(DB::connection()->getPdo(), 'lembretes', $id, $uid);
            $query->where('id', $id);
            if ($action === 'delete') {
                $query->delete();
            } else {
                $query->update(['ultimo_disparo' => now()]);
            }

            return $data['id'];
        });
    }

    public function delete(int $uid): void
    {
        DB::transaction(function () use ($uid) {
            DB::table('usuarios')->lockForUpdate()->find($uid, ['id']);
            DB::table('tarefas')->where('feedback_autor_id', $uid)->where('usuario_id', '<>', $uid)->update([
                'titulo' => '[Feedback] Conta excluída',
                'descricao' => 'Conteúdo removido após exclusão da conta do autor.',
                'feedback_autor_id' => null,
            ]);

            // A quarentena também pode conter linhas órfãs, sem chaves estrangeiras.
            DB::table('tarefa_time_logs_quarentena')
                ->whereIn('tarefa_id', DB::table('tarefas')->select('id')->where('usuario_id', $uid))
                ->orWhere('usuario_id', $uid)->delete();

            \App\Domain\Participants::archiveTasks(DB::table('tarefas')->where('usuario_id', $uid)->lockForUpdate()->pluck('id')->all(), $uid);
            DB::table('tarefas')->where('usuario_id', $uid)->delete();
            foreach (['tarefa_time_logs', 'tarefa_participantes', 'tags', 'lembretes', 'horarios_trabalho', 'feedback_limits', 'usuario_status'] as $table) {
                DB::table($table)->where('usuario_id', $uid)->delete();
            }
            DB::table('usuarios')->where('id', $uid)->delete();
        });
    }
}
