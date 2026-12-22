<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('tarefa_time_logs_quarentena')) {
            DB::statement('CREATE TABLE tarefa_time_logs_quarentena LIKE tarefa_time_logs');
        }

        $keys = collect(Schema::getForeignKeys('tarefa_time_logs'));
        $missing = [];
        foreach (['tarefa_id' => 'tarefas', 'usuario_id' => 'usuarios'] as $column => $target) {
            $key = $keys->firstWhere('columns', [$column]);
            if (! $key) {
                $missing[$column] = $target;
            } elseif ($key['foreign_table'] !== $target || strtolower($key['on_delete']) !== 'cascade') {
                throw new RuntimeException("Revise a chave estrangeira de tarefa_time_logs.$column antes de continuar.");
            }
        }

        $checked = DB::table('information_schema.check_constraints as c')
            ->join('information_schema.table_constraints as t', function ($join) {
                $join->on('c.constraint_schema', '=', 't.constraint_schema')->on('c.constraint_name', '=', 't.constraint_name');
            })->whereRaw('t.table_schema = DATABASE()')->where('t.table_name', 'tarefa_time_logs')
            ->where('t.enforced', 'YES')->where('c.check_clause', 'like', '%segundos%')->exists();

        if (! $missing && $checked) {
            return;
        }

        // O DDL do MySQL faz commit implícito. A cópia e a remoção são uma única transação.
        DB::transaction(function () {
            $invalid = 'FROM tarefa_time_logs l
                LEFT JOIN tarefas t ON t.id = l.tarefa_id
                LEFT JOIN usuarios u ON u.id = l.usuario_id
                WHERE t.id IS NULL OR u.id IS NULL OR l.segundos <= 0';
            DB::statement("INSERT INTO tarefa_time_logs_quarentena (id, tarefa_id, usuario_id, segundos, data_log, origem)
                SELECT l.id, l.tarefa_id, l.usuario_id, l.segundos, l.data_log, l.origem $invalid");
            DB::statement("DELETE l $invalid");
        });

        if ($missing) {
            Schema::table('tarefa_time_logs', function (Blueprint $table) use ($missing) {
                foreach ($missing as $column => $target) {
                    $table->foreign($column)->references('id')->on($target)->cascadeOnDelete();
                }
            });
        }
        if (! $checked) {
            DB::statement('ALTER TABLE tarefa_time_logs ADD CONSTRAINT axis_segundos_positivos CHECK (segundos > 0)');
        }
    }
};
