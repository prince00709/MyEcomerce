<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('products') || Schema::hasColumn('products', 'stock_tracking')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->boolean('stock_tracking')->default(true)->after('current_stock');
        });
    }

    public function down(): void
    {
        if (Schema::hasTable('products') && Schema::hasColumn('products', 'stock_tracking')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('stock_tracking');
            });
        }
    }
};
