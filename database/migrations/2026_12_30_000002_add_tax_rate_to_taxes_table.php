<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('taxes')) {
            Schema::table('taxes', function (Blueprint $table) {
                if (!Schema::hasColumn('taxes', 'tax')) {
                    $table->decimal('tax', 10, 2)->default(0)->after('name');
                }
                if (!Schema::hasColumn('taxes', 'tax_type')) {
                    $table->string('tax_type', 20)->default('percent')->after('tax');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('taxes')) {
            Schema::table('taxes', function (Blueprint $table) {
                if (Schema::hasColumn('taxes', 'tax_type')) {
                    $table->dropColumn('tax_type');
                }
                if (Schema::hasColumn('taxes', 'tax')) {
                    $table->dropColumn('tax');
                }
            });
        }
    }
};
