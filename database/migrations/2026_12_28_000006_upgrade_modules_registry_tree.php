<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('modules')) {
            return;
        }

        Schema::table('modules', function (Blueprint $table) {
            if (!Schema::hasColumn('modules', 'parent_key')) {
                $table->string('parent_key', 80)->nullable()->index()->after('key');
            }
            if (!Schema::hasColumn('modules', 'dependencies')) {
                $table->json('dependencies')->nullable()->after('group_key');
            }
            if (!Schema::hasColumn('modules', 'feature_status')) {
                $table->string('feature_status', 20)->default('exists')->after('type');
            }
            if (!Schema::hasColumn('modules', 'previous_activated')) {
                $table->boolean('previous_activated')->nullable()->after('activated');
            }
            if (!Schema::hasColumn('modules', 'is_locked')) {
                $table->boolean('is_locked')->default(false)->after('is_core');
            }
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('modules')) {
            return;
        }

        Schema::table('modules', function (Blueprint $table) {
            foreach (['parent_key', 'dependencies', 'feature_status', 'previous_activated', 'is_locked'] as $col) {
                if (Schema::hasColumn('modules', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
