<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CommissionHistory;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Review;
use App\Models\RfqRequest;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminDashboardController extends Controller
{
    use ApiResponseTrait;

    public function overview()
    {
        $totalRevenue = (float) Order::where('delivery_status', '!=', 'cancelled')->sum('grand_total');
        $todayRevenue = (float) Order::where('delivery_status', '!=', 'cancelled')->whereDate('created_at', today())->sum('grand_total');
        $todayOrders = Order::whereDate('created_at', today())->count();
        $monthlyRevenue = (float) Order::where('delivery_status', '!=', 'cancelled')->whereBetween('created_at', [now()->startOfMonth(), now()->endOfMonth()])->sum('grand_total');
        $totalOrders = Order::count();
        $validOrdersCount = max(1, Order::where('delivery_status', '!=', 'cancelled')->count());
        $avgOrderValue = $totalOrders > 0 ? round($totalRevenue / $validOrdersCount, 2) : 0.0;
        $paidOrders = Order::where('payment_status', 'paid')->count();
        $pendingOrders = Order::where('delivery_status', 'pending')->count();
        $deliveredOrders = Order::where('delivery_status', 'delivered')->count();
        $totalCustomers = User::where('user_type', 'customer')->count();
        $newCustomers30d = User::where('user_type', 'customer')->where('created_at', '>=', now()->subDays(30))->count();
        $returningCustomers = (int) Order::select('user_id')->whereNotNull('user_id')->groupBy('user_id')->havingRaw('COUNT(*) > 1')->get()->count();
        $totalSellers = Shop::count();
        $verifiedSellers = Shop::where('verification_status', 1)->count();
        $pendingSellers = Shop::where('verification_status', 0)->count();
        $totalProducts = Product::count();
        $activeProducts = Product::where('published', 1)->where('approved', 1)->count();
        $pendingProducts = Product::where('approved', 0)->count();
        $wholesaleCount = Product::where('wholesale_product', 1)->count();
        $outOfStockCount = Product::where('current_stock', '<=', 0)->count();
        $lowStockCount = Product::where('current_stock', '>', 0)->where('current_stock', '<=', 5)->count();
        $approvedB2B = User::where('account_type', 'business')->where('b2b_status', 'approved')->count();
        $pendingB2B = User::where('account_type', 'business')->where('b2b_status', 'pending')->count();
        $pendingRfqs = Schema::hasTable('rfq_requests') ? RfqRequest::where('status', 'pending')->count() : 0;
        $quotedRfqs = Schema::hasTable('rfq_requests') ? RfqRequest::where('status', 'quoted')->count() : 0;
        $pendingWithdrawals = Schema::hasTable('seller_withdraw_requests') ? SellerWithdrawRequest::where('status', 0)->count() : 0;
        $pendingReviews = Schema::hasTable('reviews') ? Review::where('status', 0)->count() : 0;
        $pendingRefunds = Schema::hasTable('refund_requests') ? (int) DB::table('refund_requests')->where('refund_status', 0)->count() : 0;
        $activeCoupons = Schema::hasTable('coupons') ? Coupon::where('status', 1)->count() : 0;

        // 12-month revenue, orders, and customer velocity
        $revenueChart = [];
        for ($i = 11; $i >= 0; $i--) {
            $start = now()->subMonths($i)->startOfMonth();
            $end = now()->subMonths($i)->endOfMonth();
            $revenueChart[] = [
                'month' => $start->format('M Y'),
                'revenue' => round((float) Order::where('delivery_status', '!=', 'cancelled')->whereBetween('created_at', [$start, $end])->sum('grand_total'), 2),
                'orders' => Order::whereBetween('created_at', [$start, $end])->count(),
                'customers' => User::where('user_type', 'customer')->whereBetween('created_at', [$start, $end])->count(),
            ];
        }

        $orderStatuses = Order::selectRaw('delivery_status, COUNT(*) as total')
            ->groupBy('delivery_status')
            ->get()
            ->map(fn ($r) => ['status' => $r->delivery_status ?: 'pending', 'total' => (int) $r->total])
            ->values();

        // Payment method distribution
        $paymentBreakdown = Order::selectRaw("COALESCE(NULLIF(payment_type, ''), 'cash_on_delivery') as method, COUNT(*) as total, SUM(grand_total) as amount")
            ->groupBy('method')
            ->orderByDesc('total')
            ->limit(6)
            ->get()
            ->map(fn ($r) => [
                'name' => $r->method,
                'total' => (int) $r->total,
                'amount' => round((float) $r->amount, 2),
                'amount_formatted' => single_price((float) $r->amount),
            ])
            ->values();

        // Fulfillment channel breakdown (In-house vs Seller, Retail vs Wholesale)
        $inhouseOrders = (int) OrderDetail::whereHas('product', fn ($q) => $q->where('added_by', 'admin'))->distinct('order_id')->count('order_id');
        $sellerOrders = (int) OrderDetail::whereHas('product', fn ($q) => $q->where('added_by', 'seller'))->distinct('order_id')->count('order_id');
        $channelBreakdown = collect([
            ['name' => 'In-House Store', 'total' => $inhouseOrders],
            ['name' => 'Marketplace Sellers', 'total' => $sellerOrders],
            ['name' => 'B2B / Wholesale', 'total' => (int) Order::whereHas('user', fn ($q) => $q->where('account_type', 'business'))->count()],
        ])->filter(fn ($r) => $r['total'] > 0)->values();

        // Top Sellers by revenue
        $topSellers = OrderDetail::query()
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->leftJoin('shops', 'shops.user_id', '=', 'order_details.seller_id')
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->selectRaw("order_details.seller_id, COALESCE(MAX(shops.name), 'In-House Store') as shop_name, COUNT(DISTINCT order_details.order_id) as orders_count, SUM(order_details.price) as revenue")
            ->groupBy('order_details.seller_id')
            ->orderByDesc('revenue')
            ->limit(6)
            ->get()
            ->map(fn ($s) => [
                'id' => (int) $s->seller_id,
                'name' => $s->shop_name,
                'orders' => (int) $s->orders_count,
                'revenue' => round((float) $s->revenue, 2),
                'revenue_formatted' => single_price((float) $s->revenue),
            ])
            ->values();

        // Top Categories by product sales & revenue
        $topCategories = Category::query()
            ->with('category_translations')
            ->leftJoin('products', 'products.category_id', '=', 'categories.id')
            ->selectRaw('categories.id, categories.name, COUNT(products.id) as products_count, COALESCE(SUM(products.num_of_sale), 0) as units, COALESCE(SUM(products.num_of_sale * products.unit_price), 0) as sales')
            ->groupBy('categories.id', 'categories.name')
            ->orderByDesc('sales')
            ->orderByDesc('products_count')
            ->limit(6)
            ->get()
            ->map(fn ($c) => [
                'id' => (int) $c->id,
                'name' => $c->getTranslation('name') ?: $c->name,
                'products' => (int) $c->products_count,
                'units' => (int) $c->units,
                'sales' => round((float) $c->sales, 2),
            ])
            ->values();

        // Top Brands by product count & sales (for Brand Radar)
        $topBrands = Brand::query()
            ->with('brand_translations')
            ->leftJoin('products', 'products.brand_id', '=', 'brands.id')
            ->selectRaw('brands.id, brands.name, COUNT(products.id) as products_count, COALESCE(SUM(products.num_of_sale), 0) as units')
            ->groupBy('brands.id', 'brands.name')
            ->orderByDesc('products_count')
            ->limit(6)
            ->get()
            ->map(fn ($b) => [
                'id' => (int) $b->id,
                'name' => $b->getTranslation('name') ?: $b->name,
                'products' => (int) $b->products_count,
                'units' => (int) $b->units,
            ])
            ->values();

        // Top Selling Products leaderboard
        $topProducts = Product::with(['product_translations', 'thumbnail'])
            ->where('published', 1)
            ->orderByDesc('num_of_sale')
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(function ($p) {
                $estRev = (float) $p->num_of_sale * (float) $p->unit_price;
                return [
                    'id' => (int) $p->id,
                    'name' => $p->getTranslation('name') ?: $p->name,
                    'units' => (int) $p->num_of_sale,
                    'stock' => (int) $p->current_stock,
                    'revenue' => round($estRev, 2),
                    'revenue_formatted' => single_price($estRev > 0 ? $estRev : (float) $p->unit_price),
                    'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
                ];
            })
            ->values();

        // Top Customers leaderboard
        $topCustomers = Order::query()
            ->join('users', 'users.id', '=', 'orders.user_id')
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->selectRaw('users.id, users.name, users.email, users.account_type, COUNT(orders.id) as orders_count, SUM(orders.grand_total) as spent')
            ->groupBy('users.id', 'users.name', 'users.email', 'users.account_type')
            ->orderByDesc('spent')
            ->limit(5)
            ->get()
            ->map(fn ($u) => [
                'id' => (int) $u->id,
                'name' => $u->name ?: 'Customer',
                'email' => $u->email ?: '',
                'account_type' => $u->account_type ?: 'retail',
                'orders' => (int) $u->orders_count,
                'spent' => round((float) $u->spent, 2),
                'spent_formatted' => single_price((float) $u->spent),
            ])
            ->values();

        // Low-stock & Out-of-stock Inventory Watchlist
        $inventoryWatchlist = Product::with(['product_translations', 'main_category.category_translations'])
            ->where('current_stock', '<=', 5)
            ->orderBy('current_stock')
            ->limit(6)
            ->get()
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'name' => $p->getTranslation('name') ?: $p->name,
                'category' => $p->main_category?->getTranslation('name') ?? 'General',
                'stock' => (int) $p->current_stock,
                'price_formatted' => single_price((float) $p->unit_price),
            ])
            ->values();

        $recentOrders = Order::with('user')->latest()->limit(15)->get()->map(fn ($o) => [
            'id' => $o->id,
            'code' => $o->code,
            'customer_name' => $o->user?->name ?? 'Guest',
            'date' => date('Y-m-d H:i', (int) $o->date),
            'grand_total' => (float) $o->grand_total,
            'grand_total_formatted' => single_price((float) $o->grand_total),
            'payment_type' => $o->payment_type ?: 'cash_on_delivery',
            'payment_status' => $o->payment_status,
            'delivery_status' => $o->delivery_status,
        ]);

        return $this->successResponse([
            'kpis' => [
                'total_revenue' => round($totalRevenue, 2),
                'total_revenue_formatted' => single_price($totalRevenue),
                'today_revenue' => round($todayRevenue, 2),
                'today_revenue_formatted' => single_price($todayRevenue),
                'today_orders' => $todayOrders,
                'monthly_revenue' => round($monthlyRevenue, 2),
                'monthly_revenue_formatted' => single_price($monthlyRevenue),
                'avg_order_value' => $avgOrderValue,
                'avg_order_value_formatted' => single_price($avgOrderValue),
                'total_orders' => $totalOrders,
                'paid_orders' => $paidOrders,
                'pending_orders' => $pendingOrders,
                'delivered_orders' => $deliveredOrders,
                'total_customers' => $totalCustomers,
                'new_customers_30d' => $newCustomers30d,
                'returning_customers' => $returningCustomers,
                'total_sellers' => $totalSellers,
                'verified_sellers' => $verifiedSellers,
                'pending_sellers' => $pendingSellers,
                'total_products' => $totalProducts,
                'active_products' => $activeProducts,
                'pending_products' => $pendingProducts,
                'wholesale_count' => $wholesaleCount,
                'out_of_stock_count' => $outOfStockCount,
                'low_stock_count' => $lowStockCount,
                'total_categories' => Category::count(),
                'total_brands' => Brand::count(),
                'approved_b2b' => $approvedB2B,
                'pending_b2b' => $pendingB2B,
                'pending_rfqs' => $pendingRfqs,
                'quoted_rfqs' => $quotedRfqs,
                'pending_withdrawals' => $pendingWithdrawals,
                'pending_reviews' => $pendingReviews,
                'pending_refunds' => $pendingRefunds,
                'active_coupons' => $activeCoupons,
            ],
            'revenue_chart' => $revenueChart,
            'order_statuses' => $orderStatuses,
            'payment_breakdown' => $paymentBreakdown,
            'channel_breakdown' => $channelBreakdown,
            'top_sellers' => $topSellers,
            'top_categories' => $topCategories,
            'top_brands' => $topBrands,
            'top_products' => $topProducts,
            'top_customers' => $topCustomers,
            'inventory_watchlist' => $inventoryWatchlist,
            'recent_orders' => $recentOrders,
        ]);
    }

    public function reports(Request $request)
    {
        $inhouseSales = Product::where('added_by', 'admin')->orderByDesc('num_of_sale')->limit(15)->get()
            ->map(fn ($p) => ['id' => $p->id, 'name' => $p->getTranslation('name'), 'num_of_sale' => (int) $p->num_of_sale, 'stock' => (int) $p->current_stock, 'price' => (float) $p->unit_price]);

        $sellerSales = Product::where('added_by', 'seller')->orderByDesc('num_of_sale')->limit(15)->get()
            ->map(fn ($p) => ['id' => $p->id, 'name' => $p->getTranslation('name'), 'num_of_sale' => (int) $p->num_of_sale, 'stock' => (int) $p->current_stock, 'price' => (float) $p->unit_price]);

        $lowStock = Product::with('product_translations')->where('current_stock', '<=', 5)->orderBy('current_stock')->limit(20)->get()
            ->map(fn ($p) => ['id' => $p->id, 'name' => $p->getTranslation('name'), 'stock' => (int) $p->current_stock]);

        $commissions = CommissionHistory::latest()->limit(20)->get();
        $payouts = Payment::latest()->limit(20)->get();

        return $this->successResponse([
            'inhouse_sales' => $inhouseSales,
            'seller_sales' => $sellerSales,
            'low_stock' => $lowStock,
            'commissions' => $commissions,
            'payouts' => $payouts,
            'total_commission' => round((float) CommissionHistory::sum('admin_commission'), 2),
            'total_payouts' => round((float) Payment::sum('amount'), 2),
        ]);
    }
}
