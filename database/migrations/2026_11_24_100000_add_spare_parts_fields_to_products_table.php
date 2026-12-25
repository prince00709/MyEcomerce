<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('products', function (Blueprint $table) {
            if (!Schema::hasColumn('products', 'oem_number')) {
                $table->string('oem_number', 120)->nullable()->after('barcode');
            }
            if (!Schema::hasColumn('products', 'part_number')) {
                $table->string('part_number', 120)->nullable()->after('oem_number');
            }
            if (!Schema::hasColumn('products', 'part_condition')) {
                $table->string('part_condition', 30)->default('new')->after('part_number');
            }
            if (!Schema::hasColumn('products', 'part_type')) {
                $table->string('part_type', 30)->nullable()->after('part_condition');
            }
            if (!Schema::hasColumn('products', 'warranty_text')) {
                $table->string('warranty_text', 255)->nullable()->after('part_type');
            }
        });

        Schema::table('products', function (Blueprint $table) {
            if (Schema::hasColumn('products', 'oem_number')) {
                $table->index('oem_number', 'products_oem_number_index');
            }
            if (Schema::hasColumn('products', 'part_number')) {
                $table->index('part_number', 'products_part_number_index');
            }
            if (Schema::hasColumn('products', 'part_condition')) {
                $table->index('part_condition', 'products_part_condition_index');
            }
            if (Schema::hasColumn('products', 'part_type')) {
                $table->index('part_type', 'products_part_type_index');
            }
        });
    }

    public function down()
    {
        Schema::table('products', function (Blueprint $table) {
            foreach (['products_oem_number_index', 'products_part_number_index', 'products_part_condition_index', 'products_part_type_index'] as $index) {
                try {
                    $table->dropIndex($index);
                } catch (\Throwable $e) {
                    // index may not exist
                }
            }
            $cols = ['oem_number', 'part_number', 'part_condition', 'part_type', 'warranty_text'];
            foreach ($cols as $col) {
                if (Schema::hasColumn('products', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
