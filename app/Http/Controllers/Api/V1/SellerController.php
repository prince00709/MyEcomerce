<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Color;
use App\Models\CommissionHistory;
use App\Models\Coupon;
use App\Models\FrequentlyBoughtProduct;
use App\Models\Note;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductQuery;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\ProductTranslation;
use App\Models\Review;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\Tax;
use App\Models\Ticket;
use App\Models\Upload;
use App\Models\Warranty;
use App\Services\InvoiceAccessService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SellerController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    private function resolveUploads(?string $csv): array
    {
        if (!$csv) {
            return [];
        }
        $ids = array_values(array_filter(array_map('intval', explode(',', $csv))));
        if (empty($ids)) {
            return [];
        }
        $uploads = Upload::whereIn('id', $ids)->get()->keyBy('id');
        return collect($ids)->map(function ($uid) use ($uploads) {
            $u = $uploads->get($uid);
            return [
                'id' => $uid,
                'url' => uploaded_asset($uid),
                'file_original_name' => $u?->file_original_name ?? ('File #' . $uid),
                'extension' => $u?->extension ?? '',
                'type' => $u?->type ?? 'image',
            ];
        })->values()->all();
    }

    public function dashboard(Request $request)
    {
        $user = $request->user();
        $shop = Shop::where('user_id', $user->id)->first();

        $totalProducts = Product::where('user_id', $user->id)->count();
        $activeProducts = Product::where('user_id', $user->id)->where('published', 1)->where('approved', 1)->count();
        $pendingProducts = Product::where('user_id', $user->id)->where('approved', 0)->count();
        $draftProducts = Product::where('user_id', $user->id)->where('published', 0)->count();

        $lowStockCount = Product::where('user_id', $user->id)
            ->where('current_stock', '>', 0)
            ->whereRaw('current_stock <= COALESCE(NULLIF(low_stock_quantity, 0), 5)')
            ->count();
        $outOfStockCount = Product::where('user_id', $user->id)->where('current_stock', '<=', 0)->count();

        $ordersQuery = Order::where('seller_id', $user->id);
        $totalOrders = (clone $ordersQuery)->count();
        $pendingOrders = (clone $ordersQuery)->whereIn('delivery_status', ['pending', 'confirmed', 'picked_up', 'on_the_way'])->count();
        $completedOrders = (clone $ordersQuery)->where('delivery_status', 'delivered')->count();
        $cancelledOrders = (clone $ordersQuery)->where('delivery_status', 'cancelled')->count();
        $paidOrders = (clone $ordersQuery)->where('payment_status', 'paid')->count();
        $totalSales = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->sum('grand_total');
        $todaySales = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->whereDate('created_at', today())->sum('grand_total');
        $monthlySales = (float) (clone $ordersQuery)->where('delivery_status', '!=', 'cancelled')->where('created_at', '>=', now()->startOfMonth())->sum('grand_total');
        $validOrderCount = max(1, $totalOrders - $cancelledOrders);
        $avgOrderValue = $totalOrders > 0 ? round($totalSales / $validOrderCount, 2) : 0.0;

        $pendingWithdrawals = (float) SellerWithdrawRequest::where('user_id', $user->id)->where('status', 0)->sum('amount');
        $pendingWithdrawalsCount = SellerWithdrawRequest::where('user_id', $user->id)->where('status', 0)->count();
        $unansweredQueries = Schema::hasTable('product_queries')
            ? ProductQuery::where('seller_id', $user->id)->where(fn ($q) => $q->whereNull('reply')->orWhere('reply', ''))->count()
            : 0;
        $openTickets = Schema::hasTable('tickets')
            ? Ticket::where('user_id', $user->id)->where('status', '!=', 'solved')->count()
            : 0;
        $unreadNotifications = method_exists($user, 'unreadNotifications') ? $user->unreadNotifications()->count() : 0;
        $followersCount = Schema::hasTable('follow_sellers') && $shop
            ? (int) DB::table('follow_sellers')->where('shop_id', $shop->id)->count() + (int) ($shop->custom_followers ?? 0)
            : 0;
        $activeCoupons = Schema::hasTable('coupons')
            ? Coupon::where('user_id', $user->id)->where('status', 1)->count()
            : 0;

        // 12-month sales & order velocity series
        $salesChart12m = [];
        for ($i = 11; $i >= 0; $i--) {
            $start = now()->subMonths($i)->startOfMonth();
            $end = now()->subMonths($i)->endOfMonth();
            $amount = (float) Order::where('seller_id', $user->id)
                ->where('delivery_status', '!=', 'cancelled')
                ->whereBetween('created_at', [$start, $end])
                ->sum('grand_total');
            $count = Order::where('seller_id', $user->id)
                ->whereBetween('created_at', [$start, $end])
                ->count();
            $salesChart12m[] = [
                'month' => $start->format('M Y'),
                'short_month' => $start->format('M'),
                'day' => $start->format('M Y'),
                'revenue' => round($amount, 2),
                'sales' => round($amount, 2),
                'total' => round($amount, 2),
                'orders' => $count,
            ];
        }

        // Order status distribution
        $orderStatuses = Order::where('seller_id', $user->id)
            ->select('delivery_status as status', DB::raw('COUNT(*) as total'))
            ->groupBy('delivery_status')
            ->get()
            ->map(fn ($r) => ['status' => $r->status ?: 'pending', 'total' => (int) $r->total])
            ->values();

        // Payment breakdown
        $paymentBreakdown = Order::where('seller_id', $user->id)
            ->where('delivery_status', '!=', 'cancelled')
            ->select('payment_type as name', DB::raw('COUNT(*) as total'), DB::raw('SUM(grand_total) as amount'))
            ->groupBy('payment_type')
            ->get()
            ->map(fn ($r) => [
                'name' => $r->name ?: 'cash_on_delivery',
                'total' => (int) $r->total,
                'amount' => round((float) $r->amount, 2),
                'amount_formatted' => single_price((float) $r->amount),
            ])
            ->values();

        $recentOrders = Order::with('user')
            ->withCount('orderDetails')
            ->where('seller_id', $user->id)
            ->latest()
            ->limit(12)
            ->get()
            ->map(fn ($o) => [
                'id' => $o->id,
                'code' => $o->code,
                'customer_name' => $o->user?->name ?? 'Guest',
                'date' => date('Y-m-d', (int) $o->date),
                'items_count' => (int) $o->order_details_count,
                'grand_total' => (float) $o->grand_total,
                'grand_total_formatted' => single_price((float) $o->grand_total),
                'payment_type' => $o->payment_type ?: 'cash_on_delivery',
                'payment_status' => $o->payment_status ?: 'unpaid',
                'delivery_status' => $o->delivery_status ?: 'pending',
            ]);

        $topProducts = Product::with(['product_translations', 'thumbnail', 'main_category.category_translations'])
            ->where('user_id', $user->id)
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->getTranslation('name'),
                'slug' => $p->slug,
                'category' => $p->main_category?->getTranslation('name') ?? 'General',
                'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
                'num_of_sale' => (int) $p->num_of_sale,
                'unit_price' => (float) $p->unit_price,
                'unit_price_formatted' => single_price((float) $p->unit_price),
                'revenue' => round((float) $p->unit_price * (int) $p->num_of_sale, 2),
                'revenue_formatted' => single_price((float) $p->unit_price * (int) $p->num_of_sale),
                'current_stock' => (int) $p->current_stock,
            ]);

        $inventoryWatchlist = Product::with(['product_translations', 'main_category.category_translations'])
            ->where('user_id', $user->id)
            ->whereRaw('current_stock <= COALESCE(NULLIF(low_stock_quantity, 0), 5)')
            ->orderBy('current_stock')
            ->limit(8)
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->getTranslation('name'),
                'category' => $p->main_category?->getTranslation('name') ?? 'General',
                'stock' => (int) $p->current_stock,
                'price_formatted' => single_price((float) $p->unit_price),
            ]);

        $availableEarnings = (float) ($shop?->admin_to_pay ?? 0);

        return $this->successResponse([
            'counters' => [
                'total_products' => $totalProducts,
                'active_products' => $activeProducts,
                'pending_products' => $pendingProducts,
                'draft_products' => $draftProducts,
                'low_stock_count' => $lowStockCount,
                'out_of_stock_count' => $outOfStockCount,
                'total_orders' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'completed_orders' => $completedOrders,
                'cancelled_orders' => $cancelledOrders,
                'paid_orders' => $paidOrders,
                'total_sales' => round($totalSales, 2),
                'total_sales_formatted' => single_price($totalSales),
                'today_sales' => round($todaySales, 2),
                'today_sales_formatted' => single_price($todaySales),
                'monthly_sales' => round($monthlySales, 2),
                'monthly_sales_formatted' => single_price($monthlySales),
                'avg_order_value' => $avgOrderValue,
                'avg_order_value_formatted' => single_price($avgOrderValue),
                'available_earnings' => round($availableEarnings, 2),
                'available_earnings_formatted' => single_price($availableEarnings),
                'pending_withdrawals' => round($pendingWithdrawals, 2),
                'pending_withdrawals_formatted' => single_price($pendingWithdrawals),
                'pending_withdrawals_count' => $pendingWithdrawalsCount,
                'unanswered_queries' => $unansweredQueries,
                'open_tickets' => $openTickets,
                'unread_notifications' => $unreadNotifications,
                'followers_count' => $followersCount,
                'active_coupons' => $activeCoupons,
            ],
            'stats' => [
                'products_count' => $totalProducts,
                'orders_count' => $totalOrders,
                'pending_orders' => $pendingOrders,
                'total_sales' => round($totalSales, 2),
                'total_sales_formatted' => single_price($totalSales),
                'balance' => round($availableEarnings, 2),
                'balance_formatted' => single_price($availableEarnings),
                'rating' => round((float) ($shop?->rating ?? 0), 1),
            ],
            'sales_chart' => array_slice($salesChart12m, -6),
            'revenue_chart' => $salesChart12m,
            'order_statuses' => $orderStatuses,
            'payment_breakdown' => $paymentBreakdown,
            'recent_orders' => $recentOrders,
            'top_products' => $topProducts,
            'inventory_watchlist' => $inventoryWatchlist,
            'shop' => $shop ? [
                'id' => $shop->id,
                'name' => $shop->name,
                'slug' => $shop->slug,
                'logo' => $shop->logo ? uploaded_asset($shop->logo) : null,
                'verification_status' => (bool) $shop->verification_status,
                'rating' => round((float) ($shop->rating ?? 0), 1),
                'followers_count' => $followersCount,
                'commission_percentage' => (float) ($shop->commission_percentage ?? 0),
                'bank_configured' => !empty($shop->bank_name) && !empty($shop->bank_acc_no),
            ] : null,
        ]);
    }

    public function products(Request $request)
    {
        $query = Product::with(['product_translations', 'thumbnail', 'main_category.category_translations', 'brand.brand_translations', 'stocks'])
            ->where('user_id', $request->user()->id);
        if (Schema::hasColumn('products', 'archived_at')) {
            $query->whereNull('archived_at');
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q
                ->where('name', 'like', "%{$s}%")
                ->orWhere('barcode', 'like', "%{$s}%")
                ->orWhere('tags', 'like', "%{$s}%")
                ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', "%{$s}%")));
        }
        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->category_id);
        }
        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->brand_id);
        }
        if ($request->filled('published')) {
            $query->where('published', $request->published === '1' || $request->published === 'true' ? 1 : 0);
        }
        if ($request->filled('approved')) {
            $query->where('approved', $request->approved === '1' || $request->approved === 'true' ? 1 : 0);
        }
        if ($request->filled('stock')) {
            if ($request->stock === 'out_of_stock') {
                $query->where('current_stock', '<=', 0);
            } elseif ($request->stock === 'low_stock') {
                $query->where('current_stock', '>', 0)->whereRaw('current_stock <= COALESCE(NULLIF(low_stock_quantity, 0), 5)');
            } elseif ($request->stock === 'in_stock') {
                $query->where('current_stock', '>', 0);
            }
        }
        if ($request->filled('type') && $request->type === 'digital') {
            $query->where('digital', 1);
        } elseif ($request->filled('type') && $request->type === 'wholesale') {
            $query->where('wholesale_product', 1);
        }

        $sort = $request->get('sort', 'newest');
        match ($sort) {
            'price_asc' => $query->orderBy('unit_price', 'asc'),
            'price_desc' => $query->orderBy('unit_price', 'desc'),
            'stock_asc' => $query->orderBy('current_stock', 'asc'),
            'sales_desc' => $query->orderByDesc('num_of_sale'),
            default => $query->latest(),
        };

        $perPage = min(50, max(10, (int) $request->get('per_page', 20)));
        $products = $query->paginate($perPage);
        $items = $products->getCollection()->map(fn ($p) => [
            'id' => $p->id,
            'name' => $p->getTranslation('name'),
            'slug' => $p->slug,
            'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            'sku' => $p->stocks->first()?->sku ?: ($p->barcode ?: ''),
            'category_id' => $p->category_id,
            'category' => $p->main_category?->getTranslation('name'),
            'brand_id' => $p->brand_id,
            'brand' => $p->brand?->getTranslation('name'),
            'unit_price' => (float) $p->unit_price,
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'discount' => (float) $p->discount,
            'discount_type' => $p->discount_type ?: 'amount',
            'current_stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
            'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 5),
            'published' => (bool) $p->published,
            'approved' => (bool) $p->approved,
            'featured' => (bool) $p->seller_featured,
            'num_of_sale' => (int) $p->num_of_sale,
            'created_at' => optional($p->created_at)->format('Y-m-d'),
        ])->values();

        return $this->paginatedResponse($products, $items);
    }

    public function productMeta()
    {
        $buildCategoryTree = function ($parentId = 0) use (&$buildCategoryTree) {
            return Category::with('category_translations')
                ->where('parent_id', $parentId)
                ->where('digital', 0)
                ->orderBy('order_level', 'asc')
                ->orderBy('id', 'asc')
                ->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->getTranslation('name'),
                    'parent_id' => (int) $c->parent_id,
                    'refundable' => (bool) ($c->refundable ?? true),
                    'children' => $buildCategoryTree($c->id),
                ])
                ->values();
        };

        $brands = Brand::with('brand_translations')
            ->orderBy('name')
            ->get()
            ->map(fn ($b) => ['id' => $b->id, 'name' => $b->getTranslation('name')])
            ->values();

        $taxes = Schema::hasTable('taxes')
            ? Tax::where('tax_status', 1)->orderBy('id')->get()->map(fn ($t) => [
                'id' => $t->id,
                'name' => $t->name,
                'tax' => (float) ($t->tax ?? 0),
                'tax_type' => $t->tax_type ?? 'percent',
            ])->values()
            : collect();

        $colors = Schema::hasTable('colors')
            ? Color::orderBy('name')->get()->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'code' => $c->code,
            ])->values()
            : collect();

        $attributes = Schema::hasTable('attributes')
            ? Attribute::with(['attribute_translations', 'attribute_values'])
                ->orderBy('id')
                ->get()
                ->map(fn ($a) => [
                    'id' => $a->id,
                    'name' => $a->getTranslation('name'),
                    'values' => $a->attribute_values->map(fn ($v) => [
                        'id' => $v->id,
                        'value' => $v->value,
                    ])->values(),
                ])
                ->values()
            : collect();

        $warranties = Schema::hasTable('warranties')
            ? Warranty::with('warranty_translations')->orderBy('id')->get()->map(fn ($w) => [
                'id' => $w->id,
                'text' => $w->getTranslation('text'),
            ])->values()
            : collect();

        $notes = ['refund' => [], 'warranty' => []];
        if (Schema::hasTable('notes')) {
            $allNotes = Note::with('note_translations')->orderByDesc('id')->get();
            $notes['refund'] = $allNotes->where('note_type', 'refund')->map(fn ($n) => [
                'id' => $n->id,
                'description' => $n->getTranslation('description'),
            ])->values();
            $notes['warranty'] = $allNotes->where('note_type', 'warranty')->map(fn ($n) => [
                'id' => $n->id,
                'description' => $n->getTranslation('description'),
            ])->values();
        }

        return $this->successResponse([
            'categories' => $buildCategoryTree(0),
            'brands' => $brands,
            'taxes' => $taxes,
            'flash_deals' => [],
            'colors' => $colors,
            'attributes' => $attributes,
            'warranties' => $warranties,
            'notes' => $notes,
            'vehicle_makes' => [],
            'settings' => [
                'cash_payment' => (string) get_setting('cash_payment', '1') === '1',
                'shipping_type' => (string) get_setting('shipping_type', 'product_wise_shipping'),
                'refund_type' => (string) get_setting('refund_type', 'global_refund'),
                'pos_system_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('pos_system') : false,
                'club_point_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('club_point') : false,
                'refund_request_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('refund_request') : false,
            ],
        ]);
    }

    public function showProduct(int $id, Request $request)
    {
        $p = Product::with([
            'stocks',
            'product_translations',
            'categories',
            'taxes',
            'frequently_bought_products.frequently_bought_product',
            'main_category.category_translations',
            'brand.brand_translations',
            'user',
        ])
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $videoLinks = [];
        $rawVideoLink = $p->video_link;
        if (is_array($rawVideoLink)) {
            $videoLinks = array_values(array_filter(array_map('trim', $rawVideoLink)));
        } elseif (is_string($rawVideoLink) && trim($rawVideoLink) !== '') {
            $decoded = json_decode($rawVideoLink, true);
            $videoLinks = is_array($decoded) ? array_values(array_filter($decoded)) : [trim($rawVideoLink)];
        }

        $fqBought = $p->frequently_bought_products;
        $fqCategoryRow = $fqBought->firstWhere('category_id', '!=', null);
        $fqProductRows = $fqBought->whereNotNull('frequently_bought_product_id')->values();
        $fqType = $p->frequently_bought_selection_type ?: ($fqCategoryRow ? 'category' : 'product');

        $colors = json_decode($p->colors ?: '[]', true) ?: [];
        $choiceAttrs = json_decode($p->attributes ?: '[]', true) ?: [];
        $choiceOpts = json_decode($p->choice_options ?: '[]', true) ?: [];

        $hasVariants = $p->stocks->count() > 1 || ($p->stocks->count() === 1 && $p->stocks->first()->variant !== '');
        $variants = $hasVariants
            ? $p->stocks->map(fn ($s) => [
                'id' => $s->id,
                'variant' => $s->variant,
                'price' => (float) $s->price,
                'sku' => $s->sku ?? '',
                'qty' => (int) $s->qty,
                'image' => $s->image ? (string) $s->image : '',
                'image_url' => $s->image ? uploaded_asset($s->image) : null,
            ])->values()->all()
            : [];

        $refundNote = (!empty($p->refund_note_id) && Schema::hasTable('notes'))
            ? Note::find($p->refund_note_id)?->getTranslation('description')
            : null;
        $warrantyNote = (!empty($p->warranty_note_id) && Schema::hasTable('notes'))
            ? Note::find($p->warranty_note_id)?->getTranslation('description')
            : null;

        return $this->successResponse([
            'id' => $p->id,
            'name' => $p->getTranslation('name'),
            'slug' => $p->slug,
            'category_id' => $p->category_id,
            'category_ids' => $p->categories->pluck('id')->values()->all() ?: ($p->category_id ? [$p->category_id] : []),
            'category_name' => $p->main_category?->getTranslation('name'),
            'brand_id' => $p->brand_id,
            'brand_name' => $p->brand?->getTranslation('name'),
            'unit' => $p->getTranslation('unit') ?: ($p->unit ?: 'Pc'),
            'weight' => (float) ($p->weight ?? 0),
            'min_qty' => (int) ($p->min_qty ?: 1),
            'tags' => $p->tags ? array_values(array_filter(array_map('trim', explode(',', $p->tags)))) : [],
            'barcode' => $p->barcode ?? '',
            'description' => $p->getTranslation('description') ?? '',
            'refundable' => (bool) ($p->refundable ?? false),
            'refund_note_id' => $p->refund_note_id ?? null,
            'refund_note_text' => $refundNote,
            'published' => (bool) $p->published,
            'approved' => (bool) $p->approved,
            'featured' => (bool) $p->seller_featured,
            'tax_exempt' => (bool) ($p->tax_exempt ?? false),
            'taxes' => $p->taxes->map(fn ($t) => [
                'tax_id' => (int) $t->tax_id,
                'tax' => (float) $t->tax,
                'tax_type' => $t->tax_type ?: 'amount',
            ])->values()->all(),
            'photos' => $p->photos ?? '',
            'photos_files' => $this->resolveUploads($p->photos),
            'thumbnail_img' => $p->thumbnail_img ? (string) $p->thumbnail_img : '',
            'thumbnail_files' => $this->resolveUploads($p->thumbnail_img ? (string) $p->thumbnail_img : null),
            'thumbnail_url' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            'short_video' => $p->short_video ?? '',
            'short_video_files' => $this->resolveUploads($p->short_video ?? null),
            'short_video_thumbnail' => $p->short_video_thumbnail ?? '',
            'short_video_thumbnail_files' => $this->resolveUploads($p->short_video_thumbnail ?? null),
            'video_link' => $videoLinks,
            'pdf' => $p->pdf ?? '',
            'pdf_files' => $this->resolveUploads($p->pdf ?? null),
            'colors_active' => count($colors) > 0,
            'colors' => $colors,
            'choice_attributes' => array_map('intval', $choiceAttrs),
            'choice_options' => $choiceOpts,
            'unit_price' => (float) $p->unit_price,
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'discount_start_date' => $p->discount_start_date ? date('Y-m-d\TH:i', (int) $p->discount_start_date) : '',
            'discount_end_date' => $p->discount_end_date ? date('Y-m-d\TH:i', (int) $p->discount_end_date) : '',
            'discount' => (float) $p->discount,
            'discount_type' => $p->discount_type ?: 'amount',
            'earn_point' => (float) ($p->earn_point ?? 0),
            'current_stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
            'sku' => $p->stocks->first()?->sku ?: '',
            'external_link' => $p->external_link ?? '',
            'external_link_btn' => $p->external_link_btn ?? '',
            'variants' => $variants,
            'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 1),
            'stock_visibility_state' => $p->stock_visibility_state ?: 'quantity',
            'meta_title' => $p->meta_title ?? '',
            'meta_description' => $p->meta_description ?? '',
            'meta_img' => $p->meta_img ? (string) $p->meta_img : '',
            'meta_img_files' => $this->resolveUploads($p->meta_img ? (string) $p->meta_img : null),
            'cash_on_delivery' => (bool) ($p->cash_on_delivery ?? true),
            'shipping_type' => $p->shipping_type ?: 'free',
            'shipping_cost' => (float) ($p->shipping_cost ?? 0),
            'is_quantity_multiplied' => (bool) ($p->is_quantity_multiplied ?? false),
            'est_shipping_days' => $p->est_shipping_days ? (int) $p->est_shipping_days : null,
            'has_warranty' => (bool) ($p->has_warranty ?? false),
            'warranty_id' => $p->warranty_id ?? null,
            'warranty_note_id' => $p->warranty_note_id ?? null,
            'warranty_note_text' => $warrantyNote,
            'frequently_bought_selection_type' => $fqType,
            'fq_bought_product_ids' => $fqProductRows->pluck('frequently_bought_product_id')->map(fn ($v) => (int) $v)->values()->all(),
            'fq_bought_products' => $fqProductRows->map(fn ($row) => [
                'id' => (int) $row->frequently_bought_product_id,
                'name' => $row->frequently_bought_product?->getTranslation('name') ?? ('Product #' . $row->frequently_bought_product_id),
                'thumbnail' => $row->frequently_bought_product?->thumbnail_img ? uploaded_asset($row->frequently_bought_product->thumbnail_img) : null,
                'unit_price' => (float) ($row->frequently_bought_product?->unit_price ?? 0),
            ])->values()->all(),
            'fq_bought_product_category_id' => $fqCategoryRow?->category_id ? (int) $fqCategoryRow->category_id : null,
        ]);
    }

    private function validateProductPayload(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'category_ids' => ['nullable', 'array'],
            'category_ids.*' => ['integer', 'exists:categories,id'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'unit' => ['nullable', 'string', 'max:40'],
            'weight' => ['nullable', 'numeric', 'min:0'],
            'min_qty' => ['nullable', 'integer', 'min:1'],
            'tags' => ['nullable'],
            'barcode' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'refundable' => ['nullable', 'boolean'],
            'refund_note_id' => ['nullable', 'integer'],
            'published' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'tax_exempt' => ['nullable', 'boolean'],
            'taxes' => ['nullable', 'array'],
            'taxes.*.tax_id' => ['required_with:taxes', 'integer'],
            'taxes.*.tax' => ['nullable', 'numeric', 'min:0'],
            'taxes.*.tax_type' => ['nullable', 'in:amount,percent'],
            'photos' => ['nullable', 'string'],
            'thumbnail_img' => ['nullable'],
            'short_video' => ['nullable', 'string'],
            'short_video_thumbnail' => ['nullable', 'string'],
            'video_link' => ['nullable', 'array'],
            'video_link.*' => ['nullable', 'string', 'max:500'],
            'pdf' => ['nullable', 'string'],
            'colors_active' => ['nullable', 'boolean'],
            'colors' => ['nullable', 'array'],
            'choice_attributes' => ['nullable', 'array'],
            'choice_options' => ['nullable', 'array'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'discount_start_date' => ['nullable', 'string'],
            'discount_end_date' => ['nullable', 'string'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:amount,percent'],
            'earn_point' => ['nullable', 'numeric', 'min:0'],
            'current_stock' => ['nullable', 'integer', 'min:0'],
            'sku' => ['nullable', 'string', 'max:120'],
            'external_link' => ['nullable', 'string', 'max:500'],
            'external_link_btn' => ['nullable', 'string', 'max:255'],
            'variants' => ['nullable', 'array'],
            'variants.*.variant' => ['required_with:variants', 'string', 'max:255'],
            'variants.*.price' => ['required_with:variants', 'numeric', 'min:0'],
            'variants.*.sku' => ['nullable', 'string', 'max:120'],
            'variants.*.qty' => ['required_with:variants', 'integer', 'min:0'],
            'variants.*.image' => ['nullable', 'string'],
            'low_stock_quantity' => ['nullable', 'integer', 'min:0'],
            'stock_visibility_state' => ['nullable', 'in:quantity,text,hide'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string'],
            'meta_img' => ['nullable', 'string'],
            'cash_on_delivery' => ['nullable', 'boolean'],
            'shipping_type' => ['nullable', 'in:free,flat_rate'],
            'shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'is_quantity_multiplied' => ['nullable', 'boolean'],
            'est_shipping_days' => ['nullable', 'integer', 'min:1'],
            'has_warranty' => ['nullable', 'boolean'],
            'warranty_id' => ['nullable', 'integer'],
            'warranty_note_id' => ['nullable', 'integer'],
            'frequently_bought_selection_type' => ['nullable', 'in:product,category'],
            'fq_bought_product_ids' => ['nullable', 'array'],
            'fq_bought_product_ids.*' => ['integer'],
            'fq_bought_product_category_id' => ['nullable', 'integer'],
        ]);
    }

    private function applyProductFields(Product $product, array $validated, Request $request, bool $isCreate): void
    {
        $columns = Schema::getColumnListing('products');
        $hasCol = fn (string $col) => in_array($col, $columns, true);

        $product->name = $validated['name'];
        $coreService = app(\App\Services\ProductCoreService::class);
        if ($isCreate) {
            $product->added_by = 'seller';
            $product->user_id = $request->user()->id;
            $product->slug = $coreService->uniqueSlug(Product::class, $validated['name'], null, 'product');
            $product->approved = get_setting('product_approve_by_admin') == 1 ? 0 : 1;
        } elseif (get_setting('product_approve_by_admin') == 1) {
            $product->approved = 0;
        }
        $product->category_id = $validated['category_id'];
        $product->brand_id = $validated['brand_id'] ?? null;
        $product->unit = $validated['unit'] ?? 'Pc';
        if ($hasCol('weight')) {
            $product->weight = (float) ($validated['weight'] ?? 0);
        }
        $product->min_qty = $validated['min_qty'] ?? 1;

        $tagsVal = $validated['tags'] ?? '';
        if (is_array($tagsVal)) {
            $tagsVal = implode(',', array_filter(array_map('trim', $tagsVal)));
        }
        $product->tags = (string) $tagsVal;

        if ($hasCol('barcode')) {
            $product->barcode = $validated['barcode'] ?? null;
        }
        $product->description = \App\Services\CmsHtmlSanitizer::clean($validated['description'] ?? '');
        if ($hasCol('refundable')) {
            $product->refundable = !empty($validated['refundable']) ? 1 : 0;
        }
        if ($hasCol('refund_note_id')) {
            $product->refund_note_id = $validated['refund_note_id'] ?? null;
        }

        // Media
        $photos = $validated['photos'] ?? null;
        $thumb = isset($validated['thumbnail_img']) ? (string) $validated['thumbnail_img'] : null;
        if (!$thumb && $photos) {
            $thumb = explode(',', $photos)[0] ?? null;
        }
        $product->photos = $photos ?: ($thumb ?: null);
        $product->thumbnail_img = $thumb ? explode(',', $thumb)[0] : null;
        if ($hasCol('short_video')) {
            $product->short_video = $validated['short_video'] ?? null;
        }
        if ($hasCol('short_video_thumbnail')) {
            $product->short_video_thumbnail = $validated['short_video_thumbnail'] ?? null;
        }
        if ($hasCol('video_link')) {
            $links = array_values(array_filter(array_map('trim', $validated['video_link'] ?? [])));
            $product->video_link = count($links) > 0 ? $links : null;
        }
        if ($hasCol('pdf')) {
            $product->pdf = $validated['pdf'] ?? null;
        }

        // Price, Stock & Variants
        if (\App\Services\ModuleManager::isEnabled('catalog.attributes')) {
            $colorsActive = !empty($validated['colors_active']);
            $colors = $colorsActive ? array_values($validated['colors'] ?? []) : [];
            $choiceAttrs = array_values($validated['choice_attributes'] ?? []);
            $choiceOpts = array_values($validated['choice_options'] ?? []);

            $product->colors = json_encode($colors);
            $product->attributes = json_encode(array_map('strval', $choiceAttrs));
            $product->choice_options = json_encode($choiceOpts);
        }
        $product->unit_price = $validated['unit_price'];
        $discountType = $validated['discount_type'] ?? 'amount';
        $discountVal = (float) ($validated['discount'] ?? 0);
        if ($discountType === 'percent' && $discountVal > 100) {
            $discountVal = 100;
        }
        $product->discount = $discountVal;
        $product->discount_type = $discountType;
        $product->discount_start_date = !empty($validated['discount_start_date']) ? (strtotime($validated['discount_start_date']) ?: null) : null;
        $product->discount_end_date = !empty($validated['discount_end_date']) ? (strtotime($validated['discount_end_date']) ?: null) : null;
        if ($hasCol('earn_point')) {
            $product->earn_point = (float) ($validated['earn_point'] ?? 0);
        }
        if ($hasCol('external_link')) {
            $product->external_link = $validated['external_link'] ?? null;
        }
        if ($hasCol('external_link_btn')) {
            $product->external_link_btn = $validated['external_link_btn'] ?? null;
        }
        if ($hasCol('low_stock_quantity')) {
            $product->low_stock_quantity = (int) ($validated['low_stock_quantity'] ?? 1);
        }
        if ($hasCol('stock_visibility_state')) {
            $product->stock_visibility_state = $validated['stock_visibility_state'] ?? 'quantity';
        }

        // SEO
        $product->meta_title = !empty($validated['meta_title']) ? $validated['meta_title'] : $validated['name'];
        $product->meta_description = !empty($validated['meta_description'])
            ? $validated['meta_description']
            : strip_tags($validated['description'] ?? '');
        $product->meta_img = !empty($validated['meta_img']) ? $validated['meta_img'] : $product->thumbnail_img;

        // Shipping
        if ($hasCol('cash_on_delivery')) {
            $product->cash_on_delivery = array_key_exists('cash_on_delivery', $validated) ? ($validated['cash_on_delivery'] ? 1 : 0) : 1;
        }
        $shippingType = $validated['shipping_type'] ?? 'free';
        if ($hasCol('shipping_type')) {
            $product->shipping_type = $shippingType;
        }
        if ($hasCol('shipping_cost')) {
            $product->shipping_cost = $shippingType === 'flat_rate' ? (float) ($validated['shipping_cost'] ?? 0) : 0;
        }
        if ($hasCol('is_quantity_multiplied')) {
            $product->is_quantity_multiplied = !empty($validated['is_quantity_multiplied']) ? 1 : 0;
        }
        if ($hasCol('est_shipping_days')) {
            $product->est_shipping_days = $validated['est_shipping_days'] ?? null;
        }

        // Warranty & Frequently Bought
        if ($hasCol('has_warranty')) {
            $product->has_warranty = !empty($validated['has_warranty']) ? 1 : 0;
        }
        if ($hasCol('warranty_id')) {
            $product->warranty_id = !empty($validated['has_warranty']) ? ($validated['warranty_id'] ?? null) : null;
        }
        if ($hasCol('warranty_note_id')) {
            $product->warranty_note_id = !empty($validated['has_warranty']) ? ($validated['warranty_note_id'] ?? null) : null;
        }
        if ($hasCol('frequently_bought_selection_type')) {
            $product->frequently_bought_selection_type = $validated['frequently_bought_selection_type'] ?? 'product';
        }
        if ($hasCol('tax_exempt')) {
            $product->tax_exempt = !empty($validated['tax_exempt']) ? 1 : 0;
        }
        if ($hasCol('seller_featured') && array_key_exists('featured', $validated)) {
            $product->seller_featured = !empty($validated['featured']) ? 1 : 0;
        }
        if (array_key_exists('published', $validated)) {
            $product->published = $validated['published'] ? 1 : 0;
        } elseif ($isCreate) {
            $product->published = 1;
        }

        $product->save();

        // Sync Categories
        $catIds = array_values(array_unique(array_merge([$validated['category_id']], $validated['category_ids'] ?? [])));
        $product->categories()->sync($catIds);

        // Sync Stocks / Variants (in-place upsert preserving stock IDs & wholesale tiers)
        $coreService->syncVariantsAndWholesale(
            $product,
            $validated,
            $isCreate || $request->has('variants'),
            false,
            null,
            'SKU-'
        );

        // Sync Taxes
        if (Schema::hasTable('product_taxes')) {
            $product->taxes()->delete();
            foreach ($validated['taxes'] ?? [] as $t) {
                ProductTax::create([
                    'product_id' => $product->id,
                    'tax_id' => (int) $t['tax_id'],
                    'tax' => (float) ($t['tax'] ?? 0),
                    'tax_type' => $t['tax_type'] ?? 'amount',
                ]);
            }
        }

        // Sync Frequently Bought
        if (Schema::hasTable('frequently_bought_products')) {
            FrequentlyBoughtProduct::where('product_id', $product->id)->delete();
            $fqType = $validated['frequently_bought_selection_type'] ?? 'product';
            if ($fqType === 'product' && !empty($validated['fq_bought_product_ids'])) {
                foreach (array_unique($validated['fq_bought_product_ids']) as $fqId) {
                    FrequentlyBoughtProduct::insert([
                        'product_id' => $product->id,
                        'frequently_bought_product_id' => (int) $fqId,
                    ]);
                }
            } elseif ($fqType === 'category' && !empty($validated['fq_bought_product_category_id'])) {
                FrequentlyBoughtProduct::insert([
                    'product_id' => $product->id,
                    'category_id' => (int) $validated['fq_bought_product_category_id'],
                ]);
            }
        }

        ProductTranslation::updateOrCreate(
            ['product_id' => $product->id, 'lang' => 'en'],
            ['name' => $product->name, 'unit' => $product->unit, 'description' => $product->description]
        );
    }

    public function storeProduct(Request $request)
    {
        $validated = $this->validateProductPayload($request);
        $product = DB::transaction(function () use ($validated, $request) {
            $product = new Product();
            $this->applyProductFields($product, $validated, $request, true);
            return $product;
        });

        return $this->successResponse($product, translate('Product created successfully.'), 201);
    }

    public function updateProduct(int $id, Request $request)
    {
        $product = Product::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $validated = $this->validateProductPayload($request);

        DB::transaction(function () use ($product, $validated, $request) {
            $this->applyProductFields($product, $validated, $request, false);
        });

        return $this->successResponse($product->fresh(), translate('Product updated successfully.'));
    }

    public function bulkProductAction(Request $request)
    {
        $validated = $request->validate([
            'action' => ['required', 'in:publish,unpublish,delete'],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $uid = $request->user()->id;
        $products = Product::where('user_id', $uid)->whereIn('id', $validated['ids'])->get();
        $count = $products->count();

        if ($validated['action'] === 'delete') {
            $core = app(\App\Services\ProductCoreService::class);
            $summary = ['deleted' => 0, 'archived' => 0];
            foreach ($products as $p) {
                $res = $core->deleteOrArchive($p);
                $summary[$res['action'] === 'archived' ? 'archived' : 'deleted']++;
            }
            return $this->successResponse(array_merge(['count' => $count], $summary), translate('Bulk action applied successfully.'));
        }

        DB::transaction(function () use ($products, $validated) {
            $published = $validated['action'] === 'publish' ? 1 : 0;
            Product::whereIn('id', $products->pluck('id'))->update(['published' => $published]);
        });

        return $this->successResponse(['count' => $count], translate('Bulk action applied successfully.'));
    }

    public function deleteProduct(int $id, Request $request)
    {
        $product = Product::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $result = app(\App\Services\ProductCoreService::class)->deleteOrArchive($product);

        return $this->successResponse($result, $result['message']);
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
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q
                ->where('code', 'like', "%{$s}%")
                ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")));
        }

        $perPage = min(50, max(10, (int) $request->get('per_page', 30)));
        $orders = $query->latest()->paginate($perPage);
        $items = $orders->getCollection()->map(fn ($o) => [
            'id' => $o->id,
            'code' => $o->code,
            'customer_name' => $o->user?->name ?? 'Guest',
            'customer_email' => $o->user?->email ?? null,
            'date' => date('Y-m-d H:i', (int) $o->date),
            'items_count' => (int) $o->order_details_count,
            'grand_total' => (float) $o->grand_total,
            'grand_total_formatted' => single_price((float) $o->grand_total),
            'payment_type' => $o->payment_type ?: 'cash_on_delivery',
            'payment_status' => $o->payment_status ?: 'unpaid',
            'delivery_status' => $o->delivery_status ?: 'pending',
            'tracking_code' => $o->tracking_code,
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($o, $request->user()),
        ])->values();

        return $this->paginatedResponse($orders, $items);
    }

    public function orderDetail(int $id, Request $request)
    {
        $order = Order::with(['user', 'orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('id', $id)
            ->where('seller_id', $request->user()->id)
            ->firstOrFail();

        $subtotal = (float) $order->orderDetails->sum('price');
        $tax = (float) $order->orderDetails->sum('tax');
        $shipping = (float) $order->orderDetails->sum('shipping_cost');
        $discount = (float) ($order->coupon_discount ?? 0);

        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'customer_name' => $order->user?->name ?? 'Guest',
            'customer_email' => $order->user?->email,
            'customer_phone' => $order->user?->phone,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'payment_type' => $order->payment_type ?: 'cash_on_delivery',
            'payment_status' => $order->payment_status ?: 'unpaid',
            'delivery_status' => $order->delivery_status ?: 'pending',
            'tracking_code' => $order->tracking_code,
            'shipping_address' => json_decode((string) $order->shipping_address, true),
            'subtotal_formatted' => single_price($subtotal),
            'tax_formatted' => single_price($tax),
            'shipping_cost_formatted' => single_price($shipping),
            'coupon_discount_formatted' => single_price($discount),
            'grand_total' => (float) $order->grand_total,
            'grand_total_formatted' => single_price((float) $order->grand_total),
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($order, $request->user()),
            'items' => $order->orderDetails->map(fn ($d) => [
                'id' => $d->id,
                'product_id' => $d->product_id,
                'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                'product_slug' => $d->product?->slug,
                'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : null,
                'variation' => $d->variation ?: null,
                'quantity' => (int) $d->quantity,
                'price' => (float) $d->price,
                'price_formatted' => single_price((float) $d->price),
                'tax_formatted' => single_price((float) ($d->tax ?? 0)),
                'shipping_formatted' => single_price((float) ($d->shipping_cost ?? 0)),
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
                $previousStatus = $d->delivery_status;
                $d->delivery_status = $validated['delivery_status'];
                $d->save();
                if ($validated['delivery_status'] === 'cancelled') {
                    product_restock($d, $previousStatus);
                }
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
        $commissions = CommissionHistory::with('order')
            ->where('seller_id', $user->id)
            ->latest()
            ->limit(100)
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'order_id' => $c->order_id,
                'order_code' => $c->order?->code ?? ('#' . $c->order_id),
                'admin_commission' => (float) $c->admin_commission,
                'admin_commission_formatted' => single_price((float) $c->admin_commission),
                'seller_earning' => (float) $c->seller_earning,
                'seller_earning_formatted' => single_price((float) $c->seller_earning),
                'created_at' => optional($c->created_at)->format('Y-m-d H:i'),
            ])
            ->values();

        $payments = Payment::where('seller_id', $user->id)
            ->latest()
            ->limit(100)
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'amount' => (float) $p->amount,
                'amount_formatted' => single_price((float) $p->amount),
                'payment_method' => $p->payment_method ?: 'bank_transfer',
                'txn_code' => $p->txn_code ?: '',
                'payment_details' => $p->payment_details ?: '',
                'created_at' => optional($p->created_at)->format('Y-m-d H:i'),
            ])
            ->values();

        $requests = SellerWithdrawRequest::where('user_id', $user->id)
            ->latest()
            ->limit(100)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'amount' => (float) $r->amount,
                'amount_formatted' => single_price((float) $r->amount),
                'status' => (int) $r->status,
                'message' => $r->message ?: '',
                'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
            ])
            ->values();

        $balance = (float) ($shop?->admin_to_pay ?? 0);
        $totalEarned = (float) CommissionHistory::where('seller_id', $user->id)->sum('seller_earning');
        $totalCommission = (float) CommissionHistory::where('seller_id', $user->id)->sum('admin_commission');
        $pendingWithdrawals = (float) SellerWithdrawRequest::where('user_id', $user->id)->where('status', 0)->sum('amount');

        return $this->successResponse([
            'balance' => round($balance, 2),
            'balance_formatted' => single_price($balance),
            'available_balance' => round($balance, 2),
            'available_balance_formatted' => single_price($balance),
            'total_earned' => round($totalEarned, 2),
            'total_earned_formatted' => single_price($totalEarned),
            'total_commission' => round($totalCommission, 2),
            'total_commission_formatted' => single_price($totalCommission),
            'pending_withdrawals' => round($pendingWithdrawals, 2),
            'pending_withdrawals_formatted' => single_price($pendingWithdrawals),
            'bank_configured' => !empty($shop?->bank_name) && !empty($shop?->bank_acc_no),
            'bank_summary' => $shop && $shop->bank_name ? [
                'bank_name' => $shop->bank_name,
                'bank_acc_name' => $shop->bank_acc_name,
                'bank_acc_no' => $shop->bank_acc_no,
                'bank_routing_no' => $shop->bank_routing_no,
            ] : null,
            'requests' => $requests,
            'commissions' => $commissions,
            'payments' => $payments,
        ]);
    }

    public function withdrawals(Request $request)
    {
        return $this->earnings($request);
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

    public function cancelWithdrawal(int $id, Request $request)
    {
        $wr = SellerWithdrawRequest::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();
        if ((int) $wr->status !== 0) {
            return $this->errorResponse(translate('Only pending withdrawal requests can be cancelled.'), 422);
        }
        $wr->delete();
        return $this->successResponse(null, translate('Pending withdrawal request cancelled.'));
    }

    public function reviews(Request $request)
    {
        $productIds = Product::where('user_id', $request->user()->id)->pluck('id');
        $reviews = Review::with(['user', 'product.product_translations', 'product.thumbnail'])
            ->whereIn('product_id', $productIds)
            ->latest()
            ->paginate(30);

        $items = $reviews->getCollection()->map(fn ($r) => [
            'id' => $r->id,
            'product_id' => $r->product_id,
            'product_name' => $r->product?->getTranslation('name') ?? 'Product',
            'product_slug' => $r->product?->slug,
            'product_thumbnail' => $r->product?->thumbnail_img ? uploaded_asset($r->product->thumbnail_img) : null,
            'customer_name' => $r->user?->name ?? 'Customer',
            'customer_email' => $r->user?->email ?? null,
            'rating' => (int) $r->rating,
            'comment' => $r->comment,
            'status' => (bool) $r->status,
            'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
        ])->values();

        return $this->paginatedResponse($reviews, $items);
    }

    public function queries(Request $request)
    {
        $queries = ProductQuery::with(['user', 'product.product_translations', 'product.thumbnail'])
            ->where('seller_id', $request->user()->id)
            ->latest()
            ->paginate(30);

        $items = $queries->getCollection()->map(fn ($q) => [
            'id' => $q->id,
            'product_id' => $q->product_id,
            'product_name' => $q->product?->getTranslation('name') ?? 'Product',
            'product_slug' => $q->product?->slug,
            'product_thumbnail' => $q->product?->thumbnail_img ? uploaded_asset($q->product->thumbnail_img) : null,
            'customer_name' => $q->user?->name ?? 'Customer',
            'customer_email' => $q->user?->email ?? null,
            'question' => $q->question,
            'reply' => $q->reply,
            'created_at' => optional($q->created_at)->format('Y-m-d H:i'),
        ])->values();

        return $this->paginatedResponse($queries, $items);
    }

    public function replyQuery(int $id, Request $request)
    {
        $q = ProductQuery::where('id', $id)->where('seller_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate(['reply' => ['required', 'string', 'max:2000']]);
        $q->reply = $validated['reply'];
        $q->save();
        return $this->successResponse($q, translate('Reply saved successfully.'));
    }

    private function formatCoupon(Coupon $c): array
    {
        $details = json_decode((string) $c->details, true);
        $minBuy = 0;
        $maxDiscount = 0;
        $productIds = [];
        if (is_array($details)) {
            if ($c->type === 'product_base') {
                foreach ($details as $row) {
                    if (is_array($row) && !empty($row['product_id'])) {
                        $productIds[] = (int) $row['product_id'];
                    }
                }
            } else {
                $minBuy = (float) ($details['min_buy'] ?? 0);
                $maxDiscount = (float) ($details['max_discount'] ?? 0);
            }
        }

        return [
            'id' => $c->id,
            'type' => $c->type ?: 'cart_base',
            'code' => $c->code,
            'discount' => (float) $c->discount,
            'discount_type' => $c->discount_type ?: 'percent',
            'start_date' => $c->start_date ? date('Y-m-d', (int) $c->start_date) : '',
            'end_date' => $c->end_date ? date('Y-m-d', (int) $c->end_date) : '',
            'min_buy' => $minBuy,
            'max_discount' => $maxDiscount,
            'product_ids' => array_values(array_unique($productIds)),
            'status' => (bool) ($c->status ?? 1),
            'created_at' => optional($c->created_at)->format('Y-m-d'),
        ];
    }

    public function coupons(Request $request)
    {
        $coupons = Coupon::where('user_id', $request->user()->id)->latest()->paginate(30);
        $items = $coupons->getCollection()->map(fn ($c) => $this->formatCoupon($c))->values();
        return $this->paginatedResponse($coupons, $items);
    }

    public function storeCoupon(Request $request)
    {
        $validated = $request->validate([
            'type' => ['nullable', 'in:cart_base,product_base'],
            'code' => ['required', 'string', 'max:80', 'unique:coupons,code'],
            'discount' => ['required', 'numeric', 'min:0.01'],
            'discount_type' => ['required', 'in:amount,percent'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'min_buy' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'product_ids' => ['nullable', 'array'],
            'product_ids.*' => ['integer'],
            'status' => ['nullable', 'boolean'],
        ]);

        $type = $validated['type'] ?? 'cart_base';
        $coupon = new Coupon();
        $coupon->user_id = $request->user()->id;
        $coupon->type = $type;
        $coupon->code = strtoupper(trim($validated['code']));
        $coupon->discount = $validated['discount'];
        $coupon->discount_type = $validated['discount_type'];
        $coupon->start_date = strtotime($validated['start_date']);
        $coupon->end_date = strtotime($validated['end_date'] . ' 23:59:59');
        $coupon->status = array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1;

        if ($type === 'product_base') {
            $ownedIds = Product::where('user_id', $request->user()->id)
                ->whereIn('id', $validated['product_ids'] ?? [])
                ->pluck('id')
                ->all();
            $coupon->details = json_encode(array_map(fn ($pid) => ['product_id' => (string) $pid], $ownedIds));
        } else {
            $coupon->details = json_encode([
                'min_buy' => (string) ($validated['min_buy'] ?? 0),
                'max_discount' => (string) ($validated['max_discount'] ?? 0),
            ]);
        }
        $coupon->save();

        return $this->successResponse($this->formatCoupon($coupon), translate('Coupon created successfully.'), 201);
    }

    public function updateCoupon(int $id, Request $request)
    {
        $coupon = Coupon::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'type' => ['nullable', 'in:cart_base,product_base'],
            'code' => ['required', 'string', 'max:80', Rule::unique('coupons', 'code')->ignore($coupon->id)],
            'discount' => ['required', 'numeric', 'min:0.01'],
            'discount_type' => ['required', 'in:amount,percent'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'min_buy' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'product_ids' => ['nullable', 'array'],
            'product_ids.*' => ['integer'],
            'status' => ['nullable', 'boolean'],
        ]);

        $type = $validated['type'] ?? $coupon->type ?? 'cart_base';
        $coupon->type = $type;
        $coupon->code = strtoupper(trim($validated['code']));
        $coupon->discount = $validated['discount'];
        $coupon->discount_type = $validated['discount_type'];
        $coupon->start_date = strtotime($validated['start_date']);
        $coupon->end_date = strtotime($validated['end_date'] . ' 23:59:59');
        if (array_key_exists('status', $validated)) {
            $coupon->status = $validated['status'] ? 1 : 0;
        }
        if ($type === 'product_base') {
            $ownedIds = Product::where('user_id', $request->user()->id)
                ->whereIn('id', $validated['product_ids'] ?? [])
                ->pluck('id')
                ->all();
            $coupon->details = json_encode(array_map(fn ($pid) => ['product_id' => (string) $pid], $ownedIds));
        } else {
            $coupon->details = json_encode([
                'min_buy' => (string) ($validated['min_buy'] ?? 0),
                'max_discount' => (string) ($validated['max_discount'] ?? 0),
            ]);
        }
        $coupon->save();

        return $this->successResponse($this->formatCoupon($coupon), translate('Coupon updated successfully.'));
    }

    public function toggleCouponStatus(int $id, Request $request)
    {
        $coupon = Coupon::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail();
        $coupon->status = $coupon->status ? 0 : 1;
        $coupon->save();
        return $this->successResponse($this->formatCoupon($coupon), translate('Coupon status updated.'));
    }

    public function deleteCoupon(int $id, Request $request)
    {
        Coupon::where('id', $id)->where('user_id', $request->user()->id)->firstOrFail()->delete();
        return $this->successResponse(null, translate('Coupon deleted.'));
    }

    public function shopSettings(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();

        $decodeArr = function (?string $val): array {
            if (!$val) {
                return [];
            }
            $dec = json_decode($val, true);
            if (is_array($dec)) {
                return array_values($dec);
            }
            return array_values(array_filter(array_map('trim', explode(',', $val))));
        };

        $sliderImgCsv = $shop->slider_images ?: $shop->sliders;
        $topBannerImg = $shop->top_banner_image ?: $shop->top_banner;
        $fullBanner1 = $shop->banner_full_width_1_images ?: $shop->banner_full_width_1;
        $halfBanners = $shop->banners_half_width_images ?: $shop->banners_half_width;
        $fullBanner2 = $shop->banner_full_width_2_images ?: $shop->banner_full_width_2;

        return $this->successResponse([
            'id' => $shop->id,
            'name' => $shop->name,
            'slug' => $shop->slug,
            'phone' => $shop->phone ?? '',
            'address' => $shop->address ?? '',
            'logo' => $shop->logo ? (string) $shop->logo : '',
            'logo_url' => $shop->logo ? uploaded_asset($shop->logo) : null,
            'top_banner_image' => $topBannerImg ? (string) $topBannerImg : '',
            'top_banner_files' => $this->resolveUploads($topBannerImg ? (string) $topBannerImg : null),
            'top_banner_link' => $shop->top_banner_link ?? '',
            'slider_images' => $sliderImgCsv ? (string) $sliderImgCsv : '',
            'slider_files' => $this->resolveUploads($sliderImgCsv ? (string) $sliderImgCsv : null),
            'slider_links' => $decodeArr($shop->slider_links),
            'banner_full_width_1_images' => $fullBanner1 ? (string) $fullBanner1 : '',
            'banner_full_width_1_files' => $this->resolveUploads($fullBanner1 ? (string) $fullBanner1 : null),
            'banner_full_width_1_links' => $decodeArr($shop->banner_full_width_1_links),
            'banners_half_width_images' => $halfBanners ? (string) $halfBanners : '',
            'banners_half_width_files' => $this->resolveUploads($halfBanners ? (string) $halfBanners : null),
            'banners_half_width_links' => $decodeArr($shop->banners_half_width_links),
            'banner_full_width_2_images' => $fullBanner2 ? (string) $fullBanner2 : '',
            'banner_full_width_2_files' => $this->resolveUploads($fullBanner2 ? (string) $fullBanner2 : null),
            'banner_full_width_2_links' => $decodeArr($shop->banner_full_width_2_links),
            'meta_title' => $shop->meta_title ?? '',
            'meta_description' => $shop->meta_description ?? '',
            'facebook' => $shop->facebook ?? '',
            'instagram' => $shop->instagram ?? '',
            'twitter' => $shop->twitter ?? '',
            'youtube' => $shop->youtube ?? '',
            'shipping_cost' => (float) ($shop->shipping_cost ?? 0),
            'cash_on_delivery_status' => (bool) ($shop->cash_on_delivery_status ?? false),
            'bank_payment_status' => (bool) ($shop->bank_payment_status ?? false),
            'delivery_pickup_latitude' => $shop->delivery_pickup_latitude !== null ? (string) $shop->delivery_pickup_latitude : '',
            'delivery_pickup_longitude' => $shop->delivery_pickup_longitude !== null ? (string) $shop->delivery_pickup_longitude : '',
            'bank_name' => $shop->bank_name ?? '',
            'bank_acc_name' => $shop->bank_acc_name ?? '',
            'bank_acc_no' => $shop->bank_acc_no ?? '',
            'bank_routing_no' => $shop->bank_routing_no !== null ? (string) $shop->bank_routing_no : '',
            'verification_status' => (bool) $shop->verification_status,
            'commission_percentage' => (float) ($shop->commission_percentage ?? 0),
        ]);
    }

    public function updateShopSettings(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:200'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:500'],
            'logo' => ['nullable'],
            'top_banner_image' => ['nullable', 'string', 'max:255'],
            'top_banner_link' => ['nullable', 'string', 'max:500'],
            'slider_images' => ['nullable', 'string'],
            'slider_links' => ['nullable', 'array'],
            'banner_full_width_1_images' => ['nullable', 'string'],
            'banner_full_width_1_links' => ['nullable', 'array'],
            'banners_half_width_images' => ['nullable', 'string'],
            'banners_half_width_links' => ['nullable', 'array'],
            'banner_full_width_2_images' => ['nullable', 'string'],
            'banner_full_width_2_links' => ['nullable', 'array'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
            'facebook' => ['nullable', 'string', 'max:255'],
            'instagram' => ['nullable', 'string', 'max:255'],
            'twitter' => ['nullable', 'string', 'max:255'],
            'youtube' => ['nullable', 'string', 'max:255'],
            'shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'cash_on_delivery_status' => ['nullable', 'boolean'],
            'bank_payment_status' => ['nullable', 'boolean'],
            'delivery_pickup_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'delivery_pickup_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'bank_name' => ['nullable', 'string', 'max:200'],
            'bank_acc_name' => ['nullable', 'string', 'max:200'],
            'bank_acc_no' => ['nullable', 'string', 'max:80'],
            'bank_routing_no' => ['nullable', 'string', 'max:50'],
        ]);

        $shop->name = $validated['name'];
        $shop->phone = $validated['phone'] ?? null;
        $shop->address = $validated['address'] ?? null;
        if (array_key_exists('logo', $validated)) {
            $shop->logo = $validated['logo'] ? (string) $validated['logo'] : null;
        }
        if (array_key_exists('top_banner_image', $validated)) {
            $shop->top_banner_image = $validated['top_banner_image'] ?: null;
            $shop->top_banner = $validated['top_banner_image'] ?: null;
        }
        if (array_key_exists('top_banner_link', $validated)) {
            $shop->top_banner_link = $validated['top_banner_link'] ?: null;
        }
        if (array_key_exists('slider_images', $validated)) {
            $shop->slider_images = $validated['slider_images'] ?: null;
            $shop->sliders = $validated['slider_images'] ?: null;
        }
        if (array_key_exists('slider_links', $validated)) {
            $shop->slider_links = json_encode(array_values($validated['slider_links'] ?? []));
        }
        if (array_key_exists('banner_full_width_1_images', $validated)) {
            $shop->banner_full_width_1_images = $validated['banner_full_width_1_images'] ?: null;
            $shop->banner_full_width_1 = $validated['banner_full_width_1_images'] ?: null;
        }
        if (array_key_exists('banner_full_width_1_links', $validated)) {
            $shop->banner_full_width_1_links = json_encode(array_values($validated['banner_full_width_1_links'] ?? []));
        }
        if (array_key_exists('banners_half_width_images', $validated)) {
            $shop->banners_half_width_images = $validated['banners_half_width_images'] ?: null;
            $shop->banners_half_width = $validated['banners_half_width_images'] ?: null;
        }
        if (array_key_exists('banners_half_width_links', $validated)) {
            $shop->banners_half_width_links = json_encode(array_values($validated['banners_half_width_links'] ?? []));
        }
        if (array_key_exists('banner_full_width_2_images', $validated)) {
            $shop->banner_full_width_2_images = $validated['banner_full_width_2_images'] ?: null;
            $shop->banner_full_width_2 = $validated['banner_full_width_2_images'] ?: null;
        }
        if (array_key_exists('banner_full_width_2_links', $validated)) {
            $shop->banner_full_width_2_links = json_encode(array_values($validated['banner_full_width_2_links'] ?? []));
        }
        $shop->meta_title = $validated['meta_title'] ?? null;
        $shop->meta_description = $validated['meta_description'] ?? null;
        $shop->facebook = $validated['facebook'] ?? null;
        $shop->instagram = $validated['instagram'] ?? null;
        $shop->twitter = $validated['twitter'] ?? null;
        $shop->youtube = $validated['youtube'] ?? null;
        if (array_key_exists('shipping_cost', $validated)) {
            $shop->shipping_cost = (float) ($validated['shipping_cost'] ?? 0);
        }
        if (array_key_exists('cash_on_delivery_status', $validated)) {
            $shop->cash_on_delivery_status = $validated['cash_on_delivery_status'] ? 1 : 0;
        }
        if (array_key_exists('bank_payment_status', $validated)) {
            $shop->bank_payment_status = $validated['bank_payment_status'] ? 1 : 0;
        }
        if (array_key_exists('delivery_pickup_latitude', $validated)) {
            $shop->delivery_pickup_latitude = $validated['delivery_pickup_latitude'] !== null && $validated['delivery_pickup_latitude'] !== '' ? (float) $validated['delivery_pickup_latitude'] : null;
        }
        if (array_key_exists('delivery_pickup_longitude', $validated)) {
            $shop->delivery_pickup_longitude = $validated['delivery_pickup_longitude'] !== null && $validated['delivery_pickup_longitude'] !== '' ? (float) $validated['delivery_pickup_longitude'] : null;
        }
        if (array_key_exists('bank_name', $validated)) {
            $shop->bank_name = $validated['bank_name'];
        }
        if (array_key_exists('bank_acc_name', $validated)) {
            $shop->bank_acc_name = $validated['bank_acc_name'];
        }
        if (array_key_exists('bank_acc_no', $validated)) {
            $shop->bank_acc_no = $validated['bank_acc_no'];
        }
        if (array_key_exists('bank_routing_no', $validated)) {
            $rawRouting = trim((string) ($validated['bank_routing_no'] ?? ''));
            $shop->bank_routing_no = $rawRouting !== '' && is_numeric($rawRouting) ? (int) $rawRouting : null;
        }

        $shop->save();

        return $this->successResponse($shop->fresh(), translate('Shop settings updated successfully.'));
    }
}
