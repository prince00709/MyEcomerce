<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Address;
use App\Models\Area;
use App\Models\BusinessSetting;
use App\Models\Carrier;
use App\Models\Cart;
use App\Models\City;
use App\Models\CombinedOrder;
use App\Models\Country;
use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\District;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\PaymentMethod;
use App\Models\PickupPoint;
use App\Models\Product;
use App\Models\Shop;
use App\Models\State;
use App\Models\User;
use App\Models\Zone;
use App\Services\InvoiceAccessService;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Session;

class CheckoutController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    public function summary(Request $request, CartController $cartController)
    {
        $user = $request->user();
        $addresses = $user
            ? Address::with(['country', 'state', 'city'])->where('user_id', $user->id)->get()->map(fn ($a) => [
                'id' => $a->id,
                'address' => $a->address,
                'country_id' => $a->country_id,
                'country_name' => $a->country?->name,
                'state_id' => $a->state_id,
                'state_name' => $a->state?->name,
                'city_id' => $a->city_id,
                'city_name' => $a->city?->name,
                'postal_code' => $a->postal_code,
                'phone' => $a->phone,
                'set_default' => (bool) $a->set_default,
            ])->values()
            : collect();

        $countries = Country::where('status', 1)->orderBy('name')->get(['id', 'name', 'code']);

        $defaultCountryCode = strtoupper(trim((string) Settings::get('default_country_code', '')));
        $defaultCountry = $defaultCountryCode !== ''
            ? Country::where('code', $defaultCountryCode)->where('status', 1)->first()
            : null;
        if (!$defaultCountry) {
            $defaultCountry = $countries->first();
        }
        $defaultStates = $defaultCountry
            ? State::where('country_id', $defaultCountry->id)->where('status', 1)->orderBy('name')->get(['id', 'name'])
            : collect();

        $paymentMethods = $this->getAvailablePaymentMethods();
        $shippingProviders = $this->getAvailableShippingProviders();
        $activeZones = Zone::with('carrier_range_prices')
            ->where('status', 1)
            ->orderBy('id', 'asc')
            ->get()
            ->map(fn ($z) => [
                'id' => (int) $z->id,
                'name' => $z->name,
                'rate' => round((float) (optional($z->carrier_range_prices->first())->price ?? 0), 2),
                'rate_formatted' => single_price((float) (optional($z->carrier_range_prices->first())->price ?? 0)),
            ])->values();

        $activeCarriers = Carrier::with(['carrier_ranges.carrier_range_prices'])
            ->where('status', 1)
            ->orderBy('name')
            ->get()
            ->map(function (Carrier $c) {
                $ranges = $c->carrier_ranges->sortBy('delimiter1')->values()->map(function ($r) {
                    $prices = [];
                    foreach ($r->carrier_range_prices as $p) {
                        $prices[(string) $p->zone_id] = round((float) $p->price, 2);
                    }
                    return [
                        'id' => (int) $r->id,
                        'billing_type' => $r->billing_type ?: 'weight_based',
                        'delimiter1' => (float) $r->delimiter1,
                        'delimiter2' => (float) $r->delimiter2,
                        'prices' => $prices,
                    ];
                })->values();

                return [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                    'transit_time' => $c->transit_time,
                    'free_shipping' => (bool) $c->free_shipping,
                    'billing_type' => $ranges->first()['billing_type'] ?? 'weight_based',
                    'ranges' => $ranges,
                ];
            })->values();

        $activePickupPoints = PickupPoint::where('pick_up_status', 1)
            ->orderBy('name')
            ->get(['id', 'name', 'address', 'phone', 'cash_on_pickup_status']);

        $fieldState = $this->liveFlag('checkout_field_state', $this->liveFlag('has_state', true));

        return $this->successResponse([
            'cart' => $cartController->buildCartPayload($request),
            'addresses' => $addresses,
            'countries' => $countries,
            'default_country_id' => $defaultCountry?->id ?? $countries->first()?->id,
            'default_states' => $defaultStates,
            'payment_methods' => $paymentMethods,
            'shipping_providers' => $shippingProviders,
            'active_zones' => $activeZones,
            'active_carriers' => $activeCarriers,
            'pickup_points' => $activePickupPoints,
            'guest_checkout_enabled' => (bool) get_setting('guest_checkout_activation', 1),
            'minimum_order_amount_check' => (int) get_setting('minimum_order_amount_check', 0) === 1,
            'minimum_order_amount' => (float) get_setting('minimum_order_amount', 0),
            'vat_percentage' => (float) get_setting('vat_percentage', 0),
            'tax_included_in_price' => (int) get_setting('tax_included_in_price', 0) === 1,
            'shipping_type' => $this->settingValue('shipping_type', 'product_wise_shipping'),
            'flat_rate_shipping_cost' => (float) $this->settingValue('flat_rate_shipping_cost', '0'),
            'shipping_cost_admin' => (float) $this->settingValue('shipping_cost_admin', '0'),
            'has_state' => $fieldState,
            'checkout_address_fields' => [
                'country' => $this->liveFlag('checkout_field_country', true),
                'state' => $fieldState,
                'city' => $this->liveFlag('checkout_field_city', true),
                'area' => $this->liveFlag('checkout_field_area', false),
                'postal_code' => $this->liveFlag('checkout_field_postal_code', true),
            ],
        ], 'Checkout summary retrieved');
    }

    public function states(int $countryId)
    {
        $active = State::where('country_id', $countryId)->where('status', 1)->orderBy('name')->get(['id', 'name']);
        if ($active->isEmpty()) {
            $active = State::where('country_id', $countryId)->orderBy('name')->get(['id', 'name']);
        }
        return $this->successResponse($active);
    }

    public function cities(int $stateId)
    {
        $active = City::where('state_id', $stateId)->where('status', 1)->orderBy('name')->get(['id', 'name', 'cost']);
        if ($active->isEmpty()) {
            $active = City::where('state_id', $stateId)->orderBy('name')->get(['id', 'name', 'cost']);
        }
        return $this->successResponse($active);
    }

    public function citiesByCountry(int $countryId)
    {
        $stateIds = State::where('country_id', $countryId)->where('status', 1)->pluck('id');
        if ($stateIds->isEmpty()) {
            $stateIds = State::where('country_id', $countryId)->pluck('id');
        }
        $active = City::whereIn('state_id', $stateIds)
            ->where('status', 1)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'cost', 'state_id']);
        if ($active->isEmpty()) {
            $active = City::whereIn('state_id', $stateIds)
                ->orderBy('name')
                ->limit(500)
                ->get(['id', 'name', 'cost', 'state_id']);
        }
        return $this->successResponse($active);
    }

    public function areas(int $cityId)
    {
        if (!Schema::hasTable('areas')) {
            return $this->successResponse([]);
        }
        return $this->successResponse(
            Area::where('city_id', $cityId)->where('status', 1)->orderBy('name')->get(['id', 'name', 'cost'])
        );
    }

    public function districts(int $cityId)
    {
        if (!class_exists(District::class)) {
            return $this->successResponse([]);
        }
        return $this->successResponse(
            District::where('city_id', $cityId)->orderBy('name')->get(['id', 'name'])
        );
    }

    public function placeOrder(Request $request)
    {
        $user = $request->user();
        if ($user && in_array((string) $user->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse(translate('Admin accounts cannot place storefront orders. Please sign in with a customer account.'), 403);
        }
        if (!$user && !get_setting('guest_checkout_activation', 1)) {
            return $this->errorResponse(translate('Please sign in to complete your order.'), 401);
        }

        if (!$request->has('shipping_address') && $request->has('shipping_info')) {
            $request->merge(['shipping_address' => $request->input('shipping_info')]);
        }

        $availableCodes = collect($this->getAvailablePaymentMethods())->pluck('code')->all();
        $validated = $request->validate([
            'payment_option' => ['required', 'string', 'in:' . implode(',', $availableCodes)],
            'address_id' => ['nullable', 'integer'],
            'shipping_address' => ['required_without:address_id', 'array'],
            'shipping_address.name' => ['required_without:address_id', 'string', 'max:140'],
            'shipping_address.email' => ['nullable', 'email', 'max:160'],
            'shipping_address.phone' => ['required_without:address_id', 'string', 'max:30'],
            'shipping_address.address' => ['required_without:address_id', 'string', 'max:500'],
            'shipping_address.country' => ['nullable', 'string', 'max:120'],
            'shipping_address.state' => ['nullable', 'string', 'max:120'],
            'shipping_address.city' => ['nullable', 'string', 'max:120'],
            'shipping_address.city_id' => ['nullable', 'integer'],
            'shipping_address.area' => ['nullable', 'string', 'max:120'],
            'shipping_address.area_id' => ['nullable', 'integer'],
            'shipping_address.postal_code' => ['nullable', 'string', 'max:40'],
            'shipping_provider' => ['nullable', 'string', 'max:60'],
            'zone_id' => ['nullable', 'integer'],
            'carrier_id' => ['nullable', 'integer'],
            'pickup_point_id' => ['nullable', 'integer'],
            'additional_info' => ['nullable', 'string', 'max:1000'],
            'offline_trx_id' => ['nullable', 'string', 'max:120'],
            'idempotency_key' => ['nullable', 'string', 'max:80'],
        ]);

        $tempUserId = Session::get('temp_user_id');
        $carts = $user
            ? Cart::where('user_id', $user->id)->get()
            : ($tempUserId ? Cart::where('temp_user_id', $tempUserId)->get() : collect());

        if ($carts->isEmpty()) {
            return $this->errorResponse(translate('Your cart is empty.'), 422);
        }

        if ((int) get_setting('minimum_order_amount_check', 0) === 1) {
            $minimumAmount = (float) get_setting('minimum_order_amount', 0);
            if ($minimumAmount > 0) {
                $cartSubtotal = 0.0;
                foreach ($carts as $cartRow) {
                    $cartSubtotal += (float) $cartRow->price * (int) $cartRow->quantity;
                }
                if ($cartSubtotal < $minimumAmount) {
                    return $this->errorResponse(
                        translate('Minimum order amount is') . ' ' . single_price($minimumAmount) . '.',
                        422
                    );
                }
            }
        }

        // Resolve shipping address snapshot
        $resolvedCityId = null;
        $resolvedAreaId = null;
        if (!empty($validated['address_id']) && $user) {
            $addr = Address::with(['country', 'state', 'city'])
                ->where('id', $validated['address_id'])
                ->where('user_id', $user->id)
                ->firstOrFail();
            $resolvedCityId = $addr->city_id;
            $shippingSnapshot = [
                'name' => $user->name,
                'email' => $user->email ?? '',
                'address' => $addr->address,
                'country' => $addr->country?->name ?? 'Bangladesh',
                'state' => $addr->state?->name ?? '',
                'city' => $addr->city?->name ?? '',
                'area' => '',
                'postal_code' => $addr->postal_code ?? '',
                'phone' => $addr->phone ?: $user->phone,
            ];
        } else {
            $sa = $validated['shipping_address'];
            $resolvedCityId = $sa['city_id'] ?? null;
            $resolvedAreaId = $sa['area_id'] ?? null;
            $shippingSnapshot = [
                'name' => $sa['name'],
                'email' => $sa['email'] ?? '',
                'address' => $sa['address'],
                'country' => $sa['country'] ?? 'Bangladesh',
                'state' => $sa['state'] ?? '',
                'city' => $sa['city'] ?? '',
                'area' => $sa['area'] ?? '',
                'postal_code' => $sa['postal_code'] ?? '',
                'phone' => $sa['phone'],
            ];
            if ($resolvedAreaId) {
                $shippingSnapshot['area_id'] = (int) $resolvedAreaId;
            }
        }

        if (!empty($validated['shipping_provider'])) {
            $shippingSnapshot['shipping_provider'] = $validated['shipping_provider'];
        }
        if (!empty($validated['zone_id'])) {
            $shippingSnapshot['zone_id'] = (int) $validated['zone_id'];
            $zoneTitle = Zone::where('id', (int) $validated['zone_id'])->value('name');
            if ($zoneTitle) {
                $shippingSnapshot['zone_name'] = $zoneTitle;
            }
        }

        $baseCurrency = get_system_default_currency();
        $sessionCurrencyRate = (float) Session::get('currency_exchange_rate', $baseCurrency->exchange_rate);
        $fxContext = [
            'code' => (string) Session::get('currency_code', $baseCurrency->code),
            'symbol' => (string) Session::get('currency_symbol', $baseCurrency->symbol),
            'ratio' => (float) $baseCurrency->exchange_rate > 0 ? $sessionCurrencyRate / (float) $baseCurrency->exchange_rate : 1.0,
        ];
        $paymentOption = (string) $validated['payment_option'];
        $gatewayService = app(\App\Services\PaymentGatewayService::class);
        $isOnlineGateway = $gatewayService->isOnlineGateway($paymentOption);
        if ($isOnlineGateway) {
            $configError = $gatewayService->configurationError($paymentOption);
            if ($configError !== null) {
                return $this->errorResponse($configError, 422);
            }
        }

        $idempotencyKey = trim((string) ($validated['idempotency_key'] ?? $request->header('X-Idempotency-Key', '')));
        if ($idempotencyKey === '') {
            $idempotencyKey = null;
        }
        $holdMinutes = max(1, (int) get_setting('payment_hold_minutes', 30));
        $stockService = app(\App\Services\StockService::class);

        try {
            $result = DB::transaction(function () use ($carts, $user, $tempUserId, $shippingSnapshot, $validated, $resolvedCityId, $resolvedAreaId, $fxContext, $isOnlineGateway, $idempotencyKey, $holdMinutes, $stockService) {
                // Correction #3: cancel any earlier pending unpaid online order matching this checkout idempotency key and release its reservation
                if ($isOnlineGateway && $idempotencyKey !== null && Schema::hasColumn('orders', 'checkout_idempotency_key')) {
                    $priorQuery = Order::with('orderDetails')
                        ->where('checkout_idempotency_key', $idempotencyKey)
                        ->where('payment_status', 'unpaid')
                        ->where('delivery_status', 'pending');
                    if ($user) {
                        $priorQuery->where('user_id', $user->id);
                    }
                    foreach ($priorQuery->lockForUpdate()->get() as $priorOrder) {
                        $stockService->releaseOrderReservations($priorOrder, 'released', $user, 'Replaced by retry checkout');
                        $priorOrder->delivery_status = 'cancelled';
                        $priorOrder->save();
                        foreach ($priorOrder->orderDetails as $pd) {
                            $pd->delivery_status = 'cancelled';
                            $pd->save();
                        }
                    }
                }

                $combinedOrder = new CombinedOrder();
                $combinedOrder->user_id = $user?->id ?? 0;
                $combinedOrder->shipping_address = json_encode($shippingSnapshot);
                $combinedOrder->grand_total = 0;
                $combinedOrder->save();

                $sellerGroups = $carts->groupBy('owner_id');
                $orders = [];

                foreach ($sellerGroups as $sellerId => $sellerCarts) {
                    $order = new Order();
                    $order->combined_order_id = $combinedOrder->id;
                    $order->user_id = $user?->id;
                    $order->guest_id = $user ? null : mt_rand(100000, 999999);
                    $order->seller_id = $sellerId;
                    $order->shipping_address = json_encode($shippingSnapshot);
                    $order->additional_info = $validated['additional_info'] ?? null;
                    $order->shipping_type = 'home_delivery';
                    $order->payment_type = $validated['payment_option'];
                    $order->delivery_viewed = 0;
                    $order->payment_status_viewed = 0;
                    $orderPrefix = trim((string) get_setting('order_prefix', ''));
                    $orderCode = $orderPrefix . date('Ymd-His') . rand(10, 99);
                    while (Order::where('code', $orderCode)->exists()) {
                        $orderCode = $orderPrefix . date('Ymd-His') . rand(100, 999);
                    }
                    $order->code = $orderCode;
                    if ($idempotencyKey !== null && Schema::hasColumn('orders', 'checkout_idempotency_key')) {
                        $order->checkout_idempotency_key = $idempotencyKey;
                    }
                    $order->date = strtotime('now');
                    $order->payment_status = 'unpaid';
                    $order->currency_code = $fxContext['code'];
                    $order->currency_symbol = $fxContext['symbol'];
                    $order->currency_exchange_rate = $fxContext['ratio'];
                    $order->delivery_status = 'pending';
                    if (in_array($validated['payment_option'], ['offline_payment', 'bank_transfer'], true)) {
                        $order->manual_payment = 1;
                        $order->manual_payment_data = json_encode([
                            'method' => $validated['payment_option'],
                            'trx_id' => $validated['offline_trx_id'] ?? null,
                        ]);
                    }
                    $isPickup = false;
                    if (!empty($validated['pickup_point_id'])) {
                        $validHub = PickupPoint::where('id', (int) $validated['pickup_point_id'])
                            ->where('pick_up_status', 1)
                            ->first();
                        if ($validHub) {
                            $isPickup = true;
                            $order->shipping_type = 'pickup_point';
                            $order->pickup_point_id = $validHub->id;
                        }
                    } elseif (!empty($validated['shipping_provider'])) {
                        $order->shipping_type = $validated['shipping_provider'];
                    }
                    $order->save();

                    $shippingStrategy = $this->settingValue('shipping_type', 'product_wise_shipping');
                    $flatRateFee = (float) $this->settingValue('flat_rate_shipping_cost', '0');
                    $adminSellerFee = (float) $this->settingValue('shipping_cost_admin', '0');
                    $sellerOwnFee = $adminSellerFee;
                    if ($shippingStrategy === 'seller_wise_shipping') {
                        $sellerShop = Shop::where('user_id', (int) $sellerId)->first();
                        if ($sellerShop && isset($sellerShop->shipping_cost) && (float) $sellerShop->shipping_cost > 0) {
                            $sellerOwnFee = (float) $sellerShop->shipping_cost;
                        }
                    }
                    $cityFee = 0.0;
                    if ($resolvedAreaId && Schema::hasTable('areas')) {
                        $areaCost = (float) (Area::where('id', (int) $resolvedAreaId)->value('cost') ?? 0);
                        if ($areaCost > 0) {
                            $cityFee = $areaCost;
                        }
                    }
                    if ($cityFee <= 0 && $resolvedCityId) {
                        $cityFee = (float) (City::where('id', (int) $resolvedCityId)->value('cost') ?? 0);
                    }

                    // Pre-calculate seller group total weight & price for carrier_wise_shipping
                    $sellerTotalWeight = 0.0;
                    $sellerTotalPrice = 0.0;
                    if (!$isPickup && $shippingStrategy === 'carrier_wise_shipping') {
                        $sellerProducts = Product::whereIn('id', $sellerCarts->pluck('product_id')->all())->get()->keyBy('id');
                        foreach ($sellerCarts as $ci) {
                            $prod = $sellerProducts->get($ci->product_id);
                            $qty = max(1, (int) $ci->quantity);
                            $sellerTotalWeight += ((float) ($prod?->weight ?? 0)) * $qty;
                            $sellerTotalPrice += ((float) ($ci->price ?? $prod?->unit_price ?? 0)) * $qty;
                        }
                    }
                    $carrierZoneFee = $isPickup
                        ? 0.0
                        : $this->resolveCarrierFee(
                            !empty($validated['carrier_id']) ? (int) $validated['carrier_id'] : null,
                            !empty($validated['zone_id']) ? (int) $validated['zone_id'] : null,
                            $sellerTotalWeight,
                            $sellerTotalPrice
                        );

                    $subtotal = 0.0;
                    $tax = 0.0;
                    $taxPayable = 0.0;
                    $shipping = 0.0;
                    $couponDiscount = 0.0;
                    $couponCodeUsed = null;
                    $taxBreakdown = [];
                    $sellerItemCount = max($sellerCarts->count(), 1);
                    $sellerGroupCount = max($sellerGroups->count(), 1);

                    // Authoritative pricing & live coupon re-validation across all seller items
                    $resolvedByCartId = [];
                    $couponLinesForEval = [];
                    $requestedCouponCode = null;

                    // Lock in deterministic product_id order to prevent deadlocks under concurrent orders
                    foreach ($sellerCarts->sortBy('product_id') as $cartItem) {
                        $product = Product::with(['stocks.wholesalePrices', 'taxes'])->lockForUpdate()->findOrFail($cartItem->product_id);
                        if ((bool) ($product->wholesale_product ?? false) && !\App\Services\ModuleManager::isEnabled('wholesale')) {
                            throw new \RuntimeException(
                                translate('Wholesale ordering is currently disabled. Please remove') . ' ' . $product->getTranslation('name') . ' ' . translate('from your cart.')
                            );
                        }
                        if (!empty($cartItem->group_product_id) && !\App\Services\ModuleManager::isEnabled('products.groups')) {
                            throw new \RuntimeException(
                                translate('Bundle ordering is currently disabled. Please remove bundle items from your cart.')
                            );
                        }
                        $stock = $cartItem->variation !== ''
                            ? $product->stocks->where('variant', $cartItem->variation)->first()
                            : $product->stocks->first();

                        $qty = max(1, (int) $cartItem->quantity);
                        if ($stockService->isTrackingActive($product)) {
                            if (!$stock) {
                                throw new \RuntimeException(
                                    translate('Selected variation is unavailable for') . ' ' . $product->getTranslation('name')
                                );
                            }
                            $lockedStockRow = \App\Models\ProductStock::whereKey($stock->id)->lockForUpdate()->first();
                            $available = $lockedStockRow ? $stockService->availableQty($lockedStockRow) : 0;
                            if ($available < $qty) {
                                throw new \RuntimeException(
                                    translate('Insufficient stock for') . ' ' . $product->getTranslation('name') .
                                    ' (' . $available . ' ' . translate('available') . ').'
                                );
                            }
                            $stock = $lockedStockRow;
                        }

                        $isBundle = !empty($cartItem->group_product_id);
                        $pricing = $isBundle
                            ? ['unit_price' => round((float) $cartItem->price, 2), 'is_wholesale_tier' => false]
                            : \App\Services\PricingService::resolve($product, $stock, $qty, $user);

                        $resolvedByCartId[$cartItem->id] = [
                            'cart' => $cartItem,
                            'product' => $product,
                            'stock' => $stock,
                            'qty' => $qty,
                            'unit_price' => $pricing['unit_price'],
                            'line_subtotal' => round($pricing['unit_price'] * $qty, 2),
                            'is_wholesale_tier' => (bool) $pricing['is_wholesale_tier'],
                            'is_bundle' => $isBundle,
                        ];

                        if ($cartItem->coupon_applied && $cartItem->coupon_code && !$requestedCouponCode) {
                            $requestedCouponCode = (string) $cartItem->coupon_code;
                        }
                        $couponLinesForEval[] = [
                            'key' => $cartItem->id,
                            'product_id' => $product->id,
                            'owner_id' => (int) ($cartItem->owner_id ?: $product->user_id),
                            'quantity' => $qty,
                            'unit_price' => $pricing['unit_price'],
                            'line_subtotal' => round($pricing['unit_price'] * $qty, 2),
                            'is_wholesale_tier' => (bool) $pricing['is_wholesale_tier'],
                            'is_bundle' => $isBundle,
                        ];
                    }

                    $verifiedLineDiscounts = [];
                    $verifiedCoupon = null;
                    if ($requestedCouponCode) {
                        $couponEval = \App\Services\CouponService::evaluate(
                            $requestedCouponCode,
                            $couponLinesForEval,
                            $user,
                            $shippingAddress['email'] ?? null,
                            $shippingAddress['phone'] ?? null
                        );
                        if ($couponEval['valid']) {
                            $verifiedLineDiscounts = $couponEval['line_discounts'];
                            $verifiedCoupon = $couponEval['coupon'];
                            $couponCodeUsed = $verifiedCoupon->code;
                        }
                    }

                    foreach ($resolvedByCartId as $resolved) {
                        $cartItem = $resolved['cart'];
                        $product = $resolved['product'];
                        $stock = $resolved['stock'];
                        $qtyFactor = $resolved['qty'];
                        $unitPrice = $resolved['unit_price'];
                        $lineSubtotal = $resolved['line_subtotal'];
                        $lineDiscount = round((float) ($verifiedLineDiscounts[$cartItem->id] ?? 0.0), 2);

                        // Tax is calculated after the line discount; payable tax adds ONLY exclusive portion.
                        $taxableUnit = max(0.0, $unitPrice - ($lineDiscount / $qtyFactor));
                        $taxInfo = \App\Services\TaxCalculator::unitTax($product, $taxableUnit);
                        $unitTax = (float) $taxInfo['tax'];
                        $unitTaxPayable = (float) ($taxInfo['tax_payable'] ?? ($taxInfo['included'] ? 0.0 : $unitTax));

                        $lineTax = round($unitTax * $qtyFactor, 2);
                        $lineTaxPayable = round($unitTaxPayable * $qtyFactor, 2);
                        $taxPayable += $lineTaxPayable;
                        foreach (($taxInfo['breakdown'] ?? []) as $taxLine) {
                            $bkey = $taxLine['name'] . '|' . $taxLine['type'] . '|' . $taxLine['rate'] . '|' . $taxLine['mode'];
                            if (!isset($taxBreakdown[$bkey])) {
                                $taxBreakdown[$bkey] = [
                                    'name' => $taxLine['name'],
                                    'type' => $taxLine['type'],
                                    'rate' => (float) $taxLine['rate'],
                                    'mode' => $taxLine['mode'],
                                    'amount' => 0.0,
                                ];
                            }
                            $taxBreakdown[$bkey]['amount'] += round((float) $taxLine['amount'] * $qtyFactor, 2);
                        }
                        $productWiseLineFee = ($product->shipping_type ?? '') === 'free'
                            ? 0.0
                            : (float) ($product->shipping_cost ?? 0) * (!empty($product->is_quantity_multiplied) ? $qtyFactor : 1);

                        $lineShipping = $isPickup
                            ? 0.0
                            : match ($shippingStrategy) {
                                'flat_rate' => round(($flatRateFee / $sellerGroupCount) / $sellerItemCount, 2),
                                'seller_wise_shipping' => round($sellerOwnFee / $sellerItemCount, 2),
                                'area_wise_shipping' => round($cityFee / $sellerItemCount, 2),
                                'carrier_wise_shipping' => round($carrierZoneFee / $sellerItemCount, 2),
                                default => round($productWiseLineFee, 2),
                            };
                        $detail = new OrderDetail();
                        $detail->order_id = $order->id;
                        $detail->seller_id = $product->user_id;
                        $detail->product_id = $product->id;
                        $detail->combo_id = $cartItem->group_product_id ?: null;
                        $detail->group_product_slot_id = $cartItem->group_product_slot_id ?: null;
                        $detail->group_product_slot_combination_hash = $cartItem->group_product_slot_combination_hash ?: null;
                        $detail->variation = $cartItem->variation ?? '';
                        $detail->price = $lineSubtotal;
                        $detail->coupon_discount = $lineDiscount;
                        $detail->tax = $lineTax;
                        $detail->shipping_type = $order->shipping_type ?: 'home_delivery';
                        $detail->shipping_cost = $lineShipping;
                        $detail->quantity = $qtyFactor;
                        $detail->payment_status = 'unpaid';
                        $detail->delivery_status = 'pending';
                        $detail->save();

                        $deductReason = 'Order placed (' . $order->code . ')';
                        if (!empty($cartItem->group_product_id)) {
                            $bName = \App\Models\GroupProduct::whereKey($cartItem->group_product_id)->value('name') ?? ('Bundle #' . $cartItem->group_product_id);
                            $sName = $cartItem->group_product_slot_id
                                ? (\App\Models\GroupProductSlot::whereKey($cartItem->group_product_slot_id)->value('name') ?? 'Slot')
                                : 'Slot';
                            $deductReason = "Bundle order placed ({$bName} / {$sName})";
                        }

                        // Reserve stock for online gateways (hold until payment), or deduct immediately for COD/offline
                        if ($isOnlineGateway) {
                            $stockService->reserveForOrderDetail(
                                $order,
                                $detail,
                                $product,
                                $stock,
                                $qtyFactor,
                                $holdMinutes,
                                $user?->id,
                                $tempUserId
                            );
                        } else {
                            $stockService->deductForOrderDetail(
                                $order,
                                $detail,
                                $product,
                                $stock,
                                $qtyFactor,
                                'order',
                                $user,
                                $deductReason
                            );
                        }

                        $subtotal += $lineSubtotal;
                        $tax += $lineTax;
                        $shipping += $lineShipping;
                        $couponDiscount += $lineDiscount;
                    }

                    if ($verifiedCoupon && $user) {
                        CouponUsage::firstOrCreate([
                            'user_id' => $user->id,
                            'coupon_id' => $verifiedCoupon->id,
                        ]);
                    }

                    $shippingTax = \App\Services\TaxCalculator::shippingTax($shipping);
                    if ($shippingTax > 0) {
                        $bkey = \App\Services\TaxCalculator::label() . '|shipping|' . \App\Services\TaxCalculator::defaultRate() . '|exclusive';
                        $taxBreakdown[$bkey] = [
                            'name' => \App\Services\TaxCalculator::label() . ' (' . translate('Shipping') . ')',
                            'type' => 'percent',
                            'rate' => \App\Services\TaxCalculator::defaultRate(),
                            'mode' => 'exclusive',
                            'amount' => $shippingTax,
                        ];
                    }
                    $order->coupon_discount = round($couponDiscount, 2);
                    $order->coupon_code = $couponCodeUsed ?: null;
                    $order->grand_total = round(max(0, $subtotal - $couponDiscount + $taxPayable + $shipping + $shippingTax), 2);
                    $order->tax_breakdown = !empty($taxBreakdown)
                        ? json_encode(array_values($taxBreakdown), JSON_UNESCAPED_UNICODE)
                        : null;
                    $order->tax_mode = \App\Services\TaxCalculator::mode();
                    $order->tax_label = \App\Services\TaxCalculator::label();
                    $order->tax_bin = \App\Services\TaxCalculator::bin() ?: null;
                    $order->save();

                    $combinedOrder->grand_total += $order->grand_total;
                    $orders[] = $order;
                }

                $combinedOrder->save();

                // Business decision: keep cart until online payment succeeds; clear immediately for COD/offline
                if (!$isOnlineGateway) {
                    if ($user) {
                        Cart::where('user_id', $user->id)->delete();
                    } elseif ($tempUserId) {
                        Cart::where('temp_user_id', $tempUserId)->delete();
                    }
                }

                Session::put('combined_order_id', $combinedOrder->id);

                return [
                    'combined_order_id' => $combinedOrder->id,
                    'order_codes' => collect($orders)->pluck('code')->values()->all(),
                    'payment_option' => $validated['payment_option'],
                    'shipping_provider' => $validated['shipping_provider'] ?? null,
                    'orders' => collect($orders)->map(fn ($o) => [
                        'id' => $o->id,
                        'code' => $o->code,
                        'grand_total' => (float) $o->grand_total,
                        'grand_total_formatted' => single_price((float) $o->grand_total),
                        'payment_type' => $o->payment_type,
                        'payment_status' => $o->payment_status,
                        'delivery_status' => $o->delivery_status,
                    ])->values(),
                    'grand_total' => round((float) $combinedOrder->grand_total, 2),
                    'grand_total_formatted' => single_price((float) $combinedOrder->grand_total),
                    'payment_redirect_url' => null,
                ];
            });

            if ($isOnlineGateway) {
                try {
                    $combined = CombinedOrder::findOrFail($result['combined_order_id']);
                    $init = $gatewayService->initiate($paymentOption, $combined, $user);
                    $result['payment_redirect_url'] = $init['redirect_url'];
                    return $this->successResponse($result, translate('Redirecting to the payment gateway...'), 201);
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('Payment gateway initiation failed', [
                        'gateway' => $paymentOption,
                        'combined_order_id' => $result['combined_order_id'] ?? null,
                        'error' => $e->getMessage(),
                    ]);
                    // Release reservations immediately when gateway initiation fails so stock is never stranded
                    foreach (Order::with('orderDetails')->where('combined_order_id', $result['combined_order_id'])->get() as $failedOrder) {
                        $stockService->releaseOrderReservations($failedOrder, 'released', $user, 'Payment gateway initiation failed');
                        $failedOrder->delivery_status = 'cancelled';
                        $failedOrder->payment_status = 'failed';
                        $failedOrder->save();
                        foreach ($failedOrder->orderDetails as $fd) {
                            $fd->delivery_status = 'cancelled';
                            $fd->save();
                        }
                    }
                    return $this->errorResponse(
                        translate('Payment gateway could not be started: ') . $e->getMessage(),
                        422
                    );
                }
            }

            return $this->successResponse($result, translate('Your order has been placed successfully!'), 201);
        } catch (\RuntimeException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }
    }

    public function confirmation(string $code, Request $request)
    {
        $order = Order::with(['orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('code', $code)
            ->firstOrFail();

        $taxBreakdown = json_decode((string) ($order->tax_breakdown ?? ''), true);
        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'payment_type' => $order->payment_type,
            'payment_status' => $order->payment_status,
            'delivery_status' => $order->delivery_status,
            'shipping_address' => json_decode((string) $order->shipping_address, true),
            'coupon_discount' => (float) $order->coupon_discount,
            'coupon_discount_formatted' => format_order_price($order, (float) $order->coupon_discount),
            'grand_total' => (float) $order->grand_total,
            'grand_total_formatted' => format_order_price($order, (float) $order->grand_total),
            'currency_code' => $order->currency_code,
            'currency_symbol' => $order->currency_symbol,
            'tax_mode' => $order->tax_mode,
            'tax_label' => $order->tax_label,
            'tax_bin' => $order->tax_bin,
            'tax_breakdown' => is_array($taxBreakdown) ? $taxBreakdown : [],
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($order, $request->user('sanctum') ?? $request->user()),
            'items' => $order->orderDetails->map(fn ($d) => [
                'id' => $d->id,
                'product_id' => $d->product_id,
                'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                'product_slug' => $d->product?->slug,
                'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                'variation' => $d->variation ?: null,
                'quantity' => (int) $d->quantity,
                'price' => (float) $d->price,
                'price_formatted' => format_order_price($order, (float) $d->price),
                'tax' => (float) $d->tax,
                'shipping_cost' => (float) $d->shipping_cost,
                'delivery_status' => $d->delivery_status,
            ])->values(),
        ], 'Order details retrieved');
    }

    public function trackOrder(Request $request)
    {
        $validated = $request->validate(['order_code' => ['required', 'string', 'max:80']]);
        $order = Order::with(['orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('code', trim($validated['order_code']))
            ->first();

        if (!$order) {
            return $this->errorResponse(translate('No order found with this tracking code.'), 404);
        }

        return $this->confirmation($order->code, $request);
    }

    protected function settingValue(string $key, string $default = ''): string
    {
        $val = BusinessSetting::where('type', $key)->value('value');
        if ($val !== null && $val !== '') {
            return (string) $val;
        }
        $env = env($key);
        return ($env !== null && $env !== '') ? (string) $env : $default;
    }

    protected function liveFlag(string $key, bool $default = false): bool
    {
        $val = BusinessSetting::where('type', $key)->value('value');
        if ($val === null) {
            return $default;
        }
        return (string) $val === '1';
    }

    protected function getAvailableShippingProviders(): array
    {
        $providers = [];
        if ($this->liveFlag('shipping_provider_pathao_active', true)) {
            $providers[] = [
                'code' => 'pathao',
                'name' => translate('Pathao Courier (Bangladesh)'),
                'sandbox' => $this->liveFlag('shipping_provider_pathao_sandbox', true),
            ];
        }
        if ($this->liveFlag('shipping_provider_steadfast_active', true)) {
            $providers[] = [
                'code' => 'steadfast',
                'name' => translate('Steadfast Courier (Bangladesh)'),
                'sandbox' => false,
            ];
        }
        if ($this->liveFlag('shipping_provider_redx_active', false)) {
            $providers[] = [
                'code' => 'redx',
                'name' => translate('RedX Delivery (Bangladesh)'),
                'sandbox' => false,
            ];
        }
        if ($this->liveFlag('shipping_provider_dhl_active', true)) {
            $providers[] = [
                'code' => 'dhl',
                'name' => translate('DHL Express (International)'),
                'sandbox' => $this->liveFlag('shipping_provider_dhl_sandbox', true),
            ];
        }
        if ($this->liveFlag('shipping_provider_local_express_active', true)) {
            $providers[] = [
                'code' => 'local_express',
                'name' => $this->settingValue('LOCAL_EXPRESS_DELIVERY_LABEL', 'Standard Express Delivery'),
                'sandbox' => false,
            ];
        }
        return $providers;
    }

    protected function isPaymentMethodActive(string $settingKey, ?string $pmName = null, bool $default = false): bool
    {
        $val = BusinessSetting::where('type', $settingKey)->value('value');
        if ($val !== null) {
            return (string) $val === '1';
        }
        if ($pmName && Schema::hasTable('payment_methods')) {
            $pm = PaymentMethod::where('name', $pmName)->first();
            if ($pm) {
                return (int) $pm->active === 1;
            }
        }
        return $default;
    }

    protected function getAvailablePaymentMethods(): array
    {
        $methods = [];
        if ($this->isPaymentMethodActive('sslcommerz_payment', 'sslcommerz', true)) {
            $methods[] = [
                'code' => 'sslcommerz',
                'name' => translate('SSLCommerz (Bangladesh Cards & MFS)'),
                'description' => translate('Instant online payment via Visa, Mastercard, bKash, Nagad & Rocket'),
                'type' => 'online',
                'sandbox' => $this->liveFlag('sslcommerz_sandbox', true),
                'badges' => ['Bangladesh', 'VISA', 'Mastercard'],
            ];
        }
        if ($this->isPaymentMethodActive('bkash', 'bkash', true)) {
            $methods[] = [
                'code' => 'bkash',
                'name' => translate('bKash (Bangladesh)'),
                'description' => translate('Pay instantly with your bKash mobile wallet'),
                'type' => 'online',
                'sandbox' => $this->liveFlag('bkash_sandbox', true),
                'badges' => ['bKash', 'BDT'],
            ];
        }
        if ($this->isPaymentMethodActive('nagad', 'nagad', true)) {
            $methods[] = [
                'code' => 'nagad',
                'name' => translate('Nagad (Bangladesh)'),
                'description' => translate('Pay quickly using your Nagad account'),
                'type' => 'online',
                'sandbox' => $this->liveFlag('nagad_sandbox', true),
                'badges' => ['Nagad', 'BDT'],
            ];
        }
        if ($this->isPaymentMethodActive('bank_transfer_payment', 'bank_transfer', true)) {
            $bankName = $this->settingValue('BANK_TRANSFER_NAME', '');
            $beneficiary = $this->settingValue('BANK_TRANSFER_BENEFICIARY', (string) Settings::get('website_name', 'ecomerceNext'));
            $iban = $this->settingValue('BANK_TRANSFER_IBAN', '');
            $account = $this->settingValue('BANK_TRANSFER_ACCOUNT_NUMBER', '');
            $methods[] = [
                'code' => 'bank_transfer',
                'name' => translate('Bank Transfer (BEFTN / SWIFT)'),
                'description' => implode(' • ', array_filter([$bankName, $beneficiary, $iban])) ?: translate('Direct Bank Transfer'),
                'type' => 'offline',
                'badges' => ['BEFTN', 'SWIFT', 'B2B'],
                'bank_details' => [
                    'bank_name' => $bankName,
                    'beneficiary' => $beneficiary,
                    'iban' => $iban,
                    'account_number' => $account,
                ],
            ];
        }
        if ($this->isPaymentMethodActive('cash_payment', null, true)) {
            $methods[] = [
                'code' => 'cash_on_delivery',
                'name' => translate('Cash on Delivery (COD)'),
                'description' => translate('Pay in cash upon doorstep delivery across Bangladesh'),
                'type' => 'cod',
                'badges' => ['BDT', 'Pay on Delivery'],
            ];
        }
        if ($this->isPaymentMethodActive('stripe_payment', 'stripe', false)) {
            $methods[] = [
                'code' => 'stripe',
                'name' => translate('Stripe (International Cards)'),
                'description' => translate('Pay securely worldwide with Visa, Mastercard, or Amex'),
                'type' => 'online',
                'badges' => ['Global', 'Visa', 'Mastercard'],
            ];
        }
        if ($this->isPaymentMethodActive('paypal_payment', 'paypal', false)) {
            $methods[] = [
                'code' => 'paypal',
                'name' => translate('PayPal Express (International)'),
                'description' => translate('Pay globally with your PayPal account'),
                'type' => 'online',
                'sandbox' => $this->liveFlag('paypal_sandbox', true),
                'badges' => ['Global', 'PayPal'],
            ];
        }
        if ($this->isPaymentMethodActive('offline_payment', null, false) || addon_is_activated('offline_payment')) {
            $manualMethods = Schema::hasTable('manual_payment_methods')
                ? DB::table('manual_payment_methods')
                    ->orderByDesc('id')
                    ->get(['id', 'type', 'heading', 'description'])
                    ->map(fn ($m) => [
                        'id' => (int) $m->id,
                        'type' => $m->type,
                        'heading' => $m->heading,
                        'description' => $m->description ?? '',
                    ])
                    ->values()
                    ->all()
                : [];
            $methods[] = [
                'code' => 'offline_payment',
                'name' => translate('Offline / Manual Payment'),
                'description' => translate('Manual offline payment with transaction reference'),
                'type' => 'offline',
                'manual_methods' => $manualMethods,
            ];
        }
        if (empty($methods)) {
            $methods[] = [
                'code' => 'cash_on_delivery',
                'name' => translate('Cash on Delivery'),
                'description' => translate('Pay upon delivery'),
                'type' => 'cod',
            ];
        }
        return array_map(function ($m) {
            $m['label'] = $m['name'];
            return $m;
        }, $methods);
    }

    /**
     * Resolve exact carrier-wise shipping fee using CarrierRange (weight_based or price_based)
     * and CarrierRangePrice for the target delivery zone.
     */
    protected function resolveCarrierFee(?int $carrierId, ?int $zoneId, float $totalWeight, float $totalPrice): float
    {
        $carrierQuery = Carrier::with(['carrier_ranges.carrier_range_prices'])->where('status', 1);
        $carrier = $carrierId
            ? (clone $carrierQuery)->where('id', $carrierId)->first()
            : $carrierQuery->orderBy('id')->first();

        if (!$carrier) {
            if ($zoneId) {
                $zoneModel = Zone::with('carrier_range_prices')->find($zoneId);
                return (float) (optional($zoneModel?->carrier_range_prices?->first())->price ?? 0);
            }
            return 0.0;
        }

        if ((int) $carrier->free_shipping === 1) {
            return 0.0;
        }

        $ranges = $carrier->carrier_ranges->sortBy('delimiter1')->values();
        if ($ranges->isEmpty()) {
            if ($zoneId) {
                $zoneModel = Zone::with('carrier_range_prices')->find($zoneId);
                return (float) (optional($zoneModel?->carrier_range_prices?->first())->price ?? 0);
            }
            return 0.0;
        }

        $billingType = $ranges->first()->billing_type ?: 'weight_based';
        $metric = $billingType === 'price_based' ? $totalPrice : $totalWeight;

        $matchedRange = $ranges->first(function ($r) use ($metric) {
            return $metric >= (float) $r->delimiter1 && $metric <= (float) $r->delimiter2;
        });

        if (!$matchedRange) {
            $matchedRange = $metric > (float) $ranges->last()->delimiter2
                ? $ranges->last()
                : $ranges->first();
        }

        $priceRow = $zoneId
            ? $matchedRange->carrier_range_prices->firstWhere('zone_id', $zoneId)
            : null;
        $priceRow = $priceRow ?? $matchedRange->carrier_range_prices->first();

        return round((float) ($priceRow?->price ?? 0), 2);
    }
}
