<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('feedback_limits')) {
            Schema::create('feedback_limits', function (Blueprint $table) {
                $table->integer('usuario_id')->primary();
                $table->dateTime('inicio');
                $table->integer('quantidade');
                $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
            });
        }

        if (! Schema::hasColumn('tarefas', 'feedback_autor_id')) {
            Schema::table('tarefas', function (Blueprint $table) {
                $table->integer('feedback_autor_id')->nullable()->index();
            });
        }

        // Só associa feedback legado com o cabeçalho original e destinatário administrativo.
        $email = config('axis.feedback_email');
        $admin = $email ? DB::table('usuarios')->where('email', $email)->value('id') : null;
        if (! $admin) {
            return;
        }
        DB::table('tarefas')->where('usuario_id', $admin)->whereNull('feedback_autor_id')
            ->where('titulo', 'like', '%[Feedback]%')->select(['id', 'descricao'])
            ->chunkById(100, function ($tasks) {
                foreach ($tasks as $task) {
                    if (preg_match('/\ARelato enviado via sistema\.\R-{16}\REnviado por: [^\r\n]* \(ID: ([1-9][0-9]*)\)\RData: /u', $task->descricao ?? '', $match)
                        && DB::table('usuarios')->where('id', $match[1])->exists()) {
                        DB::table('tarefas')->where('id', $task->id)->update(['feedback_autor_id' => $match[1]]);
                    }
                }
            });
    }
};
