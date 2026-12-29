<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('categories')) {
            Schema::table('categories', function (Blueprint $table) {
                if (!Schema::hasColumn('categories', 'discount_type')) {
                    $table->string('discount_type', 16)->default('percent')->after('discount');
                }
                if (!Schema::hasColumn('categories', 'wholesale_discount')) {
                    $table->double('wholesale_discount', 20, 2)->default(0.00)->after('discount_end_date');
                }
                if (!Schema::hasColumn('categories', 'wholesale_discount_type')) {
                    $table->string('wholesale_discount_type', 16)->default('percent')->after('wholesale_discount');
                }
                if (!Schema::hasColumn('categories', 'wholesale_discount_start_date')) {
                    $table->integer('wholesale_discount_start_date')->nullable()->after('wholesale_discount_type');
                }
                if (!Schema::hasColumn('categories', 'wholesale_discount_end_date')) {
                    $table->integer('wholesale_discount_end_date')->nullable()->after('wholesale_discount_start_date');
                }
                if (!Schema::hasColumn('categories', 'apply_to_subcategories')) {
                    $table->boolean('apply_to_subcategories')->default(true)->after('wholesale_discount_end_date');
                }
                if (!Schema::hasColumn('categories', 'apply_to_seller_products')) {
                    $table->boolean('apply_to_seller_products')->default(false)->after('apply_to_subcategories');
                }
            });
        }

        if (Schema::hasTable('seller_categories')) {
            Schema::table('seller_categories', function (Blueprint $table) {
                if (!Schema::hasColumn('seller_categories', 'discount_type')) {
                    $table->string('discount_type', 16)->default('percent')->after('discount');
                }
                if (!Schema::hasColumn('seller_categories', 'wholesale_discount')) {
                    $table->double('wholesale_discount', 20, 2)->default(0.00)->after('discount_end_date');
                }
                if (!Schema::hasColumn('seller_categories', 'wholesale_discount_type')) {
                    $table->string('wholesale_discount_type', 16)->default('percent')->after('wholesale_discount');
                }
                if (!Schema::hasColumn('seller_categories', 'wholesale_discount_start_date')) {
                    $table->integer('wholesale_discount_start_date')->nullable()->after('wholesale_discount_type');
                }
                if (!Schema::hasColumn('seller_categories', 'wholesale_discount_end_date')) {
                    $table->integer('wholesale_discount_end_date')->nullable()->after('wholesale_discount_start_date');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('seller_categories')) {
            $drop = array_values(array_filter([
                'discount_type',
                'wholesale_discount',
                'wholesale_discount_type',
                'wholesale_discount_start_date',
                'wholesale_discount_end_date',
            ], fn (string $c) => Schema::hasColumn('seller_categories', $c)));

            if (!empty($drop)) {
                Schema::table('seller_categories', function (Blueprint $table) use ($drop) {
                    $table->dropColumn($drop);
                });
            }
        }

        if (Schema::hasTable('categories')) {
            $drop = array_values(array_filter([
                'discount_type',
                'wholesale_discount',
                'wholesale_discount_type',
                'wholesale_discount_start_date',
                'wholesale_discount_end_date',
                'apply_to_subcategories',
                'apply_to_seller_products',
            ], fn (string $c) => Schema::hasColumn('categories', $c)));

            if (!empty($drop)) {
                Schema::table('categories', function (Blueprint $table) use ($drop) {
                    $table->dropColumn($drop);
                });
            }
        }
    }
};
