<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('usuario_status')) {
            Schema::create('usuario_status', function (Blueprint $table) {
                $table->increments('id');
                $table->integer('usuario_id');
                $table->string('nome', 50);
                $table->boolean('fechado')->default(false);
                $table->integer('ordem');
                $table->string('cor', 16)->default('azul');
                $table->unique(['usuario_id', 'nome']);
                $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
            });
        } elseif (! Schema::hasColumn('usuario_status', 'cor')) {
            Schema::table('usuario_status', function (Blueprint $table) {
                $table->string('cor', 16)->default('azul');
            });
            DB::statement("UPDATE usuario_status SET cor = CASE nome
                WHEN 'Pendente' THEN 'amarelo' WHEN 'Aguardando terceiro' THEN 'cinza'
                WHEN 'Concluída' THEN 'verde' ELSE 'azul' END");
        }

        // Um catálogo já configurado não deve recuperar padrões excluídos.
        DB::statement("INSERT INTO usuario_status (usuario_id, nome, fechado, ordem, cor)
            SELECT u.id, d.nome, d.fechado, d.ordem, d.cor
            FROM usuarios u CROSS JOIN (
                SELECT 'Pendente' AS nome, 0 AS fechado, 0 AS ordem, 'amarelo' AS cor
                UNION ALL SELECT 'Em andamento', 0, 1, 'azul'
                UNION ALL SELECT 'Aguardando terceiro', 0, 2, 'cinza'
                UNION ALL SELECT 'Concluída', 1, 3, 'verde'
            ) d LEFT JOIN usuario_status s ON s.usuario_id = u.id
            WHERE s.id IS NULL");

        DB::statement("INSERT INTO usuario_status (usuario_id, nome, fechado, ordem, cor)
            SELECT t.usuario_id, t.status, 0, 4, 'azul' FROM tarefas t
            JOIN usuarios u ON u.id = t.usuario_id
            LEFT JOIN usuario_status s ON s.usuario_id = t.usuario_id AND s.nome = t.status
            WHERE s.id IS NULL AND t.status IS NOT NULL AND TRIM(t.status) <> ''
            GROUP BY t.usuario_id, t.status ORDER BY t.usuario_id, t.status");
    }
};
