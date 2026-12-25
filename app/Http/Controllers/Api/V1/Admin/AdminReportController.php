<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CommissionHistory;
use App\Models\CustomerPackagePayment;
use App\Models\DeliveryBoyPayment;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Payment;
use App\Models\Product;
use App\Models\RefundRequest;
use App\Models\RfqRequest;
use App\Models\Search;
use App\Models\SellerPackagePayment;
use App\Models\Shop;
use App\Models\User;
use App\Models\Wallet;
use App\Models\Wishlist;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminReportController extends Controller
{
    use ApiResponseTrait;

    private const MONTHS = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
    ];

    /**
     * Lightweight filter metadata (categories, brands, sellers) shared across report tabs.
     */
    public function filtersMeta()
    {
        $categories = Category::orderBy('name')
            ->get(['id', 'name', 'parent_id'])
            ->map(fn ($c) => [
                'id' => (int) $c->id,
                'name' => $c->getTranslation('name') ?: $c->name,
            ]);

        $brands = Brand::orderBy('name')
            ->get(['id', 'name'])
            ->map(fn ($b) => [
                'id' => (int) $b->id,
                'name' => $b->getTranslation('name') ?: $b->name,
            ]);

        $sellers = User::where('user_type', 'seller')
            ->with('shop:id,user_id,name')
            ->orderBy('name')
            ->get(['id', 'name', 'email'])
            ->map(fn ($u) => [
                'id' => (int) $u->id,
                'name' => $u->name,
                'shop_name' => $u->shop?->name,
            ]);

        return $this->successResponse([
            'categories' => $categories,
            'brands' => $brands,
            'sellers' => $sellers,
        ]);
    }

    /**
     * Earning & Payout overview (parity with partshub earning-payout-report + enhanced KPIs).
     */
    public function earningPayout(Request $request)
    {
        $year = (int) $request->input('year', Carbon::now()->year);
        $now = Carbon::now();

        $hasSellerPkg = Schema::hasTable('seller_package_payments') && function_exists('addon_is_activated') && addon_is_activated('seller_subscription');
        $hasCustomerPkg = Schema::hasTable('customer_package_payments');
        $hasRefunds = Schema::hasTable('refund_requests');
        $hasDeliveryPay = Schema::hasTable('delivery_boy_payments');

        // Monthly product sales for selected year
        $productSalesByMonth = Order::where('delivery_status', '!=', 'cancelled')
            ->whereYear('created_at', $year)
            ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(grand_total) as total'), DB::raw('COUNT(*) as orders_count'))
            ->groupBy(DB::raw('MONTH(created_at)'))
            ->get()
            ->keyBy('m');

        $totalProductSale = (float) Order::where('delivery_status', '!=', 'cancelled')->sum('grand_total');

        $sellerSubsByMonth = collect();
        $totalSellerSubs = 0.0;
        if ($hasSellerPkg) {
            $sellerSubsByMonth = SellerPackagePayment::where('approval', 1)
                ->whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(amount) as total'))
                ->groupBy(DB::raw('MONTH(created_at)'))
                ->get()
                ->keyBy('m');
            $totalSellerSubs = (float) SellerPackagePayment::where('approval', 1)->sum('amount');
        }

        $customerSubsByMonth = collect();
        $totalCustomerSubs = 0.0;
        if ($hasCustomerPkg) {
            $customerSubsByMonth = CustomerPackagePayment::where('approval', 1)
                ->whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(amount) as total'))
                ->groupBy(DB::raw('MONTH(created_at)'))
                ->get()
                ->keyBy('m');
            $totalCustomerSubs = (float) CustomerPackagePayment::where('approval', 1)->sum('amount');
        }

        // Payouts by month
        $sellerPayByMonth = Payment::where(function ($q) {
            $q->whereNull('payment_method')->orWhere('payment_method', '!=', 'Seller paid to admin');
        })
            ->whereYear('created_at', $year)
            ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(amount) as total'))
            ->groupBy(DB::raw('MONTH(created_at)'))
            ->get()
            ->keyBy('m');

        $totalSellerPay = (float) Payment::where(function ($q) {
            $q->whereNull('payment_method')->orWhere('payment_method', '!=', 'Seller paid to admin');
        })->sum('amount');

        $refundsByMonth = collect();
        $totalRefunds = 0.0;
        if ($hasRefunds) {
            $refundsByMonth = RefundRequest::where('admin_approval', 1)
                ->whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(refund_amount) as total'))
                ->groupBy(DB::raw('MONTH(created_at)'))
                ->get()
                ->keyBy('m');
            $totalRefunds = (float) RefundRequest::where('admin_approval', 1)->sum('refund_amount');
        }

        $deliveryPayByMonth = collect();
        $totalDeliveryPay = 0.0;
        if ($hasDeliveryPay) {
            $deliveryPayByMonth = DeliveryBoyPayment::whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as m'), DB::raw('SUM(payment) as total'))
                ->groupBy(DB::raw('MONTH(created_at)'))
                ->get()
                ->keyBy('m');
            $totalDeliveryPay = (float) DeliveryBoyPayment::sum('payment');
        }

        $salesStat = [];
        $payoutStat = [];
        foreach (self::MONTHS as $idx => $monthName) {
            $m = $idx + 1;
            $saleTotal = (float) ($productSalesByMonth[$m]->total ?? 0)
                + (float) ($sellerSubsByMonth[$m]->total ?? 0)
                + (float) ($customerSubsByMonth[$m]->total ?? 0);

            $payoutTotal = (float) ($sellerPayByMonth[$m]->total ?? 0)
                + (float) ($refundsByMonth[$m]->total ?? 0)
                + (float) ($deliveryPayByMonth[$m]->total ?? 0);

            $salesStat[] = [
                'month' => $monthName,
                'short' => substr($monthName, 0, 3),
                'total' => round($saleTotal, 2),
                'orders' => (int) ($productSalesByMonth[$m]->orders_count ?? 0),
                'formatted_price' => single_price($saleTotal),
            ];

            $payoutStat[] = [
                'month' => $monthName,
                'short' => substr($monthName, 0, 3),
                'total' => round($payoutTotal, 2),
                'formatted_price' => single_price($payoutTotal),
            ];
        }

        $currentMonthIdx = (int) $now->month - 1;
        $prevMonthIdx = $currentMonthIdx > 0 ? $currentMonthIdx - 1 : null;
        $salesThisMonth = $year === (int) $now->year ? $salesStat[$currentMonthIdx]['total'] : array_sum(array_column($salesStat, 'total'));
        $salesLastMonth = ($year === (int) $now->year && $prevMonthIdx !== null) ? $salesStat[$prevMonthIdx]['total'] : 0.0;
        $salesGrowthPct = $salesLastMonth > 0
            ? round((($salesThisMonth - $salesLastMonth) / $salesLastMonth) * 100, 1)
            : ($salesThisMonth > 0 ? 100.0 : 0.0);

        $payoutThisMonth = $year === (int) $now->year ? $payoutStat[$currentMonthIdx]['total'] : array_sum(array_column($payoutStat, 'total'));

        $totalSalesAlltime = round($totalProductSale + $totalSellerSubs + $totalCustomerSubs, 2);
        $totalPayouts = round($totalSellerPay + $totalRefunds + $totalDeliveryPay, 2);
        $netRetained = round($totalSalesAlltime - $totalPayouts, 2);
        $totalCommission = round((float) CommissionHistory::sum('admin_commission'), 2);

        // Top Categories (strict-mode safe & accurate line-item totals)
        $totalCategories = Category::count();
        $topCategoriesRaw = DB::table('order_details')
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->join('products', 'products.id', '=', 'order_details.product_id')
            ->join('categories', 'categories.id', '=', 'products.category_id')
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->select(
                'categories.id',
                'categories.name',
                DB::raw('SUM(order_details.price + COALESCE(order_details.tax, 0)) as total'),
                DB::raw('SUM(order_details.quantity) as units_sold')
            )
            ->groupBy('categories.id', 'categories.name')
            ->orderByDesc('total')
            ->limit(5)
            ->get();

        $catSum = max((float) $topCategoriesRaw->sum('total'), 1);
        $topCategories = $topCategoriesRaw->map(fn ($row) => [
            'id' => (int) $row->id,
            'name' => $row->name,
            'total' => round((float) $row->total, 2),
            'formatted' => single_price((float) $row->total),
            'units_sold' => (int) $row->units_sold,
            'share_pct' => round(((float) $row->total / $catSum) * 100, 1),
        ])->values();

        // Top Brands
        $totalBrands = Brand::count();
        $topBrandsRaw = DB::table('order_details')
            ->join('orders', 'orders.id', '=', 'order_details.order_id')
            ->join('products', 'products.id', '=', 'order_details.product_id')
            ->join('brands', 'brands.id', '=', 'products.brand_id')
            ->where('orders.delivery_status', '!=', 'cancelled')
            ->select(
                'brands.id',
                'brands.name',
                DB::raw('SUM(order_details.price + COALESCE(order_details.tax, 0)) as total'),
                DB::raw('SUM(order_details.quantity) as units_sold')
            )
            ->groupBy('brands.id', 'brands.name')
            ->orderByDesc('total')
            ->limit(5)
            ->get();

        $brandSum = max((float) $topBrandsRaw->sum('total'), 1);
        $topBrands = $topBrandsRaw->map(fn ($row) => [
            'id' => (int) $row->id,
            'name' => $row->name,
            'total' => round((float) $row->total, 2),
            'formatted' => single_price((float) $row->total),
            'units_sold' => (int) $row->units_sold,
            'share_pct' => round(((float) $row->total / $brandSum) * 100, 1),
        ])->values();

        return $this->successResponse([
            'year' => $year,
            'available_years' => array_values(array_unique([
                (int) $now->year,
                (int) $now->year - 1,
                (int) $now->year - 2,
            ])),
            'total_sales_alltime' => $totalSalesAlltime,
            'total_sales_alltime_formatted' => single_price($totalSalesAlltime),
            'sales_this_month' => round($salesThisMonth, 2),
            'sales_this_month_formatted' => single_price($salesThisMonth),
            'sales_growth_pct' => $salesGrowthPct,
            'total_payouts' => $totalPayouts,
            'total_payouts_formatted' => single_price($totalPayouts),
            'payout_this_month' => round($payoutThisMonth, 2),
            'payout_this_month_formatted' => single_price($payoutThisMonth),
            'net_retained' => $netRetained,
            'net_retained_formatted' => single_price($netRetained),
            'total_commission' => $totalCommission,
            'total_commission_formatted' => single_price($totalCommission),
            'total_categories' => $totalCategories,
            'top_categories' => $topCategories,
            'total_brands' => $totalBrands,
            'top_brands' => $topBrands,
            'sales_stat' => $salesStat,
            'payout_stat' => $payoutStat,
        ]);
    }

    /**
     * Net Sales by Sale Category (ALL | DAY | WEEK | MONTH).
     */
    public function netSales(Request $request)
    {
        $interval = strtoupper((string) $request->input('interval_type', 'ALL'));

        $applyInterval = function ($query) use ($interval) {
            if ($interval === 'DAY' || $interval === 'TODAY') {
                $query->whereDate('created_at', Carbon::today());
            } elseif ($interval === 'WEEK') {
                $query->where('created_at', '>=', Carbon::now()->subDays(7));
            } elseif ($interval === 'MONTH') {
                $query->where('created_at', '>=', Carbon::now()->subDays(30));
            }
            return $query;
        };

        $commission = (float) $applyInterval(CommissionHistory::query())->sum('admin_commission');
        $delivery = (float) $applyInterval(OrderDetail::where('delivery_status', '!=', 'cancelled'))->sum('shipping_cost');
        $grossOrders = (float) $applyInterval(Order::where('delivery_status', '!=', 'cancelled'))->sum('grand_total');
        $productSale = max(0, round($grossOrders - ($commission + $delivery), 2));

        $sellerSub = 0.0;
        if (Schema::hasTable('seller_package_payments')) {
            $sellerSub = (float) $applyInterval(SellerPackagePayment::where('approval', 1))->sum('amount');
        }

        $customerSub = 0.0;
        if (Schema::hasTable('customer_package_payments')) {
            $customerSub = (float) $applyInterval(CustomerPackagePayment::where('approval', 1))->sum('amount');
        }

        $total = round($productSale + $commission + $sellerSub + $customerSub + $delivery, 2);

        return $this->successResponse([
            'interval_type' => $interval,
            'total' => $total,
            'total_formatted' => single_price($total),
            'items' => [
                ['key' => 'product_sale', 'label' => 'Product Sales', 'value' => round($productSale, 2), 'color' => '#1D82FA'],
                ['key' => 'commission', 'label' => 'Commission', 'value' => round($commission, 2), 'color' => '#FE884D'],
                ['key' => 'seller_subscription', 'label' => 'Seller Subscription', 'value' => round($sellerSub, 2), 'color' => '#8F60EE'],
                ['key' => 'customer_subscription', 'label' => 'Customer Subscription', 'value' => round($customerSub, 2), 'color' => '#51CC8A'],
                ['key' => 'delivery', 'label' => 'Delivery', 'value' => round($delivery, 2), 'color' => '#FFC700'],
            ],
        ]);
    }

    /**
     * Payouts by Expense Category (ALL | DAY | WEEK | MONTH).
     */
    public function payoutsBreakdown(Request $request)
    {
        $interval = strtoupper((string) $request->input('interval_type', 'ALL'));

        $applyInterval = function ($query) use ($interval) {
            if ($interval === 'DAY' || $interval === 'TODAY') {
                $query->whereDate('created_at', Carbon::today());
            } elseif ($interval === 'WEEK') {
                $query->where('created_at', '>=', Carbon::now()->subDays(7));
            } elseif ($interval === 'MONTH') {
                $query->where('created_at', '>=', Carbon::now()->subDays(30));
            }
            return $query;
        };

        $sellerPayout = (float) $applyInterval(Payment::where(function ($q) {
            $q->whereNull('payment_method')->orWhere('payment_method', '!=', 'Seller paid to admin');
        }))->sum('amount');

        $productRefund = 0.0;
        if (Schema::hasTable('refund_requests')) {
            $productRefund = (float) $applyInterval(RefundRequest::where('admin_approval', 1))->sum('refund_amount');
        }

        $deliveryBoyPayout = 0.0;
        if (Schema::hasTable('delivery_boy_payments')) {
            $deliveryBoyPayout = (float) $applyInterval(DeliveryBoyPayment::query())->sum('payment');
        }

        $total = round($sellerPayout + $productRefund + $deliveryBoyPayout, 2);

        return $this->successResponse([
            'interval_type' => $interval,
            'total' => $total,
            'total_formatted' => single_price($total),
            'items' => [
                ['key' => 'seller_payout', 'label' => 'Seller Payout', 'value' => round($sellerPayout, 2), 'color' => '#51CC8A'],
                ['key' => 'product_refund', 'label' => 'Product Refund', 'value' => round($productRefund, 2), 'color' => '#F0416C'],
                ['key' => 'delivery_boy_payout', 'label' => 'Delivery Boy', 'value' => round($deliveryBoyPayout, 2), 'color' => '#FFC700'],
            ],
        ]);
    }

    /**
     * Sale Analytics time-series (ALL | TODAY | WEEK | MONTH).
     */
    public function saleAnalytic(Request $request)
    {
        $interval = strtoupper((string) $request->input('interval_type', 'ALL'));
        $year = (int) $request->input('year', Carbon::now()->year);
        $now = Carbon::now();

        $hasSellerPkg = Schema::hasTable('seller_package_payments');
        $hasCustomerPkg = Schema::hasTable('customer_package_payments');

        $series = [];
        if ($interval === 'ALL' || $interval === 'MONTH') {
            $orders = Order::where('delivery_status', '!=', 'cancelled')
                ->whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(grand_total) as total'), DB::raw('COUNT(*) as count'))
                ->groupBy(DB::raw('MONTH(created_at)'))
                ->get()->keyBy('k');

            $sellerSubs = $hasSellerPkg
                ? SellerPackagePayment::where('approval', 1)->whereYear('created_at', $year)
                    ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(amount) as total'))
                    ->groupBy(DB::raw('MONTH(created_at)'))->get()->keyBy('k')
                : collect();

            $customerSubs = $hasCustomerPkg
                ? CustomerPackagePayment::where('approval', 1)->whereYear('created_at', $year)
                    ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(amount) as total'))
                    ->groupBy(DB::raw('MONTH(created_at)'))->get()->keyBy('k')
                : collect();

            foreach (self::MONTHS as $idx => $monthName) {
                $m = $idx + 1;
                $total = (float) ($orders[$m]->total ?? 0)
                    + (float) ($sellerSubs[$m]->total ?? 0)
                    + (float) ($customerSubs[$m]->total ?? 0);
                $series[] = [
                    'time' => substr($monthName, 0, 3),
                    'full_label' => $monthName,
                    'total' => round($total, 2),
                    'orders' => (int) ($orders[$m]->count ?? 0),
                    'highlight' => ($interval === 'MONTH' && $m === (int) $now->month) || $interval === 'ALL',
                ];
            }
        } else {
            // Daily view for current month (TODAY highlights today; WEEK highlights last 7 days)
            $daysInMonth = (int) $now->daysInMonth;
            $orders = Order::where('delivery_status', '!=', 'cancelled')
                ->whereYear('created_at', $now->year)
                ->whereMonth('created_at', $now->month)
                ->select(DB::raw('DAY(created_at) as k'), DB::raw('SUM(grand_total) as total'), DB::raw('COUNT(*) as count'))
                ->groupBy(DB::raw('DAY(created_at)'))
                ->get()->keyBy('k');

            $todayDay = (int) $now->day;
            for ($d = 1; $d <= $daysInMonth; $d++) {
                $highlight = $interval === 'TODAY'
                    ? $d === $todayDay
                    : ($d <= $todayDay && $d > max(0, $todayDay - 7));
                $series[] = [
                    'time' => (string) $d,
                    'full_label' => $now->format('M') . ' ' . $d,
                    'total' => round((float) ($orders[$d]->total ?? 0), 2),
                    'orders' => (int) ($orders[$d]->count ?? 0),
                    'highlight' => $highlight,
                ];
            }
        }

        return $this->successResponse([
            'interval_type' => $interval,
            'total' => round(array_sum(array_column($series, 'total')), 2),
            'series' => $series,
        ]);
    }

    /**
     * Payout Analytics time-series (ALL | TODAY | WEEK | MONTH).
     */
    public function payoutAnalytic(Request $request)
    {
        $interval = strtoupper((string) $request->input('interval_type', 'ALL'));
        $year = (int) $request->input('year', Carbon::now()->year);
        $now = Carbon::now();

        $hasRefunds = Schema::hasTable('refund_requests');
        $hasDeliveryPay = Schema::hasTable('delivery_boy_payments');

        $series = [];
        if ($interval === 'ALL' || $interval === 'MONTH') {
            $payments = Payment::where(function ($q) {
                $q->whereNull('payment_method')->orWhere('payment_method', '!=', 'Seller paid to admin');
            })->whereYear('created_at', $year)
                ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(amount) as total'))
                ->groupBy(DB::raw('MONTH(created_at)'))->get()->keyBy('k');

            $refunds = $hasRefunds
                ? RefundRequest::where('admin_approval', 1)->whereYear('created_at', $year)
                    ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(refund_amount) as total'))
                    ->groupBy(DB::raw('MONTH(created_at)'))->get()->keyBy('k')
                : collect();

            $deliveryPay = $hasDeliveryPay
                ? DeliveryBoyPayment::whereYear('created_at', $year)
                    ->select(DB::raw('MONTH(created_at) as k'), DB::raw('SUM(payment) as total'))
                    ->groupBy(DB::raw('MONTH(created_at)'))->get()->keyBy('k')
                : collect();

            foreach (self::MONTHS as $idx => $monthName) {
                $m = $idx + 1;
                $total = (float) ($payments[$m]->total ?? 0)
                    + (float) ($refunds[$m]->total ?? 0)
                    + (float) ($deliveryPay[$m]->total ?? 0);
                $series[] = [
                    'time' => substr($monthName, 0, 3),
                    'full_label' => $monthName,
                    'total' => round($total, 2),
                    'highlight' => ($interval === 'MONTH' && $m === (int) $now->month) || $interval === 'ALL',
                ];
            }
        } else {
            $daysInMonth = (int) $now->daysInMonth;
            $payments = Payment::where(function ($q) {
                $q->whereNull('payment_method')->orWhere('payment_method', '!=', 'Seller paid to admin');
            })->whereYear('created_at', $now->year)->whereMonth('created_at', $now->month)
                ->select(DB::raw('DAY(created_at) as k'), DB::raw('SUM(amount) as total'))
                ->groupBy(DB::raw('DAY(created_at)'))->get()->keyBy('k');

            $refunds = $hasRefunds
                ? RefundRequest::where('admin_approval', 1)->whereYear('created_at', $now->year)->whereMonth('created_at', $now->month)
                    ->select(DB::raw('DAY(created_at) as k'), DB::raw('SUM(refund_amount) as total'))
                    ->groupBy(DB::raw('DAY(created_at)'))->get()->keyBy('k')
                : collect();

            $todayDay = (int) $now->day;
            for ($d = 1; $d <= $daysInMonth; $d++) {
                $highlight = $interval === 'TODAY'
                    ? $d === $todayDay
                    : ($d <= $todayDay && $d > max(0, $todayDay - 7));
                $series[] = [
                    'time' => (string) $d,
                    'full_label' => $now->format('M') . ' ' . $d,
                    'total' => round((float) ($payments[$d]->total ?? 0) + (float) ($refunds[$d]->total ?? 0), 2),
                    'highlight' => $highlight,
                ];
            }
        }

        return $this->successResponse([
            'interval_type' => $interval,
            'total' => round(array_sum(array_column($series, 'total')), 2),
            'series' => $series,
        ]);
    }

    /**
     * In-House Product Sale Report.
     */
    public function inhouseSales(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Product::with(['main_category:id,name', 'brand:id,name'])
            ->where('added_by', 'admin');

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->category_id);
        }
        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->brand_id);
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhere('oem_number', 'like', "%{$s}%")
                    ->orWhere('slug', 'like', "%{$s}%");
            });
        }

        // Summary KPIs over filtered set
        $summaryRow = (clone $query)->selectRaw('COUNT(*) as total_products, COALESCE(SUM(num_of_sale), 0) as total_units, COALESCE(SUM(num_of_sale * unit_price), 0) as est_revenue, COALESCE(AVG(unit_price), 0) as avg_price')->first();

        $sort = (string) $request->input('sort', 'sales_desc');
        match ($sort) {
            'revenue_desc' => $query->orderByRaw('(num_of_sale * unit_price) DESC'),
            'stock_asc' => $query->orderBy('current_stock', 'asc'),
            'price_desc' => $query->orderBy('unit_price', 'desc'),
            default => $query->orderByDesc('num_of_sale')->orderByDesc('id'),
        };

        $topChart = (clone $query)->limit(10)->get()->map(fn ($p) => [
            'id' => (int) $p->id,
            'name' => mb_strimwidth((string) ($p->getTranslation('name') ?: $p->name), 0, 26, '…'),
            'full_name' => $p->getTranslation('name') ?: $p->name,
            'num_of_sale' => (int) $p->num_of_sale,
            'est_revenue' => round((float) $p->num_of_sale * (float) $p->unit_price, 2),
        ]);

        $paginated = $query->paginate($perPage);

        $rows = collect($paginated->items())->map(fn ($p) => [
            'id' => (int) $p->id,
            'name' => $p->getTranslation('name') ?: $p->name,
            'oem_number' => $p->oem_number,
            'category' => $p->main_category?->getTranslation('name') ?: ($p->main_category?->name ?? '—'),
            'brand' => $p->brand?->getTranslation('name') ?: ($p->brand?->name ?? '—'),
            'unit_price' => round((float) $p->unit_price, 2),
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'current_stock' => (int) $p->current_stock,
            'num_of_sale' => (int) $p->num_of_sale,
            'est_revenue' => round((float) $p->num_of_sale * (float) $p->unit_price, 2),
            'est_revenue_formatted' => single_price((float) $p->num_of_sale * (float) $p->unit_price),
            'published' => (bool) $p->published,
        ]);

        return $this->successResponse([
            'summary' => [
                'total_products' => (int) ($summaryRow->total_products ?? 0),
                'total_units' => (int) ($summaryRow->total_units ?? 0),
                'est_revenue' => round((float) ($summaryRow->est_revenue ?? 0), 2),
                'est_revenue_formatted' => single_price((float) ($summaryRow->est_revenue ?? 0)),
                'avg_price' => round((float) ($summaryRow->avg_price ?? 0), 2),
                'avg_price_formatted' => single_price((float) ($summaryRow->avg_price ?? 0)),
            ],
            'top_chart' => $topChart,
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * Seller Based Selling Report.
     */
    public function sellerSales(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Shop::with('user:id,name,email,phone');

        if ($request->filled('verification_status') && $request->verification_status !== 'all') {
            $query->where('verification_status', (int) $request->verification_status);
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%"));
            });
        }

        $allShops = (clone $query)->get();
        $userIds = $allShops->pluck('user_id')->filter()->values();

        $salesByUser = Product::whereIn('user_id', $userIds)
            ->select('user_id', DB::raw('COUNT(*) as products_count'), DB::raw('COALESCE(SUM(num_of_sale), 0) as units_sold'))
            ->groupBy('user_id')
            ->get()->keyBy('user_id');

        $orderAmountBySeller = OrderDetail::whereIn('seller_id', $userIds)
            ->where('delivery_status', '!=', 'cancelled')
            ->select('seller_id', DB::raw('COALESCE(SUM(price + COALESCE(tax, 0)), 0) as order_amount'), DB::raw('COUNT(DISTINCT order_id) as orders_count'))
            ->groupBy('seller_id')
            ->get()->keyBy('seller_id');

        $commissionBySeller = CommissionHistory::whereIn('seller_id', $userIds)
            ->select('seller_id', DB::raw('COALESCE(SUM(admin_commission), 0) as admin_commission'))
            ->groupBy('seller_id')
            ->get()->keyBy('seller_id');

        $enriched = $allShops->map(function ($shop) use ($salesByUser, $orderAmountBySeller, $commissionBySeller) {
            $uid = $shop->user_id;
            $orderAmt = (float) ($orderAmountBySeller[$uid]->order_amount ?? 0);
            $comm = (float) ($commissionBySeller[$uid]->admin_commission ?? 0);
            return [
                'id' => (int) $shop->id,
                'user_id' => (int) $uid,
                'seller_name' => $shop->user?->name ?? 'Unknown Seller',
                'seller_email' => $shop->user?->email ?? '',
                'shop_name' => $shop->name ?: '—',
                'verification_status' => (int) $shop->verification_status === 1,
                'rating' => round((float) ($shop->rating ?? 0), 1),
                'products_count' => (int) ($salesByUser[$uid]->products_count ?? 0),
                'num_of_sale' => (int) ($salesByUser[$uid]->units_sold ?? 0),
                'orders_count' => (int) ($orderAmountBySeller[$uid]->orders_count ?? 0),
                'order_amount' => round($orderAmt, 2),
                'order_amount_formatted' => single_price($orderAmt),
                'commission_paid' => round($comm, 2),
                'commission_paid_formatted' => single_price($comm),
            ];
        });

        $sort = (string) $request->input('sort', 'amount_desc');
        $enriched = match ($sort) {
            'units_desc' => $enriched->sortByDesc('num_of_sale')->values(),
            'products_desc' => $enriched->sortByDesc('products_count')->values(),
            default => $enriched->sortByDesc('order_amount')->values(),
        };

        $totalSellers = $enriched->count();
        $approvedCount = $enriched->where('verification_status', true)->count();
        $totalUnits = (int) $enriched->sum('num_of_sale');
        $totalAmount = round((float) $enriched->sum('order_amount'), 2);

        $page = max((int) $request->input('page', 1), 1);
        $slice = $enriched->slice(($page - 1) * $perPage, $perPage)->values();

        return $this->successResponse([
            'summary' => [
                'total_sellers' => $totalSellers,
                'approved_sellers' => $approvedCount,
                'total_units_sold' => $totalUnits,
                'total_order_amount' => $totalAmount,
                'total_order_amount_formatted' => single_price($totalAmount),
            ],
            'top_chart' => $enriched->take(8)->map(fn ($s) => [
                'name' => mb_strimwidth((string) ($s['shop_name'] !== '—' ? $s['shop_name'] : $s['seller_name']), 0, 22, '…'),
                'order_amount' => $s['order_amount'],
                'num_of_sale' => $s['num_of_sale'],
            ])->values(),
            'data' => $slice,
            'meta' => [
                'current_page' => $page,
                'last_page' => max((int) ceil($totalSellers / $perPage), 1),
                'per_page' => $perPage,
                'total' => $totalSellers,
            ],
        ]);
    }

    /**
     * Product-Wise Stock Report.
     */
    public function stockReport(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Product::with(['main_category:id,name', 'brand:id,name', 'stocks:id,product_id,qty,price,sku']);

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->category_id);
        }
        if ($request->filled('source') && in_array($request->source, ['admin', 'seller'], true)) {
            $query->where('added_by', $request->source);
        }
        if ($request->filled('stock_level')) {
            match ($request->stock_level) {
                'out' => $query->where('current_stock', '<=', 0),
                'low' => $query->where('current_stock', '>', 0)->where('current_stock', '<=', 5),
                'healthy' => $query->where('current_stock', '>', 5),
                default => null,
            };
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhere('oem_number', 'like', "%{$s}%");
            });
        }

        // Global filtered stats
        $stats = (clone $query)->selectRaw('
            COUNT(*) as total_skus,
            COALESCE(SUM(current_stock), 0) as total_units,
            SUM(CASE WHEN current_stock <= 0 THEN 1 ELSE 0 END) as out_of_stock,
            SUM(CASE WHEN current_stock > 0 AND current_stock <= 5 THEN 1 ELSE 0 END) as low_stock,
            SUM(CASE WHEN current_stock > 5 THEN 1 ELSE 0 END) as healthy_stock,
            COALESCE(SUM(GREATEST(current_stock, 0) * unit_price), 0) as inventory_value
        ')->first();

        $sort = (string) $request->input('sort', 'stock_asc');
        match ($sort) {
            'stock_desc' => $query->orderByDesc('current_stock'),
            'value_desc' => $query->orderByRaw('(GREATEST(current_stock, 0) * unit_price) DESC'),
            'newest' => $query->orderByDesc('created_at'),
            default => $query->orderBy('current_stock', 'asc')->orderByDesc('id'),
        };

        $paginated = $query->paginate($perPage);

        $rows = collect($paginated->items())->map(function ($p) {
            $variantQty = $p->stocks->count() > 0 ? (int) $p->stocks->sum('qty') : (int) $p->current_stock;
            $qty = max($variantQty, (int) $p->current_stock);
            $val = round(max($qty, 0) * (float) $p->unit_price, 2);
            $status = $qty <= 0 ? 'out' : ($qty <= 5 ? 'low' : 'healthy');
            return [
                'id' => (int) $p->id,
                'name' => $p->getTranslation('name') ?: $p->name,
                'oem_number' => $p->oem_number,
                'category' => $p->main_category?->getTranslation('name') ?: ($p->main_category?->name ?? '—'),
                'brand' => $p->brand?->getTranslation('name') ?: ($p->brand?->name ?? '—'),
                'added_by' => $p->added_by ?: 'admin',
                'variants_count' => $p->stocks->count(),
                'unit_price' => round((float) $p->unit_price, 2),
                'unit_price_formatted' => single_price((float) $p->unit_price),
                'stock' => $qty,
                'inventory_value' => $val,
                'inventory_value_formatted' => single_price($val),
                'status' => $status,
            ];
        });

        return $this->successResponse([
            'summary' => [
                'total_skus' => (int) ($stats->total_skus ?? 0),
                'total_units' => (int) ($stats->total_units ?? 0),
                'out_of_stock' => (int) ($stats->out_of_stock ?? 0),
                'low_stock' => (int) ($stats->low_stock ?? 0),
                'healthy_stock' => (int) ($stats->healthy_stock ?? 0),
                'inventory_value' => round((float) ($stats->inventory_value ?? 0), 2),
                'inventory_value_formatted' => single_price((float) ($stats->inventory_value ?? 0)),
            ],
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * Product Wishlist Report.
     */
    public function wishlistReport(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Product::with(['main_category:id,name', 'brand:id,name'])
            ->withCount('wishlists');

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->category_id);
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                    ->orWhere('oem_number', 'like', "%{$s}%");
            });
        }
        if ($request->boolean('only_wishlisted')) {
            $query->has('wishlists');
        }

        $totalWishes = (int) Wishlist::count();
        $uniqueWishlistedProducts = (int) Wishlist::distinct('product_id')->count('product_id');
        $potentialRevenue = (float) DB::table('wishlists')
            ->join('products', 'products.id', '=', 'wishlists.product_id')
            ->sum('products.unit_price');

        $query->orderByDesc('wishlists_count')->orderByDesc('num_of_sale');

        $topChart = (clone $query)->limit(10)->get()->map(fn ($p) => [
            'id' => (int) $p->id,
            'name' => mb_strimwidth((string) ($p->getTranslation('name') ?: $p->name), 0, 24, '…'),
            'wishes' => (int) $p->wishlists_count,
            'sales' => (int) $p->num_of_sale,
        ]);

        $paginated = $query->paginate($perPage);

        $rows = collect($paginated->items())->map(fn ($p) => [
            'id' => (int) $p->id,
            'name' => $p->getTranslation('name') ?: $p->name,
            'oem_number' => $p->oem_number,
            'category' => $p->main_category?->getTranslation('name') ?: ($p->main_category?->name ?? '—'),
            'brand' => $p->brand?->getTranslation('name') ?: ($p->brand?->name ?? '—'),
            'unit_price' => round((float) $p->unit_price, 2),
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'stock' => (int) $p->current_stock,
            'wishlists_count' => (int) $p->wishlists_count,
            'num_of_sale' => (int) $p->num_of_sale,
            'potential_value' => round((int) $p->wishlists_count * (float) $p->unit_price, 2),
            'potential_value_formatted' => single_price((int) $p->wishlists_count * (float) $p->unit_price),
        ]);

        return $this->successResponse([
            'summary' => [
                'total_wishes' => $totalWishes,
                'unique_products' => $uniqueWishlistedProducts,
                'potential_revenue' => round($potentialRevenue, 2),
                'potential_revenue_formatted' => single_price($potentialRevenue),
            ],
            'top_chart' => $topChart,
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * User Searches Report (enhanced with catalog match counts).
     */
    public function userSearches(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Search::query();

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where('query', 'like', "%{$s}%");
        }

        $totalSearches = (int) (clone $query)->sum('count');
        $uniqueTerms = (int) (clone $query)->count();
        $topTerm = (clone $query)->orderByDesc('count')->first();

        $query->orderByDesc('count')->orderByDesc('updated_at');

        $topChart = (clone $query)->limit(12)->get()->map(fn ($s) => [
            'query' => mb_strimwidth((string) $s->query, 0, 24, '…'),
            'count' => (int) $s->count,
        ]);

        $paginated = $query->paginate($perPage);
        $denom = max($totalSearches, 1);

        $rows = collect($paginated->items())->map(function ($s) use ($denom) {
            $term = trim((string) $s->query);
            $matchingProducts = $term !== ''
                ? Product::where('published', 1)->where(function ($q) use ($term) {
                    $q->where('name', 'like', "%{$term}%")
                        ->orWhere('oem_number', 'like', "%{$term}%")
                        ->orWhere('tags', 'like', "%{$term}%");
                })->count()
                : 0;

            return [
                'id' => (int) $s->id,
                'query' => $s->query,
                'count' => (int) $s->count,
                'share_pct' => round(((int) $s->count / $denom) * 100, 1),
                'matching_products' => $matchingProducts,
                'updated_at' => $s->updated_at ? $s->updated_at->format('Y-m-d H:i') : null,
            ];
        });

        return $this->successResponse([
            'summary' => [
                'total_searches' => $totalSearches,
                'unique_terms' => $uniqueTerms,
                'top_term' => $topTerm?->query ?? '—',
                'top_term_count' => (int) ($topTerm?->count ?? 0),
            ],
            'top_chart' => $topChart,
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * Commission History Report.
     */
    public function commissionHistory(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = CommissionHistory::with(['order:id,code,grand_total,delivery_status']);

        if ($request->filled('seller_id')) {
            $query->where('seller_id', (int) $request->seller_id);
        }
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->whereHas('order', fn ($o) => $o->where('code', 'like', "%{$s}%"));
        }

        $summary = (clone $query)->selectRaw('
            COUNT(*) as total_records,
            COALESCE(SUM(admin_commission), 0) as total_admin_commission,
            COALESCE(SUM(seller_earning), 0) as total_seller_earning
        ')->first();

        $totalAdmin = round((float) ($summary->total_admin_commission ?? 0), 2);
        $totalSeller = round((float) ($summary->total_seller_earning ?? 0), 2);
        $gross = $totalAdmin + $totalSeller;
        $effectiveRate = $gross > 0 ? round(($totalAdmin / $gross) * 100, 1) : 0.0;

        $paginated = $query->orderByDesc('created_at')->paginate($perPage);

        $sellerIds = collect($paginated->items())->pluck('seller_id')->filter()->unique();
        $sellersMap = User::whereIn('id', $sellerIds)->with('shop:id,user_id,name')->get()->keyBy('id');

        $rows = collect($paginated->items())->map(function ($h) use ($sellersMap) {
            $seller = $sellersMap->get($h->seller_id);
            return [
                'id' => (int) $h->id,
                'order_id' => $h->order_id ? (int) $h->order_id : null,
                'order_code' => $h->order?->code ?? null,
                'seller_id' => $h->seller_id ? (int) $h->seller_id : null,
                'seller_name' => $seller?->name ?? '—',
                'shop_name' => $seller?->shop?->name ?? null,
                'admin_commission' => round((float) $h->admin_commission, 2),
                'admin_commission_formatted' => single_price((float) $h->admin_commission),
                'seller_earning' => round((float) $h->seller_earning, 2),
                'seller_earning_formatted' => single_price((float) $h->seller_earning),
                'created_at' => $h->created_at ? $h->created_at->format('Y-m-d H:i') : '—',
            ];
        });

        return $this->successResponse([
            'summary' => [
                'total_records' => (int) ($summary->total_records ?? 0),
                'total_admin_commission' => $totalAdmin,
                'total_admin_commission_formatted' => single_price($totalAdmin),
                'total_seller_earning' => $totalSeller,
                'total_seller_earning_formatted' => single_price($totalSeller),
                'effective_rate_pct' => $effectiveRate,
            ],
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * Wallet Transaction History Report.
     */
    public function walletHistory(Request $request)
    {
        $perPage = min(max((int) $request->input('per_page', 15), 5), 100);
        $query = Wallet::with('user:id,name,email');

        if ($request->filled('user_id')) {
            $query->where('user_id', (int) $request->user_id);
        }
        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->date_to);
        }
        if ($request->filled('approval') && $request->approval !== 'all') {
            if ($request->approval === 'approved') {
                $query->where(function ($q) {
                    $q->where('offline_payment', 0)->orWhere('approval', 1);
                });
            } elseif ($request->approval === 'pending') {
                $query->where('offline_payment', 1)->where('approval', 0);
            }
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('payment_method', 'like', "%{$s}%")
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%"));
            });
        }

        $summary = (clone $query)->selectRaw('
            COUNT(*) as total_txns,
            COALESCE(SUM(amount), 0) as total_amount,
            SUM(CASE WHEN offline_payment = 1 AND approval = 0 THEN 1 ELSE 0 END) as pending_count,
            COUNT(DISTINCT user_id) as unique_users
        ')->first();

        $paginated = $query->orderByDesc('created_at')->paginate($perPage);

        $rows = collect($paginated->items())->map(fn ($w) => [
            'id' => (int) $w->id,
            'user_id' => $w->user_id ? (int) $w->user_id : null,
            'customer_name' => $w->user?->name ?? 'User Not Found',
            'customer_email' => $w->user?->email ?? '',
            'amount' => round((float) $w->amount, 2),
            'amount_formatted' => single_price((float) $w->amount),
            'payment_method' => ucfirst(str_replace('_', ' ', (string) ($w->payment_method ?: 'wallet'))),
            'offline_payment' => (bool) $w->offline_payment,
            'approval' => (bool) $w->approval,
            'created_at' => $w->created_at ? $w->created_at->format('Y-m-d H:i') : '—',
        ]);

        $walletUsers = User::whereIn('id', Wallet::select('user_id')->distinct())
            ->orderBy('name')
            ->get(['id', 'name', 'email'])
            ->map(fn ($u) => ['id' => (int) $u->id, 'name' => $u->name]);

        return $this->successResponse([
            'summary' => [
                'total_txns' => (int) ($summary->total_txns ?? 0),
                'total_amount' => round((float) ($summary->total_amount ?? 0), 2),
                'total_amount_formatted' => single_price((float) ($summary->total_amount ?? 0)),
                'pending_count' => (int) ($summary->pending_count ?? 0),
                'unique_users' => (int) ($summary->unique_users ?? 0),
            ],
            'wallet_users' => $walletUsers,
            'data' => $rows,
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    /**
     * Orders, Payment Methods & Customer Revenue Analytics (Extra Value Report).
     */
    public function ordersAnalytics(Request $request)
    {
        $range = (string) $request->input('range', 'all');
        $startDate = match ($range) {
            '7d' => Carbon::now()->subDays(7),
            '30d' => Carbon::now()->subDays(30),
            '90d' => Carbon::now()->subDays(90),
            '12m' => Carbon::now()->subMonths(12),
            default => null,
        };

        $baseOrders = Order::query();
        if ($startDate) {
            $baseOrders->where('created_at', '>=', $startDate);
        }

        $totalOrders = (int) (clone $baseOrders)->count();
        $validOrdersQuery = (clone $baseOrders)->where('delivery_status', '!=', 'cancelled');
        $validOrders = (int) (clone $validOrdersQuery)->count();
        $cancelledOrders = (int) (clone $baseOrders)->where('delivery_status', 'cancelled')->count();
        $paidOrders = (int) (clone $baseOrders)->where('payment_status', 'paid')->count();
        $grossRevenue = round((float) (clone $validOrdersQuery)->sum('grand_total'), 2);
        $aov = $validOrders > 0 ? round($grossRevenue / $validOrders, 2) : 0.0;
        $paidRate = $totalOrders > 0 ? round(($paidOrders / $totalOrders) * 100, 1) : 0.0;
        $cancelRate = $totalOrders > 0 ? round(($cancelledOrders / $totalOrders) * 100, 1) : 0.0;

        // Payment Method Breakdown
        $paymentMethods = (clone $validOrdersQuery)
            ->select(
                DB::raw("COALESCE(NULLIF(payment_type, ''), 'unknown') as method"),
                DB::raw('COUNT(*) as orders_count'),
                DB::raw('SUM(grand_total) as total')
            )
            ->groupBy('method')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => [
                'method' => ucwords(str_replace('_', ' ', (string) $r->method)),
                'raw_method' => (string) $r->method,
                'orders_count' => (int) $r->orders_count,
                'total' => round((float) $r->total, 2),
                'formatted' => single_price((float) $r->total),
            ]);

        // Delivery Status Breakdown
        $deliveryStatuses = (clone $baseOrders)
            ->select(
                DB::raw("COALESCE(NULLIF(delivery_status, ''), 'pending') as status"),
                DB::raw('COUNT(*) as orders_count'),
                DB::raw('SUM(grand_total) as total')
            )
            ->groupBy('status')
            ->orderByDesc('orders_count')
            ->get()
            ->map(fn ($r) => [
                'status' => (string) $r->status,
                'label' => ucwords(str_replace('_', ' ', (string) $r->status)),
                'orders_count' => (int) $r->orders_count,
                'total' => round((float) $r->total, 2),
                'formatted' => single_price((float) $r->total),
            ]);

        // Top Customers by spend
        $topCustomers = (clone $validOrdersQuery)
            ->whereNotNull('user_id')
            ->select('user_id', DB::raw('COUNT(*) as orders_count'), DB::raw('SUM(grand_total) as total_spent'), DB::raw('MAX(created_at) as last_order_at'))
            ->groupBy('user_id')
            ->orderByDesc('total_spent')
            ->limit(10)
            ->get();

        $custUsers = User::whereIn('id', $topCustomers->pluck('user_id'))->get(['id', 'name', 'email', 'phone', 'account_type'])->keyBy('id');

        $topCustomersFormatted = $topCustomers->map(function ($row) use ($custUsers) {
            $u = $custUsers->get($row->user_id);
            $spent = round((float) $row->total_spent, 2);
            return [
                'user_id' => (int) $row->user_id,
                'name' => $u?->name ?? 'Customer #' . $row->user_id,
                'email' => $u?->email ?? '',
                'account_type' => $u?->account_type ?? 'individual',
                'orders_count' => (int) $row->orders_count,
                'total_spent' => $spent,
                'total_spent_formatted' => single_price($spent),
                'avg_order' => $row->orders_count > 0 ? round($spent / (int) $row->orders_count, 2) : 0.0,
                'last_order_at' => $row->last_order_at ? Carbon::parse($row->last_order_at)->format('Y-m-d') : '—',
            ];
        });

        // B2B / RFQ snapshot
        $rfqTotal = Schema::hasTable('rfq_requests') ? (int) RfqRequest::count() : 0;
        $rfqPending = Schema::hasTable('rfq_requests') ? (int) RfqRequest::where('status', 'pending')->count() : 0;
        $b2bAccounts = (int) User::where('account_type', 'business')->count();

        return $this->successResponse([
            'range' => $range,
            'summary' => [
                'total_orders' => $totalOrders,
                'valid_orders' => $validOrders,
                'cancelled_orders' => $cancelledOrders,
                'paid_orders' => $paidOrders,
                'gross_revenue' => $grossRevenue,
                'gross_revenue_formatted' => single_price($grossRevenue),
                'aov' => $aov,
                'aov_formatted' => single_price($aov),
                'paid_rate_pct' => $paidRate,
                'cancel_rate_pct' => $cancelRate,
                'rfq_total' => $rfqTotal,
                'rfq_pending' => $rfqPending,
                'b2b_accounts' => $b2bAccounts,
            ],
            'payment_methods' => $paymentMethods,
            'delivery_statuses' => $deliveryStatuses,
            'top_customers' => $topCustomersFormatted,
        ]);
    }

    private function paginationMeta($paginator): array
    {
        return [
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
        ];
    }
}
