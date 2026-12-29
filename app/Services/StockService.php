<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\StockReservation;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RuntimeException;

class StockService
{
    public function isTrackingActive(Product $product): bool
    {
        if (!ModuleManager::isEnabled('products.stock')) {
            return false;
        }
        if ((bool) ($product->digital ?? false)) {
            return false;
        }
        return (bool) ($product->stock_tracking ?? true);
    }

    public function availableQty(ProductStock $stock): int
    {
        return max(0, (int) $stock->qty - (int) ($stock->reserved_qty ?? 0));
    }

    public function effectiveThreshold(Product $product, ProductStock $stock): int
    {
        if ($stock->low_stock_threshold !== null) {
            return max(0, (int) $stock->low_stock_threshold);
        }
        return max(0, (int) ($product->low_stock_quantity ?? 1));
    }

    /**
     * Write a variant-scoped movement row. Returns null if an identical (type, reference)
     * already exists (enforcing strict idempotency on restock/return/sale/release).
     */
    protected function recordMovement(array $data): ?array
    {
        if (!Schema::hasTable('stock_movements')) {
            return null;
        }

        $payload = array_merge([
            'variant_name' => null,
            'unit_snapshot_scope' => 'variant',
            'actor_id' => null,
            'actor_name' => null,
            'source' => 'system',
            'created_at' => now(),
            'updated_at' => now(),
        ], $data);

        if (!Schema::hasColumn('stock_movements', 'variant_name')) {
            unset($payload['variant_name'], $payload['unit_snapshot_scope']);
        }

        try {
            $id = DB::table('stock_movements')->insertGetId($payload);
            $payload['id'] = $id;
            return $payload;
        } catch (QueryException $e) {
            // Unique constraint violation on (type, reference) => already processed idempotently
            if ((string) $e->getCode() === '23000') {
                return null;
            }
            throw $e;
        }
    }

    protected function syncProductCurrentStock(Product $product): int
    {
        $sum = (int) ProductStock::where('product_id', $product->id)->sum('qty');
        $product->current_stock = $sum;
        $product->save();
        return $sum;
    }

    /**
     * Dispatch a deduplicated DB low-stock alert when a tracked variant crosses
     * at or below its threshold, and reset the alert marker once restocked above threshold.
     */
    public function evaluateLowStockAlert(Product $product, ProductStock $variant): void
    {
        if (!Schema::hasColumn('product_stocks', 'low_stock_alerted_at')) {
            return;
        }
        if (!$this->isTrackingActive($product)) {
            return;
        }

        $available = $this->availableQty($variant);
        $threshold = $this->effectiveThreshold($product, $variant);

        if ($available > $threshold) {
            if ($variant->low_stock_alerted_at !== null) {
                DB::table('product_stocks')->where('id', $variant->id)->update(['low_stock_alerted_at' => null]);
                $variant->low_stock_alerted_at = null;
            }
            return;
        }

        if ($variant->low_stock_alerted_at !== null) {
            return;
        }

        $now = now();
        DB::table('product_stocks')->where('id', $variant->id)->update(['low_stock_alerted_at' => $now]);
        $variant->low_stock_alerted_at = $now;

        if (!Schema::hasTable('notifications')) {
            return;
        }

        $recipients = User::where('user_type', 'admin')->pluck('id')->all();
        if ($product->added_by === 'seller' && !empty($product->user_id)) {
            $recipients[] = (int) $product->user_id;
        }
        $recipients = array_values(array_unique(array_filter($recipients)));

        $notificationTypeId = Schema::hasTable('notification_types')
            ? (int) (DB::table('notification_types')->orderBy('id')->value('id') ?? 0)
            : 0;

        $variantLabel = $variant->variant !== '' ? $variant->variant : 'Default';
        $payload = json_encode([
            'product_id' => $product->id,
            'product_stock_id' => $variant->id,
            'product_name' => $product->name,
            'variant' => $variantLabel,
            'sku' => $variant->sku,
            'qty' => (int) $variant->qty,
            'reserved_qty' => (int) ($variant->reserved_qty ?? 0),
            'available_qty' => $available,
            'threshold' => $threshold,
            'message' => $available <= 0
                ? "Out of stock: {$product->name} ({$variantLabel})"
                : "Low stock ({$available} available, threshold {$threshold}): {$product->name} ({$variantLabel})",
        ], JSON_UNESCAPED_UNICODE);

        foreach ($recipients as $uid) {
            DB::table('notifications')->insert([
                'id' => (string) Str::uuid(),
                'notification_type_id' => $notificationTypeId,
                'type' => 'App\\Notifications\\LowStockDetected',
                'notifiable_type' => User::class,
                'notifiable_id' => $uid,
                'data' => $payload,
                'read_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    /**
     * Apply a stock change to a product (legacy convenience; routes through variant row if present).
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
        $firstStockId = ProductStock::where('product_id', $product->id)->orderBy('id')->value('id');
        if ($firstStockId) {
            return $this->applyVariant($product, (int) $firstStockId, $mode, $quantity, $type, $reason, $reference, $actor, $source);
        }

        return DB::transaction(function () use ($product, $mode, $quantity, $type, $reason, $reference, $actor, $source) {
            $product = Product::whereKey($product->getKey())->lockForUpdate()->firstOrFail();

            $before = (int) $product->current_stock;
            $after = $mode === 'set' ? $quantity : $before + $quantity;
            if ($after < 0) {
                abort(422, 'Stock cannot go below zero.');
            }

            $product->current_stock = $after;
            $product->save();

            return $this->recordMovement([
                'product_id' => $product->id,
                'product_stock_id' => null,
                'variant_name' => 'Default',
                'unit_snapshot_scope' => 'product',
                'type' => $type,
                'quantity_change' => $after - $before,
                'stock_before' => $before,
                'stock_after' => $after,
                'reason' => $reason,
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => $source,
            ]) ?? [];
        });
    }

    /**
     * Change one variant's qty (product_stocks row), guarding against reducing below reserved_qty.
     * Lock order: product first, then variant row.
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

            $variantQuery = ProductStock::where('product_id', $product->id);
            if ($variantId) {
                $variantQuery->whereKey($variantId);
            }
            $variant = $variantQuery->lockForUpdate()->orderBy('id')->firstOrFail();

            $before = (int) $variant->qty;
            $reserved = (int) ($variant->reserved_qty ?? 0);

            if ($expectedQty !== null && $expectedQty !== $before) {
                abort(409, 'Stock changed. Reload and try again. Now: ' . $before . ', you saw: ' . $expectedQty . '.');
            }
            $after = $mode === 'set' ? $quantity : $before + $quantity;
            if ($after < 0) {
                abort(422, 'Stock cannot go below zero.');
            }
            if ($after < $reserved) {
                abort(422, "Stock cannot be reduced below reserved quantity ({$reserved}).");
            }

            $variant->qty = $after;
            $variant->save();

            $this->syncProductCurrentStock($product);

            $movement = [
                'product_id' => $product->id,
                'product_stock_id' => $variant->id,
                'variant_name' => $variant->variant !== '' ? $variant->variant : 'Default',
                'unit_snapshot_scope' => 'variant',
                'type' => $type,
                'quantity_change' => $after - $before,
                'stock_before' => $before,
                'stock_after' => $after,
                'reason' => $reason,
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => $source,
            ];

            if ($after !== $before) {
                $movement = $this->recordMovement($movement) ?? $movement;
            }

            $this->evaluateLowStockAlert($product, $variant);

            return $movement;
        });
    }

    /**
     * Immediately deduct stock for an order line (COD, wallet, offline, or POS).
     * Must be called inside a DB transaction; locks product then stock row.
     * Sets $detail->stock_deducted = 1 when tracked & deducted.
     */
    public function deductForOrderDetail(
        Order $order,
        OrderDetail $detail,
        Product $product,
        ?ProductStock $stock,
        int $qty,
        string $source = 'order',
        ?User $actor = null,
        ?string $reason = null
    ): bool {
        $lockedProduct = Product::whereKey($product->id)->lockForUpdate()->firstOrFail();
        $tracked = $this->isTrackingActive($lockedProduct);

        $lockedStock = $stock
            ? ProductStock::whereKey($stock->id)->lockForUpdate()->first()
            : ProductStock::where('product_id', $lockedProduct->id)->orderBy('id')->lockForUpdate()->first();

        if ($tracked) {
            if (!$lockedStock) {
                throw new RuntimeException(translate('Selected variation is unavailable for') . ' ' . $lockedProduct->getTranslation('name'));
            }
            $available = $this->availableQty($lockedStock);
            if ($available < $qty) {
                throw new RuntimeException(
                    translate('Insufficient stock for') . ' ' . $lockedProduct->getTranslation('name') .
                    ' (' . $available . ' ' . translate('available') . ').'
                );
            }

            $before = (int) $lockedStock->qty;
            $lockedStock->qty = $before - $qty;
            $lockedStock->save();

            $lockedProduct->num_of_sale = (int) $lockedProduct->num_of_sale + $qty;
            $this->syncProductCurrentStock($lockedProduct);

            if (Schema::hasColumn('order_details', 'stock_deducted')) {
                $detail->stock_deducted = 1;
                $detail->save();
            }

            $this->recordMovement([
                'product_id' => $lockedProduct->id,
                'product_stock_id' => $lockedStock->id,
                'variant_name' => $lockedStock->variant !== '' ? $lockedStock->variant : 'Default',
                'unit_snapshot_scope' => 'variant',
                'type' => 'sale',
                'quantity_change' => -$qty,
                'stock_before' => $before,
                'stock_after' => (int) $lockedStock->qty,
                'reason' => $reason ?: ($source === 'pos' ? 'POS sale' : 'Order placed'),
                'reference' => 'sale:order_detail:' . $detail->id,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => $source,
            ]);

            $this->evaluateLowStockAlert($lockedProduct, $lockedStock);
            return true;
        }

        // Untracked or stock module off: do not deduct qty, keep stock_deducted = 0
        $lockedProduct->num_of_sale = (int) $lockedProduct->num_of_sale + $qty;
        $lockedProduct->save();
        if (Schema::hasColumn('order_details', 'stock_deducted')) {
            $detail->stock_deducted = 0;
            $detail->save();
        }
        return false;
    }

    /**
     * Reserve stock for an online-gateway order pending payment.
     * Increments product_stocks.reserved_qty without changing qty until payment succeeds.
     */
    public function reserveForOrderDetail(
        Order $order,
        OrderDetail $detail,
        Product $product,
        ?ProductStock $stock,
        int $qty,
        int $holdMinutes = 30,
        ?int $userId = null,
        ?string $tempUserId = null
    ): ?StockReservation {
        $lockedProduct = Product::whereKey($product->id)->lockForUpdate()->firstOrFail();
        if (!$this->isTrackingActive($lockedProduct)) {
            if (Schema::hasColumn('order_details', 'stock_deducted')) {
                $detail->stock_deducted = 0;
                $detail->save();
            }
            return null;
        }

        $lockedStock = $stock
            ? ProductStock::whereKey($stock->id)->lockForUpdate()->first()
            : ProductStock::where('product_id', $lockedProduct->id)->orderBy('id')->lockForUpdate()->first();

        if (!$lockedStock) {
            throw new RuntimeException(translate('Selected variation is unavailable for') . ' ' . $lockedProduct->getTranslation('name'));
        }

        $available = $this->availableQty($lockedStock);
        if ($available < $qty) {
            throw new RuntimeException(
                translate('Insufficient stock for') . ' ' . $lockedProduct->getTranslation('name') .
                ' (' . $available . ' ' . translate('available') . ').'
            );
        }

        $beforeQty = (int) $lockedStock->qty;
        $lockedStock->reserved_qty = (int) ($lockedStock->reserved_qty ?? 0) + $qty;
        $lockedStock->save();

        $reservation = StockReservation::create([
            'product_id' => $lockedProduct->id,
            'product_stock_id' => $lockedStock->id,
            'order_id' => $order->id,
            'order_detail_id' => $detail->id,
            'user_id' => $userId,
            'temp_user_id' => $tempUserId,
            'quantity' => $qty,
            'status' => 'active',
            'expires_at' => now()->addMinutes(max(1, $holdMinutes)),
        ]);

        $this->recordMovement([
            'product_id' => $lockedProduct->id,
            'product_stock_id' => $lockedStock->id,
            'variant_name' => $lockedStock->variant !== '' ? $lockedStock->variant : 'Default',
            'unit_snapshot_scope' => 'variant',
            'type' => 'reserve',
            'quantity_change' => 0,
            'stock_before' => $beforeQty,
            'stock_after' => $beforeQty,
            'reason' => 'Stock reserved for pending online payment (' . $order->code . ')',
            'reference' => 'reserve:order_detail:' . $detail->id,
            'source' => 'reservation',
        ]);

        $this->evaluateLowStockAlert($lockedProduct, $lockedStock);
        return $reservation;
    }

    /**
     * Commit stock reservations when an online payment succeeds.
     * Handles late payments (after reservation expiry): keeps payment_status='paid'
     * and flags orders.stock_issue_flag if stock can no longer be fulfilled.
     */
    public function commitOrderReservations(Order $order, ?User $actor = null): array
    {
        return DB::transaction(function () use ($order, $actor) {
            $order = Order::with('orderDetails')->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $reservationsByDetail = StockReservation::where('order_id', $order->id)
                ->lockForUpdate()
                ->get()
                ->keyBy('order_detail_id');

            $stockIssues = [];
            $committed = 0;

            foreach ($order->orderDetails as $detail) {
                if ((bool) ($detail->stock_deducted ?? false)) {
                    continue;
                }

                $product = Product::whereKey($detail->product_id)->lockForUpdate()->first();
                if (!$product) {
                    continue;
                }

                $res = $reservationsByDetail->get($detail->id);
                $qty = (int) $detail->quantity;

                if ($res && $res->status === 'active') {
                    $stock = ProductStock::whereKey($res->product_stock_id)->lockForUpdate()->first();
                    if ($stock) {
                        $before = (int) $stock->qty;
                        $stock->reserved_qty = max(0, (int) $stock->reserved_qty - (int) $res->quantity);
                        $stock->qty = max(0, $before - $qty);
                        $stock->save();

                        $product->num_of_sale = (int) $product->num_of_sale + $qty;
                        $this->syncProductCurrentStock($product);

                        $res->status = 'committed';
                        $res->save();

                        $detail->stock_deducted = 1;
                        $detail->save();

                        $this->recordMovement([
                            'product_id' => $product->id,
                            'product_stock_id' => $stock->id,
                            'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                            'unit_snapshot_scope' => 'variant',
                            'type' => 'sale',
                            'quantity_change' => -$qty,
                            'stock_before' => $before,
                            'stock_after' => (int) $stock->qty,
                            'reason' => 'Online payment confirmed (' . $order->code . ')',
                            'reference' => 'sale:order_detail:' . $detail->id,
                            'actor_id' => $actor?->id,
                            'actor_name' => $actor?->name,
                            'source' => 'order',
                        ]);

                        $this->evaluateLowStockAlert($product, $stock);
                        $committed++;
                    }
                    continue;
                }

                // Late payment (reservation expired/released) or untracked order
                if ($this->isTrackingActive($product)) {
                    $stock = $res
                        ? ProductStock::whereKey($res->product_stock_id)->lockForUpdate()->first()
                        : (ProductStock::where('product_id', $product->id)->where('variant', (string) ($detail->variation ?? ''))->lockForUpdate()->first()
                            ?? ProductStock::where('product_id', $product->id)->orderBy('id')->lockForUpdate()->first());

                    if ($stock && $this->availableQty($stock) >= $qty) {
                        $before = (int) $stock->qty;
                        $stock->qty = $before - $qty;
                        $stock->save();

                        $product->num_of_sale = (int) $product->num_of_sale + $qty;
                        $this->syncProductCurrentStock($product);

                        $detail->stock_deducted = 1;
                        $detail->save();

                        $this->recordMovement([
                            'product_id' => $product->id,
                            'product_stock_id' => $stock->id,
                            'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                            'unit_snapshot_scope' => 'variant',
                            'type' => 'sale',
                            'quantity_change' => -$qty,
                            'stock_before' => $before,
                            'stock_after' => (int) $stock->qty,
                            'reason' => 'Late payment fulfilled from available stock (' . $order->code . ')',
                            'reference' => 'sale:order_detail:' . $detail->id,
                            'actor_id' => $actor?->id,
                            'actor_name' => $actor?->name,
                            'source' => 'order',
                        ]);
                        $this->evaluateLowStockAlert($product, $stock);
                        $committed++;
                    } else {
                        $avail = $stock ? $this->availableQty($stock) : 0;
                        $stockIssues[] = "{$product->name} (needed {$qty}, available {$avail})";
                    }
                }
            }

            if (!empty($stockIssues) && Schema::hasColumn('orders', 'stock_issue_flag')) {
                $order->stock_issue_flag = 1;
                $order->stock_issue_note = Str::limit('Late payment stock shortage: ' . implode('; ', $stockIssues), 250);
                $order->save();
            }

            return ['committed' => $committed, 'stock_issues' => $stockIssues];
        });
    }

    /**
     * Release all active stock reservations belonging to an order (failed/cancelled/expired/replaced).
     */
    public function releaseOrderReservations(
        Order $order,
        string $newStatus = 'released',
        ?User $actor = null,
        ?string $reason = null
    ): int {
        return DB::transaction(function () use ($order, $newStatus, $actor, $reason) {
            $reservations = StockReservation::where('order_id', $order->id)
                ->where('status', 'active')
                ->orderBy('product_id')
                ->orderBy('product_stock_id')
                ->lockForUpdate()
                ->get();

            $released = 0;
            foreach ($reservations as $res) {
                $product = Product::whereKey($res->product_id)->lockForUpdate()->first();
                $stock = ProductStock::whereKey($res->product_stock_id)->lockForUpdate()->first();

                $res->status = $newStatus;
                $res->save();

                if ($stock) {
                    $beforeQty = (int) $stock->qty;
                    $stock->reserved_qty = max(0, (int) ($stock->reserved_qty ?? 0) - (int) $res->quantity);
                    $stock->save();

                    $this->recordMovement([
                        'product_id' => $res->product_id,
                        'product_stock_id' => $stock->id,
                        'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                        'unit_snapshot_scope' => 'variant',
                        'type' => 'release',
                        'quantity_change' => 0,
                        'stock_before' => $beforeQty,
                        'stock_after' => $beforeQty,
                        'reason' => $reason ?: ('Stock reservation ' . $newStatus . ' (' . $order->code . ')'),
                        'reference' => 'release:reservation:' . $res->id,
                        'actor_id' => $actor?->id,
                        'actor_name' => $actor?->name,
                        'source' => 'reservation',
                    ]);

                    if ($product) {
                        $this->evaluateLowStockAlert($product, $stock);
                    }
                }
                $released++;
            }

            return $released;
        });
    }

    /**
     * Restock an order line on cancellation.
     * Always releases active reservations; only restores `qty` when `order_details.stock_deducted` is true,
     * regardless of whether stock tracking or the stock module is currently enabled or disabled.
     */
    public function restockForCancellation(OrderDetail $detail, ?string $previousStatus = null, ?User $actor = null): bool
    {
        if (in_array($previousStatus, ['delivered', 'cancelled'], true)) {
            return false;
        }

        return DB::transaction(function () use ($detail, $actor) {
            $lockedDetail = OrderDetail::whereKey($detail->id)->lockForUpdate()->first();
            if (!$lockedDetail) {
                return false;
            }

            // Release any active reservation for this line first
            $activeRes = StockReservation::where('order_detail_id', $lockedDetail->id)
                ->where('status', 'active')
                ->lockForUpdate()
                ->get();

            foreach ($activeRes as $res) {
                $stock = ProductStock::whereKey($res->product_stock_id)->lockForUpdate()->first();
                $res->status = 'released';
                $res->save();
                if ($stock) {
                    $beforeQty = (int) $stock->qty;
                    $stock->reserved_qty = max(0, (int) ($stock->reserved_qty ?? 0) - (int) $res->quantity);
                    $stock->save();
                    $this->recordMovement([
                        'product_id' => $res->product_id,
                        'product_stock_id' => $stock->id,
                        'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                        'unit_snapshot_scope' => 'variant',
                        'type' => 'release',
                        'quantity_change' => 0,
                        'stock_before' => $beforeQty,
                        'stock_after' => $beforeQty,
                        'reason' => 'Reservation released on cancellation',
                        'reference' => 'release:reservation:' . $res->id,
                        'actor_id' => $actor?->id,
                        'actor_name' => $actor?->name,
                        'source' => 'reservation',
                    ]);
                }
            }

            // Correction #4: Restock qty ONLY when stock_deducted is true!
            if (Schema::hasColumn('order_details', 'stock_deducted') && !(bool) $lockedDetail->stock_deducted) {
                return false;
            }

            $reference = 'restock:order_detail:' . $lockedDetail->id;
            if (Schema::hasTable('stock_movements') && DB::table('stock_movements')
                ->where('type', 'restock')
                ->whereIn('reference', [$reference, 'order_detail:' . $lockedDetail->id])
                ->exists()) {
                return false;
            }

            $product = Product::whereKey($lockedDetail->product_id)->lockForUpdate()->first();
            if (!$product) {
                return false;
            }

            $qty = max(0, (int) $lockedDetail->quantity - (int) ($lockedDetail->returned_qty ?? 0));
            if ($qty <= 0) {
                return false;
            }

            $variantStr = (string) ($lockedDetail->variation ?? '');
            $stocks = ProductStock::where('product_id', $product->id)->lockForUpdate()->get();
            $stock = $stocks->firstWhere('variant', $variantStr);
            if (!$stock && $stocks->count() === 1) {
                $stock = $stocks->first();
            }

            if (!$stock) {
                return false;
            }

            $before = (int) $stock->qty;
            $stock->qty = $before + $qty;
            $stock->save();

            $product->num_of_sale = max(0, (int) $product->num_of_sale - $qty);
            $this->syncProductCurrentStock($product);

            $recorded = $this->recordMovement([
                'product_id' => $product->id,
                'product_stock_id' => $stock->id,
                'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                'unit_snapshot_scope' => 'variant',
                'type' => 'restock',
                'quantity_change' => $qty,
                'stock_before' => $before,
                'stock_after' => (int) $stock->qty,
                'reason' => 'Order line cancelled',
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => 'order',
            ]);

            if ($recorded === null) {
                // Roll back qty if another concurrent transaction beat us to the unique key
                $stock->qty = $before;
                $stock->save();
                $this->syncProductCurrentStock($product);
                return false;
            }

            $this->evaluateLowStockAlert($product, $stock);
            return true;
        });
    }

    /**
     * Restock returned items for a refund approval (supports separate partial returns!).
     * Only restocks if `order_details.stock_deducted` is true.
     */
    public function restockForReturn(
        OrderDetail $detail,
        int $returnQty,
        int $refundRequestId,
        ?User $actor = null,
        ?string $reason = null
    ): bool {
        if ($returnQty <= 0) {
            return false;
        }

        return DB::transaction(function () use ($detail, $returnQty, $refundRequestId, $actor, $reason) {
            $lockedDetail = OrderDetail::whereKey($detail->id)->lockForUpdate()->first();
            if (!$lockedDetail) {
                return false;
            }

            if (Schema::hasColumn('order_details', 'stock_deducted') && !(bool) $lockedDetail->stock_deducted) {
                return false;
            }

            $alreadyReturned = (int) ($lockedDetail->returned_qty ?? 0);
            $maxReturnable = max(0, (int) $lockedDetail->quantity - $alreadyReturned);
            $qty = min($returnQty, $maxReturnable);
            if ($qty <= 0) {
                return false;
            }

            $reference = "return:refund:{$refundRequestId}:detail:{$lockedDetail->id}";
            if (Schema::hasTable('stock_movements') && DB::table('stock_movements')
                ->where('type', 'return')
                ->where('reference', $reference)
                ->exists()) {
                return false;
            }

            $product = Product::whereKey($lockedDetail->product_id)->lockForUpdate()->first();
            if (!$product) {
                return false;
            }

            $variantStr = (string) ($lockedDetail->variation ?? '');
            $stocks = ProductStock::where('product_id', $product->id)->lockForUpdate()->get();
            $stock = $stocks->firstWhere('variant', $variantStr);
            if (!$stock && $stocks->count() === 1) {
                $stock = $stocks->first();
            }
            if (!$stock) {
                return false;
            }

            $before = (int) $stock->qty;
            $stock->qty = $before + $qty;
            $stock->save();

            if (Schema::hasColumn('order_details', 'returned_qty')) {
                $lockedDetail->returned_qty = $alreadyReturned + $qty;
                $lockedDetail->save();
            }

            $this->syncProductCurrentStock($product);

            $recorded = $this->recordMovement([
                'product_id' => $product->id,
                'product_stock_id' => $stock->id,
                'variant_name' => $stock->variant !== '' ? $stock->variant : 'Default',
                'unit_snapshot_scope' => 'variant',
                'type' => 'return',
                'quantity_change' => $qty,
                'stock_before' => $before,
                'stock_after' => (int) $stock->qty,
                'reason' => $reason ?: "Refund #{$refundRequestId} approved (return {$qty} unit(s))",
                'reference' => $reference,
                'actor_id' => $actor?->id,
                'actor_name' => $actor?->name,
                'source' => 'return',
            ]);

            if ($recorded === null) {
                $stock->qty = $before;
                $stock->save();
                $this->syncProductCurrentStock($product);
                return false;
            }

            $this->evaluateLowStockAlert($product, $stock);
            return true;
        });
    }

    /**
     * Release all expired active reservations, cancel their unpaid pending online orders,
     * and free their CouponUsage rows.
     */
    public function releaseExpiredReservations(): array
    {
        if (!Schema::hasTable('stock_reservations')) {
            return ['released_reservations' => 0, 'cancelled_orders' => 0];
        }

        $expiredOrderIds = StockReservation::where('status', 'active')
            ->where('expires_at', '<=', now())
            ->distinct()
            ->pluck('order_id')
            ->filter()
            ->values();

        $releasedTotal = 0;
        $cancelledOrders = 0;

        foreach ($expiredOrderIds as $orderId) {
            DB::transaction(function () use ($orderId, &$releasedTotal, &$cancelledOrders) {
                $order = Order::with('orderDetails')->whereKey($orderId)->lockForUpdate()->first();
                if (!$order) {
                    return;
                }

                $released = $this->releaseOrderReservations($order, 'expired', null, 'Payment hold expired');
                $releasedTotal += $released;

                if ($order->payment_status === 'unpaid' && $order->delivery_status === 'pending') {
                    $order->delivery_status = 'cancelled';
                    $order->save();

                    foreach ($order->orderDetails as $detail) {
                        $detail->delivery_status = 'cancelled';
                        $detail->save();
                    }

                    $couponCode = trim((string) ($order->coupon_code ?? ''));
                    if ($couponCode !== '' && $order->user_id) {
                        $coupon = Coupon::where('code', $couponCode)->first();
                        if ($coupon) {
                            CouponUsage::where('user_id', $order->user_id)->where('coupon_id', $coupon->id)->delete();
                        }
                    }

                    $cancelledOrders++;
                }
            });
        }

        // Also release any orphan expired reservations (without order_id)
        $orphans = StockReservation::where('status', 'active')
            ->whereNull('order_id')
            ->where('expires_at', '<=', now())
            ->get();

        foreach ($orphans as $res) {
            DB::transaction(function () use ($res, &$releasedTotal) {
                $locked = StockReservation::whereKey($res->id)->lockForUpdate()->first();
                if (!$locked || $locked->status !== 'active') {
                    return;
                }
                $locked->status = 'expired';
                $locked->save();
                $stock = ProductStock::whereKey($locked->product_stock_id)->lockForUpdate()->first();
                if ($stock) {
                    $stock->reserved_qty = max(0, (int) ($stock->reserved_qty ?? 0) - (int) $locked->quantity);
                    $stock->save();
                }
                $releasedTotal++;
            });
        }

        return [
            'released_reservations' => $releasedTotal,
            'cancelled_orders' => $cancelledOrders,
        ];
    }

    /**
     * Turn stock tracking on or off for a product.
     * Correction #4: warn the admin to recount physical stock when re-enabling.
     */
    public function setTracking(Product $product, bool $enabled, ?User $actor = null): array
    {
        $wasOff = !(bool) $product->stock_tracking;
        $product->stock_tracking = $enabled;
        $product->save();

        $this->recordMovement([
            'product_id' => $product->id,
            'product_stock_id' => null,
            'variant_name' => null,
            'unit_snapshot_scope' => 'product',
            'type' => 'tracking',
            'quantity_change' => 0,
            'stock_before' => (int) $product->current_stock,
            'stock_after' => (int) $product->current_stock,
            'reason' => $enabled ? 'Stock tracking turned on' : 'Stock tracking turned off',
            'actor_id' => $actor?->id,
            'actor_name' => $actor?->name,
            'source' => 'admin',
        ]);

        return [
            'stock_tracking' => $enabled,
            'warning' => ($enabled && $wasOff)
                ? translate('Stock tracking was re-enabled. Please recount physical inventory for this product before selling.')
                : null,
        ];
    }
}
