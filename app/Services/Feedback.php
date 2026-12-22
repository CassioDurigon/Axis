<?php

namespace App\Services;

use App\Domain\Input;
use App\Domain\TaskOrder;
use App\Domain\TaskStatus;
use App\Http\ApiException;
use Illuminate\Support\Facades\DB;

final class Feedback
{
    public function send(int $uid, string $name, array $data): void
    {
        Input::actor($data, $uid);
        $text = trim(Input::string($data['mensagem'] ?? '', 5000, false));
        $prefix = match ($data['tipo'] ?? 'sugestao') {
            'bug' => '🐞 [Feedback] Bug / Erro',
            'sugestao' => '💡 [Feedback] Sugestão',
            default => throw new ApiException(422, 'INVALID_FEEDBACK'),
        };
        $summary = mb_strlen($text) > 50 ? mb_substr($text, 0, 47).'...' : $text;
        $description = "Relato enviado via sistema.\n----------------\nEnviado por: $name (ID: $uid)\nData: ".date('d/m/Y H:i')."\n\nMensagem:\n".$text;

        DB::transaction(function () use ($uid, $prefix, $summary, $description) {
            $email = config('axis.feedback_email');
            $admin = $email ? DB::table('usuarios')->where('email', $email)->value('id') : null;
            if (! $admin) {
                throw new ApiException(503, 'FEEDBACK_UNAVAILABLE');
            }
            DB::table('usuarios')->whereIn('id', [$uid, $admin])->orderBy('id')->lockForUpdate()->get(['id']);
            $this->checkLimit($uid);
            $pdo = DB::connection()->getPdo();
            TaskStatus::seedStatuses($pdo, $admin);
            $status = DB::table('usuario_status')->where('usuario_id', $admin)->where('fechado', 0)->orderBy('ordem')->orderBy('id')->value('nome');
            $task = DB::table('tarefas')->insertGetId([
                'usuario_id' => $admin, 'titulo' => "$prefix - $summary", 'descricao' => $description,
                'status' => $status, 'prioridade' => 1, 'feedback_autor_id' => $uid,
            ]);
            DB::table('tarefa_participantes')->insert(['tarefa_id' => $task, 'usuario_id' => $admin, 'permissao' => 'dono']);
            TaskOrder::prioritizeNewTasks($pdo, $admin, [$task]);
        });
    }

    private function checkLimit(int $uid): void
    {
        $query = DB::table('feedback_limits')->where('usuario_id', $uid);
        $limit = (clone $query)->selectRaw('quantidade, TIMESTAMPDIFF(SECOND,inicio,NOW()) AS idade')->lockForUpdate()->first();
        if (! $limit || $limit->idade >= 3600) {
            DB::table('feedback_limits')->updateOrInsert(['usuario_id' => $uid], ['inicio' => now(), 'quantidade' => 1]);
        } elseif ($limit->quantidade >= 5) {
            throw new ApiException(429, 'FEEDBACK_LIMIT', ['Retry-After' => 3600 - $limit->idade]);
        } else {
            $query->increment('quantidade');
        }
    }
}
