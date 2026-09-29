<?php
require_once __DIR__.'/security.php';
function axisSyncLimits(array $data): void {
    foreach (['novas','editadas','deletadas','time_logs'] as $key) if (array_key_exists($key,$data)) axisList($data[$key],100);
    $work = count($data['deletadas'] ?? []) + count($data['time_logs'] ?? []);
    foreach (['novas','editadas'] as $key) foreach ($data[$key] ?? [] as $task) {
        if (!is_array($task)) axisFail(422,'INVALID_TASK');
        foreach (['titulo'=>255,'descricao'=>16000,'link'=>255,'status'=>50] as $field=>$max) {
            if (!array_key_exists($field,$task)) continue;
            // Optional text is nullable in legacy rows and feedback tasks.
            // A complete task snapshot can resend those nulls during a status edit.
            if ($task[$field] === null && in_array($field,['descricao','link'],true)) continue;
            axisString($task[$field],$max);
        }
        // Client correlation only: Date.now() is numeric; legacy clients use strings.
        // Never use this value as a database ID or as proof of task access.
        if (array_key_exists('idTemp',$task)) {
            if (is_int($task['idTemp'])) axisInt($task['idTemp'],1,9007199254740991);
            else axisString($task['idTemp'],100,false);
        }
        if ($key === 'novas') {
            axisString($task['titulo'] ?? null,255,false);
            axisString($task['status'] ?? null,50,false);
            axisInt($task['prioridade'] ?? null,0);
        } else {
            try { axisInt($task['id'] ?? null); }
            catch (AxisRequestError $e) { axisFail(422,'INVALID_PARTICIPANTS'); }
        }
        foreach (['data_prazo','meu_timer_last_start'] as $field) if (array_key_exists($field,$task)) axisDate($task[$field]);
        if (isset($task['prioridade'])) axisInt($task['prioridade'],0);
        if (isset($task['meu_tempo'])) axisInt($task['meu_tempo'],0);
        if (isset($task['meu_timer_status']) && !in_array($task['meu_timer_status'],['running','stopped','paused'],true)) axisFail(422,'INVALID_TIMER');
        if (array_key_exists('participantes',$task)) {
            if (!is_array($task['participantes']) || !array_is_list($task['participantes'])) axisFail(422,'INVALID_PARTICIPANTS');
            axisList($task['participantes'],50);
        }
        if (array_key_exists('tags_ids',$task)) axisList($task['tags_ids'],50);
        $work += 1 + count($task['participantes'] ?? []) + count($task['tags_ids'] ?? []);
        if ($work > 1000) axisFail(422,'SYNC_WORK_LIMIT');
    }
    foreach ($data['deletadas'] ?? [] as $id) axisInt($id);
}
function axisProfileLimits(array $data): void {
    if (array_key_exists('nome',$data)) axisString($data['nome'],100,false);
    if (array_key_exists('alertas_agenda',$data)) axisString($data['alertas_agenda'],50);
    foreach (['horarios'=>28,'tags'=>100,'lembretes'=>100] as $key=>$limit) if (array_key_exists($key,$data)) axisList($data[$key],$limit);
    foreach ($data['horarios'] ?? [] as $row) {
        if (!is_array($row)) axisFail(422,'INVALID_SCHEDULE');
        axisInt($row['dia_semana'] ?? null,0,6);
        foreach (['horario_inicio','horario_fim'] as $field) {
            if (!is_string($row[$field] ?? null) || !preg_match('/\A(?:[01][0-9]|2[0-3]):[0-5][0-9]\z/D',$row[$field])) axisFail(422,'INVALID_SCHEDULE');
        }
        if ($row['horario_inicio'] >= $row['horario_fim']) axisFail(422,'INVALID_SCHEDULE');
    }
    $days = [];
    foreach ($data['horarios'] ?? [] as $row) $days[$row['dia_semana']][] = $row;
    foreach ($days as $ranges) {
        usort($ranges, fn($a, $b) => strcmp($a['horario_inicio'], $b['horario_inicio']));
        for ($i = 1; $i < count($ranges); $i++) {
            if ($ranges[$i]['horario_inicio'] < $ranges[$i - 1]['horario_fim']) axisFail(422, 'INVALID_SCHEDULE');
        }
    }
    foreach ($data['lembretes'] ?? [] as $row) {
        if (!is_array($row)) axisFail(422,'INVALID_REMINDER');
        axisReminder($row);
    }
    foreach ($data['tags'] ?? [] as $row) {
        if (!is_array($row)) axisFail(422,'INVALID_TAG');
        axisString($row['nome'] ?? null,30,false);
        if (isset($row['id'])) axisInt($row['id']);
    }
}
