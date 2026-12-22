<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class DailyReminders
{
    public function nextDate(Collection $reminders, Collection $hours): ?string
    {
        $days = $this->workdays($hours);
        if (! $days) {
            return null;
        }

        return $reminders->filter(fn ($row) => $row->ativo && $row->frequencia_tipo === 'dias')
            ->min(fn ($row) => $this->dueDate($row, $days));
    }

    private function workdays(Collection $hours): array
    {
        return $hours->whereBetween('dia_semana', [0, 6])->pluck('dia_semana')->unique()->all();
    }

    private function dueDate(object $row, array $days): string
    {
        $anchor = $row->ultimo_disparo ?? $row->created_at;
        if ($anchor === null) {
            // Sem histórico nas duas colunas legadas, inicie o ciclo no próximo turno.
            return now()->toDateString();
        }
        $date = CarbonImmutable::parse($anchor);
        $remaining = max(1, (int) $row->frequencia_valor);

        // Pule semanas completas e conte o restante a partir do dia seguinte.
        $weeks = intdiv($remaining - 1, count($days));
        $date = $date->addWeeks($weeks);
        $remaining -= $weeks * count($days);
        while ($remaining > 0) {
            $date = $date->addDay();
            if (in_array($date->dayOfWeek, $days)) {
                $remaining--;
            }
        }

        return $date->toDateString();
    }

    public function claim(int $uid): array
    {
        return DB::transaction(function () use ($uid) {
            // O perfil e as outras abas usam o mesmo bloqueio por usuário.
            DB::table('usuarios')->lockForUpdate()->find($uid, ['id']);
            $hours = DB::table('horarios_trabalho')->where('usuario_id', $uid)->get();
            $query = DB::table('lembretes')->where('usuario_id', $uid)
                ->where('ativo', 1)->where('frequencia_tipo', 'dias');
            $reminders = (clone $query)->lockForUpdate()->get();
            $now = now();
            $working = $hours->contains(fn ($shift) => $shift->dia_semana == $now->dayOfWeek
                && $shift->horario_inicio <= $now->toTimeString() && $now->toTimeString() < $shift->horario_fim);

            $due = [];
            if ($working) {
                $days = $this->workdays($hours);
                foreach ($reminders as $row) {
                    if ($this->dueDate($row, $days) <= $now->toDateString()) {
                        $due[] = ['id' => $row->id, 'titulo' => $row->titulo];
                        $row->ultimo_disparo = $now;
                    }
                }
                if ($due) {
                    $query->whereIn('id', array_column($due, 'id'))->update(['ultimo_disparo' => $now]);
                }
            }

            return ['disparos' => $due, 'proximo_dia' => $this->nextDate($reminders, $hours)];
        });
    }
}
