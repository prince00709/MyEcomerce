<?php

namespace App\Services;

use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use Illuminate\Validation\ValidationException;

class GroupProductService
{
    public function __construct(private readonly StockService $stockService)
    {
    }

    /**
     * Validate bundle rules on create/update:
     * - Single seller or all in-house across all slots (business decision)
     * - Fixed-price bundles: every slot must be required with min_qty === max_qty (Correction #10)
     * - Free slots: must have their own explicit non-empty allowed product list (Correction #11)
     */
    public function validateDefinition(array $data): void
    {
        $pricingMode = ($data['pricing_mode'] ?? 'sum_slots') === 'fixed' ? 'fixed' : 'sum_slots';
        $slots = (array) ($data['slots'] ?? []);

        if (empty($slots)) {
            throw ValidationException::withMessages([
                'slots' => [translate('A group product must have at least one slot.')],
            ]);
        }

        if ($pricingMode === 'fixed' && (float) ($data['bundle_price'] ?? 0) <= 0) {
            throw ValidationException::withMessages([
                'bundle_price' => [translate('Fixed-price bundles must specify a bundle price greater than 0.')],
            ]);
        }

        $allProductIds = [];
        foreach ($slots as $idx => $slot) {
            $minQty = max(0, (int) ($slot['min_qty'] ?? 1));
            $maxQty = max(1, (int) ($slot['max_qty'] ?? max(1, $minQty)));
            $isRequired = array_key_exists('is_required', $slot) ? (bool) $slot['is_required'] : true;
            $isFree = !empty($slot['is_free']);
            $items = (array) ($slot['items'] ?? []);

            if ($minQty > $maxQty) {
                throw ValidationException::withMessages([
                    "slots.{$idx}.max_qty" => [translate('Slot maximum quantity must be greater than or equal to minimum quantity.')],
                ]);
            }

            if ($isRequired && $minQty < 1) {
                throw ValidationException::withMessages([
                    "slots.{$idx}.min_qty" => [translate('Required slots must have a minimum quantity of at least 1.')],
                ]);
            }

            if (empty($items)) {
                throw ValidationException::withMessages([
                    "slots.{$idx}.items" => [$isFree
                        ? translate('Free slots must define their own allowed product list.')
                        : translate('Each slot must have at least one allowed product.')],
                ]);
            }

            // Correction #10: Fixed-price bundles require every slot to be required with min_qty == max_qty
            if ($pricingMode === 'fixed' && (!$isRequired || $minQty !== $maxQty)) {
                throw ValidationException::withMessages([
                    "slots.{$idx}" => [translate('Fixed-price bundles require every slot to be required with minimum quantity equal to maximum quantity.')],
                ]);
            }

            foreach ($items as $it) {
                $pid = (int) (is_array($it) ? ($it['product_id'] ?? 0) : $it);
                if ($pid > 0) {
                    $allProductIds[] = $pid;
                }
            }
        }

        $allProductIds = array_values(array_unique($allProductIds));
        $products = Product::whereIn('id', $allProductIds)->get(['id', 'name', 'added_by', 'user_id']);
        if ($products->count() !== count($allProductIds)) {
            throw ValidationException::withMessages([
                'slots' => [translate('One or more selected slot products do not exist.')],
            ]);
        }

        // Business decision: all items in a bundle must be in-house OR from one single seller
        $addedBySet = $products->pluck('added_by')->unique()->values();
        if ($addedBySet->count() > 1) {
            throw ValidationException::withMessages([
                'slots' => [translate('All items in a bundle must come from either in-house products or a single seller (cannot mix in-house and seller items).')],
            ]);
        }
        if ($addedBySet->first() === 'seller' && $products->pluck('user_id')->unique()->count() > 1) {
            throw ValidationException::withMessages([
                'slots' => [translate('All seller items in a bundle must belong to the same seller.')],
            ]);
        }
    }

    /**
     * Evaluate a customer's slot selections: validate slot rules, check per-item stock,
     * compute bundle price (starting from stock.price), standalone customer price,
     * real savings, and admin `costs_more_warning`.
     *
     * @param  array<int, array{slot_id: int, product_id: int, variation?: ?string, product_stock_id?: ?int, qty?: int}>  $selections
     */
    public function evaluateSelection(
        GroupProduct $bundle,
        array $selections,
        ?User $user = null,
        bool $enforceStock = true
    ): array {
        $bundle->loadMissing([
            'slots.slotItems.product.stocks.wholesalePrices',
            'slots.slotItems.product.taxes',
        ]);

        $slotsById = $bundle->slots->keyBy('id');
        $bySlot = [];
        foreach ($selections as $sel) {
            $slotId = (int) ($sel['slot_id'] ?? 0);
            if (!$slotsById->has($slotId)) {
                throw ValidationException::withMessages([
                    'selections' => [translate('Invalid bundle slot selected.')],
                ]);
            }
            $bySlot[$slotId][] = $sel;
        }

        $rawLines = [];
        $stockDemand = [];
        $ownerId = null;

        foreach ($bundle->slots as $slot) {
            $picked = $bySlot[$slot->id] ?? [];
            $slotQtyTotal = 0;
            $seenProductIds = [];
            $allowedByProduct = $slot->slotItems->keyBy('product_id');

            foreach ($picked as $entry) {
                $pid = (int) ($entry['product_id'] ?? 0);
                $qty = max(1, (int) ($entry['qty'] ?? 1));

                $slotItem = $allowedByProduct->get($pid);
                if (!$slotItem || !$slotItem->product) {
                    throw ValidationException::withMessages([
                        'selections' => [translate('Selected product is not allowed in slot:') . ' ' . $slot->name],
                    ]);
                }

                if (!$slot->allow_duplicates && isset($seenProductIds[$pid])) {
                    throw ValidationException::withMessages([
                        'selections' => [translate('Duplicate products are not allowed in slot:') . ' ' . $slot->name],
                    ]);
                }
                $seenProductIds[$pid] = true;
                $slotQtyTotal += $qty;

                $product = $slotItem->product;
                if ($ownerId === null) {
                    $ownerId = (int) $product->user_id;
                }

                // Resolve target stock row
                $stock = null;
                if (!empty($slotItem->product_stock_id)) {
                    $stock = $product->stocks->firstWhere('id', (int) $slotItem->product_stock_id);
                } elseif (!empty($entry['product_stock_id'])) {
                    $stock = $product->stocks->firstWhere('id', (int) $entry['product_stock_id']);
                } elseif (isset($entry['variation']) && (string) $entry['variation'] !== '') {
                    $stock = $product->stocks->firstWhere('variant', (string) $entry['variation']);
                }
                $stock = $stock ?? $product->stocks->first();

                if (!$stock) {
                    throw ValidationException::withMessages([
                        'selections' => [translate('Selected variant is unavailable for') . ' ' . $product->getTranslation('name')],
                    ]);
                }

                $tracked = $this->stockService->isTrackingActive($product);
                $available = $tracked ? $this->stockService->availableQty($stock) : 999999;
                $stockKey = $stock->id;
                $stockDemand[$stockKey] = ($stockDemand[$stockKey] ?? 0) + $qty;

                if ($enforceStock && $tracked && $stockDemand[$stockKey] > $available) {
                    throw ValidationException::withMessages([
                        'selections' => [
                            translate('Insufficient stock for') . ' ' . $product->getTranslation('name') .
                            ' (' . $available . ' ' . translate('available') . ').',
                        ],
                    ]);
                }

                // Base item price starts from stock.price (or slot item override_price if set)
                $startUnit = $slotItem->override_price !== null
                    ? max(0.0, (float) $slotItem->override_price)
                    : max(0.0, (float) $stock->price);

                // Standalone customer price (what they would really pay separately)
                $standalonePricing = PricingService::resolve($product, $stock, $qty, $user);
                $standaloneUnit = $standalonePricing['unit_price'];

                // Apply slot-level discount / free rule
                if ($slot->is_free) {
                    $slotUnit = 0.0;
                } else {
                    $slotDiscVal = (float) ($slot->discount_value ?? 0);
                    $slotDiscType = (string) ($slot->discount_type ?? 'none');
                    $discAmt = match ($slotDiscType) {
                        'percent' => PricingService::computeDiscountAmount($startUnit, $slotDiscVal, 'percent'),
                        'flat' => PricingService::computeDiscountAmount($startUnit, $slotDiscVal, 'amount'),
                        default => 0.0,
                    };
                    $slotUnit = round(max(0.0, $startUnit - $discAmt), 2);
                }

                $rawLines[] = [
                    'slot_id' => (int) $slot->id,
                    'slot_name' => (string) $slot->name,
                    'is_free' => (bool) $slot->is_free,
                    'product_id' => (int) $product->id,
                    'product_name' => (string) $product->getTranslation('name'),
                    'product_slug' => (string) $product->slug,
                    'thumbnail' => $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                    'stock_id' => (int) $stock->id,
                    'variation' => (string) ($stock->variant ?? ''),
                    'owner_id' => (int) $product->user_id,
                    'qty' => $qty,
                    'start_unit_price' => round($startUnit, 2),
                    'slot_unit_price' => $slotUnit,
                    'slot_line_total' => round($slotUnit * $qty, 2),
                    'standalone_unit_price' => round($standaloneUnit, 2),
                    'standalone_line_total' => round($standaloneUnit * $qty, 2),
                    'in_stock' => !$tracked || $stockDemand[$stockKey] <= $available,
                    'available_qty' => $tracked ? $available : null,
                ];
            }

            $minQty = max(0, (int) ($slot->min_qty ?? 1));
            $maxQty = max(1, (int) ($slot->max_qty ?? 1));
            if ($slot->is_required && $slotQtyTotal < $minQty) {
                throw ValidationException::withMessages([
                    'selections' => [
                        translate('Slot') . ' "' . $slot->name . '" ' .
                        translate('requires at least') . ' ' . $minQty . ' ' . translate('item(s).'),
                    ],
                ]);
            }
            if ($slotQtyTotal > 0 && $slotQtyTotal < $minQty) {
                throw ValidationException::withMessages([
                    'selections' => [
                        translate('Slot') . ' "' . $slot->name . '" ' .
                        translate('requires at least') . ' ' . $minQty . ' ' . translate('item(s).'),
                    ],
                ]);
            }
            if ($slotQtyTotal > $maxQty) {
                throw ValidationException::withMessages([
                    'selections' => [
                        translate('Slot') . ' "' . $slot->name . '" ' .
                        translate('allows at most') . ' ' . $maxQty . ' ' . translate('item(s).'),
                    ],
                ]);
            }
        }

        if (empty($rawLines)) {
            throw ValidationException::withMessages([
                'selections' => [translate('Please select at least one product for this bundle.')],
            ]);
        }

        $pricingMode = ($bundle->pricing_mode ?? 'sum_slots') === 'fixed' ? 'fixed' : 'sum_slots';
        $sumSlotsTotal = round(array_sum(array_column($rawLines, 'slot_line_total')), 2);
        $standaloneTotal = round(array_sum(array_column($rawLines, 'standalone_line_total')), 2);

        // Compute target bundle total
        if ($pricingMode === 'fixed' && $bundle->bundle_price !== null && (float) $bundle->bundle_price > 0) {
            $bundleTotal = round((float) $bundle->bundle_price, 2);
        } else {
            $bundleTotal = $sumSlotsTotal;
            $now = time();
            $inWindow = PricingService::isWithinWindow(
                $bundle->discount_start_date ? (int) $bundle->discount_start_date : null,
                $bundle->discount_end_date ? (int) $bundle->discount_end_date : null,
                $now
            );
            if ($bundle->has_discount && (float) ($bundle->discount_amount ?? 0) > 0 && $inWindow) {
                $bType = ($bundle->discount_type ?? 'percentage') === 'fixed' ? 'amount' : 'percent';
                $bDisc = PricingService::computeDiscountAmount($bundleTotal, (float) $bundle->discount_amount, $bType);
                $bundleTotal = round(max(0.0, $bundleTotal - $bDisc), 2);
            }
        }

        // Proportionally allocate final unit/line prices across paid lines so cart/order sums match bundleTotal
        $paidIndices = [];
        $paidWeightSum = 0.0;
        foreach ($rawLines as $idx => $line) {
            if (!$line['is_free']) {
                $paidIndices[] = $idx;
                $paidWeightSum += $line['slot_line_total'] > 0 ? $line['slot_line_total'] : ($line['start_unit_price'] * $line['qty']);
            }
        }

        $remaining = $bundleTotal;
        $lastPaidIdx = !empty($paidIndices) ? end($paidIndices) : null;

        foreach ($rawLines as $idx => &$line) {
            if ($line['is_free']) {
                $line['unit_price'] = 0.0;
                $line['line_total'] = 0.0;
            } elseif ($idx === $lastPaidIdx) {
                $allocatedLine = round(max(0.0, $remaining), 2);
                $line['line_total'] = $allocatedLine;
                $line['unit_price'] = round($allocatedLine / max(1, $line['qty']), 2);
            } else {
                $weight = $line['slot_line_total'] > 0 ? $line['slot_line_total'] : ($line['start_unit_price'] * $line['qty']);
                $share = $paidWeightSum > 0 ? ($weight / $paidWeightSum) : (1 / max(1, count($paidIndices)));
                $allocatedLine = round($bundleTotal * $share, 2);
                $remaining -= $allocatedLine;
                $line['line_total'] = $allocatedLine;
                $line['unit_price'] = round($allocatedLine / max(1, $line['qty']), 2);
            }
            $line['unit_price_formatted'] = single_price($line['unit_price']);
            $line['line_total_formatted'] = single_price($line['line_total']);
            $line['standalone_unit_price_formatted'] = single_price($line['standalone_unit_price']);
        }
        unset($line);

        $realSavings = round(max(0.0, $standaloneTotal - $bundleTotal), 2);
        $savingsPct = $standaloneTotal > 0 && $realSavings > 0
            ? (int) round(($realSavings / $standaloneTotal) * 100)
            : 0;
        $costsMoreWarning = $bundleTotal > $standaloneTotal + 0.009;
        $allInStock = collect($rawLines)->every(fn ($l) => (bool) $l['in_stock']);

        return [
            'bundle_id' => (int) $bundle->id,
            'bundle_name' => (string) $bundle->name,
            'bundle_slug' => (string) $bundle->slug,
            'pricing_mode' => $pricingMode,
            'owner_id' => $ownerId ?? 0,
            'lines' => $rawLines,
            'bundle_total' => $bundleTotal,
            'bundle_total_formatted' => single_price($bundleTotal),
            'standalone_total' => $standaloneTotal,
            'standalone_total_formatted' => single_price($standaloneTotal),
            'real_savings' => $realSavings,
            'real_savings_formatted' => single_price($realSavings),
            'savings_pct' => $savingsPct,
            'costs_more_warning' => $costsMoreWarning,
            'in_stock' => $allInStock,
        ];
    }

    /**
     * Compute a default selection preview for listing cards & admin warnings.
     */
    public function defaultPreview(GroupProduct $bundle, ?User $user = null): array
    {
        $bundle->loadMissing([
            'slots.slotItems.product.stocks.wholesalePrices',
            'slots.slotItems.product.taxes',
        ]);

        $defaultSelections = [];
        foreach ($bundle->slots as $slot) {
            if (!$slot->is_required && $bundle->slots->where('is_required', true)->isNotEmpty()) {
                continue;
            }
            $minQty = max(1, (int) ($slot->min_qty ?? 1));
            $items = $slot->slotItems->filter(fn ($si) => $si->product !== null)->values();
            if ($items->isEmpty()) {
                continue;
            }

            if ($slot->allow_duplicates || $items->count() === 1) {
                $first = $items->first();
                $firstStock = $first->product_stock_id
                    ? $first->product->stocks->firstWhere('id', $first->product_stock_id)
                    : $first->product->stocks->first();
                $defaultSelections[] = [
                    'slot_id' => $slot->id,
                    'product_id' => $first->product_id,
                    'product_stock_id' => $firstStock?->id,
                    'variation' => $firstStock?->variant ?? '',
                    'qty' => $minQty,
                ];
            } else {
                foreach ($items->take($minQty) as $si) {
                    $st = $si->product_stock_id
                        ? $si->product->stocks->firstWhere('id', $si->product_stock_id)
                        : $si->product->stocks->first();
                    $defaultSelections[] = [
                        'slot_id' => $slot->id,
                        'product_id' => $si->product_id,
                        'product_stock_id' => $st?->id,
                        'variation' => $st?->variant ?? '',
                        'qty' => 1,
                    ];
                }
            }
        }

        if (empty($defaultSelections)) {
            return [
                'bundle_total' => 0.0,
                'bundle_total_formatted' => single_price(0),
                'standalone_total' => 0.0,
                'standalone_total_formatted' => single_price(0),
                'real_savings' => 0.0,
                'real_savings_formatted' => single_price(0),
                'savings_pct' => 0,
                'costs_more_warning' => false,
                'in_stock' => false,
                'default_selections' => [],
            ];
        }

        try {
            $eval = $this->evaluateSelection($bundle, $defaultSelections, $user, false);
            $eval['default_selections'] = $defaultSelections;
            return $eval;
        } catch (\Throwable $e) {
            return [
                'bundle_total' => (float) ($bundle->bundle_price ?? 0),
                'bundle_total_formatted' => single_price((float) ($bundle->bundle_price ?? 0)),
                'standalone_total' => 0.0,
                'standalone_total_formatted' => single_price(0),
                'real_savings' => 0.0,
                'real_savings_formatted' => single_price(0),
                'savings_pct' => 0,
                'costs_more_warning' => false,
                'in_stock' => false,
                'default_selections' => $defaultSelections,
            ];
        }
    }
}
