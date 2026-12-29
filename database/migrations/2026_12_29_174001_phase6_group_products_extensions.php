<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('group_products')) {
            Schema::table('group_products', function (Blueprint $table) {
                if (!Schema::hasColumn('group_products', 'category_id')) {
                    $table->integer('category_id')->nullable()->after('slug')->index();
                }
                if (!Schema::hasColumn('group_products', 'pricing_mode')) {
                    $table->string('pricing_mode', 20)->default('sum_slots')->after('deal_type');
                }
                if (!Schema::hasColumn('group_products', 'discount_start_date')) {
                    $table->integer('discount_start_date')->nullable()->after('discount_type');
                }
                if (!Schema::hasColumn('group_products', 'discount_end_date')) {
                    $table->integer('discount_end_date')->nullable()->after('discount_start_date');
                }
                if (!Schema::hasColumn('group_products', 'featured')) {
                    $table->boolean('featured')->default(false)->after('published');
                }
            });
        }

        if (Schema::hasTable('group_product_slots')) {
            Schema::table('group_product_slots', function (Blueprint $table) {
                if (!Schema::hasColumn('group_product_slots', 'min_qty')) {
                    $table->integer('min_qty')->default(1)->after('name');
                }
                if (!Schema::hasColumn('group_product_slots', 'max_qty')) {
                    $table->integer('max_qty')->default(1)->after('min_qty');
                }
                if (!Schema::hasColumn('group_product_slots', 'is_required')) {
                    $table->boolean('is_required')->default(true)->after('max_qty');
                }
                if (!Schema::hasColumn('group_product_slots', 'allow_duplicates')) {
                    $table->boolean('allow_duplicates')->default(false)->after('is_required');
                }
            });
        }

        if (Schema::hasTable('group_product_slot_items')) {
            Schema::table('group_product_slot_items', function (Blueprint $table) {
                if (!Schema::hasColumn('group_product_slot_items', 'product_stock_id')) {
                    $table->integer('product_stock_id')->nullable()->after('product_id');
                }
                if (!Schema::hasColumn('group_product_slot_items', 'override_price')) {
                    $table->decimal('override_price', 10, 2)->nullable()->after('product_stock_id');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('group_product_slot_items')) {
            Schema::table('group_product_slot_items', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['product_stock_id', 'override_price'],
                    fn ($c) => Schema::hasColumn('group_product_slot_items', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('group_product_slots')) {
            Schema::table('group_product_slots', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['min_qty', 'max_qty', 'is_required', 'allow_duplicates'],
                    fn ($c) => Schema::hasColumn('group_product_slots', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        if (Schema::hasTable('group_products')) {
            Schema::table('group_products', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['category_id', 'pricing_mode', 'discount_start_date', 'discount_end_date', 'featured'],
                    fn ($c) => Schema::hasColumn('group_products', $c)
                ));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
