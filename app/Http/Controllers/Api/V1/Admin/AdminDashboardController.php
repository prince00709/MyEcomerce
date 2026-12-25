<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CommissionHistory;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\RfqRequest;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\User;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use Illuminate\Http\Request;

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
        $paidOrders = Order::where('payment_status', 'paid')->count();
        $pendingOrders = Order::where('delivery_status', 'pending')->count();
        $deliveredOrders = Order::where('delivery_status', 'delivered')->count();
        $totalCustomers = User::where('user_type', 'customer')->count();
        $newCustomers30d = User::where('user_type', 'customer')->where('created_at', '>=', now()->subDays(30))->count();
        $returningCustomers = (int) Order::select('user_id')->whereNotNull('user_id')->groupBy('user_id')->havingRaw('COUNT(*) > 1')->get()->count();
        $totalSellers = Shop::count();
        $pendingSellers = Shop::where('verification_status', 0)->count();
        $totalProducts = Product::count();
        $activeProducts = Product::where('published', 1)->where('approved', 1)->count();
        $pendingProducts = Product::where('approved', 0)->count();
        $wholesaleCount = Product::where('wholesale_product', 1)->count();
        $outOfStockCount = Product::where('current_stock', '<=', 0)->count();
        $lowStockCount = Product::where('current_stock', '>', 0)->where('current_stock', '<=', 5)->count();
        $approvedB2B = User::where('account_type', 'business')->where('b2b_status', 'approved')->count();
        $pendingB2B = User::where('account_type', 'business')->where('b2b_status', 'pending')->count();
        $pendingRfqs = RfqRequest::where('status', 'pending')->count();
        $quotedRfqs = RfqRequest::where('status', 'quoted')->count();
        $pendingWithdrawals = SellerWithdrawRequest::where('status', 0)->count();
        $vehicleMakesCount = VehicleMake::count();
        $vehicleModelsCount = VehicleModel::count();

        $revenueChart = [];
        for ($i = 5; $i >= 0; $i--) {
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
            ->map(fn ($r) => ['status' => $r->delivery_status ?: 'pending', 'total' => (int) $r->total]);

        $recentOrders = Order::with('user')->latest()->limit(8)->get()->map(fn ($o) => [
            'id' => $o->id,
            'code' => $o->code,
            'customer_name' => $o->user?->name ?? 'Guest',
            'date' => date('Y-m-d H:i', (int) $o->date),
            'grand_total' => (float) $o->grand_total,
            'grand_total_formatted' => single_price((float) $o->grand_total),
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
                'total_orders' => $totalOrders,
                'paid_orders' => $paidOrders,
                'pending_orders' => $pendingOrders,
                'delivered_orders' => $deliveredOrders,
                'total_customers' => $totalCustomers,
                'new_customers_30d' => $newCustomers30d,
                'returning_customers' => $returningCustomers,
                'total_sellers' => $totalSellers,
                'pending_sellers' => $pendingSellers,
                'total_products' => $totalProducts,
                'active_products' => $activeProducts,
                'pending_products' => $pendingProducts,
                'wholesale_count' => $wholesaleCount,
                'out_of_stock_count' => $outOfStockCount,
                'low_stock_count' => $lowStockCount,
                'total_categories' => Category::count(),
                'total_brands' => Brand::count(),
                'vehicle_makes_count' => $vehicleMakesCount,
                'vehicle_models_count' => $vehicleModelsCount,
                'approved_b2b' => $approvedB2B,
                'pending_b2b' => $pendingB2B,
                'pending_rfqs' => $pendingRfqs,
                'quoted_rfqs' => $quotedRfqs,
                'pending_withdrawals' => $pendingWithdrawals,
            ],
            'revenue_chart' => $revenueChart,
            'order_statuses' => $orderStatuses,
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
            ->map(fn ($p) => ['id' => $p->id, 'name' => $p->getTranslation('name'), 'oem_number' => $p->oem_number, 'stock' => (int) $p->current_stock]);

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
