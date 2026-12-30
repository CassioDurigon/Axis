<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('redmine_integracoes')) {
            Schema::create('redmine_integracoes', function (Blueprint $table) {
                $table->integer('usuario_id')->primary();
                $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
                $table->string('servidor');
                $table->integer('conta');
                $table->string('nome');
                $table->text('chave')->nullable();
                $table->boolean('ativo');
            });
        }
        if (! Schema::hasTable('redmine_lancamentos')) {
            Schema::create('redmine_lancamentos', function (Blueprint $table) {
                $table->id();
                $table->integer('usuario_id');
                $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
                $table->integer('tarefa_id');
                $table->integer('chamado');
                $table->integer('conta');
                $table->date('dia');
                $table->integer('segundos');
                $table->integer('atividade');
                $table->string('referencia', 16)->unique();
                $table->integer('remoto')->nullable();
                $table->dateTime('criado_em')->useCurrent();
                $table->index(['usuario_id', 'tarefa_id', 'remoto']);
            });
        }
        if (! Schema::hasColumn('tarefa_participantes', 'redmine_issue')) {
            Schema::table('tarefa_participantes', function (Blueprint $table) {
                $table->integer('redmine_issue')->nullable();
                $table->dateTime('redmine_inicio')->nullable();
            });
        }
        if (! Schema::hasColumn('tarefa_time_logs', 'redmine_issue')) {
            Schema::table('tarefa_time_logs', function (Blueprint $table) {
                $table->integer('redmine_issue')->nullable();
                $table->unsignedBigInteger('redmine_lancamento')->nullable();
                $table->index(['usuario_id', 'tarefa_id', 'redmine_issue', 'redmine_lancamento'], 'redmine_saldo');
            });
        }
    }
};
