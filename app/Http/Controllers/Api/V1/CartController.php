<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Session;

class CartController extends Controller
{
    use ApiResponseTrait;

    private function isAdminOrStaff(Request $request): bool
    {
        $user = $request->user();
        return $user !== null && in_array((string) $user->user_type, ['admin', 'staff'], true);
    }

    public function index(Request $request)
    {
        if ($this->isAdminOrStaff($request)) {
            return $this->successResponse([
                'items' => [],
                'count' => 0,
                'total_quantity' => 0,
                'coupon_code' => null,
                'summary' => [
                    'subtotal' => 0,
                    'subtotal_formatted' => single_price(0),
                    'tax' => 0,
                    'tax_formatted' => single_price(0),
                    'shipping' => 0,
                    'shipping_formatted' => single_price(0),
                    'discount' => 0,
                    'discount_formatted' => single_price(0),
                    'grand_total' => 0,
                    'grand_total_formatted' => single_price(0),
                ],
            ], 'Cart unavailable for admin accounts');
        }
        return $this->successResponse($this->buildCartPayload($request), 'Cart retrieved successfully');
    }

    public function addItem(Request $request)
    {
        if ($this->isAdminOrStaff($request)) {
            return $this->errorResponse(
                translate('Admin accounts cannot add products to cart. Please sign in with a customer account.'),
                403
            );
        }
        $validated = $request->validate([
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'quantity' => ['nullable', 'integer', 'min:1'],
            'variant' => ['nullable', 'string', 'max:255'],
        ]);

        $product = Product::with(['stocks.wholesalePrices', 'taxes'])->findOrFail($validated['product_id']);
        if (!$product->published || !$product->approved) {
            return $this->errorResponse(translate('This product is currently unavailable.'), 422);
        }

        $variant = (string) ($validated['variant'] ?? '');
        $stock = $variant !== ''
            ? $product->stocks->where('variant', $variant)->first()
            : $product->stocks->first();

        if (!$stock || (int) $stock->qty < 1) {
            return $this->errorResponse(translate('This product is out of stock.'), 422);
        }

        $minQty = max(1, (int) ($product->min_qty ?: 1));
        $requestedQty = max($minQty, (int) ($validated['quantity'] ?? $minQty));

        [$userId, $tempUserId] = $this->resolveCartOwner($request, true);

        $cartQuery = Cart::where('product_id', $product->id)
            ->where('variation', $stock->variant ?? '');
        $userId ? $cartQuery->where('user_id', $userId) : $cartQuery->where('temp_user_id', $tempUserId);
        $cart = $cartQuery->first();

        $newQty = $cart ? ($cart->quantity + $requestedQty) : $requestedQty;
        if ($newQty > (int) $stock->qty) {
            return $this->errorResponse(
                translate('Only') . ' ' . $stock->qty . ' ' . translate('unit(s) available in stock.'),
                422
            );
        }

        $unitPrice = $this->calculateUnitPrice($product, $stock, $newQty, $request->user());
        $tax = $this->calculateUnitTax($product, $unitPrice);

        if ($cart) {
            $cart->quantity = $newQty;
            $cart->price = $unitPrice;
            $cart->tax = $tax;
            $cart->save();
        } else {
            Cart::create([
                'owner_id' => $product->user_id,
                'user_id' => $userId,
                'temp_user_id' => $tempUserId,
                'product_id' => $product->id,
                'variation' => $stock->variant ?? '',
                'price' => $unitPrice,
                'tax' => $tax,
                'shipping_cost' => (float) ($product->shipping_cost ?? 0),
                'quantity' => $newQty,
            ]);
        }

        return $this->successResponse(
            $this->buildCartPayload($request),
            translate('Product added to cart successfully.'),
            201
        );
    }

    public function updateItem(int $id, Request $request)
    {
        if ($this->isAdminOrStaff($request)) {
            return $this->errorResponse(
                translate('Admin accounts cannot modify the shopping cart.'),
                403
            );
        }
        $validated = $request->validate([
            'quantity' => ['required', 'integer', 'min:1'],
        ]);

        $cart = $this->findOwnedCartItem($id, $request);
        if (!$cart) {
            return $this->errorResponse(translate('Cart item not found.'), 404);
        }

        $product = Product::with(['stocks.wholesalePrices', 'taxes'])->findOrFail($cart->product_id);
        $stock = $cart->variation !== ''
            ? $product->stocks->where('variant', $cart->variation)->first()
            : $product->stocks->first();

        $maxQty = $stock ? (int) $stock->qty : (int) $product->current_stock;
        $minQty = max(1, (int) ($product->min_qty ?: 1));
        $qty = (int) $validated['quantity'];

        if ($qty < $minQty) {
            return $this->errorResponse(translate('Minimum order quantity is') . ' ' . $minQty . '.', 422);
        }
        if ($qty > $maxQty) {
            return $this->errorResponse(translate('Only') . ' ' . $maxQty . ' ' . translate('unit(s) available in stock.'), 422);
        }

        $unitPrice = $this->calculateUnitPrice($product, $stock, $qty, $request->user());
        $cart->quantity = $qty;
        $cart->price = $unitPrice;
        $cart->tax = $this->calculateUnitTax($product, $unitPrice);
        $cart->save();

        return $this->successResponse($this->buildCartPayload($request), translate('Cart updated.'));
    }

    public function removeItem(int $id, Request $request)
    {
        $cart = $this->findOwnedCartItem($id, $request);
        if (!$cart) {
            return $this->errorResponse(translate('Cart item not found.'), 404);
        }
        $cart->delete();

        return $this->successResponse($this->buildCartPayload($request), translate('Item removed from cart.'));
    }

    public function clear(Request $request)
    {
        [$userId, $tempUserId] = $this->resolveCartOwner($request, false);
        if ($userId) {
            Cart::where('user_id', $userId)->delete();
        } elseif ($tempUserId) {
            Cart::where('temp_user_id', $tempUserId)->delete();
        }

        return $this->successResponse($this->buildCartPayload($request), translate('Cart cleared.'));
    }

    public function applyCoupon(Request $request)
    {
        if ($this->isAdminOrStaff($request)) {
            return $this->errorResponse(
                translate('Admin accounts cannot apply cart coupons.'),
                403
            );
        }
        $validated = $request->validate(['code' => ['required', 'string', 'max:100']]);
        [$userId, $tempUserId] = $this->resolveCartOwner($request, false);
        $carts = $this->getOwnedCarts($userId, $tempUserId);

        if ($carts->isEmpty()) {
            return $this->errorResponse(translate('Your cart is empty.'), 422);
        }

        $productIds = $carts->pluck('product_id')->unique()->values();
        $products = Product::with(['stocks.wholesalePrices', 'taxes'])
            ->whereIn('id', $productIds)
            ->get()
            ->keyBy('id');

        $resolvedLines = [];
        foreach ($carts as $cart) {
            $product = $products->get($cart->product_id);
            if (!$product) {
                continue;
            }
            $stock = $cart->variation !== ''
                ? $product->stocks->where('variant', $cart->variation)->first()
                : $product->stocks->first();
            $qty = max(1, (int) $cart->quantity);
            $isBundle = !empty($cart->group_product_id);
            $pricing = $isBundle
                ? ['unit_price' => round((float) $cart->price, 2), 'is_wholesale_tier' => false]
                : \App\Services\PricingService::resolve($product, $stock, $qty, $request->user());

            $resolvedLines[] = [
                'key' => $cart->id,
                'product_id' => $product->id,
                'owner_id' => (int) ($cart->owner_id ?: $product->user_id),
                'quantity' => $qty,
                'unit_price' => $pricing['unit_price'],
                'line_subtotal' => round($pricing['unit_price'] * $qty, 2),
                'is_wholesale_tier' => (bool) $pricing['is_wholesale_tier'],
                'is_bundle' => $isBundle,
            ];
        }

        $eval = \App\Services\CouponService::evaluate(
            $validated['code'],
            $resolvedLines,
            $request->user()
        );

        if (!$eval['valid']) {
            return $this->errorResponse($eval['message'], 422);
        }

        foreach ($carts as $cart) {
            $lineDisc = (float) ($eval['line_discounts'][$cart->id] ?? 0.0);
            $cart->discount = $lineDisc;
            $cart->coupon_code = $eval['coupon']->code;
            $cart->coupon_applied = 1;
            $cart->save();
        }

        return $this->successResponse($this->buildCartPayload($request), translate('Coupon applied successfully.'));
    }

    public function removeCoupon(Request $request)
    {
        [$userId, $tempUserId] = $this->resolveCartOwner($request, false);
        $carts = $this->getOwnedCarts($userId, $tempUserId);
        foreach ($carts as $cart) {
            $cart->discount = 0;
            $cart->coupon_code = null;
            $cart->coupon_applied = 0;
            $cart->save();
        }

        return $this->successResponse($this->buildCartPayload($request), translate('Coupon removed.'));
    }

    public function buildCartPayload(Request $request): array
    {
        [$userId, $tempUserId] = $this->resolveCartOwner($request, false);
        $carts = $this->getOwnedCarts($userId, $tempUserId);

        $productIds = $carts->pluck('product_id')->unique()->values();
        $products = $productIds->isNotEmpty()
            ? Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'stocks.wholesalePrices', 'taxes'])
                ->whereIn('id', $productIds)->get()->keyBy('id')
            : collect();

        // 1. Live-resolve every cart item's authoritative unit price
        $prepared = [];
        $appliedCouponCode = null;

        foreach ($carts as $cart) {
            $product = $products->get($cart->product_id);
            if (!$product) {
                continue;
            }
            $stock = $cart->variation !== ''
                ? $product->stocks->where('variant', $cart->variation)->first()
                : $product->stocks->first();
            $qty = max(1, (int) $cart->quantity);
            $isBundle = !empty($cart->group_product_id);
            $pricing = $isBundle
                ? [
                    'unit_price' => round((float) $cart->price, 2),
                    'retail_base_price' => round((float) ($stock?->price ?? $cart->price), 2),
                    'is_wholesale_tier' => false,
                    'discount_source' => 'bundle',
                ]
                : \App\Services\PricingService::resolve($product, $stock, $qty, $request->user());

            $liveUnitPrice = $pricing['unit_price'];
            if (!$isBundle && abs((float) $cart->price - $liveUnitPrice) > 0.001) {
                $cart->price = $liveUnitPrice;
                $cart->save();
            }

            if ($cart->coupon_applied && $cart->coupon_code && !$appliedCouponCode) {
                $appliedCouponCode = $cart->coupon_code;
            }

            $prepared[] = [
                'cart' => $cart,
                'product' => $product,
                'stock' => $stock,
                'qty' => $qty,
                'is_bundle' => $isBundle,
                'pricing' => $pricing,
                'line_subtotal' => round($liveUnitPrice * $qty, 2),
            ];
        }

        // 2. Dynamically re-validate & re-allocate any applied coupon (prevents stale discount exploits)
        $lineDiscounts = [];
        $couponCode = null;
        $couponNotice = null;
        if ($appliedCouponCode && !empty($prepared)) {
            $couponLines = array_map(fn ($p) => [
                'key' => $p['cart']->id,
                'product_id' => $p['product']->id,
                'owner_id' => (int) ($p['cart']->owner_id ?: $p['product']->user_id),
                'quantity' => $p['qty'],
                'unit_price' => $p['pricing']['unit_price'],
                'line_subtotal' => $p['line_subtotal'],
                'is_wholesale_tier' => (bool) $p['pricing']['is_wholesale_tier'],
                'is_bundle' => $p['is_bundle'],
            ], $prepared);

            $eval = \App\Services\CouponService::evaluate($appliedCouponCode, $couponLines, $request->user());
            if ($eval['valid']) {
                $couponCode = $eval['coupon']->code;
                $lineDiscounts = $eval['line_discounts'];
                foreach ($prepared as $p) {
                    $newDisc = (float) ($lineDiscounts[$p['cart']->id] ?? 0.0);
                    if (abs((float) $p['cart']->discount - $newDisc) > 0.001) {
                        $p['cart']->discount = $newDisc;
                        $p['cart']->save();
                    }
                }
            } else {
                $couponNotice = $eval['message'];
                foreach ($prepared as $p) {
                    if ($p['cart']->coupon_applied || (float) $p['cart']->discount > 0) {
                        $p['cart']->discount = 0;
                        $p['cart']->coupon_code = null;
                        $p['cart']->coupon_applied = 0;
                        $p['cart']->save();
                    }
                }
            }
        }

        $subtotal = 0.0;
        $taxTotal = 0.0;
        $taxPayableTotal = 0.0;
        $shippingTotal = 0.0;
        $discountTotal = 0.0;
        $totalQty = 0;
        $items = [];

        $bundleIds = collect($prepared)->pluck('cart.group_product_id')->filter()->unique()->values();
        $slotIds = collect($prepared)->pluck('cart.group_product_slot_id')->filter()->unique()->values();
        $bundleMap = $bundleIds->isNotEmpty()
            ? \App\Models\GroupProduct::whereIn('id', $bundleIds)->get(['id', 'name', 'slug'])->keyBy('id')
            : collect();
        $slotMap = $slotIds->isNotEmpty()
            ? \App\Models\GroupProductSlot::whereIn('id', $slotIds)->get(['id', 'name'])->keyBy('id')
            : collect();

        foreach ($prepared as $entry) {
            $cart = $entry['cart'];
            $product = $entry['product'];
            $stock = $entry['stock'];
            $qty = $entry['qty'];
            $pricing = $entry['pricing'];
            $unitPrice = $pricing['unit_price'];
            $bundleObj = $cart->group_product_id ? $bundleMap->get($cart->group_product_id) : null;
            $slotObj = $cart->group_product_slot_id ? $slotMap->get($cart->group_product_slot_id) : null;

            $maxQty = $stock ? (int) $stock->qty : (int) $product->current_stock;
            $minQty = max(1, (int) ($product->min_qty ?: 1));

            $lineSubtotal = $entry['line_subtotal'];
            $lineDiscount = round((float) ($lineDiscounts[$cart->id] ?? 0.0), 2);

            // Tax is calculated after the line discount; payable tax adds ONLY exclusive portion.
            $taxableUnit = max(0.0, $unitPrice - ($lineDiscount / $qty));
            $taxInfo = \App\Services\TaxCalculator::unitTax($product, $taxableUnit);
            $lineTax = round($taxInfo['tax'] * $qty, 2);
            $lineTaxPayable = round(($taxInfo['tax_payable'] ?? ($taxInfo['included'] ? 0.0 : $taxInfo['tax'])) * $qty, 2);
            $lineShipping = (float) ($cart->shipping_cost ?? 0);

            $subtotal += $lineSubtotal;
            $taxTotal += $lineTax;
            $taxPayableTotal += $lineTaxPayable;
            $shippingTotal += $lineShipping;
            $discountTotal += $lineDiscount;
            $totalQty += $qty;

            $unavailableReason = null;
            if ((bool) ($product->wholesale_product ?? false) && !\App\Services\ModuleManager::isEnabled('wholesale')) {
                $unavailableReason = translate('Wholesale ordering is currently disabled. Remove this item to proceed.');
            } elseif (!empty($cart->group_product_id) && !\App\Services\ModuleManager::isEnabled('products.groups')) {
                $unavailableReason = translate('Bundle ordering is currently disabled. Remove this bundle to proceed.');
            }

            $items[] = [
                'id' => $cart->id,
                'product_id' => $product->id,
                'owner_id' => (int) $cart->owner_id,
                'group_product_id' => $cart->group_product_id ? (int) $cart->group_product_id : null,
                'group_product_name' => $bundleObj?->name,
                'group_product_slug' => $bundleObj?->slug,
                'group_product_slot_id' => $cart->group_product_slot_id ? (int) $cart->group_product_slot_id : null,
                'group_product_slot_name' => $slotObj?->name,
                'bundle_hash' => $cart->group_product_slot_combination_hash ?: null,
                'name' => $product->getTranslation('name'),
                'slug' => $product->slug,
                'thumbnail' => $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                'brand' => $product->brand?->getTranslation('name'),
                'sku' => $stock?->sku ?: $product->part_number,
                'oem_number' => $product->oem_number,
                'variation' => $cart->variation ?: null,
                'quantity' => $qty,
                'min_qty' => $minQty,
                'max_qty' => max($minQty, $maxQty),
                'in_stock' => ($maxQty > 0 || !($product->stock_tracking ?? true)) && $unavailableReason === null,
                'unavailable_reason' => $unavailableReason,
                'unit_price' => $unitPrice,
                'unit_price_formatted' => single_price($unitPrice),
                'retail_base_price' => $pricing['retail_base_price'],
                'is_wholesale_tier' => (bool) $pricing['is_wholesale_tier'],
                'discount_source' => $pricing['discount_source'],
                'coupon_discount' => $lineDiscount,
                'tax' => round($lineTax, 2),
                'tax_payable' => round($lineTaxPayable, 2),
                'tax_included' => $taxInfo['included'],
                'tax_label' => $taxInfo['name'],
                'tax_rate' => (float) $taxInfo['rate'],
                'tax_mode' => $taxInfo['mode'],
                'shipping_cost' => round($lineShipping, 2),
                'line_total' => round($lineSubtotal, 2),
                'line_total_formatted' => single_price($lineSubtotal),
            ];
        }

        $shippingTax = \App\Services\TaxCalculator::shippingTax($shippingTotal);
        $grandTotal = max(0, $subtotal - $discountTotal + $taxPayableTotal + $shippingTotal + $shippingTax);
        $taxEnabled = \App\Services\TaxCalculator::enabled();

        return [
            'items' => $items,
            'count' => count($items),
            'total_quantity' => $totalQty,
            'coupon_code' => $couponCode,
            'coupon_notice' => $couponNotice,
            'summary' => [
                'subtotal' => round($subtotal, 2),
                'subtotal_formatted' => single_price($subtotal),
                'tax' => round($taxTotal, 2),
                'tax_formatted' => single_price($taxTotal),
                'tax_added' => round($taxPayableTotal, 2),
                'tax_included' => \App\Services\TaxCalculator::included(),
                'tax_enabled' => $taxEnabled,
                'tax_label' => \App\Services\TaxCalculator::label(),
                'tax_mode' => \App\Services\TaxCalculator::mode(),
                'vat_percentage' => \App\Services\TaxCalculator::defaultRate(),
                'shipping' => round($shippingTotal, 2),
                'shipping_formatted' => single_price($shippingTotal),
                'shipping_tax' => round($shippingTax, 2),
                'shipping_tax_formatted' => single_price($shippingTax),
                'discount' => round($discountTotal, 2),
                'discount_formatted' => single_price($discountTotal),
                'grand_total' => round($grandTotal, 2),
                'grand_total_formatted' => single_price($grandTotal),
            ],
        ];
    }

    protected function resolveCartOwner(Request $request, bool $createGuestIfNeeded): array
    {
        $user = $request->user();
        if ($user) {
            return [$user->id, null];
        }
        $tempUserId = Session::get('temp_user_id');
        if (!$tempUserId && $createGuestIfNeeded) {
            $tempUserId = bin2hex(random_bytes(10));
            Session::put('temp_user_id', $tempUserId);
        }
        return [null, $tempUserId];
    }

    protected function getOwnedCarts(?int $userId, ?string $tempUserId)
    {
        if ($userId) {
            return Cart::where('user_id', $userId)->get();
        }
        if ($tempUserId) {
            return Cart::where('temp_user_id', $tempUserId)->get();
        }
        return collect();
    }

    protected function findOwnedCartItem(int $id, Request $request): ?Cart
    {
        [$userId, $tempUserId] = $this->resolveCartOwner($request, false);
        $query = Cart::where('id', $id);
        if ($userId) {
            return $query->where('user_id', $userId)->first();
        }
        if ($tempUserId) {
            return $query->where('temp_user_id', $tempUserId)->first();
        }
        return null;
    }

    protected function calculateUnitPrice(Product $product, $stock, int $qty, $user): float
    {
        return \App\Services\PricingService::resolve($product, $stock, $qty, $user)['unit_price'];
    }

    protected function calculateUnitTax(Product $product, float $unitPrice): float
    {
        return \App\Services\TaxCalculator::unitTax($product, $unitPrice)['tax'];
    }
}
