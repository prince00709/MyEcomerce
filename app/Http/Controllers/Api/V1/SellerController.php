<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CommissionHistory;
use App\Models\Conversation;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductQuery;
use App\Models\ProductStock;
use App\Models\ProductTranslation;
use App\Models\ProductVehicleFitment;
use App\Models\Review;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SellerController extends Controller
{
    use ApiResponseTrait;

    public function dashboard(Request $request)
    {
        $user = $request->user();
        $shop = Shop::where('user_id', $user->id)->first();

        $totalProducts = Product::where('user_id', $user->id)->count();
        $activeProducts = Product::where('user_id', $user->id)->where('published', 1)->where('approved', 1)->count();
        $pendingProducts = Product::where('user_id', $user->id)->where('approved', 0)->count();

        $ordersQuery = Order::where('seller_id', $user->id);
        $totalOrders = (clone $ordersQuery)->count();
        $pendingOrders = (clone $ordersQuery)->whereIn('delivery_status', ['pending', 'confirmed', 'picked_up', 'on_the_way'])->count();
        $completedOrders = (clone $ordersQuery)->where('delivery_status', 'delivered')->count();
        $totalSales = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->sum('grand_total');
        $pendingWithdrawals = (float) SellerWithdrawRequest::where('user_id', $user->id)->where('status', 0)->sum('amount');

        // Last 6 months sales series for Recharts
        $salesChart = [];
        for ($i = 5; $i >= 0; $i--) {
            $start = now()->subMonths($i)->startOfMonth();
            $end = now()->subMonths($i)->endOfMonth();
            $amount = (float) Order::where('seller_id', $user->id)
                ->where('delivery_status', '!=', 'cancelled')
                ->whereBetween('created_at', [$start, $end])
                ->sum('grand_total');
            $count = Order::where('seller_id', $user->id)
                ->whereBetween('created_at', [$start, $end])
                ->count();
            $salesChart[] = [
                'month' => $start->format('M Y'),
                'day' => $start->format('M Y'),
                'sales' => round($amount, 2),
                'total' => round($amount, 2),
                'orders' => $count,
            ];
        }

        $recentOrders = Order::with('user')
            ->where('seller_id', $user->id)
            ->latest()
            ->limit(8)
            ->get()
            ->map(fn ($o) => [
                'id' => $o->id,
                'code' => $o->code,
                'customer_name' => $o->user?->name ?? 'Guest',
                'date' => date('Y-m-d', (int) $o->date),
                'grand_total' => (float) $o->grand_total,
                'grand_total_formatted' => single_price((float) $o->grand_total),
                'payment_status' => $o->payment_status,
                'delivery_status' => $o->delivery_status,
            ]);

        $topProducts = Product::with(['product_translations', 'thumbnail'])
            ->where('user_id', $user->id)
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->getTranslation('name'),
                'slug' => $p->slug,
                'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
                'num_of_sale' => (int) $p->num_of_sale,
                'unit_price' => (float) $p->unit_price,
                'unit_price_formatted' => single_price((float) $p->unit_price),
                'current_stock' => (int) $p->current_stock,
            ]);

        return $this->successResponse([
            'counters' => [
                'total_products' => $totalProducts,
                'active_products' => $activeProducts,
                'pending_products' => $pendingProducts,
                'total_orders' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'completed_orders' => $completedOrders,
                'total_sales' => round($totalSales, 2),
                'total_sales_formatted' => single_price($totalSales),
                'available_earnings' => round((float) ($shop?->admin_to_pay ?? 0), 2),
                'available_earnings_formatted' => single_price((float) ($shop?->admin_to_pay ?? 0)),
                'pending_withdrawals' => round($pendingWithdrawals, 2),
                'pending_withdrawals_formatted' => single_price($pendingWithdrawals),
            ],
            'stats' => [
                'products_count' => $totalProducts,
                'orders_count' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'total_sales' => round($totalSales, 2),
                'total_sales_formatted' => single_price($totalSales),
                'balance' => round((float) ($shop?->admin_to_pay ?? 0), 2),
                'balance_formatted' => single_price((float) ($shop?->admin_to_pay ?? 0)),
                'rating' => round((float) ($shop?->rating ?? 0), 1),
            ],
            'sales_chart' => $salesChart,
            'recent_orders' => $recentOrders,
            'top_products' => $topProducts,
            'shop' => $shop ? [
                'id' => $shop->id,
                'name' => $shop->name,
                'slug' => $shop->slug,
                'logo' => $shop->logo ? uploaded_asset($shop->logo) : null,
                'verification_status' => (bool) $shop->verification_status,
                'rating' => round((float) ($shop->rating ?? 0), 1),
            ] : null,
        ]);
    }

    public function products(Request $request)
    {
        $query = Product::with(['product_translations', 'thumbnail', 'main_category.category_translations', 'brand.brand_translations', 'stocks'])
            ->where('user_id', $request->user()->id);

        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(fn ($q) => $q->where('name', 'like', "%{$s}%")->orWhere('oem_number', 'like', "%{$s}%")->orWhere('part_number', 'like', "%{$s}%"));
        }
        if ($request->filled('type') && $request->type === 'digital') {
            $query->where('digital', 1);
        } elseif ($request->filled('type') && $request->type === 'wholesale') {
            $query->where('wholesale_product', 1);
        }

        $products = $query->latest()->paginate(15);
        $items = $products->getCollection()->map(fn ($p) => [
            'id' => $p->id,
            'name' => $p->getTranslation('name'),
            'slug' => $p->slug,
            'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            'sku' => $p->stocks->first()?->sku ?: $p->part_number,
            'oem_number' => $p->oem_number,
            'part_type' => $p->part_type,
            'category' => $p->main_category?->getTranslation('name'),
            'brand' => $p->brand?->getTranslation('name'),
            'unit_price' => (float) $p->unit_price,
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'current_stock' => (int) $p->stocks->sum('qty'),
            'published' => (bool) $p->published,
            'approved' => (bool) $p->approved,
            'featured' => (bool) $p->seller_featured,
            'num_of_sale' => (int) $p->num_of_sale,
        ])->values();

        return $this->paginatedResponse($products, $items);
    }

    public function productMeta()
    {
        return $this->successResponse([
            'categories' => Category::with('category_translations')->orderBy('name')->get()->map(fn ($c) => ['id' => $c->id, 'name' => $c->getTranslation('name'), 'parent_id' => $c->parent_id]),
            'brands' => Brand::with('brand_translations')->orderBy('name')->get()->map(fn ($b) => ['id' => $b->id, 'name' => $b->getTranslation('name')]),
        ]);
    }

    public function showProduct(int $id, Request $request)
    {
        $product = Product::with(['stocks', 'vehicle_fitments'])
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        return $this->successResponse($product);
    }

    public function storeProduct(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'unit' => ['nullable', 'string', 'max:30'],
            'min_qty' => ['nullable', 'integer', 'min:1'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:amount,percent'],
            'current_stock' => ['required', 'integer', 'min:0'],
            'sku' => ['nullable', 'string', 'max:120'],
            'oem_number' => ['nullable', 'string', 'max:120'],
            'part_number' => ['nullable', 'string', 'max:120'],
            'part_type' => ['nullable', 'string', 'max:40'],
            'description' => ['nullable', 'string'],
            'thumbnail_img' => ['nullable', 'integer'],
            'photos' => ['nullable', 'string'],
            'tags' => ['nullable', 'string'],
            'published' => ['nullable', 'boolean'],
            'wholesale_product' => ['nullable', 'boolean'],
            'fitments' => ['nullable', 'array'],
        ]);

        $product = DB::transaction(function () use ($validated, $request) {
            $slug = Str::slug($validated['name']) . '-' . Str::random(5);
            $product = new Product();
            $product->name = $validated['name'];
            $product->added_by = 'seller';
            $product->user_id = $request->user()->id;
            $product->category_id = $validated['category_id'];
            $product->brand_id = $validated['brand_id'] ?? null;
            $product->unit = $validated['unit'] ?? 'pc';
            $product->min_qty = $validated['min_qty'] ?? 1;
            $product->unit_price = $validated['unit_price'];
            $product->discount = $validated['discount'] ?? 0;
            $product->discount_type = $validated['discount_type'] ?? 'amount';
            $product->current_stock = $validated['current_stock'];
            $product->oem_number = $validated['oem_number'] ?? null;
            $product->part_number = $validated['part_number'] ?? null;
            $product->part_type = $validated['part_type'] ?? 'OEM';
            $product->description = $validated['description'] ?? '';
            $product->thumbnail_img = $validated['thumbnail_img'] ?? null;
            $product->photos = $validated['photos'] ?? ($validated['thumbnail_img'] ? (string) $validated['thumbnail_img'] : null);
            $product->tags = $validated['tags'] ?? '';
            $product->slug = $slug;
            $product->colors = json_encode([]);
            $product->attributes = json_encode([]);
            $product->choice_options = json_encode([]);
            $product->published = !empty($validated['published']) ? 1 : 1;
            $product->approved = get_setting('product_approve_by_admin') == 1 ? 0 : 1;
            $product->wholesale_product = !empty($validated['wholesale_product']) ? 1 : 0;
            $product->save();

            $product->categories()->sync([$validated['category_id']]);

            ProductStock::create([
                'product_id' => $product->id,
                'variant' => '',
                'sku' => $validated['sku'] ?? ($validated['oem_number'] ?? 'SG-' . $product->id),
                'price' => $validated['unit_price'],
                'qty' => $validated['current_stock'],
            ]);

            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => env('DEFAULT_LANGUAGE', 'sa')],
                ['name' => $product->name, 'unit' => $product->unit, 'description' => $product->description]
            );

            foreach ((array) ($validated['fitments'] ?? []) as $fit) {
                if (!empty($fit['vehicle_make_id'])) {
                    ProductVehicleFitment::create([
                        'product_id' => $product->id,
                        'vehicle_make_id' => $fit['vehicle_make_id'],
                        'vehicle_model_id' => $fit['vehicle_model_id'] ?? null,
                        'vehicle_year_id' => $fit['vehicle_year_id'] ?? null,
                        'vehicle_engine_id' => $fit['vehicle_engine_id'] ?? null,
                    ]);
                }
            }

            return $product;
        });

        return $this->successResponse($product, translate('Product created successfully.'), 201);
    }

    public function updateProduct(int $id, Request $request)
    {
        $product = Product::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'category_id' => ['sometimes', 'required', 'integer', 'exists:categories,id'],
            'brand_id' => ['nullable', 'integer'],
            'unit_price' => ['sometimes', 'required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:amount,percent'],
            'current_stock' => ['sometimes', 'required', 'integer', 'min:0'],
            'sku' => ['nullable', 'string', 'max:120'],
            'oem_number' => ['nullable', 'string', 'max:120'],
            'part_number' => ['nullable', 'string', 'max:120'],
            'part_type' => ['nullable', 'string', 'max:40'],
            'description' => ['nullable', 'string'],
            'thumbnail_img' => ['nullable', 'integer'],
            'photos' => ['nullable', 'string'],
            'published' => ['nullable', 'boolean'],
        ]);

        DB::transaction(function () use ($product, $validated) {
            foreach (['name', 'category_id', 'brand_id', 'unit_price', 'discount', 'discount_type', 'current_stock', 'oem_number', 'part_number', 'part_type', 'description', 'thumbnail_img', 'photos'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $product->{$field} = $validated[$field];
                }
            }
            if (array_key_exists('published', $validated)) {
                $product->published = $validated['published'] ? 1 : 0;
            }
            $product->save();

            if (!empty($validated['category_id'])) {
                $product->categories()->sync([$validated['category_id']]);
            }

            $stock = $product->stocks()->first();
            if ($stock) {
                if (array_key_exists('unit_price', $validated)) {
                    $stock->price = $validated['unit_price'];
                }
                if (array_key_exists('current_stock', $validated)) {
                    $stock->qty = $validated['current_stock'];
                }
                if (array_key_exists('sku', $validated)) {
                    $stock->sku = $validated['sku'];
                }
                $stock->save();
            }
        });

        return $this->successResponse($product->fresh(), translate('Product updated successfully.'));
    }

    public function deleteProduct(int $id, Request $request)
    {
        $product = Product::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $product->stocks()->delete();
        $product->product_translations()->delete();
        $product->delete();

        return $this->successResponse(null, translate('Product deleted successfully.'));
    }

    public function orders(Request $request)
    {
        $query = Order::with(['user'])->withCount('orderDetails')->where('seller_id', $request->user()->id);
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
            'customer_name' => $o->user?->name ?? 'Guest',
            'date' => date('Y-m-d H:i', (int) $o->date),
            'items_count' => (int) $o->order_details_count,
            'grand_total' => (float) $o->grand_total,
            'grand_total_formatted' => single_price((float) $o->grand_total),
            'payment_type' => $o->payment_type,
            'payment_status' => $o->payment_status,
            'delivery_status' => $o->delivery_status,
            'invoice_url' => url('/invoice/' . $o->id),
        ])->values();

        return $this->paginatedResponse($orders, $items);
    }

    public function orderDetail(int $id, Request $request)
    {
        $order = Order::with(['user', 'orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('id', $id)
            ->where('seller_id', $request->user()->id)
            ->firstOrFail();

        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'customer_name' => $order->user?->name ?? 'Guest',
            'customer_email' => $order->user?->email,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'payment_type' => $order->payment_type,
            'payment_status' => $order->payment_status,
            'delivery_status' => $order->delivery_status,
            'tracking_code' => $order->tracking_code,
            'shipping_address' => json_decode((string) $order->shipping_address, true),
            'grand_total' => (float) $order->grand_total,
            'grand_total_formatted' => single_price((float) $order->grand_total),
            'invoice_url' => url('/invoice/' . $order->id),
            'items' => $order->orderDetails->map(fn ($d) => [
                'id' => $d->id,
                'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : null,
                'variation' => $d->variation ?: null,
                'quantity' => (int) $d->quantity,
                'price' => (float) $d->price,
                'price_formatted' => single_price((float) $d->price),
                'delivery_status' => $d->delivery_status,
            ])->values(),
        ]);
    }

    public function updateOrderStatus(int $id, Request $request)
    {
        $order = Order::with('orderDetails')->where('id', $id)->where('seller_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'delivery_status' => ['nullable', 'in:pending,confirmed,picked_up,on_the_way,delivered,cancelled'],
            'payment_status' => ['nullable', 'in:unpaid,paid'],
            'tracking_code' => ['nullable', 'string', 'max:120'],
        ]);

        if (!empty($validated['delivery_status'])) {
            $order->delivery_status = $validated['delivery_status'];
            foreach ($order->orderDetails as $d) {
                $d->delivery_status = $validated['delivery_status'];
                $d->save();
            }
        }
        if (!empty($validated['payment_status'])) {
            $order->payment_status = $validated['payment_status'];
            foreach ($order->orderDetails as $d) {
                $d->payment_status = $validated['payment_status'];
                $d->save();
            }
        }
        if (array_key_exists('tracking_code', $validated)) {
            $order->tracking_code = $validated['tracking_code'];
        }
        $order->save();

        return $this->successResponse($order, translate('Order updated successfully.'));
    }

    public function earnings(Request $request)
    {
        $user = $request->user();
        $shop = Shop::where('user_id', $user->id)->first();
        $commissions = CommissionHistory::where('seller_id', $user->id)->latest()->paginate(15);
        $payments = Payment::where('seller_id', $user->id)->latest()->limit(20)->get();

        return $this->successResponse([
            'available_balance' => round((float) ($shop?->admin_to_pay ?? 0), 2),
            'available_balance_formatted' => single_price((float) ($shop?->admin_to_pay ?? 0)),
            'total_earned' => round((float) CommissionHistory::where('seller_id', $user->id)->sum('seller_earning'), 2),
            'total_commission' => round((float) CommissionHistory::where('seller_id', $user->id)->sum('admin_commission'), 2),
            'commissions' => $commissions->items(),
            'payments' => $payments,
        ]);
    }

    public function withdrawals(Request $request)
    {
        $list = SellerWithdrawRequest::where('user_id', $request->user()->id)->latest()->paginate(15);
        return $this->paginatedResponse($list, $list->getCollection()->values());
    }

    public function storeWithdrawal(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
            'message' => ['nullable', 'string', 'max:1000'],
        ]);

        if ((float) $validated['amount'] > (float) $shop->admin_to_pay) {
            return $this->errorResponse(translate('Requested amount exceeds your available balance.'), 422);
        }

        $wr = new SellerWithdrawRequest();
        $wr->user_id = $request->user()->id;
        $wr->amount = $validated['amount'];
        $wr->message = $validated['message'] ?? '';
        $wr->status = 0;
        $wr->viewed = 0;
        $wr->save();

        return $this->successResponse($wr, translate('Withdrawal request submitted successfully.'), 201);
    }

    public function reviews(Request $request)
    {
        $productIds = Product::where('user_id', $request->user()->id)->pluck('id');
        $reviews = Review::with(['user', 'product.product_translations'])
            ->whereIn('product_id', $productIds)
            ->latest()
            ->paginate(15);

        $items = $reviews->getCollection()->map(fn ($r) => [
            'id' => $r->id,
            'product_name' => $r->product?->getTranslation('name'),
            'customer_name' => $r->user?->name ?? 'Customer',
            'rating' => (int) $r->rating,
            'comment' => $r->comment,
            'status' => (bool) $r->status,
            'created_at' => optional($r->created_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($reviews, $items);
    }

    public function queries(Request $request)
    {
        $queries = ProductQuery::with(['user', 'product.product_translations'])
            ->where('seller_id', $request->user()->id)
            ->latest()
            ->paginate(15);

        $items = $queries->getCollection()->map(fn ($q) => [
            'id' => $q->id,
            'product_name' => $q->product?->getTranslation('name'),
            'customer_name' => $q->user?->name ?? 'Customer',
            'question' => $q->question,
            'reply' => $q->reply,
            'created_at' => optional($q->created_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($queries, $items);
    }

    public function replyQuery(int $id, Request $request)
    {
        $q = ProductQuery::where('id', $id)->where('seller_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate(['reply' => ['required', 'string', 'max:2000']]);
        $q->reply = $validated['reply'];
        $q->save();
        return $this->successResponse($q, translate('Reply posted.'));
    }

    public function coupons(Request $request)
    {
        $coupons = Coupon::where('user_id', $request->user()->id)->latest()->paginate(15);
        return $this->paginatedResponse($coupons, $coupons->getCollection()->values());
    }

    public function storeCoupon(Request $request)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:80', 'unique:coupons,code'],
            'discount' => ['required', 'numeric', 'min:0'],
            'discount_type' => ['required', 'in:amount,percent'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'min_buy' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $coupon = new Coupon();
        $coupon->user_id = $request->user()->id;
        $coupon->type = 'cart_base';
        $coupon->code = strtoupper($validated['code']);
        $coupon->discount = $validated['discount'];
        $coupon->discount_type = $validated['discount_type'];
        $coupon->start_date = strtotime($validated['start_date']);
        $coupon->end_date = strtotime($validated['end_date']);
        $coupon->details = json_encode([
            'min_buy' => $validated['min_buy'] ?? 0,
            'max_discount' => $validated['max_discount'] ?? 0,
        ]);
        $coupon->save();

        return $this->successResponse($coupon, translate('Coupon created successfully.'), 201);
    }

    public function deleteCoupon(int $id, Request $request)
    {
        Coupon::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail()->delete();
        return $this->successResponse(null, translate('Coupon deleted.'));
    }

    public function shopSettings(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();
        return $this->successResponse([
            'id' => $shop->id,
            'name' => $shop->name,
            'slug' => $shop->slug,
            'phone' => $shop->phone,
            'address' => $shop->address,
            'logo' => $shop->logo,
            'logo_url' => $shop->logo ? uploaded_asset($shop->logo) : null,
            'meta_title' => $shop->meta_title,
            'meta_description' => $shop->meta_description,
            'facebook' => $shop->facebook,
            'instagram' => $shop->instagram,
            'twitter' => $shop->twitter,
            'bank_name' => $shop->bank_name,
            'bank_acc_name' => $shop->bank_acc_name,
            'bank_acc_no' => $shop->bank_acc_no,
            'verification_status' => (bool) $shop->verification_status,
        ]);
    }

    public function updateShopSettings(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:300'],
            'logo' => ['nullable', 'integer'],
            'meta_title' => ['nullable', 'string', 'max:200'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'bank_name' => ['nullable', 'string', 'max:120'],
            'bank_acc_name' => ['nullable', 'string', 'max:120'],
            'bank_acc_no' => ['nullable', 'string', 'max:120'],
        ]);

        $shop->fill($validated);
        $shop->save();

        return $this->successResponse($shop, translate('Shop settings updated successfully.'));
    }
}
