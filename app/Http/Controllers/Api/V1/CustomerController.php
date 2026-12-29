<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\ProductCardResource;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Address;
use App\Models\Cart;
use App\Models\ClubPoint;
use App\Models\Conversation;
use App\Models\Coupon;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\ProductQuery;
use App\Models\Review;
use App\Models\RfqRequest;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\Wishlist;
use App\Services\InvoiceAccessService;
use App\Services\PricingService;
use App\Services\TaxCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class CustomerController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    public function dashboard(Request $request)
    {
        $user = $request->user()->load(['customerGroup']);
        $ordersQuery = Order::where('user_id', $user->id);

        $totalOrders = (clone $ordersQuery)->count();
        $pendingOrders = (clone $ordersQuery)->whereIn('delivery_status', ['pending', 'confirmed', 'picked_up', 'on_the_way'])->count();
        $completedOrders = (clone $ordersQuery)->where('delivery_status', 'delivered')->count();
        $cancelledOrders = (clone $ordersQuery)->where('delivery_status', 'cancelled')->count();
        $totalSpent = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->sum('grand_total');
        $totalSavings = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->sum('coupon_discount');
        $validOrdersCount = max(1, $totalOrders - $cancelledOrders);
        $avgOrderValue = $totalOrders > 0 ? round($totalSpent / $validOrdersCount, 2) : 0.0;

        $recentOrders = Order::where('user_id', $user->id)
            ->latest()
            ->limit(15)
            ->get()
            ->map(fn ($o) => [
                'id' => $o->id,
                'code' => $o->code,
                'date' => date('Y-m-d', (int) $o->date),
                'grand_total' => (float) $o->grand_total,
                'grand_total_formatted' => single_price((float) $o->grand_total),
                'payment_type' => $o->payment_type ?: 'cash_on_delivery',
                'payment_status' => $o->payment_status,
                'delivery_status' => $o->delivery_status,
                'items_count' => $o->orderDetails()->count(),
            ]);

        $wishlistCount = Wishlist::where('user_id', $user->id)->count();
        $cartCount = Cart::where('user_id', $user->id)->count();
        $rfqCount = Schema::hasTable('rfq_requests') ? RfqRequest::where('user_id', $user->id)->count() : 0;
        $reviewsCount = Schema::hasTable('reviews') ? Review::where('user_id', $user->id)->count() : 0;
        $openTicketsCount = Schema::hasTable('tickets') ? Ticket::where('user_id', $user->id)->where('status', '!=', 'solved')->count() : 0;
        $followedSellersCount = Schema::hasTable('follow_sellers') ? (int) DB::table('follow_sellers')->where('user_id', $user->id)->count() : 0;
        $nowTs = time();
        $activeCouponsList = Schema::hasTable('coupons')
            ? Coupon::where('status', 1)
                ->where(fn ($q) => $q->whereNull('end_date')->orWhere('end_date', '>=', $nowTs))
                ->orderByDesc('id')
                ->limit(4)
                ->get()
                ->map(fn ($c) => [
                    'id' => (int) $c->id,
                    'code' => $c->code,
                    'type' => $c->type,
                    'discount' => (float) $c->discount,
                    'discount_type' => $c->discount_type,
                    'end_date' => $c->end_date ? date('Y-m-d', (int) $c->end_date) : null,
                ])
                ->values()
            : collect();

        // 12-month spend & orders velocity for this customer
        $monthlySpend12m = [];
        for ($i = 11; $i >= 0; $i--) {
            $start = now()->subMonths($i)->startOfMonth();
            $end = now()->subMonths($i)->endOfMonth();
            $monthlySpend12m[] = [
                'month' => $start->format('M'),
                'spent' => round((float) Order::where('user_id', $user->id)->where('delivery_status', '!=', 'cancelled')->whereBetween('created_at', [$start, $end])->sum('grand_total'), 2),
                'orders' => Order::where('user_id', $user->id)->whereBetween('created_at', [$start, $end])->count(),
            ];
        }

        // Payment breakdown for this customer
        $paymentBreakdown = Order::where('user_id', $user->id)
            ->selectRaw("COALESCE(NULLIF(payment_type, ''), 'cash_on_delivery') as method, COUNT(*) as total, SUM(grand_total) as amount")
            ->groupBy('method')
            ->get()
            ->map(fn ($r) => [
                'name' => $r->method,
                'total' => (int) $r->total,
                'amount' => round((float) $r->amount, 2),
            ])
            ->values();

        // Category breakdown from order_details
        $categoryBreakdown = OrderDetail::query()
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->join('products', 'products.id', '=', 'order_details.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->where('orders.user_id', $user->id)
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->selectRaw("COALESCE(categories.name, 'General') as category_name, SUM(order_details.quantity) as items, SUM(order_details.price) as spent")
            ->groupBy('category_name')
            ->orderByDesc('spent')
            ->limit(6)
            ->get()
            ->map(fn ($r) => [
                'name' => $r->category_name,
                'items' => (int) $r->items,
                'spent' => round((float) $r->spent, 2),
                'spent_formatted' => single_price((float) $r->spent),
            ])
            ->values();

        // Frequently bought products for 1-click reorder
        $topProducts = OrderDetail::query()
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->join('products', 'products.id', '=', 'order_details.product_id')
            ->where('orders.user_id', $user->id)
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->selectRaw('products.id, products.name, products.slug, SUM(order_details.quantity) as units, SUM(order_details.price) as spent')
            ->groupBy('products.id', 'products.name', 'products.slug')
            ->orderByDesc('spent')
            ->limit(5)
            ->get()
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'name' => $p->name,
                'slug' => $p->slug,
                'units' => (int) $p->units,
                'spent' => round((float) $p->spent, 2),
                'spent_formatted' => single_price((float) $p->spent),
            ])
            ->values();

        // Top shops purchased from
        $topShops = OrderDetail::query()
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->leftJoin('shops', 'shops.user_id', '=', 'order_details.seller_id')
            ->where('orders.user_id', $user->id)
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->selectRaw("order_details.seller_id, COALESCE(MAX(shops.name), 'Official Store') as shop_name, MAX(shops.slug) as slug, COUNT(DISTINCT orders.id) as orders_count, SUM(order_details.price) as spent")
            ->groupBy('order_details.seller_id')
            ->orderByDesc('spent')
            ->limit(5)
            ->get()
            ->map(fn ($s) => [
                'id' => (int) $s->seller_id,
                'name' => $s->shop_name,
                'slug' => $s->slug,
                'orders' => (int) $s->orders_count,
                'spent' => round((float) $s->spent, 2),
                'spent_formatted' => single_price((float) $s->spent),
            ])
            ->values();

        return $this->successResponse([
            'counters' => [
                'total_orders' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'completed_orders' => $completedOrders,
                'cancelled_orders' => $cancelledOrders,
                'wishlist_count' => $wishlistCount,
                'cart_count' => $cartCount,
                'rfq_count' => $rfqCount,
                'reviews_count' => $reviewsCount,
                'open_tickets_count' => $openTicketsCount,
                'followed_sellers_count' => $followedSellersCount,
                'active_coupons_count' => $activeCouponsList->count(),
                'unread_notifications' => $user->unreadNotifications()->count(),
                'total_spent' => round($totalSpent, 2),
                'total_spent_formatted' => single_price($totalSpent),
                'avg_order_value' => $avgOrderValue,
                'avg_order_value_formatted' => single_price($avgOrderValue),
                'total_savings' => round($totalSavings, 2),
                'total_savings_formatted' => single_price($totalSavings),
            ],
            'stats' => [
                'orders_count' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'wishlist_count' => $wishlistCount,
                'cart_count' => $cartCount,
                'rfq_count' => $rfqCount,
                'total_spent' => round($totalSpent, 2),
                'total_spent_formatted' => single_price($totalSpent),
            ],
            'b2b' => [
                'is_b2b' => ($user->account_type ?? 'retail') === 'business',
                'company_name' => $user->company_name,
                'status' => $user->b2b_status ?: 'approved',
            ],
            'monthly_spend_12m' => $monthlySpend12m,
            'payment_breakdown' => $paymentBreakdown,
            'category_breakdown' => $categoryBreakdown,
            'top_products' => $topProducts,
            'top_shops' => $topShops,
            'active_coupons' => $activeCouponsList,
            'recent_orders' => $recentOrders,
            'user' => (new UserResource($user))->resolve(),
        ], 'Customer dashboard retrieved');
    }

    public function wallet(Request $request)
    {
        $user = $request->user();
        $balance = (float) ($user->balance ?? 0);

        $transactions = Schema::hasTable('wallets')
            ? DB::table('wallets')
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->limit(50)
                ->get()
                ->map(fn ($w) => [
                    'id' => $w->id,
                    'amount' => (float) $w->amount,
                    'amount_formatted' => single_price((float) $w->amount),
                    'payment_method' => $w->payment_method,
                    'payment_details' => $w->payment_details,
                    'created_at' => $w->created_at,
                ])
                ->values()
            : collect();

        return $this->successResponse([
            'balance' => $balance,
            'balance_formatted' => single_price($balance),
            'transactions' => $transactions,
        ], 'Wallet retrieved');
    }

    public function orders(Request $request)
    {
        $query = Order::withCount('orderDetails')->where('user_id', $request->user()->id);
        if ($request->filled('delivery_status')) {
            $query->where('delivery_status', $request->delivery_status);
        }
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }
        if ($request->filled('search')) {
            $query->where('code', 'like', '%' . $request->search . '%');
        }

        $orders = $query->latest()->paginate(15);
        $items = $orders->getCollection()->map(fn ($o) => [
            'id' => $o->id,
            'code' => $o->code,
            'date' => date('Y-m-d H:i', (int) $o->date),
            'grand_total' => (float) $o->grand_total,
            'grand_total_formatted' => single_price((float) $o->grand_total),
            'payment_type' => $o->payment_type,
            'payment_status' => $o->payment_status,
            'delivery_status' => $o->delivery_status,
            'items_count' => (int) $o->order_details_count,
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($o, $request->user()),
        ])->values();

        return $this->paginatedResponse($orders, $items, 'Orders retrieved');
    }

    public function orderDetail(int $id, Request $request)
    {
        $order = Order::with(['orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $bundleIds = $order->orderDetails->pluck('combo_id')->filter()->unique()->values();
        $slotIds = $order->orderDetails->pluck('group_product_slot_id')->filter()->unique()->values();
        $bundles = $bundleIds->isNotEmpty() ? \App\Models\GroupProduct::whereIn('id', $bundleIds)->pluck('name', 'id') : collect();
        $slots = $slotIds->isNotEmpty() ? \App\Models\GroupProductSlot::whereIn('id', $slotIds)->pluck('name', 'id') : collect();

        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'payment_type' => $order->payment_type,
            'payment_status' => $order->payment_status,
            'delivery_status' => $order->delivery_status,
            'tracking_code' => $order->tracking_code,
            'additional_info' => $order->additional_info,
            'shipping_address' => json_decode((string) $order->shipping_address, true),
            'coupon_discount' => (float) $order->coupon_discount,
            'coupon_discount_formatted' => single_price((float) $order->coupon_discount),
            'grand_total' => (float) $order->grand_total,
            'grand_total_formatted' => single_price((float) $order->grand_total),
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($order, $request->user()),
            'can_cancel' => $order->delivery_status === 'pending' && $order->payment_status === 'unpaid',
            'items' => $order->orderDetails->map(fn ($d) => [
                'id' => $d->id,
                'product_id' => $d->product_id,
                'combo_id' => $d->combo_id ? (int) $d->combo_id : null,
                'bundle_name' => $d->combo_id ? ($bundles[$d->combo_id] ?? null) : null,
                'slot_name' => $d->group_product_slot_id ? ($slots[$d->group_product_slot_id] ?? null) : null,
                'bundle_hash' => $d->group_product_slot_combination_hash ?: null,
                'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                'product_slug' => $d->product?->slug,
                'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                'variation' => $d->variation ?: null,
                'quantity' => (int) $d->quantity,
                'price' => (float) $d->price,
                'price_formatted' => single_price((float) $d->price),
                'tax' => (float) $d->tax,
                'shipping_cost' => (float) $d->shipping_cost,
                'delivery_status' => $d->delivery_status,
            ])->values(),
        ]);
    }

    public function cancelOrder(int $id, Request $request)
    {
        $order = Order::with('orderDetails')->where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        if ($order->delivery_status !== 'pending' || $order->payment_status !== 'unpaid') {
            return $this->errorResponse(translate('Only pending unpaid orders can be cancelled.'), 422);
        }

        $order->delivery_status = 'cancelled';
        $order->save();
        foreach ($order->orderDetails as $detail) {
            $previousStatus = $detail->delivery_status;
            $detail->delivery_status = 'cancelled';
            $detail->save();
            product_restock($detail, $previousStatus);
        }

        return $this->successResponse(null, translate('Order cancelled successfully.'));
    }

    public function reorder(int $id, Request $request)
    {
        $order = Order::with([
            'orderDetails.product.stocks.wholesalePrices',
            'orderDetails.product.taxes',
        ])->where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $added = 0;
        foreach ($order->orderDetails as $detail) {
            $product = $detail->product;
            if (!$product || !$product->published) {
                continue;
            }
            $stock = $detail->variation !== ''
                ? $product->stocks->where('variant', $detail->variation)->first()
                : $product->stocks->first();
            if (!$stock || $stock->qty < 1) {
                continue;
            }

            $qty = max(1, min((int) $stock->qty, (int) $detail->quantity));
            $pricing = PricingService::resolve($product, $stock, $qty, $request->user());
            $taxBreakdown = TaxCalculator::unitTax($product, $pricing['unit_price']);

            Cart::updateOrCreate(
                [
                    'user_id' => $request->user()->id,
                    'product_id' => $product->id,
                    'variation' => $stock->variant ?? '',
                ],
                [
                    'owner_id' => $product->user_id,
                    'price' => $pricing['unit_price'],
                    'tax' => $taxBreakdown['tax_payable'],
                    'shipping_cost' => (float) ($product->shipping_cost ?? 0),
                    'quantity' => $qty,
                ]
            );
            $added++;
        }

        return $this->successResponse(['added' => $added], translate('Items added back to your cart.'));
    }

    public function addresses(Request $request)
    {
        $addresses = Address::with(['country', 'state', 'city'])
            ->where('user_id', $request->user()->id)
            ->orderByDesc('set_default')
            ->latest()
            ->get()
            ->map(fn ($a) => [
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
            ]);

        return $this->successResponse($addresses);
    }

    public function storeAddress(Request $request)
    {
        $validated = $request->validate([
            'address' => ['required', 'string', 'max:500'],
            'country_id' => ['required', 'integer', 'exists:countries,id'],
            'state_id' => ['nullable', 'integer'],
            'city_id' => ['nullable', 'integer'],
            'postal_code' => ['nullable', 'string', 'max:40'],
            'phone' => ['required', 'string', 'max:30'],
            'set_default' => ['nullable', 'boolean'],
        ]);

        if (!empty($validated['set_default'])) {
            Address::where('user_id', $request->user()->id)->update(['set_default' => 0]);
        }

        $address = new Address();
        $address->user_id = $request->user()->id;
        $address->address = $validated['address'];
        $address->country_id = $validated['country_id'];
        $address->state_id = $validated['state_id'] ?? null;
        $address->city_id = $validated['city_id'] ?? null;
        $address->postal_code = $validated['postal_code'] ?? null;
        $address->phone = $validated['phone'];
        $address->set_default = !empty($validated['set_default']) ? 1 : 0;
        $address->save();

        return $this->successResponse($address, translate('Address saved successfully.'), 201);
    }

    public function updateAddress(int $id, Request $request)
    {
        $address = Address::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'address' => ['required', 'string', 'max:500'],
            'country_id' => ['required', 'integer', 'exists:countries,id'],
            'state_id' => ['nullable', 'integer'],
            'city_id' => ['nullable', 'integer'],
            'postal_code' => ['nullable', 'string', 'max:40'],
            'phone' => ['required', 'string', 'max:30'],
            'set_default' => ['nullable', 'boolean'],
        ]);

        if (!empty($validated['set_default'])) {
            Address::where('user_id', $request->user()->id)->update(['set_default' => 0]);
        }

        $address->fill($validated);
        $address->set_default = !empty($validated['set_default']) ? 1 : $address->set_default;
        $address->save();

        return $this->successResponse($address, translate('Address updated successfully.'));
    }

    public function setDefaultAddress(int $id, Request $request)
    {
        $address = Address::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        Address::where('user_id', $request->user()->id)->update(['set_default' => 0]);
        $address->set_default = 1;
        $address->save();

        return $this->successResponse(null, translate('Default address updated.'));
    }

    public function deleteAddress(int $id, Request $request)
    {
        $address = Address::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $address->delete();
        return $this->successResponse(null, translate('Address deleted.'));
    }

    public function wishlist(Request $request)
    {
        $items = Wishlist::with(['product.product_translations', 'product.thumbnail', 'product.brand.brand_translations', 'product.stocks.wholesalePrices'])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->get()
            ->pluck('product')
            ->filter();

        return $this->successResponse(ProductCardResource::collection($items)->resolve());
    }

    public function toggleWishlist(Request $request)
    {
        if (in_array((string) $request->user()?->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse(
                translate('Admin accounts cannot add products to wishlist. Please sign in with a customer account.'),
                403
            );
        }
        $validated = $request->validate(['product_id' => ['required', 'integer', 'exists:products,id']]);
        $existing = Wishlist::where('user_id', $request->user()->id)
            ->where('product_id', $validated['product_id'])
            ->first();

        if ($existing) {
            $existing->delete();
            $inWishlist = false;
        } else {
            Wishlist::create([
                'user_id' => $request->user()->id,
                'product_id' => $validated['product_id'],
            ]);
            $inWishlist = true;
        }

        return $this->successResponse([
            'in_wishlist' => $inWishlist,
            'count' => Wishlist::where('user_id', $request->user()->id)->count(),
        ], $inWishlist ? translate('Added to wishlist.') : translate('Removed from wishlist.'));
    }

    public function reviews(Request $request)
    {
        $reviews = Review::with(['product.product_translations', 'product.thumbnail'])
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(15);

        $items = $reviews->getCollection()->map(fn ($r) => [
            'id' => $r->id,
            'product_id' => $r->product_id,
            'product_name' => $r->product?->getTranslation('name'),
            'product_slug' => $r->product?->slug,
            'thumbnail' => $r->product?->thumbnail_img ? uploaded_asset($r->product->thumbnail_img) : null,
            'rating' => (int) $r->rating,
            'comment' => $r->comment,
            'status' => (bool) $r->status,
            'created_at' => optional($r->created_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($reviews, $items);
    }

    public function submitReview(Request $request)
    {
        $validated = $request->validate([
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        $review = Review::updateOrCreate(
            ['user_id' => $request->user()->id, 'product_id' => $validated['product_id']],
            ['rating' => $validated['rating'], 'comment' => $validated['comment'], 'status' => 1]
        );

        $product = Product::find($validated['product_id']);
        if ($product) {
            $avg = Review::where('product_id', $product->id)->where('status', 1)->avg('rating');
            $product->rating = round((float) $avg, 2);
            $product->save();
        }

        return $this->successResponse($review, translate('Review submitted successfully.'), 201);
    }

    public function rfqs(Request $request)
    {
        $rfqs = RfqRequest::with('items')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(12);

        return $this->paginatedResponse($rfqs, $rfqs->getCollection()->values());
    }

    public function conversations(Request $request)
    {
        $userId = $request->user()->id;
        $convs = Conversation::with(['sender', 'receiver', 'messages' => fn ($q) => $q->latest()->limit(1)])
            ->where('sender_id', $userId)
            ->orWhere('receiver_id', $userId)
            ->latest()
            ->paginate(15);

        $items = $convs->getCollection()->map(fn ($c) => [
            'id' => $c->id,
            'title' => $c->title,
            'other_party' => $c->sender_id === $userId ? $c->receiver?->name : $c->sender?->name,
            'last_message' => $c->messages->first()?->message,
            'updated_at' => optional($c->updated_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($convs, $items);
    }

    public function conversationMessages(int $id, Request $request)
    {
        $userId = $request->user()->id;
        $conv = Conversation::with(['messages.user'])
            ->where('id', $id)
            ->where(fn ($q) => $q->where('sender_id', $userId)->orWhere('receiver_id', $userId))
            ->firstOrFail();

        return $this->successResponse([
            'id' => $conv->id,
            'title' => $conv->title,
            'messages' => $conv->messages->map(fn ($m) => [
                'id' => $m->id,
                'user_id' => $m->user_id,
                'user_name' => $m->user?->name,
                'message' => $m->message,
                'is_mine' => (int) $m->user_id === (int) $userId,
                'created_at' => optional($m->created_at)->toIso8601String(),
            ])->values(),
        ]);
    }

    public function sendMessage(int $id, Request $request)
    {
        $userId = $request->user()->id;
        $conv = Conversation::where('id', $id)
            ->where(fn ($q) => $q->where('sender_id', $userId)->orWhere('receiver_id', $userId))
            ->firstOrFail();

        $validated = $request->validate(['message' => ['required', 'string', 'max:2000']]);
        $msg = Message::create([
            'conversation_id' => $conv->id,
            'user_id' => $userId,
            'message' => $validated['message'],
        ]);

        return $this->successResponse($msg, translate('Message sent.'), 201);
    }

    public function startConversation(Request $request)
    {
        $validated = $request->validate([
            'receiver_id' => ['required', 'integer', 'exists:users,id'],
            'title' => ['required', 'string', 'max:200'],
            'message' => ['required', 'string', 'max:2000'],
        ]);

        $conv = Conversation::create([
            'sender_id' => $request->user()->id,
            'receiver_id' => $validated['receiver_id'],
            'title' => $validated['title'],
            'sender_viewed' => 1,
            'receiver_viewed' => 0,
        ]);

        Message::create([
            'conversation_id' => $conv->id,
            'user_id' => $request->user()->id,
            'message' => $validated['message'],
        ]);

        return $this->successResponse($conv, translate('Conversation started.'), 201);
    }

    public function supportTickets(Request $request)
    {
        $tickets = Ticket::with('ticketreplies.user')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(12);

        return $this->paginatedResponse($tickets, $tickets->getCollection()->values());
    }

    public function storeSupportTicket(Request $request)
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:200'],
            'details' => ['required', 'string', 'max:4000'],
        ]);

        $ticket = new Ticket();
        $ticket->code = max(100000, (Ticket::latest()->first()?->code ?? 100000) + 1);
        $ticket->user_id = $request->user()->id;
        $ticket->subject = $validated['subject'];
        $ticket->details = $validated['details'];
        $ticket->status = 'pending';
        $ticket->viewed = 0;
        $ticket->client_viewed = 1;
        $ticket->save();

        return $this->successResponse($ticket, translate('Support ticket submitted.'), 201);
    }

    public function replySupportTicket(int $id, Request $request)
    {
        $ticket = Ticket::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate(['reply' => ['required', 'string', 'max:4000']]);

        $reply = new TicketReply();
        $reply->ticket_id = $ticket->id;
        $reply->user_id = $request->user()->id;
        $reply->reply = $validated['reply'];
        $reply->save();

        $ticket->status = 'pending';
        $ticket->viewed = 0;
        $ticket->save();

        return $this->successResponse($reply, translate('Reply sent.'), 201);
    }

    public function queries(Request $request)
    {
        $queries = ProductQuery::with(['product.product_translations'])
            ->where('customer_id', $request->user()->id)
            ->latest()
            ->paginate(15);

        $items = $queries->getCollection()->map(fn ($q) => [
            'id' => $q->id,
            'product_name' => $q->product?->getTranslation('name'),
            'product_slug' => $q->product?->slug,
            'question' => $q->question,
            'reply' => $q->reply,
            'created_at' => optional($q->created_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($queries, $items);
    }

    public function clubPoints(Request $request)
    {
        if (!class_exists(ClubPoint::class) || !\Illuminate\Support\Facades\Schema::hasTable('club_points')) {
            return $this->successResponse([], 'Club points retrieved');
        }
        $points = ClubPoint::with('order')->where('user_id', $request->user()->id)->latest()->paginate(15);
        return $this->paginatedResponse($points, $points->getCollection()->values(), 'Club points retrieved', [
            'total_points' => (int) ClubPoint::where('user_id', $request->user()->id)->sum('points'),
        ]);
    }

    public function notifications(Request $request)
    {
        $notifications = $request->user()->notifications()->latest()->paginate(20);
        $items = $notifications->getCollection()->map(function ($n) {
            $localized = \App\Services\BackendMessages::notification($n);
            return [
                'id' => $n->id,
                'type' => class_basename($n->type),
                'data' => $localized['data'],
                'title' => $localized['title'],
                'notification_text' => $localized['notification_text'],
                'read_at' => optional($n->read_at)->toIso8601String(),
                'created_at' => optional($n->created_at)->toIso8601String(),
            ];
        })->values();

        return $this->paginatedResponse($notifications, $items);
    }

    public function markNotificationsRead(Request $request)
    {
        $request->user()->unreadNotifications->markAsRead();
        return $this->successResponse(null, translate('Notifications marked as read.'));
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'phone' => ['nullable', 'string', 'max:30'],
            'avatar_original' => ['nullable', 'integer'],
            'company_name' => ['nullable', 'string', 'max:180'],
            'vat_number' => ['nullable', 'string', 'max:60'],
            'city' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $user->name = $validated['name'];
        if (array_key_exists('phone', $validated)) {
            $user->phone = $validated['phone'];
        }
        if (!empty($validated['avatar_original'])) {
            $user->avatar_original = $validated['avatar_original'];
        }
        if (array_key_exists('company_name', $validated)) {
            $user->company_name = $validated['company_name'];
        }
        if (array_key_exists('vat_number', $validated)) {
            $user->vat_number = $validated['vat_number'];
        }
        if (array_key_exists('city', $validated)) {
            $user->city = $validated['city'];
        }
        if (array_key_exists('address', $validated)) {
            $user->address = $validated['address'];
        }
        $user->save();

        return $this->successResponse(
            (new UserResource($user->load(['shop', 'customerGroup'])))->resolve(),
            translate('Profile updated successfully.')
        );
    }

    public function changePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        $user = $request->user();
        if (!Hash::check($validated['current_password'], $user->password)) {
            return $this->errorResponse(translate('Current password is incorrect.'), 422, [
                'current_password' => [translate('Current password is incorrect.')],
            ]);
        }

        $user->password = Hash::make($validated['password']);
        $user->save();

        return $this->successResponse(null, translate('Password changed successfully.'));
    }
}
