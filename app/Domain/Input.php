<?php

namespace App\Domain;

use App\Http\ApiException;
use DateTimeImmutable;
use LogicException;
use PDO;

final class Input
{
    public static function list($value, int $max): array
    {
        if (! is_array($value) || ! array_is_list($value) || count($value) > $max) {
            throw new ApiException(422, 'INVALID_LIST');
        }

        return $value;
    }

    public static function string($value, int $max, bool $empty = true): string
    {
        if (! is_string($value) || ! preg_match('//u', $value) || preg_match_all('/./us', $value) > $max || (! $empty && trim($value) === '')) {
            throw new ApiException(422, 'INVALID_STRING');
        }

        return $value;
    }

    public static function int($value, int $min = 1, int $max = 2147483647): int
    {
        if ((! is_int($value) && ! (is_string($value) && preg_match('/\A(?:0|[1-9][0-9]*)\z/D', $value))) || filter_var($value, FILTER_VALIDATE_INT) === false || (int) $value < $min || (int) $value > $max) {
            throw new ApiException(422, 'INVALID_NUMBER');
        }

        return (int) $value;
    }

    public static function date($value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        self::string($value, 19);
        $value = str_replace('T', ' ', $value);
        $format = strlen($value) === 10 ? 'Y-m-d' : (strlen($value) === 16 ? 'Y-m-d H:i' : 'Y-m-d H:i:s');
        $date = DateTimeImmutable::createFromFormat('!'.$format, $value);
        if (! $date || $date->format($format) !== $value) {
            throw new ApiException(422, 'INVALID_DATE');
        }

        return $value;
    }

    public static function actor(array $data, int $uid): void
    {
        foreach (['usuario_id', 'user_id'] as $key) {
            if (array_key_exists($key, $data) && self::int($data[$key]) !== $uid) {
                throw new ApiException(403, 'FORGED_USER');
            }
        }
    }

    public static function taskAccess(PDO $pdo, $id, int $uid): array
    {
        $id = self::int($id);
        $stmt = $pdo->prepare('SELECT t.usuario_id AS dono_id, tp.permissao, t.versao, tp.versao_pessoal, t.prioridade FROM tarefas t LEFT JOIN tarefa_participantes tp ON tp.tarefa_id=t.id AND tp.usuario_id=? WHERE t.id=? FOR UPDATE');
        $stmt->execute([$uid, $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (! $row || ((int) $row['dono_id'] !== $uid && $row['permissao'] === null)) {
            throw new ApiException(403, 'TASK_FORBIDDEN');
        }

        return $row;
    }

    public static function owned(PDO $pdo, string $table, $id, int $uid): void
    {
        if (! in_array($table, ['tags', 'lembretes'], true)) {
            throw new LogicException('Invalid table');
        }
        $stmt = $pdo->prepare("SELECT id FROM $table WHERE id=? AND usuario_id=? FOR UPDATE");
        $stmt->execute([self::int($id), $uid]);
        if (! $stmt->fetchColumn()) {
            throw new ApiException(403, 'RESOURCE_FORBIDDEN');
        }
    }

    public static function reminder(array $row): void
    {
        self::string($row['titulo'] ?? null, 255, false);
        if (! in_array($row['tipo'] ?? null, ['minutos', 'horas', 'dias'], true)) {
            throw new ApiException(422, 'INVALID_FREQUENCY');
        }
        self::int($row['valor'] ?? null, 1, ['minutos' => 525600, 'horas' => 8760, 'dias' => 365][$row['tipo']]);
    }

    public static function syncLimits(array $data): void
    {
        foreach (['novas', 'editadas', 'deletadas', 'time_logs'] as $key) {
            if (array_key_exists($key, $data)) {
                self::list($data[$key], 100);
            }
        }
        $work = count($data['deletadas'] ?? []) + count($data['time_logs'] ?? []);
        foreach (['novas', 'editadas'] as $key) {
            foreach ($data[$key] ?? [] as $task) {
                if (! is_array($task)) {
                    throw new ApiException(422, 'INVALID_TASK');
                }
                foreach (['titulo' => 255, 'descricao' => 16000, 'link' => 255, 'status' => 50] as $field => $max) {
                    if (! array_key_exists($field, $task)) {
                        continue;
                    }
                    // Optional text is nullable in legacy rows and feedback tasks.
                    // A complete task snapshot can resend those nulls during a status edit.
                    if ($task[$field] === null && in_array($field, ['descricao', 'link'], true)) {
                        continue;
                    }
                    self::string($task[$field], $max);
                }
                // Client correlation only: Date.now() is numeric; legacy clients use strings.
                // Never use this value as a database ID or as proof of task access.
                if (array_key_exists('idTemp', $task)) {
                    if (is_int($task['idTemp'])) {
                        self::int($task['idTemp'], 1, 9007199254740991);
                    } else {
                        self::string($task['idTemp'], 100, false);
                    }
                }
                if ($key === 'novas') {
                    self::string($task['titulo'] ?? null, 255, false);
                    self::string($task['status'] ?? null, 50, false);
                    self::int($task['prioridade'] ?? null, 0);
                } else {
                    try {
                        self::int($task['id'] ?? null);
                    } catch (ApiException $e) {
                        throw new ApiException(422, 'INVALID_PARTICIPANTS');
                    }
                }
                foreach (['data_prazo', 'meu_timer_last_start'] as $field) {
                    if (array_key_exists($field, $task)) {
                        self::date($task[$field]);
                    }
                }
                if (isset($task['prioridade'])) {
                    self::int($task['prioridade'], 0);
                }
                if (isset($task['meu_tempo'])) {
                    self::int($task['meu_tempo'], 0);
                }
                if (isset($task['redmine_alteracao']) && (! is_array($task['redmine_alteracao'])
                    || ! is_string($task['redmine_alteracao']['vinculo'] ?? null))) {
                    throw new ApiException(422, 'REDMINE_ACCESS');
                }
                if (isset($task['meu_timer_status']) && ! in_array($task['meu_timer_status'], ['running', 'stopped', 'paused'], true)) {
                    throw new ApiException(422, 'INVALID_TIMER');
                }
                if (array_key_exists('participantes', $task)) {
                    if (! is_array($task['participantes']) || ! array_is_list($task['participantes'])) {
                        throw new ApiException(422, 'INVALID_PARTICIPANTS');
                    }
                    self::list($task['participantes'], 50);
                }
                if (array_key_exists('tags_ids', $task)) {
                    self::list($task['tags_ids'], 50);
                }
                $work += 1 + count($task['participantes'] ?? []) + count($task['tags_ids'] ?? []);
                if ($work > 1000) {
                    throw new ApiException(422, 'SYNC_WORK_LIMIT');
                }
            }
        }
        foreach ($data['deletadas'] ?? [] as $id) {
            self::int($id);
        }
    }

    public static function profileLimits(array $data): void
    {
        if (array_key_exists('nome', $data)) {
            self::string($data['nome'], 100, false);
        }
        if (array_key_exists('alertas_agenda', $data)) {
            self::string($data['alertas_agenda'], 50);
        }
        foreach (['horarios' => 28, 'tags' => 100, 'lembretes' => 100] as $key => $limit) {
            if (array_key_exists($key, $data)) {
                self::list($data[$key], $limit);
            }
        }
        foreach ($data['horarios'] ?? [] as $row) {
            if (! is_array($row)) {
                throw new ApiException(422, 'INVALID_SCHEDULE');
            }
            self::int($row['dia_semana'] ?? null, 0, 6);
            foreach (['horario_inicio', 'horario_fim'] as $field) {
                if (! is_string($row[$field] ?? null) || ! preg_match('/\A(?:[01][0-9]|2[0-3]):[0-5][0-9]\z/D', $row[$field])) {
                    throw new ApiException(422, 'INVALID_SCHEDULE');
                }
            }
            if ($row['horario_inicio'] >= $row['horario_fim']) {
                throw new ApiException(422, 'INVALID_SCHEDULE');
            }
        }
        $days = [];
        foreach ($data['horarios'] ?? [] as $row) {
            $days[$row['dia_semana']][] = $row;
        }
        foreach ($days as $ranges) {
            usort($ranges, fn ($a, $b) => strcmp($a['horario_inicio'], $b['horario_inicio']));
            for ($i = 1; $i < count($ranges); $i++) {
                if ($ranges[$i]['horario_inicio'] < $ranges[$i - 1]['horario_fim']) {
                    throw new ApiException(422, 'INVALID_SCHEDULE');
                }
            }
        }
        foreach ($data['lembretes'] ?? [] as $row) {
            if (! is_array($row)) {
                throw new ApiException(422, 'INVALID_REMINDER');
            }
            self::reminder($row);
        }
        foreach ($data['tags'] ?? [] as $row) {
            if (! is_array($row)) {
                throw new ApiException(422, 'INVALID_TAG');
            }
            self::string($row['nome'] ?? null, 30, false);
            if (isset($row['id'])) {
                self::int($row['id']);
            }
        }
    }

    // Validação de URL na saída, sem transformar o valor persistido.
    public static function httpUrl($value): ?string
    {
        if (! is_string($value) || preg_match('/[\x00-\x20\x7f\\\\]/', $value) || ! preg_match('~^https?://~i', $value)) {
            return null;
        }
        $parts = parse_url($value);
        if (! $parts || empty($parts['host']) || ! in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) {
            return null;
        }

        return $value;
    }

    public static function hexColor($value): bool
    {
        return is_string($value) && preg_match('/\A#(?:[a-f0-9]{3}|[a-f0-9]{6})\z/i', $value) === 1;
    }
}
