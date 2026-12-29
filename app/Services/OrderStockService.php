<?php

namespace App\Services;

use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class OrderStockService
{
    /**
     * Give back the stock of one order line when it is cancelled.
     *
     * $previousStatus is the line status before the cancel. Lines that were
     * already delivered or cancelled are not restored.
     *
     * Locks the product first, then its variant rows (same order everywhere).
     * A 'restock' row in stock_movements is the guard: each line is restored only once.
     */
    public function restockCancelledDetail(OrderDetail $detail, ?string $previousStatus, ?User $actor = null): bool
    {
        if (in_array($previousStatus, ['delivered', 'cancelled'], true)) {
            return false;
        }

        return DB::transaction(function () use ($detail, $actor) {
            $product = Product::whereKey($detail->product_id)->lockForUpdate()->first();
            if (!$product) {
                return false;
            }

            $hasLog = Schema::hasTable('stock_movements');
            $reference = 'order_detail:' . $detail->id;

            if ($hasLog && DB::table('stock_movements')
                ->where('type', 'restock')
                ->where('reference', $reference)
                ->exists()) {
                return false;
            }

            $qty = (int) $detail->quantity;
            $variant = (string) ($detail->variation ?? '');
            $before = (int) $product->current_stock;

            $rows = DB::table('product_stocks')
                ->where('product_id', $product->id)
                ->lockForUpdate()
                ->get();

            $stock = $rows->firstWhere('variant', $variant);
            if (!$stock && $rows->count() === 1) {
                $stock = $rows->first();
            }

            $restored = 0;
            $stockId = null;
            $reason = 'Order line cancelled';

            if ($rows->isEmpty()) {
                // No variant rows: the total is the only stock number.
                $restored = $qty;
                $after = $before + $qty;
            } elseif ($stock) {
                DB::table('product_stocks')->where('id', $stock->id)->increment('qty', $qty);
                $restored = $qty;
                $stockId = $stock->id;
                $after = (int) DB::table('product_stocks')->where('product_id', $product->id)->sum('qty');
            } else {
                // Several variants and no match. Do not guess a variant.
                $after = $before;
                $reason = 'Order line cancelled. No matching variant, stock not restored.';
            }

            $product->current_stock = $after;
            $product->num_of_sale = max(0, (int) $product->num_of_sale - $qty);
            $product->save();

            if ($hasLog) {
                DB::table('stock_movements')->insert([
                    'product_id' => $product->id,
                    'product_stock_id' => $stockId,
                    'type' => 'restock',
                    'quantity_change' => $restored,
                    'stock_before' => $before,
                    'stock_after' => $after,
                    'reason' => $reason,
                    'reference' => $reference,
                    'actor_id' => $actor?->id,
                    'actor_name' => $actor?->name,
                    'source' => 'order',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $restored > 0;
        });
    }
}
