<?php

namespace App\Domain;

use App\Services\TaskClock;
use DomainException;
use Illuminate\Support\Facades\DB;
use PDO;

final class Participants
{
    public static function organizacao($dominio): ?string
    {
        if (! is_string($dominio) || trim($dominio) === '') {
            return null;
        }

        return strtolower(trim($dominio));
    }

    /** Valida o snapshot recebido contra o proprietário e usuários reais, dentro da transação. */
    public static function validarParticipantes(PDO $pdo, int $tarefaId, $participantes): array
    {
        if (! is_array($participantes) || ! array_is_list($participantes)) {
            throw new DomainException('Participantes inválidos ou não permitidos.');
        }
        $stmt = $pdo->prepare('SELECT t.usuario_id, u.dominio_org FROM tarefas t JOIN usuarios u ON u.id = t.usuario_id WHERE t.id = ? FOR UPDATE');
        $stmt->execute([$tarefaId]);
        $owner = $stmt->fetch(PDO::FETCH_ASSOC);
        if (! $owner) {
            throw new DomainException('Participantes inválidos ou não permitidos.');
        }
        $donoId = (int) $owner['usuario_id'];
        $org = self::organizacao($owner['dominio_org']);
        $lookup = $pdo->prepare('SELECT dominio_org FROM usuarios WHERE id = ? FOR SHARE');
        $validos = [];
        $vistos = [];
        foreach ($participantes as $p) {
            $id = is_array($p) ? ($p['id'] ?? null) : $p;
            if (! is_int($id) || $id <= 0 || isset($vistos[$id])) {
                throw new DomainException('Participantes inválidos ou não permitidos.');
            }
            $vistos[$id] = true;
            // O frontend reenvia o dono. Seu papel nunca é aceito como instrução de alteração.
            if ($id === $donoId) {
                continue;
            }
            $permissao = is_array($p) && array_key_exists('permissao', $p) ? $p['permissao'] : 'editor';
            if (! in_array($permissao, ['editor', 'leitor'], true)) {
                throw new DomainException('Participantes inválidos ou não permitidos.');
            }
            foreach (['papel', 'role'] as $alias) {
                if (is_array($p) && array_key_exists($alias, $p) && $p[$alias] !== $permissao) {
                    throw new DomainException('Participantes inválidos ou não permitidos.');
                }
            }
            $lookup->execute([$id]);
            $user = $lookup->fetch(PDO::FETCH_ASSOC);
            if (! $user || $org === null || self::organizacao($user['dominio_org']) !== $org) {
                throw new DomainException('Participantes inválidos ou não permitidos.');
            }
            $validos[$id] = $permissao;
        }

        return ['dono_id' => $donoId, 'participantes' => $validos];
    }

    public static function detach(int $task, int $uid): void
    {
        $where = ['tarefa_id' => $task, 'usuario_id' => $uid];
        $query = DB::table('tarefa_participantes')->where($where);
        $row = $query->lockForUpdate()->first();
        if ($row->timer_status === 'running') {
            TaskClock::stop($row, time());
            $row = $query->first();
        }
        if ($row->tempo_pessoal || $row->redmine_issue) {
            DB::table('tempos_arquivados')->insert($where + [
                'tempo_pessoal' => $row->tempo_pessoal, 'versao_pessoal' => $row->versao_pessoal + 1,
                'redmine_issue' => $row->redmine_issue, 'redmine_inicio' => $row->redmine_inicio,
            ]);
        }
        $query->delete();
    }

    public static function archiveTasks(array $ids, ?int $deletedUser = null): void
    {
        if (! $ids) {
            return;
        }
        $people = DB::table('tarefa_participantes')->whereIn('tarefa_id', $ids)->lockForUpdate()->get();
        foreach ($people as $person) {
            if ($person->usuario_id !== $deletedUser && ($person->tempo_pessoal || $person->redmine_issue || $person->timer_status === 'running')) {
                self::detach($person->tarefa_id, $person->usuario_id);
            }
        }
        DB::table('tarefa_time_logs')->whereIn('tarefa_id', $ids)
            ->update(['tarefa_arquivada' => DB::raw('tarefa_id'), 'tarefa_id' => null]);
    }

    public static function aplicarParticipantes(PDO $pdo, int $tarefaId, array $snapshot): void
    {
        $donoId = $snapshot['dono_id'];
        $novos = $snapshot['participantes'];
        $stmtGet = $pdo->prepare('SELECT usuario_id FROM tarefa_participantes WHERE tarefa_id = ? FOR UPDATE');
        $stmtGet->execute([$tarefaId]);
        foreach ($stmtGet->fetchAll(PDO::FETCH_COLUMN) as $atual) {
            if ((int) $atual !== $donoId && ! array_key_exists((int) $atual, $novos)) {
                // Protege por ID real, nunca pela etiqueta "dono" do pivô.
                self::detach($tarefaId, (int) $atual);
            }
        }
        $upsert = $pdo->prepare('INSERT INTO tarefa_participantes (tarefa_id, usuario_id, permissao) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE permissao = VALUES(permissao)');
        $upsert->execute([$tarefaId, $donoId, 'dono']);
        foreach ($novos as $id => $permissao) {
            $upsert->execute([$tarefaId, $id, $permissao]);
            $where = ['tarefa_id' => $tarefaId, 'usuario_id' => $id];
            $saved = DB::table('tempos_arquivados')->where($where)->lockForUpdate();
            if ($row = $saved->first()) {
                DB::table('tarefa_participantes')->where($where)->update((array) $row);
                $saved->delete();
            }
        }
    }

    /** Colaborador só pode manter a lista ou retirar a si próprio, sem conceder papéis. */
    public static function validarEdicaoParticipantes(PDO $pdo, int $tarefaId, int $usuarioId, array $snapshot): void
    {
        $stmt = $pdo->prepare('SELECT usuario_id, permissao FROM tarefa_participantes WHERE tarefa_id = ? AND usuario_id != ?');
        $stmt->execute([$tarefaId, $snapshot['dono_id']]);
        $atuais = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);
        $enviados = $snapshot['participantes'];
        if (! array_key_exists($usuarioId, $atuais)) {
            throw new DomainException('Participantes inválidos ou não permitidos.');
        }
        // A omissão de si próprio é a saída da tarefa, já suportada pela aplicação.
        if (! array_key_exists($usuarioId, $enviados)) {
            unset($atuais[$usuarioId]);
        }
        ksort($atuais);
        ksort($enviados);
        if ($atuais !== $enviados) {
            throw new DomainException('Participantes inválidos ou não permitidos.');
        }
    }
}
