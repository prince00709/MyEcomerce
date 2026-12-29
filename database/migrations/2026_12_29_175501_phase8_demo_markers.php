<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['categories', 'products', 'group_products', 'uploads'] as $tableName) {
            if (Schema::hasTable($tableName) && !Schema::hasColumn($tableName, 'is_demo')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->boolean('is_demo')->default(false)->index();
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['categories', 'products', 'group_products', 'uploads'] as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'is_demo')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropIndex(['is_demo']);
                    $table->dropColumn('is_demo');
                });
            }
        }
    }
};
