<?php

use App\Services\GoogleTokens;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        GoogleTokens::encrypt('check');
        foreach (['google_id', 'email'] as $column) {
            if (! Schema::hasIndex('usuarios', [$column], 'unique')) {
                Schema::table('usuarios', fn (Blueprint $table) => $table->unique($column));
            }
        }

        DB::transaction(function () {
            $columns = ['google_access_token', 'google_refresh_token'];
            DB::table('usuarios')->select(['id', ...$columns])->lockForUpdate()->chunkById(100, function ($rows) use ($columns) {
                foreach ($rows as $row) {
                    $changes = [];
                    foreach ($columns as $column) {
                        $value = $row->$column;
                        if ($value === null) {
                            continue;
                        }
                        if (str_starts_with($value, 'v1:')) {
                            GoogleTokens::decrypt($value);
                        } else {
                            $changes[$column] = $value === '' ? null : GoogleTokens::encrypt($value);
                        }
                    }
                    if ($changes) {
                        DB::table('usuarios')->where('id', $row->id)->update($changes);
                    }
                }
            });
        });
    }
};
