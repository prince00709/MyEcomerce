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

        $coupon = Coupon::where('code', $validated['code'])->first();
        if (!$coupon) {
            return $this->errorResponse(translate('Invalid coupon code.'), 422);
        }

        $now = now()->timestamp;
        if ($now < $coupon->start_date || $now > $coupon->end_date) {
            return $this->errorResponse(translate('Coupon has expired.'), 422);
        }

        if ($userId && CouponUsage::where('user_id', $userId)->where('coupon_id', $coupon->id)->exists()) {
            return $this->errorResponse(translate('You have already used this coupon.'), 422);
        }

        $subtotal = $carts->sum(fn ($c) => (float) $c->price * (int) $c->quantity);
        $details = json_decode((string) $coupon->details, true) ?: [];
        if (!empty($details['min_buy']) && $subtotal < (float) $details['min_buy']) {
            return $this->errorResponse(
                translate('Minimum order amount for this coupon is') . ' ' . single_price((float) $details['min_buy']),
                422
            );
        }

        $discountTotal = $coupon->discount_type === 'percent'
            ? ($subtotal * (float) $coupon->discount) / 100
            : (float) $coupon->discount;
        if (!empty($details['max_discount'])) {
            $discountTotal = min($discountTotal, (float) $details['max_discount']);
        }
        $discountTotal = min($discountTotal, $subtotal);

        $perItemDiscount = $carts->count() > 0 ? round($discountTotal / $carts->count(), 2) : 0;
        foreach ($carts as $cart) {
            $cart->discount = $perItemDiscount;
            $cart->coupon_code = $coupon->code;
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

        $subtotal = 0.0;
        $taxTotal = 0.0;
        $taxPayableTotal = 0.0;
        $shippingTotal = 0.0;
        $discountTotal = 0.0;
        $totalQty = 0;
        $couponCode = null;
        $items = [];

        foreach ($carts as $cart) {
            $product = $products->get($cart->product_id);
            if (!$product) {
                continue;
            }
            $stock = $cart->variation !== ''
                ? $product->stocks->where('variant', $cart->variation)->first()
                : $product->stocks->first();
            $maxQty = $stock ? (int) $stock->qty : (int) $product->current_stock;
            $minQty = max(1, (int) ($product->min_qty ?: 1));

            $lineSubtotal = (float) $cart->price * (int) $cart->quantity;
            $lineDiscount = (float) ($cart->discount ?? 0);
            $qty = max(1, (int) $cart->quantity);
            // Tax is calculated after the line discount.
            $taxableUnit = max(0.0, (float) $cart->price - ($lineDiscount / $qty));
            $taxInfo = \App\Services\TaxCalculator::unitTax($product, $taxableUnit);
            $lineTax = round($taxInfo['tax'] * (int) $cart->quantity, 2);
            $lineShipping = (float) ($cart->shipping_cost ?? 0);

            $subtotal += $lineSubtotal;
            $taxTotal += $lineTax;
            if (!$taxInfo['included']) {
                $taxPayableTotal += $lineTax;
            }
            $shippingTotal += $lineShipping;
            $discountTotal += $lineDiscount;
            $totalQty += (int) $cart->quantity;
            if ($cart->coupon_applied && $cart->coupon_code) {
                $couponCode = $cart->coupon_code;
            }

            $items[] = [
                'id' => $cart->id,
                'product_id' => $product->id,
                'owner_id' => (int) $cart->owner_id,
                'name' => $product->getTranslation('name'),
                'slug' => $product->slug,
                'thumbnail' => $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                'brand' => $product->brand?->getTranslation('name'),
                'sku' => $stock?->sku ?: $product->part_number,
                'oem_number' => $product->oem_number,
                'variation' => $cart->variation ?: null,
                'quantity' => (int) $cart->quantity,
                'min_qty' => $minQty,
                'max_qty' => max($minQty, $maxQty),
                'in_stock' => $maxQty > 0,
                'unit_price' => round((float) $cart->price, 2),
                'unit_price_formatted' => single_price((float) $cart->price),
                'tax' => round($lineTax, 2),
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
        $price = (float) ($stock?->price ?? $product->unit_price);
        if ($product->wholesale_product && $stock) {
            $tier = $stock->wholesalePrices
                ->where('min_qty', '<=', $qty)
                ->where('max_qty', '>=', $qty)
                ->first();
            if ($tier) {
                $price = (float) $tier->price;
            }
        }
        if ($product->discount > 0 && (!$product->discount_start_date || (now()->timestamp >= $product->discount_start_date && now()->timestamp <= $product->discount_end_date))) {
            $price = $product->discount_type === 'percent'
                ? $price - ($price * $product->discount) / 100
                : max(0, $price - $product->discount);
        }
        if ($user && method_exists($user, 'b2bDiscountPercent')) {
            $pct = $user->b2bDiscountPercent();
            if ($pct > 0) {
                $price -= ($price * $pct) / 100;
            }
        }
        return round(max(0, $price), 2);
    }

    protected function calculateUnitTax(Product $product, float $unitPrice): float
    {
        return \App\Services\TaxCalculator::unitTax($product, $unitPrice)['tax'];
    }
}
