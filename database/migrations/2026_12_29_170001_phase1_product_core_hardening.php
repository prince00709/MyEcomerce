<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('products')) {
            // Widen varchar columns to match validation rules without altering existing data.
            if (Schema::hasColumn('products', 'name')) {
                DB::statement('ALTER TABLE `products` MODIFY `name` VARCHAR(255) NOT NULL');
            }
            if (Schema::hasColumn('products', 'unit')) {
                DB::statement('ALTER TABLE `products` MODIFY `unit` VARCHAR(50) NULL DEFAULT NULL');
            }
            if (!Schema::hasColumn('products', 'archived_at')) {
                Schema::table('products', function (Blueprint $table) {
                    $table->timestamp('archived_at')->nullable()->after('updated_at');
                    $table->index('archived_at', 'products_archived_at_index');
                });
            }
        }

        if (Schema::hasTable('categories') && Schema::hasColumn('categories', 'name')) {
            DB::statement('ALTER TABLE `categories` MODIFY `name` VARCHAR(191) NOT NULL');
        }

        if (Schema::hasTable('product_stocks')) {
            if (!$this->indexExists('product_stocks', 'product_stocks_product_variant_idx')) {
                Schema::table('product_stocks', function (Blueprint $table) {
                    $table->index(['product_id', 'variant'], 'product_stocks_product_variant_idx');
                });
            }
        }

        if (Schema::hasTable('wholesale_prices')) {
            if (Schema::hasColumn('wholesale_prices', 'max_qty')) {
                DB::statement('ALTER TABLE `wholesale_prices` MODIFY `max_qty` INT(11) NULL DEFAULT NULL');
            }
            if (!$this->indexExists('wholesale_prices', 'wholesale_prices_stock_qty_idx')) {
                Schema::table('wholesale_prices', function (Blueprint $table) {
                    $table->index(['product_stock_id', 'min_qty', 'max_qty'], 'wholesale_prices_stock_qty_idx');
                });
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('wholesale_prices') && $this->indexExists('wholesale_prices', 'wholesale_prices_stock_qty_idx')) {
            Schema::table('wholesale_prices', function (Blueprint $table) {
                $table->dropIndex('wholesale_prices_stock_qty_idx');
            });
        }

        if (Schema::hasTable('product_stocks') && $this->indexExists('product_stocks', 'product_stocks_product_variant_idx')) {
            Schema::table('product_stocks', function (Blueprint $table) {
                $table->dropIndex('product_stocks_product_variant_idx');
            });
        }

        if (Schema::hasTable('products') && Schema::hasColumn('products', 'archived_at')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropIndex('products_archived_at_index');
                $table->dropColumn('archived_at');
            });
        }
    }

    private function indexExists(string $table, string $indexName): bool
    {
        $rows = DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName]);
        return count($rows) > 0;
    }
};
