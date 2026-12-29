<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\FlashDealProduct;
use App\Models\FrequentlyBoughtProduct;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\ProductTranslation;
use App\Models\WholesalePrice;
use App\Models\Wishlist;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class ProductCoreService
{
    /**
     * Generate a guaranteed DB-unique slug for any Eloquent model with a `slug` column.
     */
    public function uniqueSlug(string $modelClass, string $raw, ?int $ignoreId = null, string $fallback = 'item'): string
    {
        $base = Str::slug($raw) ?: $fallback;
        $candidate = $base;
        $attempts = 0;

        while (true) {
            $query = $modelClass::where('slug', $candidate);
            if ($ignoreId !== null) {
                $query->where('id', '!=', $ignoreId);
            }
            if (!$query->exists()) {
                return $candidate;
            }
            $attempts++;
            $suffix = $attempts <= 5 ? Str::lower(Str::random(5)) : (string) time() . '-' . Str::lower(Str::random(4));
            $candidate = $base . '-' . $suffix;
        }
    }

    /**
     * Safely upsert product variants & wholesale price tiers inside a transaction,
     * preserving existing `product_stocks.id` values (and therefore `stock_movements`
     * and `wholesale_prices` links).
     *
     * Rules enforced:
     * - Correction 1: Never delete-and-recreate existing matched variants.
     * - Correction 12: When `catalog.attributes` is disabled OR `variants` is omitted on
     *   update, keep existing variants and their IDs intact.
     * - Preserve existing `wholesale_prices` when `wholesale_prices` is omitted on update.
     */
    public function syncVariantsAndWholesale(
        Product $product,
        array $validated,
        bool $variantsProvided,
        bool $wholesalePricesProvided,
        ?array $topLevelWholesalePrices = null,
        string $defaultSkuPrefix = 'SG-'
    ): void {
        Product::whereKey($product->id)->lockForUpdate()->first();
        $existingStocks = ProductStock::where('product_id', $product->id)
            ->lockForUpdate()
            ->orderBy('id')
            ->get();

        $attributesEnabled = ModuleManager::isEnabled('catalog.attributes');
        $hasExistingVariants = $existingStocks->count() > 1
            || ($existingStocks->count() === 1 && (string) $existingStocks->first()->variant !== '');

        $incomingVariants = $variantsProvided ? array_values($validated['variants'] ?? []) : [];

        // Preserve existing variants untouched if `variants` was omitted on edit, OR if the
        // Attributes module is disabled on an existing variant product (Correction 12).
        if (!$variantsProvided || ($hasExistingVariants && !$attributesEnabled)) {
            $primaryStock = $existingStocks->first();

            if (!$primaryStock) {
                $primaryStock = ProductStock::create([
                    'product_id' => $product->id,
                    'variant' => '',
                    'sku' => $validated['sku'] ?? ($validated['oem_number'] ?? $defaultSkuPrefix . $product->id),
                    'price' => (float) ($validated['unit_price'] ?? $product->unit_price),
                    'qty' => (int) ($validated['current_stock'] ?? $product->current_stock ?? 0),
                ]);
            } elseif (!$hasExistingVariants) {
                // Simple product updated without `variants` key: update single stock row in place.
                if (array_key_exists('unit_price', $validated)) {
                    $primaryStock->price = (float) $validated['unit_price'];
                }
                if (array_key_exists('current_stock', $validated) && $validated['current_stock'] !== null) {
                    $primaryStock->qty = max(0, (int) $validated['current_stock']);
                }
                if (array_key_exists('sku', $validated) && $validated['sku'] !== null && $validated['sku'] !== '') {
                    $primaryStock->sku = (string) $validated['sku'];
                }
                $primaryStock->save();
            }

            if ($wholesalePricesProvided && $primaryStock && Schema::hasTable('wholesale_prices')) {
                $this->syncWholesaleTiersForStock($primaryStock, $topLevelWholesalePrices ?? []);
            }

            $product->variant_product = $hasExistingVariants ? 1 : 0;
            $product->current_stock = (int) ProductStock::where('product_id', $product->id)->sum('qty');
            $product->save();
            return;
        }

        // Case A: Explicit variant list provided and non-empty -> upsert in place!
        if (count($incomingVariants) > 0) {
            $byId = $existingStocks->keyBy('id');
            $byVariant = $existingStocks->keyBy(fn (ProductStock $s) => strtolower(trim((string) $s->variant)));
            $keptIds = [];
            $primaryStock = null;

            foreach ($incomingVariants as $v) {
                $variantName = trim((string) ($v['variant'] ?? ''));
                $incomingId = !empty($v['id']) ? (int) $v['id'] : null;

                $stock = null;
                if ($incomingId && $byId->has($incomingId)) {
                    $stock = $byId->get($incomingId);
                } elseif ($byVariant->has(strtolower($variantName))) {
                    $stock = $byVariant->get(strtolower($variantName));
                }

                $imageVal = isset($v['image']) && $v['image'] !== '' && is_numeric($v['image'])
                    ? (int) $v['image']
                    : null;

                if ($stock) {
                    $stock->variant = $variantName;
                    $stock->sku = isset($v['sku']) && trim((string) $v['sku']) !== '' ? trim((string) $v['sku']) : null;
                    $stock->price = (float) $v['price'];
                    $stock->qty = max(0, (int) $v['qty']);
                    if (array_key_exists('image', $v)) {
                        $stock->image = $imageVal;
                    }
                    $stock->save();
                } else {
                    $stock = ProductStock::create([
                        'product_id' => $product->id,
                        'variant' => $variantName,
                        'sku' => isset($v['sku']) && trim((string) $v['sku']) !== '' ? trim((string) $v['sku']) : null,
                        'price' => (float) $v['price'],
                        'qty' => max(0, (int) $v['qty']),
                        'image' => $imageVal,
                    ]);
                }

                $keptIds[] = $stock->id;
                if (!$primaryStock) {
                    $primaryStock = $stock;
                }

                if (array_key_exists('wholesale_prices', $v) && is_array($v['wholesale_prices']) && Schema::hasTable('wholesale_prices')) {
                    $this->syncWholesaleTiersForStock($stock, $v['wholesale_prices']);
                }
            }

            // Cleanly remove obsolete variants that are no longer in the incoming set
            $removedIds = $existingStocks->pluck('id')->diff($keptIds)->values()->all();
            if (!empty($removedIds)) {
                if (Schema::hasTable('wholesale_prices')) {
                    WholesalePrice::whereIn('product_stock_id', $removedIds)->delete();
                }
                ProductStock::where('product_id', $product->id)->whereIn('id', $removedIds)->delete();
            }

            // If top-level wholesale_prices were explicitly passed (and per-variant ones weren't), sync to primaryStock
            if ($wholesalePricesProvided && $primaryStock && Schema::hasTable('wholesale_prices')) {
                $anyPerVariant = collect($incomingVariants)->contains(fn ($v) => array_key_exists('wholesale_prices', $v));
                if (!$anyPerVariant) {
                    $this->syncWholesaleTiersForStock($primaryStock, $topLevelWholesalePrices ?? []);
                }
            }

            $product->variant_product = 1;
            $product->current_stock = (int) ProductStock::where('product_id', $product->id)->sum('qty');
            $product->save();
            return;
        }

        // Case B: Explicit empty variants [] (simple product) -> preserve default stock row ID!
        $defaultStock = $existingStocks->firstWhere('variant', '') ?: $existingStocks->first();
        $sku = $validated['sku'] ?? ($validated['oem_number'] ?? ($defaultStock?->sku ?: $defaultSkuPrefix . $product->id));
        $qty = array_key_exists('current_stock', $validated) && $validated['current_stock'] !== null
            ? max(0, (int) $validated['current_stock'])
            : (int) ($defaultStock?->qty ?? 0);
        $price = (float) ($validated['unit_price'] ?? $product->unit_price);

        if ($defaultStock) {
            $defaultStock->variant = '';
            $defaultStock->sku = $sku;
            $defaultStock->price = $price;
            $defaultStock->qty = $qty;
            $defaultStock->save();

            $extraIds = $existingStocks->where('id', '!=', $defaultStock->id)->pluck('id')->values()->all();
            if (!empty($extraIds)) {
                if (Schema::hasTable('wholesale_prices')) {
                    WholesalePrice::whereIn('product_stock_id', $extraIds)->delete();
                }
                ProductStock::where('product_id', $product->id)->whereIn('id', $extraIds)->delete();
            }
        } else {
            $defaultStock = ProductStock::create([
                'product_id' => $product->id,
                'variant' => '',
                'sku' => $sku,
                'price' => $price,
                'qty' => $qty,
            ]);
        }

        if ($wholesalePricesProvided && Schema::hasTable('wholesale_prices')) {
            $this->syncWholesaleTiersForStock($defaultStock, $topLevelWholesalePrices ?? []);
        }

        $product->variant_product = 0;
        $product->current_stock = (int) $defaultStock->qty;
        $product->save();
    }

    /**
     * Sync wholesale price tiers for a single ProductStock row, supporting open-ended top tiers (`max_qty = null`).
     */
    public function syncWholesaleTiersForStock(ProductStock $stock, array $tiers): void
    {
        WholesalePrice::where('product_stock_id', $stock->id)->delete();

        $normalized = [];
        foreach ($tiers as $tier) {
            $minQ = (int) ($tier['min_qty'] ?? 0);
            $rawMax = $tier['max_qty'] ?? null;
            $maxQ = ($rawMax === '' || $rawMax === null || (int) $rawMax <= 0) ? null : (int) $rawMax;
            $tierPrice = (float) ($tier['price'] ?? 0);

            if ($minQ <= 0 || $tierPrice <= 0) {
                continue;
            }
            if ($maxQ !== null && $maxQ < $minQ) {
                $maxQ = $minQ;
            }
            $normalized[] = [
                'product_stock_id' => $stock->id,
                'min_qty' => $minQ,
                'max_qty' => $maxQ,
                'price' => $tierPrice,
            ];
        }

        usort($normalized, fn ($a, $b) => $a['min_qty'] <=> $b['min_qty']);

        foreach ($normalized as $row) {
            WholesalePrice::create($row);
        }
    }

    /**
     * Safe Delete / Archive (Correction 8):
     * - If the product appears in ANY `order_details` row, archive it instead of deleting it.
     * - Otherwise delete it and all dependent child/pivot rows cleanly inside a transaction.
     */
    public function deleteOrArchive(Product $product): array
    {
        return DB::transaction(function () use ($product) {
            $hasOrders = Schema::hasTable('order_details')
                && OrderDetail::where('product_id', $product->id)->exists();

            if ($hasOrders) {
                $product->published = 0;
                $product->approved = 0;
                if (Schema::hasColumn('products', 'archived_at')) {
                    $product->archived_at = now();
                }
                $product->save();

                if (Schema::hasTable('carts')) {
                    Cart::where('product_id', $product->id)->delete();
                }
                if (Schema::hasTable('wishlists')) {
                    Wishlist::where('product_id', $product->id)->delete();
                }

                return [
                    'action' => 'archived',
                    'product_id' => $product->id,
                    'message' => translate('Product has existing order history and was archived instead of deleted.'),
                ];
            }

            $stockIds = ProductStock::where('product_id', $product->id)->pluck('id')->all();
            if (!empty($stockIds) && Schema::hasTable('wholesale_prices')) {
                WholesalePrice::whereIn('product_stock_id', $stockIds)->delete();
            }

            if (Schema::hasTable('product_categories')) {
                DB::table('product_categories')->where('product_id', $product->id)->delete();
            }
            if (Schema::hasTable('product_taxes')) {
                $product->taxes()->delete();
            }
            if (Schema::hasTable('wishlists')) {
                Wishlist::where('product_id', $product->id)->delete();
            }
            if (Schema::hasTable('carts')) {
                Cart::where('product_id', $product->id)->delete();
            }
            if (Schema::hasTable('flash_deal_products')) {
                FlashDealProduct::where('product_id', $product->id)->delete();
            }
            if (Schema::hasTable('frequently_bought_products')) {
                FrequentlyBoughtProduct::where('product_id', $product->id)
                    ->orWhere('frequently_bought_product_id', $product->id)
                    ->delete();
            }
            if (Schema::hasTable('product_vehicle_fitments')) {
                $product->vehicle_fitments()->delete();
            }
            if (Schema::hasTable('group_product_slot_items')) {
                DB::table('group_product_slot_items')->where('product_id', $product->id)->delete();
            }
            if (Schema::hasTable('group_product_items')) {
                DB::table('group_product_items')->where('product_id', $product->id)->delete();
            }

            $product->stocks()->delete();
            $product->product_translations()->delete();
            $product->delete();

            return [
                'action' => 'deleted',
                'product_id' => $product->id,
                'message' => translate('Product deleted.'),
            ];
        });
    }

    /**
     * Complete product duplication cloning categories, stocks, wholesale price tiers,
     * taxes, fitments, frequently bought items, and translations.
     */
    public function duplicate(Product $product, bool $asSeller = false): Product
    {
        $relations = ['stocks', 'categories', 'taxes', 'product_translations', 'vehicle_fitments', 'frequently_bought_products'];
        if (Schema::hasTable('wholesale_prices')) {
            $relations[] = 'stocks.wholesalePrices';
        }
        $product->loadMissing($relations);

        return DB::transaction(function () use ($product, $asSeller) {
            $clone = $product->replicate();
            $clone->name = $product->name . ' (Copy)';
            $clone->slug = $this->uniqueSlug(Product::class, $clone->name, null, 'product');
            $clone->num_of_sale = 0;
            if (Schema::hasColumn('products', 'archived_at')) {
                $clone->archived_at = null;
            }
            if ($asSeller) {
                $clone->published = 0;
                $clone->approved = (int) get_setting('product_approve_by_admin', 0) === 1 ? 0 : 1;
            }
            $clone->created_at = now();
            $clone->updated_at = now();
            $clone->save();

            // Categories
            $catIds = $product->categories->pluck('id')->all();
            if (!empty($catIds)) {
                $clone->categories()->sync($catIds);
            } elseif ($product->category_id) {
                $clone->categories()->sync([$product->category_id]);
            }

            // Stocks + Wholesale Tiers
            foreach ($product->stocks as $stock) {
                $stockClone = $stock->replicate();
                $stockClone->product_id = $clone->id;
                $stockClone->sku = $stock->sku ? ($stock->sku . '-COPY-' . Str::upper(Str::random(3))) : null;
                $stockClone->save();

                if (Schema::hasTable('wholesale_prices') && $stock->relationLoaded('wholesalePrices')) {
                    foreach ($stock->wholesalePrices as $wp) {
                        WholesalePrice::create([
                            'product_stock_id' => $stockClone->id,
                            'min_qty' => $wp->min_qty,
                            'max_qty' => $wp->max_qty,
                            'price' => $wp->price,
                        ]);
                    }
                }
            }

            // Taxes
            foreach ($product->taxes as $tax) {
                $taxClone = $tax->replicate();
                $taxClone->product_id = $clone->id;
                $taxClone->save();
            }

            // Vehicle fitments
            if (Schema::hasTable('product_vehicle_fitments')) {
                foreach ($product->vehicle_fitments as $fit) {
                    $fitClone = $fit->replicate();
                    $fitClone->product_id = $clone->id;
                    $fitClone->save();
                }
            }

            // Frequently bought
            if (Schema::hasTable('frequently_bought_products')) {
                foreach ($product->frequently_bought_products as $fq) {
                    FrequentlyBoughtProduct::insert([
                        'product_id' => $clone->id,
                        'frequently_bought_product_id' => $fq->frequently_bought_product_id,
                        'category_id' => $fq->category_id,
                    ]);
                }
            }

            // Translations
            foreach ($product->product_translations as $tr) {
                ProductTranslation::create([
                    'product_id' => $clone->id,
                    'lang' => $tr->lang,
                    'name' => $tr->name . ' (Copy)',
                    'unit' => $tr->unit,
                    'description' => $tr->description,
                ]);
            }

            return $clone;
        });
    }
}
