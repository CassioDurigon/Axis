<?php

namespace App\Services;

use App\Domain\Input;
use App\Domain\TaskStatus;
use App\Http\ApiException;
use DateTimeImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class Calendar
{
    public function __construct(private CalendarTransport $google) {}

    public function events(int $userId, array $query): array
    {
        set_time_limit(45);
        $from = Input::date($query['start'] ?? date('Y-m-d'));
        $to = Input::date($query['end'] ?? date('Y-m-d', strtotime('tomorrow')));
        if ($from === null || $to === null) {
            throw new ApiException(422, 'INVALID_DATE');
        }
        $start = new DateTimeImmutable($from);
        $end = new DateTimeImmutable($to);
        if ($end <= $start || $end->getTimestamp() - $start->getTimestamp() > 62 * 86400) {
            throw new ApiException(422, 'AGENDA_RANGE');
        }

        $events = $this->localEvents($userId, $start, $end);
        $token = $this->accessToken($userId);
        if ($token) {
            $calendars = $this->selectedCalendars($token);
            foreach ($this->google->events($token, $calendars, $start->format('c'), $end->format('c')) as $key => $page) {
                if (isset($page['nextPageToken'])) {
                    throw new ApiException(422, 'AGENDA_TOO_MANY_EVENTS');
                }
                foreach (array_slice($page['items'] ?? [], 0, 250) as $event) {
                    if (($event['status'] ?? '') !== 'cancelled') {
                        $events[] = $this->googleEvent($event, $calendars[$key]);
                    }
                }
            }
        }
        usort($events, fn ($a, $b) => $a['timestamp'] <=> $b['timestamp']);

        return $events;
    }

    private function localEvents(int $uid, DateTimeImmutable $start, DateTimeImmutable $end): array
    {
        $closed = TaskStatus::taskClosedSql();
        $tasks = DB::select("SELECT t.id, t.titulo, t.data_prazo, COALESCE(tp.prioridade_pessoal, t.prioridade) AS prioridade
            FROM tarefas t
            LEFT JOIN tarefa_participantes tp ON t.id = tp.tarefa_id AND tp.usuario_id = ?
            WHERE (t.usuario_id = ? OR tp.usuario_id IS NOT NULL)
              AND t.data_prazo BETWEEN ? AND ? AND $closed = 0 LIMIT 2501", [$uid, $uid, $start, $end]);
        if (count($tasks) > 2500) {
            throw new ApiException(422, 'AGENDA_TOO_MANY_EVENTS');
        }

        $events = [];
        foreach ($tasks as $task) {
            $time = new DateTimeImmutable($task->data_prazo);
            $events[] = [
                'id' => 'local_'.$task->id,
                'titulo' => $task->titulo,
                'link' => '#',
                'origem' => 'Tarefas',
                'cor' => match ((int) $task->prioridade) {
                    1 => '#ef4444',
                    2 => '#f59e0b',
                    default => '#4f46e5',
                },
            ] + $this->timing($time, $time->modify('+1 hour'));
        }

        return $events;
    }

    private function accessToken(int $uid): ?string
    {
        $account = DB::table('usuarios')->find($uid, ['google_access_token', 'google_refresh_token', 'token_expires_in']);
        if (! $account?->google_access_token) {
            return null;
        }

        if (! $account->google_refresh_token || strtotime($account->token_expires_in ?? '') >= time() + 60) {
            return GoogleTokens::decrypt($account->google_access_token);
        }

        $response = $this->google->refresh(GoogleTokens::decrypt($account->google_refresh_token));
        $token = $response['access_token'] ?? null;
        $ttl = $response['expires_in'] ?? null;
        if (! is_string($token) || ! preg_match('/\A[A-Za-z0-9._~+\/-]+={0,2}\z/', $token)
            || ! is_int($ttl) || $ttl <= 0 || $ttl > PHP_INT_MAX - time()) {
            throw new RuntimeException('Invalid calendar identity');
        }
        DB::table('usuarios')->where('id', $uid)->update([
            'google_access_token' => GoogleTokens::encrypt($token),
            'token_expires_in' => date('Y-m-d H:i:s', time() + $ttl),
        ]);

        return $token;
    }

    private function selectedCalendars(string $token): array
    {
        $data = $this->google->calendars($token);
        $calendars = array_values(array_filter(array_slice($data['items'] ?? [], 0, 100),
            fn ($cal) => ! empty($cal['selected']) || ! empty($cal['primary'])));
        if (isset($data['nextPageToken']) || count($calendars) > 10) {
            throw new ApiException(422, 'AGENDA_TOO_MANY_CALENDARS');
        }

        return $calendars ?: [['id' => 'primary', 'summary' => 'Google']];
    }

    private function googleEvent(array $event, array $calendar): array
    {
        $allDay = ! isset($event['start']['dateTime']);
        if ($allDay) {
            $start = new DateTimeImmutable($event['start']['date']);
            $end = (new DateTimeImmutable($event['end']['date']))->modify('-1 second');
        } else {
            $start = new DateTimeImmutable($event['start']['dateTime']);
            $end = isset($event['end']['dateTime']) ? new DateTimeImmutable($event['end']['dateTime']) : $start->modify('+1 hour');
        }

        return [
            'id' => $event['id'],
            'titulo' => $event['summary'] ?? '(Sem título)',
            'link' => $event['htmlLink'] ?? '#',
            'origem' => $calendar['summary'],
            'cor' => $calendar['backgroundColor'] ?? '#4f46e5',
        ] + $this->timing($start, $end, $allDay);
    }

    private function timing(DateTimeImmutable $start, DateTimeImmutable $end, bool $allDay = false): array
    {
        $now = time();
        $timestamp = $start->getTimestamp();

        return [
            'inicio' => $allDay ? 'Dia todo' : $start->format('H:i'),
            'fim' => $allDay ? '' : $end->format('H:i'),
            'timestamp' => $timestamp,
            'data_iso' => date('Y-m-d', $timestamp),
            'is_all_day' => $allDay,
            'minutos_restantes' => (int) floor(($timestamp - $now) / 60),
            'estado' => $now > $end->getTimestamp() ? 'encerrado' : ($now >= $timestamp ? 'ocorrendo' : 'futuro'),
        ];
    }
}
