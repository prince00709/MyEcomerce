<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Order;
use App\Models\User;

/**
 * Authoritative live coupon validation and pro-rata allocation engine.
 *
 * Rules (docs/final_plan.md):
 * - Allowed on RETAIL lines only — NEVER on wholesale-tier or bundle lines.
 * - Enforces coupon status=1, active date window, seller scoping, product_base eligibility,
 *   usage_limit, per_user_limit (including guest email/phone repeat check), min_buy, max_discount.
 * - Re-evaluated dynamically on every cart read, cart mutation, and inside checkout transaction.
 */
class CouponService
{
    /**
     * @param string $code
     * @param array<int, array{
     *   key: int|string,
     *   product_id: int,
     *   owner_id: int,
     *   quantity: int,
     *   unit_price: float,
     *   line_subtotal: float,
     *   is_wholesale_tier: bool,
     *   is_bundle: bool
     * }> $lines
     * @return array{
     *   valid: bool,
     *   message: string,
     *   coupon: ?Coupon,
     *   discount_total: float,
     *   eligible_subtotal: float,
     *   line_discounts: array<int|string, float>
     * }
     */
    public static function evaluate(
        string $code,
        array $lines,
        ?User $user = null,
        ?string $guestEmail = null,
        ?string $guestPhone = null,
        ?int $now = null
    ): array {
        $empty = [
            'valid' => false,
            'message' => '',
            'coupon' => null,
            'discount_total' => 0.0,
            'eligible_subtotal' => 0.0,
            'line_discounts' => [],
        ];

        $code = trim($code);
        if ($code === '') {
            return array_merge($empty, ['message' => translate('Invalid coupon code.')]);
        }

        if (!ModuleManager::isEnabled('coupons')) {
            return array_merge($empty, ['message' => translate('Coupons are currently disabled.')]);
        }

        $coupon = Coupon::where('code', $code)->first();
        if (!$coupon || (int) ($coupon->status ?? 0) !== 1) {
            return array_merge($empty, ['message' => translate('Invalid or inactive coupon code.')]);
        }

        $now = $now ?? time();
        $start = $coupon->start_date ? (int) $coupon->start_date : null;
        $end = $coupon->end_date ? (int) $coupon->end_date : null;
        if (!PricingService::isWithinWindow($start, $end, $now)) {
            return array_merge($empty, ['message' => translate('Coupon has expired or is not active yet.')]);
        }

        $details = json_decode((string) $coupon->details, true);
        if (!is_array($details)) {
            $details = [];
        }

        // Global usage limit
        $globalLimit = isset($details['usage_limit']) ? (int) $details['usage_limit'] : 0;
        if ($globalLimit > 0) {
            $totalUsed = CouponUsage::where('coupon_id', $coupon->id)->count();
            if ($totalUsed >= $globalLimit) {
                return array_merge($empty, ['message' => translate('This coupon has reached its usage limit.')]);
            }
        }

        // Per-user usage limit (default 1)
        $perUserLimit = isset($details['per_user_limit']) && (int) $details['per_user_limit'] > 0
            ? (int) $details['per_user_limit']
            : 1;

        if ($user) {
            $userUsed = CouponUsage::where('user_id', $user->id)
                ->where('coupon_id', $coupon->id)
                ->count();
            if ($userUsed >= $perUserLimit) {
                return array_merge($empty, ['message' => translate('You have already used this coupon.')]);
            }
        } elseif ($guestEmail || $guestPhone) {
            $guestOrders = Order::where('coupon_code', $coupon->code)
                ->where('delivery_status', '!=', 'cancelled')
                ->where(function ($q) use ($guestEmail, $guestPhone) {
                    if ($guestEmail) {
                        $q->orWhere('shipping_address', 'like', '%"email":"' . addslashes($guestEmail) . '"%');
                    }
                    if ($guestPhone) {
                        $q->orWhere('shipping_address', 'like', '%"phone":"' . addslashes($guestPhone) . '"%');
                    }
                })
                ->count();
            if ($guestOrders >= $perUserLimit) {
                return array_merge($empty, ['message' => translate('This coupon has already been used with these contact details.')]);
            }
        }

        // Determine seller scoping
        $couponOwner = $coupon->user_id ? User::find($coupon->user_id) : null;
        $sellerScopedId = ($couponOwner && $couponOwner->user_type === 'seller') ? (int) $couponOwner->id : null;

        // Determine product_base eligible product IDs
        $eligibleProductIds = null;
        if ($coupon->type === 'product_base') {
            $ids = [];
            if (isset($details['product_ids']) && is_array($details['product_ids'])) {
                $ids = array_map('intval', $details['product_ids']);
            } else {
                foreach ($details as $entry) {
                    if (is_array($entry) && isset($entry['product_id'])) {
                        $ids[] = (int) $entry['product_id'];
                    } elseif (is_numeric($entry)) {
                        $ids[] = (int) $entry;
                    }
                }
            }
            $eligibleProductIds = array_values(array_unique(array_filter($ids)));
        }

        // Filter eligible lines: RETAIL ONLY (no wholesale-tier lines, no bundle lines)
        $eligibleLines = [];
        $hadExcludedWholesaleOrBundle = false;

        foreach ($lines as $line) {
            if (!empty($line['is_wholesale_tier']) || !empty($line['is_bundle'])) {
                $hadExcludedWholesaleOrBundle = true;
                continue;
            }
            if ($sellerScopedId !== null && (int) ($line['owner_id'] ?? 0) !== $sellerScopedId) {
                continue;
            }
            if ($eligibleProductIds !== null && !in_array((int) $line['product_id'], $eligibleProductIds, true)) {
                continue;
            }
            if ((float) ($line['line_subtotal'] ?? 0) <= 0) {
                continue;
            }
            $eligibleLines[] = $line;
        }

        $eligibleSubtotal = round(array_sum(array_map(fn ($l) => (float) $l['line_subtotal'], $eligibleLines)), 2);

        if ($eligibleSubtotal <= 0) {
            $msg = $hadExcludedWholesaleOrBundle
                ? translate('Coupons apply to retail items only and cannot be used on wholesale-tier or bundle items.')
                : translate('This coupon is not applicable to any items in your cart.');
            return array_merge($empty, ['message' => $msg]);
        }

        $minBuy = isset($details['min_buy']) ? (float) $details['min_buy'] : 0.0;
        if ($minBuy > 0 && $eligibleSubtotal < $minBuy) {
            return array_merge($empty, [
                'message' => translate('Minimum eligible retail amount for this coupon is') . ' ' . single_price($minBuy),
            ]);
        }

        $rawDiscount = ($coupon->discount_type === 'percent' || $coupon->discount_type === 'percentage')
            ? ($eligibleSubtotal * min(100.0, max(0.0, (float) $coupon->discount))) / 100.0
            : max(0.0, (float) $coupon->discount);

        $maxDiscount = isset($details['max_discount']) && (float) $details['max_discount'] > 0
            ? (float) $details['max_discount']
            : null;
        if ($maxDiscount !== null) {
            $rawDiscount = min($rawDiscount, $maxDiscount);
        }

        $discountTotal = round(min($rawDiscount, $eligibleSubtotal), 2);

        // Pro-rata allocation across eligible lines (exact to the cent)
        $lineDiscounts = [];
        foreach ($lines as $line) {
            $lineDiscounts[$line['key']] = 0.0;
        }

        $allocated = 0.0;
        $lastIdx = count($eligibleLines) - 1;
        foreach ($eligibleLines as $idx => $line) {
            if ($idx === $lastIdx) {
                $share = round(max(0.0, $discountTotal - $allocated), 2);
            } else {
                $share = round($discountTotal * ((float) $line['line_subtotal'] / $eligibleSubtotal), 2);
                $share = min($share, round((float) $line['line_subtotal'], 2));
                $allocated += $share;
            }
            $lineDiscounts[$line['key']] = $share;
        }

        return [
            'valid' => true,
            'message' => translate('Coupon applied successfully.'),
            'coupon' => $coupon,
            'discount_total' => $discountTotal,
            'eligible_subtotal' => $eligibleSubtotal,
            'line_discounts' => $lineDiscounts,
        ];
    }
}
