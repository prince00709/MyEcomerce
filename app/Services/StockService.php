<?php

namespace App\Services;

use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class StockService
{
    /**
     * Apply a stock change to a product and write one audit row.
     *
     * $mode: 'adjust' (add/remove by quantity) or 'set' (set to an exact total).
     * Returns the saved movement row as an array.
     */
    public function apply(
        Product $product,
        string $mode,
        int $quantity,
        string $type,
        ?string $reason = null,
        ?string $reference = null,
        ?User $actor = null,
        string $source = 'admin'
    ): array {
        return DB::transaction(function () use ($product, $mode, $quantity, $type, $reason, $reference, $actor, $source) {
            $product = Product::whereKey($product->getKey())->lockForUpdate()->firstOrFail();

            $before = (int) $product->current_stock;
            $after = $mode === 'set' ? $quantity : $before + $quantity;
            if ($after < 0) {
                abort(422, 'Stock cannot go below zero.');
            }

            $product->current_stock = $after;
            $product->save();

            $movement = [
                'product_id' => $product->id,
                'type' => $type,
                'quantity_change' => $after - $before,
                'stock_before' => $before,
                'stock_after' => $after,
                'reason' => $reason,
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => $source,
                'created_at' => now(),
                'updated_at' => now(),
            ];

            if (Schema::hasTable('stock_movements')) {
                $id = DB::table('stock_movements')->insertGetId($movement);
                $movement['id'] = $id;
            }

            return $movement;
        });
    }

    /**
     * Change one variant's qty (product_stocks row), then sync products.current_stock
     * from the sum of all variant rows. One audit row per change.
     * Lock order: product first, then the variant row.
     */
    public function applyVariant(
        Product $product,
        ?int $variantId,
        string $mode,
        int $quantity,
        string $type,
        ?string $reason = null,
        ?string $reference = null,
        ?User $actor = null,
        string $source = 'admin',
        ?int $expectedQty = null
    ): array {
        return DB::transaction(function () use ($product, $variantId, $mode, $quantity, $type, $reason, $reference, $actor, $source, $expectedQty) {
            $product = Product::whereKey($product->getKey())->lockForUpdate()->firstOrFail();

            $variantQuery = \App\Models\ProductStock::where('product_id', $product->id);
            if ($variantId) {
                $variantQuery->whereKey($variantId);
            }
            $variant = $variantQuery->lockForUpdate()->orderBy('id')->firstOrFail();

            $before = (int) $variant->qty;
            if ($expectedQty !== null && $expectedQty !== $before) {
                abort(409, 'Stock changed. Reload and try again. Now: ' . $before . ', you saw: ' . $expectedQty . '.');
            }
            $after = $mode === 'set' ? $quantity : $before + $quantity;
            if ($after < 0) {
                abort(422, 'Stock cannot go below zero.');
            }

            $variant->qty = $after;
            $variant->save();

            $product->current_stock = (int) \App\Models\ProductStock::where('product_id', $product->id)->sum('qty');
            $product->save();

            $movement = [
                'product_id' => $product->id,
                'product_stock_id' => $variant->id,
                'type' => $type,
                'quantity_change' => $after - $before,
                'stock_before' => $before,
                'stock_after' => $after,
                'reason' => $reason,
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => $source,
                'created_at' => now(),
                'updated_at' => now(),
            ];

            if ($after !== $before && Schema::hasTable('stock_movements')) {
                $movement['id'] = DB::table('stock_movements')->insertGetId($movement);
            }

            return $movement;
        });
    }

    /**
     * Turn stock tracking on or off for a product.
     * When off, the product still sells but stock is not checked or changed by the admin.
     */
    public function setTracking(Product $product, bool $enabled, ?User $actor = null): void
    {
        $product->stock_tracking = $enabled;
        $product->save();

        if (Schema::hasTable('stock_movements')) {
            DB::table('stock_movements')->insert([
                'product_id' => $product->id,
                'type' => 'tracking',
                'quantity_change' => 0,
                'stock_before' => (int) $product->current_stock,
                'stock_after' => (int) $product->current_stock,
                'reason' => $enabled ? 'Stock tracking turned on' : 'Stock tracking turned off',
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => 'admin',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }
}
