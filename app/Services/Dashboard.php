<?php

namespace App\Services;

use App\Domain\TaskStatus;
use Illuminate\Support\Facades\DB;
use PDO;

final class Dashboard
{
    public function stats(int $uid): array
    {
        $closed = TaskStatus::taskClosedSql();
        $pdo = DB::connection()->getPdo();
        $stats = [];
        // 1. Tarefas Concluídas
        $stmtConcluidas = $pdo->prepare("
        SELECT 
            COUNT(*) as total_concluidas,
            SUM(CASE WHEN YEARWEEK(data_conclusao, 1) = YEARWEEK(CURDATE(), 1) THEN 1 ELSE 0 END) as concluidas_semana
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? AND $closed = 1
    ");
        $stmtConcluidas->execute([$uid]);
        $stats['conclusao'] = $stmtConcluidas->fetch(PDO::FETCH_ASSOC);

        $stmtListaConcluidas = $pdo->prepare("
        SELECT t.titulo, t.data_conclusao
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ?
          AND $closed = 1
          AND YEARWEEK(t.data_conclusao, 1) = YEARWEEK(CURDATE(), 1)
        ORDER BY t.data_conclusao DESC
    ");
        $stmtListaConcluidas->execute([$uid]);
        $stats['lista_concluidas_semana'] = $stmtListaConcluidas->fetchAll(PDO::FETCH_ASSOC);

        $logs = DB::selectOne('SELECT SUM(CASE WHEN DATE(data_log) = CURDATE() THEN segundos ELSE 0 END) AS hoje, SUM(segundos) AS semana FROM tarefa_time_logs WHERE usuario_id = ? AND YEARWEEK(data_log, 1) = YEARWEEK(CURDATE(), 1)', [$uid]);
        // O total inclui tempo pessoal legado, anterior ao histórico de logs.
        $stats['tempo'] = [
            'hoje' => (int) $logs->hoje,
            'semana' => (int) $logs->semana,
            'total' => (int) DB::table('tarefa_participantes')->where('usuario_id', $uid)->sum('tempo_pessoal')
                + (int) DB::table('tempos_arquivados')->where('usuario_id', $uid)->sum('tempo_pessoal'),
        ];

        // 3. Próximos Prazos
        $stmtPrazos = $pdo->prepare("
        SELECT t.id, t.titulo, t.data_prazo, t.prioridade, t.status
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? 
          AND $closed = 0
          AND t.data_prazo IS NOT NULL
          AND t.data_prazo >= CURDATE()
        ORDER BY t.data_prazo ASC
        LIMIT 5
    ");
        $stmtPrazos->execute([$uid]);
        $stats['proximos_prazos'] = $stmtPrazos->fetchAll(PDO::FETCH_ASSOC);

        // 4. Gráfico
        $stmtGrafico = $pdo->prepare("
        SELECT DATE(data_conclusao) as dia, COUNT(*) as qtd
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? 
          AND $closed = 1
          AND data_conclusao >= DATE(NOW()) - INTERVAL 6 DAY
        GROUP BY DATE(data_conclusao)
        ORDER BY dia ASC
    ");
        $stmtGrafico->execute([$uid]);
        $stats['grafico_semana'] = $stmtGrafico->fetchAll(PDO::FETCH_ASSOC);

        // 5. Prioridade
        $stmtPrio = $pdo->prepare("
        SELECT t.prioridade, COUNT(*) as qtd
        FROM tarefas t
        JOIN tarefa_participantes tp ON t.id = tp.tarefa_id
        WHERE tp.usuario_id = ? AND $closed = 0
        GROUP BY t.prioridade
    ");
        $stmtPrio->execute([$uid]);
        $stats['por_prioridade'] = $stmtPrio->fetchAll(PDO::FETCH_ASSOC);

        return $stats;
    }
}
