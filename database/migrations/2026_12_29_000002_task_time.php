<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tarefas', 'versao')) {
            Schema::table('tarefas', fn (Blueprint $table) => $table->unsignedInteger('versao')->default(0));
        }
        if (! Schema::hasColumn('tarefa_participantes', 'versao_pessoal')) {
            Schema::table('tarefa_participantes', fn (Blueprint $table) => $table->unsignedInteger('versao_pessoal')->default(0));
        }
        if (! Schema::hasColumn('tarefa_time_logs', 'tarefa_arquivada')) {
            DB::statement('ALTER TABLE tarefa_time_logs MODIFY tarefa_id INT NULL, ADD tarefa_arquivada INT NULL,
                ADD INDEX arquivo_usuario (usuario_id, tarefa_arquivada)');
        }
        if (! Schema::hasTable('tempos_arquivados')) {
            Schema::create('tempos_arquivados', function (Blueprint $table) {
                $table->integer('usuario_id');
                $table->integer('tarefa_id');
                $table->primary(['usuario_id', 'tarefa_id']);
                $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
                $table->integer('tempo_pessoal');
                $table->unsignedInteger('versao_pessoal');
                $table->integer('redmine_issue')->nullable();
                $table->dateTime('redmine_inicio')->nullable();
            });
        }

        // Recupera pendências de participações removidas antes desta migração.
        DB::statement('INSERT INTO tempos_arquivados (usuario_id, tarefa_id, tempo_pessoal, versao_pessoal, redmine_issue, redmine_inicio)
            SELECT l.usuario_id, l.tarefa_id, SUM(l.segundos), 1, MAX(l.redmine_issue), MIN(l.data_log)
            FROM tarefa_time_logs l LEFT JOIN tarefa_participantes p USING (usuario_id, tarefa_id)
            LEFT JOIN tempos_arquivados a ON a.usuario_id=l.usuario_id AND a.tarefa_id=l.tarefa_id
            WHERE l.tarefa_id IS NOT NULL AND p.usuario_id IS NULL AND a.usuario_id IS NULL
            GROUP BY l.usuario_id, l.tarefa_id HAVING MAX(l.redmine_issue) IS NOT NULL');
    }
};
