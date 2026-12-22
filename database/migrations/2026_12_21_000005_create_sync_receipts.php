<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('sync_receipts')) {
            return;
        }

        Schema::create('sync_receipts', function (Blueprint $table) {
            $table->integer('usuario_id');
            $table->string('sync_id', 64)->charset('ascii')->collation('ascii_bin');
            $table->char('payload_hash', 64)->charset('ascii');
            $table->json('novos_ids');
            $table->primary(['usuario_id', 'sync_id']);
            $table->foreign('usuario_id')->references('id')->on('usuarios')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sync_receipts');
    }
};
