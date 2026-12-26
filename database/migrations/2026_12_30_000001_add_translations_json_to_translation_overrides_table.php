<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('translation_overrides') && !Schema::hasColumn('translation_overrides', 'translations')) {
            Schema::table('translation_overrides', function (Blueprint $table) {
                $table->longText('translations')->nullable()->after('sa');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('translation_overrides') && Schema::hasColumn('translation_overrides', 'translations')) {
            Schema::table('translation_overrides', function (Blueprint $table) {
                $table->dropColumn('translations');
            });
        }
    }
};
