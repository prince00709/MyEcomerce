<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductStock;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Single authoritative pricing & discount resolution engine across the entire store:
 * Catalog cards, Product Detail, Variant Price, Cart, Checkout, Quick Order, POS, and Saved Orders.
 *
 * Rules (docs/final_plan.md):
 * 1. Wholesale tier: Anyone meeting min_qty on a wholesale_product (when wholesale module is ON)
 *    gets the matching tier (handling max_qty = NULL and falling back to highest tier above max).
 *    Below the lowest tier's min_qty, retail price and retail discounts apply.
 * 2. Item discounts (NO stacking): Flash Deal (discount > 0 only) > Product Discount > Category Discount
 *    (Retail category discount on retail lines; Wholesale category discount on matched wholesale-tier lines).
 * 3. B2B customer group discount: Applies AFTER item discount, NEVER on a matched wholesale tier.
 */
class PricingService
{
    /** @var array<int, object>|null */
    protected static ?array $categoriesById = null;

    /** @var array<string, object>|null Keyed by "{seller_id}:{category_id}" */
    protected static ?array $sellerCategories = null;

    /** @var array<int, array<int, object>>|null Keyed by product_id */
    protected static ?array $flashDealRowsByProduct = null;

    /** @var array<int, int[]>|null Keyed by product_id */
    protected static ?array $productCategoryPivot = null;

    public static function flush(): void
    {
        self::$categoriesById = null;
        self::$sellerCategories = null;
        self::$flashDealRowsByProduct = null;
        self::$productCategoryPivot = null;
    }

    /**
     * Match a wholesale tier for a given quantity.
     * Supports open-ended top tiers (`max_qty === null` or `0`), and falls back to the highest
     * `min_qty` tier if `$qty` exceeds the highest finite `max_qty`.
     * Returns `null` if `$qty` is below the lowest tier's `min_qty`.
     */
    public static function matchWholesaleTier(iterable $tiers, int $qty): ?object
    {
        $qty = max(1, $qty);
        $valid = [];
        foreach ($tiers as $t) {
            $minQ = (int) ($t->min_qty ?? 0);
            $price = (float) ($t->price ?? 0);
            if ($minQ > 0 && $price > 0) {
                $valid[] = $t;
            }
        }
        if (empty($valid)) {
            return null;
        }

        usort($valid, fn ($a, $b) => ((int) $a->min_qty) <=> ((int) $b->min_qty));

        // 1. Direct match: min_qty <= qty && (max_qty is null/0 || max_qty >= qty)
        foreach ($valid as $tier) {
            $minQ = (int) $tier->min_qty;
            $rawMax = $tier->max_qty ?? null;
            $maxQ = ($rawMax === null || $rawMax === '' || (int) $rawMax <= 0) ? null : (int) $rawMax;

            if ($qty >= $minQ && ($maxQ === null || $qty <= $maxQ)) {
                return $tier;
            }
        }

        // 2. Ceiling fallback: if qty is above the highest tier's min_qty, apply the top tier
        // rather than silently reverting bulk buyers to full retail price.
        $highest = end($valid);
        if ($highest && $qty >= (int) $highest->min_qty) {
            return $highest;
        }

        return null;
    }

    /**
     * Check whether `$now` falls inside an optional `[start, end]` Unix timestamp window.
     * Null start = open start; null end = open end.
     */
    public static function isWithinWindow(?int $start, ?int $end, ?int $now = null): bool
    {
        $now = $now ?? time();
        if ($start !== null && $start > 0 && $now < $start) {
            return false;
        }
        if ($end !== null && $end > 0 && $now > $end) {
            return false;
        }
        return true;
    }

    /**
     * Resolve authoritative unit price and full discount breakdown for a product/variant/qty/user.
     *
     * @return array{
     *   retail_base_price: float,
     *   base_unit_price: float,
     *   unit_price: float,
     *   is_wholesale_tier: bool,
     *   matched_tier: ?array{min_qty: int, max_qty: ?int, price: float},
     *   item_discount_amount: float,
     *   item_discount_type: ?string,
     *   item_discount_value: float,
     *   discount_source: string,
     *   b2b_discount_percent: float,
     *   b2b_discount_amount: float,
     *   has_discount: bool,
     *   discount_pct: int
     * }
     */
    public static function resolve(
        Product $product,
        ?ProductStock $stock = null,
        int $qty = 1,
        ?User $user = null,
        ?int $now = null
    ): array {
        $now = $now ?? time();
        $qty = max(1, $qty);

        if (!$stock && $product->relationLoaded('stocks')) {
            $stock = $product->stocks->first();
        }

        $retailBasePrice = round(max(0.0, (float) ($stock?->price ?? $product->unit_price ?? 0)), 2);

        // 1. Wholesale tier check
        $wholesaleEnabled = (bool) ($product->wholesale_product ?? false)
            && ModuleManager::isEnabled('wholesale');

        $matchedTierObj = null;
        if ($wholesaleEnabled && $stock) {
            $tiers = $stock->relationLoaded('wholesalePrices')
                ? $stock->wholesalePrices
                : $stock->wholesalePrices()->get();
            $matchedTierObj = self::matchWholesaleTier($tiers, $qty);
        }

        $isWholesaleTier = $matchedTierObj !== null;
        $baseUnitPrice = $isWholesaleTier
            ? round(max(0.0, (float) $matchedTierObj->price), 2)
            : $retailBasePrice;

        $matchedTier = $matchedTierObj ? [
            'min_qty' => (int) $matchedTierObj->min_qty,
            'max_qty' => ($matchedTierObj->max_qty !== null && (int) $matchedTierObj->max_qty > 0)
                ? (int) $matchedTierObj->max_qty
                : null,
            'price' => round((float) $matchedTierObj->price, 2),
        ] : null;

        // 2. Item discount layer (NO stacking): Flash Deal > Product > Category
        $discountSource = 'none';
        $itemDiscountValue = 0.0;
        $itemDiscountType = null;
        $itemDiscountAmount = 0.0;

        // Priority 1: Active Flash Deal (ONLY when flash_deal_products.discount > 0!)
        $flashCandidate = self::resolveActiveFlashDeal($product->id, $now);
        if ($flashCandidate !== null) {
            $discountSource = 'flash_deal';
            $itemDiscountType = $flashCandidate['type'];
            $itemDiscountValue = $flashCandidate['value'];
            $itemDiscountAmount = self::computeDiscountAmount($baseUnitPrice, $itemDiscountValue, $itemDiscountType);
        } else {
            // Priority 2: Product-level discount
            $prodDisc = (float) ($product->discount ?? 0);
            $prodStart = $product->discount_start_date ? (int) $product->discount_start_date : null;
            $prodEnd = $product->discount_end_date ? (int) $product->discount_end_date : null;

            if ($prodDisc > 0 && self::isWithinWindow($prodStart, $prodEnd, $now)) {
                $discountSource = 'product';
                $itemDiscountType = ($product->discount_type ?? 'amount') === 'percent' ? 'percent' : 'amount';
                $itemDiscountValue = $prodDisc;
                $itemDiscountAmount = self::computeDiscountAmount($baseUnitPrice, $itemDiscountValue, $itemDiscountType);
            } else {
                // Priority 3: Category-wise discount (Retail vs Wholesale channel)
                $catCandidate = self::resolveCategoryDiscount($product, $baseUnitPrice, $isWholesaleTier, $now);
                if ($catCandidate !== null) {
                    $discountSource = $catCandidate['source'];
                    $itemDiscountType = $catCandidate['type'];
                    $itemDiscountValue = $catCandidate['value'];
                    $itemDiscountAmount = $catCandidate['amount'];
                }
            }
        }

        $afterItemDiscount = max(0.0, $baseUnitPrice - $itemDiscountAmount);

        // 3. B2B customer group discount: applies AFTER item discount, NEVER on a matched wholesale tier
        $b2bPct = 0.0;
        $b2bAmount = 0.0;
        if (!$isWholesaleTier && $user && method_exists($user, 'b2bDiscountPercent')) {
            $pct = min(100.0, max(0.0, (float) $user->b2bDiscountPercent()));
            if ($pct > 0) {
                $b2bPct = $pct;
                $b2bAmount = ($afterItemDiscount * $pct) / 100.0;
            }
        }

        $finalUnitPrice = round(max(0.0, $afterItemDiscount - $b2bAmount), 2);
        $hasDiscount = $retailBasePrice > $finalUnitPrice;
        $discountPct = ($retailBasePrice > 0 && $hasDiscount)
            ? (int) round((($retailBasePrice - $finalUnitPrice) / $retailBasePrice) * 100)
            : 0;

        return [
            'retail_base_price' => $retailBasePrice,
            'base_unit_price' => $baseUnitPrice,
            'unit_price' => $finalUnitPrice,
            'is_wholesale_tier' => $isWholesaleTier,
            'matched_tier' => $matchedTier,
            'item_discount_amount' => round($itemDiscountAmount, 2),
            'item_discount_type' => $itemDiscountType,
            'item_discount_value' => round($itemDiscountValue, 2),
            'discount_source' => $discountSource,
            'b2b_discount_percent' => round($b2bPct, 2),
            'b2b_discount_amount' => round($b2bAmount, 2),
            'has_discount' => $hasDiscount,
            'discount_pct' => $discountPct,
        ];
    }

    /**
     * Apply a percent (capped at 100%) or flat amount discount cleanly, never exceeding `$basePrice`.
     */
    public static function computeDiscountAmount(float $basePrice, float $value, string $type): float
    {
        if ($basePrice <= 0 || $value <= 0) {
            return 0.0;
        }
        if ($type === 'percent' || $type === 'percentage') {
            $pct = min(100.0, max(0.0, $value));
            return min($basePrice, ($basePrice * $pct) / 100.0);
        }
        return min($basePrice, max(0.0, $value));
    }

    /**
     * Return highest active flash deal discount for a product (ONLY rows with `discount > 0`).
     */
    protected static function resolveActiveFlashDeal(int $productId, int $now): ?array
    {
        if (!ModuleManager::isEnabled('flash_deals')) {
            return null;
        }

        if (self::$flashDealRowsByProduct === null) {
            self::$flashDealRowsByProduct = [];
            if (Schema::hasTable('flash_deals') && Schema::hasTable('flash_deal_products')) {
                $rows = DB::table('flash_deal_products as fdp')
                    ->join('flash_deals as fd', 'fd.id', '=', 'fdp.flash_deal_id')
                    ->where('fd.status', 1)
                    ->where('fdp.discount', '>', 0)
                    ->select(
                        'fdp.product_id',
                        'fdp.discount',
                        'fdp.discount_type',
                        'fd.start_date',
                        'fd.end_date'
                    )
                    ->get();

                foreach ($rows as $row) {
                    self::$flashDealRowsByProduct[(int) $row->product_id][] = $row;
                }
            }
        }

        $candidates = self::$flashDealRowsByProduct[$productId] ?? [];
        if (empty($candidates)) {
            return null;
        }

        $best = null;
        foreach ($candidates as $row) {
            $start = $row->start_date ? (int) $row->start_date : null;
            $end = $row->end_date ? (int) $row->end_date : null;
            if (!self::isWithinWindow($start, $end, $now)) {
                continue;
            }
            $val = (float) ($row->discount ?? 0);
            if ($val <= 0) {
                continue;
            }
            $type = ($row->discount_type ?? 'percent') === 'amount' ? 'amount' : 'percent';
            if ($best === null || $val > $best['value']) {
                $best = ['value' => $val, 'type' => $type];
            }
        }

        return $best;
    }

    /**
     * Resolve retail or wholesale category discount for a product across all its assigned categories
     * and eligible ancestor categories (`apply_to_subcategories = 1`).
     * Nearest depth wins; at equal depth, highest monetary discount amount wins.
     */
    protected static function resolveCategoryDiscount(
        Product $product,
        float $basePrice,
        bool $isWholesaleTier,
        int $now
    ): ?array {
        if (!ModuleManager::isEnabled('catalog.categories') || $basePrice <= 0) {
            return null;
        }

        self::loadCategoryCaches();

        $directCatIds = [];
        if (!empty($product->category_id)) {
            $directCatIds[] = (int) $product->category_id;
        }
        $pivotIds = self::$productCategoryPivot[(int) $product->id] ?? [];
        foreach ($pivotIds as $cid) {
            $directCatIds[] = (int) $cid;
        }
        $directCatIds = array_values(array_unique(array_filter($directCatIds)));

        if (empty($directCatIds)) {
            return null;
        }

        $isSellerProduct = (string) ($product->added_by ?? 'admin') === 'seller';
        $sellerId = (int) ($product->user_id ?? 0);

        $bestDepth = PHP_INT_MAX;
        $best = null;

        foreach ($directCatIds as $startCatId) {
            $cursorId = $startCatId;
            $depth = 0;
            $visited = [];

            while ($cursorId > 0 && $depth <= 8 && !isset($visited[$cursorId])) {
                $visited[$cursorId] = true;
                $cat = self::$categoriesById[$cursorId] ?? null;
                if (!$cat) {
                    break;
                }

                // Ancestor categories only apply to descendant products if apply_to_subcategories = 1
                $eligibleByDepth = ($depth === 0) || ((int) ($cat->apply_to_subcategories ?? 1) === 1);
                if ($eligibleByDepth) {
                    $candidate = self::extractCategoryRule($cat, $isSellerProduct, $sellerId, $isWholesaleTier, $basePrice, $now);
                    if ($candidate !== null) {
                        if ($depth < $bestDepth || ($depth === $bestDepth && ($best === null || $candidate['amount'] > $best['amount']))) {
                            $bestDepth = $depth;
                            $best = $candidate;
                        }
                    }
                }

                $cursorId = (int) ($cat->parent_id ?? 0);
                $depth++;
            }
        }

        return $best;
    }

    protected static function extractCategoryRule(
        object $cat,
        bool $isSellerProduct,
        int $sellerId,
        bool $isWholesaleTier,
        float $basePrice,
        int $now
    ): ?array {
        $ruleSource = null;

        if ($isSellerProduct) {
            $scKey = $sellerId . ':' . (int) $cat->id;
            $sellerCat = self::$sellerCategories[$scKey] ?? null;
            if ($sellerCat) {
                $ruleSource = $sellerCat;
            } elseif ((int) ($cat->apply_to_seller_products ?? 0) === 1) {
                $ruleSource = $cat;
            } else {
                return null;
            }
        } else {
            $ruleSource = $cat;
        }

        if ($isWholesaleTier) {
            $val = (float) ($ruleSource->wholesale_discount ?? 0);
            $type = (($ruleSource->wholesale_discount_type ?? 'percent') === 'amount') ? 'amount' : 'percent';
            $start = !empty($ruleSource->wholesale_discount_start_date) ? (int) $ruleSource->wholesale_discount_start_date : null;
            $end = !empty($ruleSource->wholesale_discount_end_date) ? (int) $ruleSource->wholesale_discount_end_date : null;
            $sourceTag = 'category_wholesale';
        } else {
            $val = (float) ($ruleSource->discount ?? 0);
            $type = (($ruleSource->discount_type ?? 'percent') === 'amount') ? 'amount' : 'percent';
            $start = !empty($ruleSource->discount_start_date) ? (int) $ruleSource->discount_start_date : null;
            $end = !empty($ruleSource->discount_end_date) ? (int) $ruleSource->discount_end_date : null;
            $sourceTag = 'category_retail';
        }

        if ($val <= 0 || !self::isWithinWindow($start, $end, $now)) {
            return null;
        }

        $amount = self::computeDiscountAmount($basePrice, $val, $type);
        if ($amount <= 0) {
            return null;
        }

        return [
            'source' => $sourceTag,
            'type' => $type,
            'value' => $val,
            'amount' => $amount,
        ];
    }

    protected static function loadCategoryCaches(): void
    {
        if (self::$categoriesById === null) {
            self::$categoriesById = [];
            if (Schema::hasTable('categories')) {
                $cols = ['id', 'parent_id', 'discount', 'discount_start_date', 'discount_end_date'];
                foreach ([
                    'discount_type',
                    'wholesale_discount',
                    'wholesale_discount_type',
                    'wholesale_discount_start_date',
                    'wholesale_discount_end_date',
                    'apply_to_subcategories',
                    'apply_to_seller_products',
                ] as $optional) {
                    if (Schema::hasColumn('categories', $optional)) {
                        $cols[] = $optional;
                    }
                }
                foreach (DB::table('categories')->select($cols)->get() as $row) {
                    self::$categoriesById[(int) $row->id] = $row;
                }
            }
        }

        if (self::$sellerCategories === null) {
            self::$sellerCategories = [];
            if (Schema::hasTable('seller_categories')) {
                $cols = ['seller_id', 'category_id', 'discount', 'discount_start_date', 'discount_end_date'];
                foreach ([
                    'discount_type',
                    'wholesale_discount',
                    'wholesale_discount_type',
                    'wholesale_discount_start_date',
                    'wholesale_discount_end_date',
                ] as $optional) {
                    if (Schema::hasColumn('seller_categories', $optional)) {
                        $cols[] = $optional;
                    }
                }
                foreach (DB::table('seller_categories')->select($cols)->get() as $row) {
                    self::$sellerCategories[(int) $row->seller_id . ':' . (int) $row->category_id] = $row;
                }
            }
        }

        if (self::$productCategoryPivot === null) {
            self::$productCategoryPivot = [];
            if (Schema::hasTable('product_categories')) {
                foreach (DB::table('product_categories')->select(['product_id', 'category_id'])->get() as $row) {
                    self::$productCategoryPivot[(int) $row->product_id][] = (int) $row->category_id;
                }
            }
        }
    }
}
