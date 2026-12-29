<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\CustomerGroup;
use App\Models\HomepageSection;
use App\Models\Order;
use App\Models\Partner;
use App\Models\Payment;
use App\Models\RfqItem;
use App\Models\RfqRequest;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\Testimonial;
use App\Models\TopBanner;
use App\Models\User;
use App\Services\CustomerIntelligenceService;
use App\Services\HomepageService;
use App\Services\InvoiceAccessService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class AdminOperationsController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    protected function resolveOrderId(string $id): int
    {
        if (ctype_digit($id)) {
            return (int) $id;
        }
        try {
            $decoded = urldecode($id);
            try {
                $val = decrypt($decoded);
            } catch (\Throwable $e) {
                $val = Crypt::decryptString($decoded);
            }
            if (is_numeric($val)) {
                return (int) $val;
            }
        } catch (\Throwable $e) {
            // fall through to 404
        }
        abort(404, 'Order not found');
    }

    // --- Orders ---
    protected function orderScopeForUser(?\App\Models\User $user): string
    {
        if (
            !$user ||
            $user->user_type === 'admin' ||
            $user->hasRole('Super Admin') ||
            $user->can('view_all_orders') ||
            $user->can('view_order_details') ||
            $user->can('export_order')
        ) {
            return 'all';
        }

        $canInhouse = $user->can('view_inhouse_orders');
        $canSeller = $user->can('view_seller_orders');

        if ($canInhouse && $canSeller) {
            return 'all';
        }
        if ($canInhouse) {
            return 'inhouse';
        }
        if ($canSeller) {
            return 'seller';
        }

        return 'none';
    }

    public function orders(Request $request)
    {
        $query = Order::with(['user', 'orderDetails'])->withCount('orderDetails');

        $scope = $this->orderScopeForUser($request->user());
        if ($scope === 'none') {
            return $this->errorResponse(translate('You do not have permission to view orders.'), 403);
        }
        if ($scope === 'inhouse') {
            $adminIds = User::where('user_type', 'admin')->pluck('id');
            $query->where(fn ($q) => $q->whereNull('seller_id')->orWhereIn('seller_id', $adminIds));
        } elseif ($scope === 'seller') {
            $adminIds = User::where('user_type', 'admin')->pluck('id');
            $query->whereNotNull('seller_id')->whereNotIn('seller_id', $adminIds);
        }

        if ($request->filled('delivery_status')) {
            $query->where('delivery_status', $request->delivery_status);
        }
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->payment_status);
        }
        if ($request->filled('source')) {
            $source = $request->source;
            if ($source === 'inhouse') {
                $adminIds = User::where('user_type', 'admin')->pluck('id');
                $query->whereIn('seller_id', $adminIds);
            } elseif ($source === 'seller') {
                $adminIds = User::where('user_type', 'admin')->pluck('id');
                $query->whereNotIn('seller_id', $adminIds);
            } elseif ($source === 'pickup') {
                $query->where('shipping_type', 'pickup_point');
            }
        }
        if ($request->filled('date_from')) {
            $ts = strtotime($request->date_from . ' 00:00:00');
            if ($ts) {
                $query->where('date', '>=', $ts);
            }
        }
        if ($request->filled('date_to')) {
            $ts = strtotime($request->date_to . ' 23:59:59');
            if ($ts) {
                $query->where('date', '<=', $ts);
            }
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(function ($q) use ($s) {
                $q->where('code', 'like', "%{$s}%")
                    ->orWhere('shipping_address', 'like', "%{$s}%")
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', "%{$s}%")->orWhere('phone', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%"));
            });
        }

        $perPage = min(60, max(10, (int) $request->integer('per_page', 20)));
        $orders = $query->latest()->paginate($perPage);

        $items = $orders->getCollection()->map(function ($o) use ($request) {
            $addr = json_decode((string) $o->shipping_address, true) ?: [];
            $isGuest = empty($o->user_id);
            $customerName = $o->user?->name ?: ($addr['name'] ?? 'Guest');
            $customerPhone = $o->user?->phone ?: ($addr['phone'] ?? null);
            $shippingCost = (float) $o->orderDetails->sum('shipping_cost');
            $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));

            return [
                'id' => $o->id,
                'encrypted_id' => encrypt((string) $o->id),
                'code' => $o->code,
                'viewed' => (bool) ($o->viewed ?? false),
                'customer_type' => $isGuest ? 'guest' : 'registered',
                'customer_name' => $customerName,
                'customer_phone' => $customerPhone,
                'date' => date('d-m-Y', $ts),
                'time' => date('h:i a', $ts),
                'date_full' => date('Y-m-d H:i', $ts),
                'items_count' => (int) $o->order_details_count,
                'grand_total' => (float) $o->grand_total,
                'grand_total_formatted' => single_price((float) $o->grand_total),
                'payment_type' => $o->payment_type ?: 'cash_on_delivery',
                'payment_status' => $o->payment_status ?: 'unpaid',
                'delivery_status' => $o->delivery_status ?: 'pending',
                'shipping_cost' => $shippingCost,
                'shipping_cost_formatted' => $shippingCost > 0 ? single_price($shippingCost) : null,
                'shipping_fee_payment' => $shippingCost > 0 ? ($o->payment_status === 'paid' ? 'paid' : 'unpaid') : null,
                'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($o, $request->user()),
            ];
        })->values();

        return $this->paginatedResponse($orders, $items);
    }

    public function deleteOrder(string $id)
    {
        $order = Order::findOrFail($this->resolveOrderId($id));
        $order->orderDetails()->delete();
        $order->delete();
        return $this->successResponse(null, 'Order deleted');
    }

    public function orderDetail(string $id, Request $request)
    {
        $order = Order::with(['user', 'orderDetails.product.product_translations', 'orderDetails.product.thumbnail', 'orderDetails.product.stocks'])
            ->findOrFail($this->resolveOrderId($id));

        $scope = $this->orderScopeForUser($request->user());
        if ($scope === 'none') {
            return $this->errorResponse(translate('You do not have permission to view this order.'), 403);
        }
        if ($scope !== 'all') {
            $adminIds = User::where('user_type', 'admin')->pluck('id')->all();
            $isInhouse = $order->seller_id === null || in_array((int) $order->seller_id, $adminIds, true);
            if (($scope === 'inhouse' && !$isInhouse) || ($scope === 'seller' && $isInhouse)) {
                return $this->errorResponse(translate('You do not have permission to view this order.'), 403);
            }
        }

        if (!$order->viewed) {
            $order->viewed = 1;
            $order->save();
        }

        $addr = json_decode((string) $order->shipping_address, true) ?: [];
        $ts = (int) ($order->date ?: ($order->created_at?->timestamp ?? time()));
        $subTotal = (float) $order->orderDetails->sum('price');
        $tax = (float) $order->orderDetails->sum('tax');
        $shipping = (float) $order->orderDetails->sum('shipping_cost');
        $coupon = (float) ($order->coupon_discount ?? 0);
        $grandTotal = (float) $order->grand_total;
        $totalPaid = $order->payment_status === 'paid' ? $grandTotal : 0.0;
        $totalDue = max(0.0, $grandTotal - $totalPaid);

        return $this->successResponse([
            'id' => $order->id,
            'encrypted_id' => encrypt((string) $order->id),
            'code' => $order->code,
            'customer_type' => empty($order->user_id) ? 'guest' : 'registered',
            'customer' => [
                'id' => $order->user?->id,
                'name' => $order->user?->name ?: ($addr['name'] ?? 'Guest'),
                'email' => $order->user?->email ?: ($addr['email'] ?? null),
                'phone' => $order->user?->phone ?: ($addr['phone'] ?? null),
            ],
            'date' => date('d-m-Y h:i A', $ts),
            'date_iso' => date('Y-m-d H:i', $ts),
            'payment_type' => $order->payment_type ?: 'cash_on_delivery',
            'payment_status' => $order->payment_status ?: 'unpaid',
            'delivery_status' => $order->delivery_status ?: 'pending',
            'tracking_code' => $order->tracking_code ?? '',
            'additional_info' => $order->additional_info ?? '',
            'shipping_address' => $addr,
            'sub_total' => $subTotal,
            'sub_total_formatted' => single_price($subTotal),
            'tax' => $tax,
            'tax_formatted' => single_price($tax),
            'shipping' => $shipping,
            'shipping_formatted' => single_price($shipping),
            'coupon_discount' => $coupon,
            'coupon_discount_formatted' => single_price($coupon),
            'grand_total' => $grandTotal,
            'grand_total_formatted' => single_price($grandTotal),
            'total_paid' => $totalPaid,
            'total_paid_formatted' => single_price($totalPaid),
            'total_due' => $totalDue,
            'total_due_formatted' => single_price($totalDue),
            'invoice_url' => $this->invoiceAccess->signedUrlIfAuthorized($order, $request->user()),
            'items' => $order->orderDetails->map(function ($d) use ($order) {
                $qty = max(1, (int) $d->quantity);
                $lineTotal = (float) $d->price;
                $unitPrice = $lineTotal / $qty;
                $sku = $d->product?->stocks?->first()?->sku ?: $d->product?->part_number;
                $deliveryType = ($d->shipping_type ?: $order->shipping_type) === 'pickup_point'
                    ? 'Pickup Point'
                    : 'Home Delivery';
                $bundleName = $d->combo_id ? \App\Models\GroupProduct::whereKey($d->combo_id)->value('name') : null;
                $slotName = $d->group_product_slot_id ? \App\Models\GroupProductSlot::whereKey($d->group_product_slot_id)->value('name') : null;

                return [
                    'id' => $d->id,
                    'product_id' => $d->product_id,
                    'combo_id' => $d->combo_id ? (int) $d->combo_id : null,
                    'bundle_name' => $bundleName,
                    'slot_name' => $slotName,
                    'bundle_hash' => $d->group_product_slot_combination_hash ?: null,
                    'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                    'sku' => $sku,
                    'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : null,
                    'variation' => $d->variation ?: null,
                    'delivery_type' => $deliveryType,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'unit_price_formatted' => single_price($unitPrice),
                    'price' => $lineTotal,
                    'price_formatted' => single_price($lineTotal),
                    'delivery_status' => $d->delivery_status ?: $order->delivery_status,
                ];
            })->values(),
        ]);
    }

    public function updateOrderStatus(string $id, Request $request)
    {
        $order = Order::with('orderDetails')->findOrFail($this->resolveOrderId($id));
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

        return $this->successResponse($order, translate('Order status updated.'));
    }

    // --- Customers ---
    protected function buildGuestCustomers(?string $search = null): \Illuminate\Support\Collection
    {
        $guestOrders = Order::whereNull('user_id')
            ->withCount('orderDetails')
            ->latest()
            ->get();

        $grouped = [];
        $groupedOrders = [];
        foreach ($guestOrders as $o) {
            $addr = json_decode((string) $o->shipping_address, true) ?: [];
            $email = strtolower(trim((string) ($addr['email'] ?? '')));
            $phone = trim((string) ($addr['phone'] ?? ''));
            $name = trim((string) ($addr['name'] ?? 'Guest Customer'));
            $key = $email ?: ($phone ?: ('guest-order-' . $o->id));

            if (!isset($grouped[$key])) {
                $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));
                $grouped[$key] = [
                    'key' => $key,
                    'name' => $name ?: 'Guest Customer',
                    'email' => $email ?: 'guest@checkout.local',
                    'phone' => $phone ?: null,
                    'address' => $addr['address'] ?? null,
                    'city' => $addr['city'] ?? null,
                    'country' => $addr['country'] ?? 'Saudi Arabia',
                    'orders_count' => 0,
                    'total_spent' => 0.0,
                    'created_at_ts' => $ts,
                    'recent_orders' => [],
                ];
                $groupedOrders[$key] = collect();
            }

            $groupedOrders[$key]->push($o);
            $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));
            $grouped[$key]['orders_count'] += 1;
            $grouped[$key]['total_spent'] += (float) $o->grand_total;
            if (count($grouped[$key]['recent_orders']) < 15) {
                $grouped[$key]['recent_orders'][] = [
                    'id' => $o->id,
                    'encrypted_id' => encrypt((string) $o->id),
                    'code' => $o->code,
                    'date' => date('d M Y', $ts),
                    'items_count' => (int) $o->order_details_count,
                    'grand_total' => (float) $o->grand_total,
                    'grand_total_formatted' => single_price((float) $o->grand_total),
                    'delivery_status' => $o->delivery_status ?: 'pending',
                    'payment_status' => $o->payment_status ?: 'unpaid',
                ];
            }
        }

        $intelligence = app(CustomerIntelligenceService::class);
        $idx = 1;
        $list = collect();
        foreach ($grouped as $key => $g) {
            if ($search) {
                $hay = strtolower($g['name'] . ' ' . $g['email'] . ' ' . ($g['phone'] ?? '') . ' ' . ($g['city'] ?? ''));
                if (!str_contains($hay, strtolower($search))) {
                    continue;
                }
            }
            $analysis = $intelligence->analyzeGuestCustomer($g, $groupedOrders[$key]);
            $list->push([
                'id' => -1 * $idx++,
                'is_guest' => true,
                'name' => $g['name'],
                'email' => $g['email'],
                'phone' => $g['phone'],
                'account_type' => 'guest',
                'company_name' => null,
                'commercial_registration_no' => null,
                'vat_number' => null,
                'b2b_status' => null,
                'customer_group_id' => null,
                'customer_group' => null,
                'address' => $g['address'],
                'city' => $g['city'],
                'country' => $g['country'],
                'orders_count' => $g['orders_count'],
                'total_spent' => $g['total_spent'],
                'total_spent_formatted' => single_price($g['total_spent']),
                'banned' => false,
                'verified' => false,
                'created_at' => date('c', $g['created_at_ts']),
                'created_at_formatted' => date('d M Y', $g['created_at_ts']),
                'recent_orders' => $g['recent_orders'],
                'lifecycle_stage' => $analysis['lifecycle']['stage'],
                'lifecycle' => $analysis['lifecycle'],
                'fraud' => $analysis['fraud'],
            ]);
        }

        return $list;
    }

    public function customers(Request $request)
    {
        $accountType = (string) $request->input('account_type', '');
        $status = (string) $request->input('status', '');
        $search = trim((string) $request->input('search', ''));
        $perPage = min(60, max(10, (int) $request->integer('per_page', 20)));
        $page = max(1, (int) $request->integer('page', 1));

        // Guest-only filter
        if ($accountType === 'guest') {
            $guests = $status === 'banned' ? collect() : $this->buildGuestCustomers($search ?: null);
            if ($status === 'fraud') {
                $guests = $guests->filter(fn ($row) => !empty($row['fraud']['detected']))->values();
            }
            $total = $guests->count();
            $slice = $guests->slice(($page - 1) * $perPage, $perPage)->values();
            return response()->json([
                'success' => true,
                'message' => 'Success',
                'data' => $slice,
                'meta' => [
                    'current_page' => $page,
                    'last_page' => max(1, (int) ceil($total / $perPage)),
                    'per_page' => $perPage,
                    'total' => $total,
                ],
            ]);
        }

        $query = User::with('customerGroup')
            ->withCount('orders')
            ->withSum('orders', 'grand_total')
            ->where('user_type', 'customer');

        if ($search !== '') {
            $query->where(fn ($q) => $q
                ->where('name', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%")
                ->orWhere('company_name', 'like', "%{$search}%")
                ->orWhere('commercial_registration_no', 'like', "%{$search}%"));
        }
        if ($accountType === 'other') {
            $query->where(fn ($q) => $q->whereNotIn('account_type', ['retail', 'business'])->orWhereNull('account_type'));
        } elseif ($accountType !== '') {
            $query->where('account_type', $accountType);
        }
        if ($status === 'banned') {
            $query->where('banned', 1);
        } elseif ($status === 'active') {
            $query->where('banned', 0);
        }

        $users = $query->latest()->paginate($perPage);

        $intelligence = app(CustomerIntelligenceService::class);
        $userIds = $users->getCollection()->pluck('id')->all();
        $ordersByUser = !empty($userIds)
            ? Order::whereIn('user_id', $userIds)->orderByDesc('id')->get()->groupBy('user_id')
            : collect();

        $items = $users->getCollection()->map(function ($u) use ($intelligence, $ordersByUser) {
            $totalSpent = (float) ($u->orders_sum_grand_total ?? 0);
            $summary = $intelligence->summarizeRegisteredCustomer($u, $ordersByUser->get($u->id, collect()));
            return [
                'id' => $u->id,
                'is_guest' => false,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone,
                'account_type' => $u->account_type ?: 'retail',
                'company_name' => $u->company_name,
                'commercial_registration_no' => $u->commercial_registration_no,
                'vat_number' => $u->vat_number ?? null,
                'b2b_status' => $u->b2b_status,
                'customer_group_id' => $u->customer_group_id,
                'customer_group' => $u->customerGroup?->localizedName(),
                'address' => $u->address ?? null,
                'city' => $u->city ?? null,
                'country' => $u->country ?? null,
                'orders_count' => (int) $u->orders_count,
                'total_spent' => $totalSpent,
                'total_spent_formatted' => single_price($totalSpent),
                'banned' => (bool) $u->banned,
                'verified' => !empty($u->email_verified_at),
                'created_at' => optional($u->created_at)->toIso8601String(),
                'created_at_formatted' => optional($u->created_at)->format('d M Y'),
                'lifecycle_stage' => $summary['lifecycle_stage'],
                'fraud' => $summary['fraud'],
            ];
        })->values();

        // On page 1 of "All" (and not banned-only), also include guest customers dynamically
        if ($accountType === '' && $status !== 'banned' && $page === 1) {
            $guests = $this->buildGuestCustomers($search ?: null);
            if ($guests->isNotEmpty()) {
                $items = $items->concat($guests)->values();
            }
        }

        if ($status === 'fraud') {
            $items = $items->filter(fn ($row) => !empty($row['fraud']['detected']))->values();
        }

        return $this->paginatedResponse($users, $items);
    }

    public function impersonateCustomer(int $id, Request $request)
    {
        $admin = $request->user();
        if (!$admin || !in_array($admin->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse('Only administrators can login as a customer.', 403);
        }

        $customer = User::where('user_type', 'customer')->findOrFail($id);
        if ($customer->banned) {
            return $this->errorResponse('Cannot login as a blocked customer. Unblock the account first.', 422);
        }

        $guard = Auth::guard('web');
        $recallerName = $guard->getRecallerName();

        if (!$request->session()->has('impersonator_admin_id')) {
            $request->session()->put('impersonator_admin_id', (int) $admin->id);
            $request->session()->put('impersonator_admin_name', (string) $admin->name);
            $request->session()->put('impersonator_admin_remember', $request->cookies->has($recallerName));
        }

        // Prevent the admin's remember_web_* cookie from silently re-authenticating the admin
        Cookie::queue(Cookie::forget($recallerName));

        // SessionGuard::login() already migrates the session ID once; persist immediately
        $guard->login($customer, false);
        $request->session()->save();

        return $this->successResponse([
            'user' => (new UserResource($customer->load(['shop', 'customerGroup'])))->resolve(),
            'impersonation' => [
                'active' => true,
                'admin_id' => (int) $request->session()->get('impersonator_admin_id'),
                'admin_name' => (string) $request->session()->get('impersonator_admin_name', 'Admin'),
            ],
            'redirect' => '/customer/dashboard',
        ], 'Logged in as ' . $customer->name);
    }

    public function showCustomer(int $id)
    {
        $u = User::with(['customerGroup', 'addresses'])
            ->withCount('orders')
            ->withSum('orders', 'grand_total')
            ->where('user_type', 'customer')
            ->findOrFail($id);

        $recentOrders = Order::where('user_id', $u->id)
            ->withCount('orderDetails')
            ->latest()
            ->limit(25)
            ->get()
            ->map(function ($o) {
                $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));
                return [
                    'id' => $o->id,
                    'encrypted_id' => encrypt((string) $o->id),
                    'code' => $o->code,
                    'date' => date('d M Y', $ts),
                    'items_count' => (int) $o->order_details_count,
                    'grand_total' => (float) $o->grand_total,
                    'grand_total_formatted' => single_price((float) $o->grand_total),
                    'delivery_status' => $o->delivery_status ?: 'pending',
                    'payment_status' => $o->payment_status ?: 'unpaid',
                    'payment_type' => $o->payment_type ?: 'cash_on_delivery',
                ];
            })->values();

        $totalSpent = (float) ($u->orders_sum_grand_total ?? 0);
        $paidOrders = Order::where('user_id', $u->id)->where('payment_status', 'paid')->count();
        $pendingOrders = Order::where('user_id', $u->id)->where('delivery_status', 'pending')->count();
        $deliveredOrders = Order::where('user_id', $u->id)->where('delivery_status', 'delivered')->count();
        $cancelledOrders = Order::where('user_id', $u->id)->where('delivery_status', 'cancelled')->count();
        $avgOrderVal = $u->orders_count > 0 ? round($totalSpent / max(1, (int) $u->orders_count), 2) : 0.0;

        $wishlistCount = Schema::hasTable('wishlists')
            ? (int) DB::table('wishlists')->where('user_id', $u->id)->count()
            : 0;

        $clubPointsHistory = Schema::hasTable('club_points')
            ? DB::table('club_points')
                ->where('user_id', $u->id)
                ->orderByDesc('id')
                ->limit(25)
                ->get()
                ->map(fn ($cp) => [
                    'id' => (int) $cp->id,
                    'points' => (int) ($cp->points ?? 0),
                    'order_id' => $cp->order_id ?? null,
                    'convert_status' => (int) ($cp->convert_status ?? 0),
                    'created_at' => isset($cp->created_at) ? date('d M Y', strtotime((string) $cp->created_at)) : '',
                ])
                ->values()
            : collect();
        $clubPointsBalance = (int) $clubPointsHistory->where('convert_status', 0)->sum('points');

        $reviews = Schema::hasTable('reviews')
            ? \App\Models\Review::with('product.product_translations')
                ->where('user_id', $u->id)
                ->latest()
                ->limit(15)
                ->get()
                ->map(fn ($r) => [
                    'id' => (int) $r->id,
                    'product_name' => $r->product?->getTranslation('name') ?? 'Product',
                    'rating' => (int) $r->rating,
                    'comment' => (string) $r->comment,
                    'status' => (int) $r->status,
                    'created_at' => optional($r->created_at)->format('d M Y'),
                ])
                ->values()
            : collect();

        $tickets = Schema::hasTable('tickets')
            ? \App\Models\Ticket::withCount('ticketreplies')
                ->where('user_id', $u->id)
                ->latest()
                ->limit(15)
                ->get()
                ->map(fn ($t) => [
                    'id' => (int) $t->id,
                    'code' => $t->code,
                    'subject' => $t->subject,
                    'status' => $t->status,
                    'replies_count' => (int) $t->ticketreplies_count,
                    'created_at' => optional($t->created_at)->format('d M Y'),
                ])
                ->values()
            : collect();

        $rfqs = Schema::hasTable('rfq_requests')
            ? RfqRequest::where('user_id', $u->id)
                ->latest()
                ->limit(15)
                ->get()
                ->map(fn ($r) => [
                    'id' => (int) $r->id,
                    'reference_code' => $r->reference_code,
                    'company_name' => $r->company_name,
                    'status' => $r->status,
                    'quoted_total_formatted' => $r->quoted_total ? single_price((float) $r->quoted_total) : null,
                    'created_at' => optional($r->created_at)->format('d M Y'),
                ])
                ->values()
            : collect();

        $intelligence = app(CustomerIntelligenceService::class)->analyzeRegisteredCustomer($u);

        return $this->successResponse([
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'account_type' => $u->account_type ?? 'retail',
            'company_name' => $u->company_name,
            'commercial_registration_no' => $u->commercial_registration_no,
            'vat_number' => $u->vat_number ?? null,
            'b2b_status' => $u->b2b_status,
            'customer_group_id' => $u->customer_group_id,
            'customer_group' => $u->customerGroup?->name,
            'address' => $u->address ?? null,
            'city' => $u->city ?? null,
            'country' => $u->country ?? null,
            'orders_count' => (int) $u->orders_count,
            'paid_orders_count' => (int) $paidOrders,
            'pending_orders_count' => (int) $pendingOrders,
            'delivered_orders_count' => (int) $deliveredOrders,
            'cancelled_orders_count' => (int) $cancelledOrders,
            'avg_order_value_formatted' => single_price($avgOrderVal),
            'total_spent' => $totalSpent,
            'total_spent_formatted' => single_price($totalSpent),
            'wishlist_count' => $wishlistCount,
            'club_points_balance' => $clubPointsBalance,
            'club_points_history' => $clubPointsHistory,
            'reviews' => $reviews,
            'tickets' => $tickets,
            'rfqs' => $rfqs,
            'banned' => (bool) $u->banned,
            'verified' => !empty($u->email_verified_at),
            'created_at_formatted' => optional($u->created_at)->format('d M Y, h:i A'),
            'addresses' => $u->addresses->map(fn ($a) => [
                'id' => $a->id,
                'address' => $a->address,
                'city' => $a->city?->name ?? $a->city_id,
                'postal_code' => $a->postal_code,
                'phone' => $a->phone,
                'set_default' => (bool) ($a->set_default ?? false),
            ])->values(),
            'recent_orders' => $recentOrders,
            'lifecycle' => $intelligence['lifecycle'],
            'fraud' => $intelligence['fraud'],
        ]);
    }

    public function storeCustomer(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:190'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'phone' => ['nullable', 'string', 'max:40'],
            'account_type' => ['nullable', 'in:retail,business'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'commercial_registration_no' => ['nullable', 'string', 'max:120'],
            'vat_number' => ['nullable', 'string', 'max:120'],
            'b2b_status' => ['nullable', 'in:pending,approved,rejected'],
            'customer_group_id' => ['nullable', 'integer'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:120'],
            'country' => ['nullable', 'string', 'max:120'],
        ]);

        $user = new User();
        $user->user_type = 'customer';
        $user->name = $validated['name'];
        $user->email = strtolower(trim($validated['email']));
        $user->password = Hash::make($validated['password']);
        $user->phone = $validated['phone'] ?? null;
        $user->email_verified_at = now();
        $user->banned = 0;

        $optionalCols = [
            'account_type' => $validated['account_type'] ?? 'retail',
            'company_name' => $validated['company_name'] ?? null,
            'commercial_registration_no' => $validated['commercial_registration_no'] ?? null,
            'vat_number' => $validated['vat_number'] ?? null,
            'b2b_status' => ($validated['account_type'] ?? 'retail') === 'business'
                ? ($validated['b2b_status'] ?? 'approved')
                : null,
            'customer_group_id' => $validated['customer_group_id'] ?? null,
            'address' => $validated['address'] ?? null,
            'city' => $validated['city'] ?? null,
            'country' => $validated['country'] ?? null,
        ];
        foreach ($optionalCols as $col => $val) {
            if (Schema::hasColumn('users', $col)) {
                $user->{$col} = $val;
            }
        }
        $user->save();

        return $this->successResponse(['id' => $user->id], 'Customer created successfully', 201);
    }

    public function updateCustomer(int $id, Request $request)
    {
        $user = User::where('user_type', 'customer')->findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:190'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:6'],
            'phone' => ['nullable', 'string', 'max:40'],
            'account_type' => ['nullable', 'in:retail,business'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'commercial_registration_no' => ['nullable', 'string', 'max:120'],
            'vat_number' => ['nullable', 'string', 'max:120'],
            'b2b_status' => ['nullable', 'in:pending,approved,rejected'],
            'customer_group_id' => ['nullable', 'integer'],
            'address' => ['nullable', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:120'],
            'country' => ['nullable', 'string', 'max:120'],
        ]);

        $user->name = $validated['name'];
        $user->email = strtolower(trim($validated['email']));
        $user->phone = $validated['phone'] ?? null;
        if (!empty($validated['password'])) {
            $user->password = Hash::make($validated['password']);
        }

        $optionalCols = [
            'account_type' => $validated['account_type'] ?? ($user->account_type ?? 'retail'),
            'company_name' => $validated['company_name'] ?? null,
            'commercial_registration_no' => $validated['commercial_registration_no'] ?? null,
            'vat_number' => $validated['vat_number'] ?? null,
            'b2b_status' => ($validated['account_type'] ?? $user->account_type) === 'business'
                ? ($validated['b2b_status'] ?? $user->b2b_status ?? 'approved')
                : null,
            'customer_group_id' => $validated['customer_group_id'] ?? null,
            'address' => $validated['address'] ?? null,
            'city' => $validated['city'] ?? null,
            'country' => $validated['country'] ?? null,
        ];
        foreach ($optionalCols as $col => $val) {
            if (Schema::hasColumn('users', $col)) {
                $user->{$col} = $val;
            }
        }
        $user->save();

        return $this->successResponse(['id' => $user->id], 'Customer updated successfully');
    }

    public function deleteCustomer(int $id)
    {
        $user = User::where('user_type', 'customer')->findOrFail($id);
        $user->delete();
        return $this->successResponse(null, 'Customer deleted');
    }

    public function toggleCustomerBan(int $id)
    {
        $user = User::where('user_type', 'customer')->findOrFail($id);
        $user->banned = $user->banned ? 0 : 1;
        $user->save();
        return $this->successResponse(
            ['banned' => (bool) $user->banned],
            $user->banned ? 'Customer has been blocked' : 'Customer has been unblocked'
        );
    }

    // --- Sellers & Withdrawals ---
    public function sellers(Request $request)
    {
        $query = Shop::with('user');
        if ($request->filled('search')) {
            $query->where('name', 'like', '%' . $request->search . '%');
        }
        $shops = $query->latest()->paginate(20);
        $items = $shops->getCollection()->map(fn ($s) => [
            'id' => $s->id,
            'user_id' => $s->user_id,
            'name' => $s->name,
            'slug' => $s->slug,
            'owner_name' => $s->user?->name,
            'email' => $s->user?->email,
            'phone' => $s->phone ?: $s->user?->phone,
            'logo' => $s->logo ? uploaded_asset($s->logo) : null,
            'verification_status' => (bool) $s->verification_status,
            'admin_to_pay' => (float) ($s->admin_to_pay ?? 0),
            'admin_to_pay_formatted' => single_price((float) ($s->admin_to_pay ?? 0)),
            'banned' => (bool) ($s->user?->banned ?? false),
            'products_count' => \App\Models\Product::where('user_id', $s->user_id)->count(),
        ])->values();

        return $this->paginatedResponse($shops, $items);
    }

    public function updateSellerApproval(int $id, Request $request)
    {
        $shop = Shop::findOrFail($id);
        $shop->verification_status = $request->boolean('verification_status') ? 1 : 0;
        $shop->save();
        return $this->successResponse($shop, translate('Seller verification status updated.'));
    }

    public function withdrawals()
    {
        $list = SellerWithdrawRequest::with('user.shop')->latest()->paginate(20);
        $items = $list->getCollection()->map(fn ($w) => [
            'id' => $w->id,
            'seller_name' => $w->user?->shop?->name ?? $w->user?->name,
            'amount' => (float) $w->amount,
            'amount_formatted' => single_price((float) $w->amount),
            'message' => $w->message,
            'status' => (int) $w->status,
            'created_at' => optional($w->created_at)->toIso8601String(),
        ])->values();

        return $this->paginatedResponse($list, $items);
    }

    public function approveWithdrawal(int $id)
    {
        $wr = SellerWithdrawRequest::findOrFail($id);
        if ((int) $wr->status === 1) {
            return $this->errorResponse('Already paid.', 422);
        }
        $shop = Shop::where('user_id', $wr->user_id)->first();
        if ($shop) {
            $shop->admin_to_pay = max(0, (float) $shop->admin_to_pay - (float) $wr->amount);
            $shop->save();
        }
        Payment::create([
            'seller_id' => $wr->user_id,
            'amount' => $wr->amount,
            'payment_method' => 'bank_transfer',
            'payment_details' => 'Approved withdrawal #' . $wr->id,
        ]);
        $wr->status = 1;
        $wr->viewed = 1;
        $wr->save();

        return $this->successResponse($wr, translate('Withdrawal approved and recorded.'));
    }

    // --- ecomerceNext Dynamic Homepage Manager ---
    public function homepageConfig()
    {
        HomepageService::ensureCategoryShowcaseSection();
        HomepageService::ensureCommerceShowcaseSections();

        $banners = TopBanner::orderBy('sort_order')->orderBy('id')->get();
        $sections = HomepageSection::whereNotIn('key', ['vehicle_finder', 'vehicle_manufacturers', 'featured_garages'])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $categories = \App\Models\Category::with(['bannerImage', 'catIcon'])
            ->orderBy('level')
            ->orderByDesc('order_level')
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'parent_id', 'level', 'featured', 'banner', 'icon'])
            ->map(fn ($c) => [
                'id' => (int) $c->id,
                'name' => (string) $c->name,
                'slug' => (string) $c->slug,
                'parent_id' => (int) ($c->parent_id ?? 0),
                'level' => (int) ($c->level ?? 0),
                'featured' => (bool) $c->featured,
                'image' => $c->bannerImage?->file_name
                    ? my_asset($c->bannerImage->file_name)
                    : ($c->catIcon?->file_name ? my_asset($c->catIcon->file_name) : null),
            ])->values();

        $brands = \App\Models\Brand::orderByDesc('top')
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'logo', 'top'])
            ->map(fn ($b) => [
                'id' => (int) $b->id,
                'name' => (string) $b->name,
                'slug' => (string) $b->slug,
                'logo' => $b->logo ? (is_numeric($b->logo) ? uploaded_asset($b->logo) : $b->logo) : null,
                'top' => (bool) $b->top,
            ])->values();

        $products = \App\Models\Product::with('thumbnail')
            ->where('published', 1)
            ->orderByDesc('featured')
            ->orderByDesc('num_of_sale')
            ->orderByDesc('id')
            ->limit(250)
            ->get(['id', 'name', 'slug', 'unit_price', 'thumbnail_img', 'category_id', 'featured'])
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'name' => (string) $p->name,
                'slug' => (string) $p->slug,
                'price' => (float) $p->unit_price,
                'price_formatted' => single_price((float) $p->unit_price),
                'category_id' => (int) ($p->category_id ?? 0),
                'featured' => (bool) $p->featured,
                'image' => $p->thumbnail?->file_name ? my_asset($p->thumbnail->file_name) : null,
            ])->values();

        $wholesaleProducts = \App\Models\Product::with('thumbnail')
            ->where('published', 1)
            ->where('wholesale_product', 1)
            ->orderByDesc('featured')
            ->orderByDesc('id')
            ->limit(150)
            ->get(['id', 'name', 'slug', 'unit_price', 'thumbnail_img', 'category_id', 'featured'])
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'name' => (string) $p->name,
                'slug' => (string) $p->slug,
                'price' => (float) $p->unit_price,
                'price_formatted' => single_price((float) $p->unit_price),
                'category_id' => (int) ($p->category_id ?? 0),
                'featured' => (bool) $p->featured,
                'image' => $p->thumbnail?->file_name ? my_asset($p->thumbnail->file_name) : null,
            ])->values();

        $groupProducts = \Illuminate\Support\Facades\Schema::hasTable('group_products')
            ? \App\Models\GroupProduct::where('published', 1)
                ->where('active', 1)
                ->orderByDesc('featured')
                ->orderByDesc('id')
                ->limit(100)
                ->get(['id', 'name', 'slug', 'bundle_price', 'thumbnail_img', 'featured'])
                ->map(fn ($g) => [
                    'id' => (int) $g->id,
                    'name' => (string) $g->name,
                    'slug' => (string) $g->slug,
                    'price' => (float) ($g->bundle_price ?? 0),
                    'price_formatted' => $g->bundle_price ? single_price((float) $g->bundle_price) : 'Slot Sum',
                    'featured' => (bool) ($g->featured ?? false),
                    'image' => $g->thumbnail_img ? (is_numeric($g->thumbnail_img) ? uploaded_asset($g->thumbnail_img) : (string) $g->thumbnail_img) : null,
                ])->values()
            : collect();

        return $this->successResponse([
            'homepage_select' => get_setting('homepage_select', 'metro'),
            'sections' => $sections,
            'banners' => $banners,
            'top_banners' => $banners,
            'testimonials' => Testimonial::orderBy('sort_order')->orderBy('id')->get(),
            'partners' => Partner::orderBy('sort_order')->orderBy('id')->get(),
            'catalog_meta' => [
                'categories' => $categories,
                'brands' => $brands,
                'products' => $products,
                'wholesale_products' => $wholesaleProducts,
                'group_products' => $groupProducts,
            ],
        ]);
    }

    public function reorderHomepageSections(Request $request)
    {
        $validated = $request->validate([
            'order' => ['required', 'array', 'min:1'],
            'order.*' => ['integer'],
        ]);

        foreach (array_values($validated['order']) as $pos => $id) {
            HomepageSection::where('id', (int) $id)->update(['sort_order' => $pos + 1]);
        }
        HomepageService::clearCache();

        return $this->successResponse(
            HomepageSection::orderBy('sort_order')->orderBy('id')->get(),
            translate('Homepage section order updated.')
        );
    }

    public function updateHomepageSection(int $id, Request $request)
    {
        $section = HomepageSection::findOrFail($id);
        $validated = $request->validate([
            'is_enabled' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer'],
            'title_en' => ['nullable', 'string', 'max:255'],
            'title_ar' => ['nullable', 'string', 'max:255'],
            'subtitle_en' => ['nullable', 'string', 'max:500'],
            'subtitle_ar' => ['nullable', 'string', 'max:500'],
            'title_bd' => ['nullable', 'string', 'max:255'],
            'subtitle_bd' => ['nullable', 'string', 'max:500'],
            'config' => ['nullable', 'array'],
        ]);

        if (isset($validated['config']) && is_array($validated['config'])) {
            $validated['config'] = \App\Services\ContentTranslations::preserveJson($validated['config'], $section->config ?? []);
        }

        foreach (['is_enabled', 'sort_order', 'title_en', 'title_ar', 'title_bd', 'subtitle_en', 'subtitle_ar', 'subtitle_bd', 'config'] as $f) {
            if (array_key_exists($f, $validated)) {
                $section->{$f} = $validated[$f];
            }
        }
        $section->save();
        HomepageService::clearCache();

        return $this->successResponse($section, translate('Homepage section updated.'));
    }

    public function storeTopBanner(Request $request)
    {
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:500'],
            'content_ar' => ['nullable', 'string', 'max:500'],
            'content_bd' => ['nullable', 'string', 'max:500'],
            'badge_en' => ['nullable', 'string', 'max:60'],
            'badge_ar' => ['nullable', 'string', 'max:60'],
            'badge_bd' => ['nullable', 'string', 'max:60'],
            'link' => ['nullable', 'string', 'max:255'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $banner = TopBanner::create(array_merge($validated, [
            'sort_order' => ((int) TopBanner::max('sort_order')) + 1,
            'is_active' => $validated['is_active'] ?? true,
        ]));
        HomepageService::clearCache();
        return $this->successResponse($banner, translate('Announcement banner created.'), 201);
    }

    public function updateTopBanner(int $id, Request $request)
    {
        $banner = TopBanner::findOrFail($id);
        $validated = $request->validate([
            'content' => ['sometimes', 'required', 'string', 'max:500'],
            'content_ar' => ['nullable', 'string', 'max:500'],
            'content_bd' => ['nullable', 'string', 'max:500'],
            'badge_en' => ['nullable', 'string', 'max:60'],
            'badge_ar' => ['nullable', 'string', 'max:60'],
            'badge_bd' => ['nullable', 'string', 'max:60'],
            'link' => ['nullable', 'string', 'max:255'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        foreach (['content', 'content_ar', 'content_bd', 'badge_en', 'badge_ar', 'badge_bd', 'link', 'is_active'] as $f) {
            if (array_key_exists($f, $validated)) {
                $banner->{$f} = $validated[$f];
            }
        }
        $banner->save();
        HomepageService::clearCache();

        return $this->successResponse($banner, translate('Announcement banner updated.'));
    }

    public function deleteTopBanner(int $id)
    {
        TopBanner::findOrFail($id)->delete();
        HomepageService::clearCache();
        return $this->successResponse(null, translate('Banner deleted.'));
    }

    public function storeTestimonial(Request $request)
    {
        $validated = $request->validate([
            'author_name_en' => ['required', 'string', 'max:120'],
            'author_name_ar' => ['nullable', 'string', 'max:120'],
            'company_en' => ['nullable', 'string', 'max:140'],
            'company_ar' => ['nullable', 'string', 'max:140'],
            'role_en' => ['nullable', 'string', 'max:120'],
            'role_ar' => ['nullable', 'string', 'max:120'],
            'quote_en' => ['required', 'string', 'max:1000'],
            'quote_ar' => ['nullable', 'string', 'max:1000'],
            'quote_bd' => ['nullable', 'string', 'max:1000'],
            'role_bd' => ['nullable', 'string', 'max:120'],
            'rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $item = Testimonial::create(array_merge($validated, [
            'rating' => $validated['rating'] ?? 5,
            'sort_order' => ((int) Testimonial::max('sort_order')) + 1,
            'is_active' => $validated['is_active'] ?? true,
        ]));
        HomepageService::clearCache();

        return $this->successResponse($item, translate('Testimonial added.'), 201);
    }

    public function updateTestimonial(int $id, Request $request)
    {
        abort_unless(in_array($request->user()?->user_type, ['admin', 'staff'], true), 403);
        $item = Testimonial::findOrFail($id);
        $validated = $request->validate([
            'author_name_en' => ['sometimes', 'required', 'string', 'max:120'],
            'author_name_ar' => ['nullable', 'string', 'max:120'],
            'company_en' => ['nullable', 'string', 'max:140'],
            'company_ar' => ['nullable', 'string', 'max:140'],
            'role_en' => ['nullable', 'string', 'max:120'],
            'role_ar' => ['nullable', 'string', 'max:120'],
            'quote_en' => ['sometimes', 'required', 'string', 'max:1000'],
            'quote_ar' => ['nullable', 'string', 'max:1000'],
            'quote_bd' => ['nullable', 'string', 'max:1000'],
            'role_bd' => ['nullable', 'string', 'max:120'],
            'rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'is_active' => ['nullable', 'boolean'],
        ]);
        foreach ($validated as $k => $v) {
            $item->{$k} = $v;
        }
        $item->save();
        HomepageService::clearCache();

        return $this->successResponse($item, translate('Testimonial updated.'));
    }

    public function deleteTestimonial(int $id)
    {
        Testimonial::findOrFail($id)->delete();
        HomepageService::clearCache();
        return $this->successResponse(null, translate('Testimonial deleted.'));
    }

    public function storePartner(Request $request)
    {
        $validated = $request->validate([
            'name_en' => ['required', 'string', 'max:140'],
            'name_ar' => ['nullable', 'string', 'max:140'],
            'logo' => ['nullable', 'string', 'max:255'],
            'url' => ['nullable', 'string', 'max:255'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $partner = Partner::create(array_merge($validated, [
            'sort_order' => ((int) Partner::max('sort_order')) + 1,
            'is_active' => $validated['is_active'] ?? true,
        ]));
        HomepageService::clearCache();

        return $this->successResponse($partner, translate('Partner added.'), 201);
    }

    public function updatePartner(int $id, Request $request)
    {
        abort_unless(in_array($request->user()?->user_type, ['admin', 'staff'], true), 403);
        $partner = Partner::findOrFail($id);
        $validated = $request->validate([
            'name_en' => ['sometimes', 'required', 'string', 'max:140'],
            'name_ar' => ['nullable', 'string', 'max:140'],
            'logo' => ['nullable', 'string', 'max:255'],
            'url' => ['nullable', 'string', 'max:255'],
            'is_active' => ['nullable', 'boolean'],
        ]);
        foreach ($validated as $k => $v) {
            $partner->{$k} = $v;
        }
        $partner->save();
        HomepageService::clearCache();

        return $this->successResponse($partner, translate('Partner updated.'));
    }

    public function deletePartner(int $id)
    {
        Partner::findOrFail($id)->delete();
        HomepageService::clearCache();
        return $this->successResponse(null, translate('Partner deleted.'));
    }

    // --- ecomerceNext B2B & RFQ Manager ---
    public function b2bOverview()
    {
        return $this->successResponse([
            'accounts' => User::with('customerGroup')->where('account_type', 'business')->latest()->get(),
            'groups' => CustomerGroup::orderBy('discount_percent')->get(),
            'rfqs' => RfqRequest::with(['items', 'user'])->latest()->paginate(20)->items(),
        ]);
    }

    public function updateB2BAccount(int $id, Request $request)
    {
        $user = User::where('account_type', 'business')->findOrFail($id);
        $statusVal = $request->input('b2b_status', $request->input('status'));
        $request->merge(['b2b_status' => $statusVal]);

        $validated = $request->validate([
            'b2b_status' => ['required', 'in:pending,approved,rejected'],
            'customer_group_id' => ['nullable', 'integer', 'exists:customer_groups,id'],
        ]);
        $user->b2b_status = $validated['b2b_status'];
        if ($request->has('customer_group_id')) {
            $user->customer_group_id = $validated['customer_group_id'] ?: null;
        }
        $user->save();

        return $this->successResponse($user, translate('B2B account updated.'));
    }

    public function storeRfq(Request $request)
    {
        $validated = $request->validate([
            'company_name' => ['required', 'string', 'max:190'],
            'contact_name' => ['required', 'string', 'max:190'],
            'phone' => ['required', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:190'],
            'vat_number' => ['nullable', 'string', 'max:80'],
            'city' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:3000'],
            'items' => ['nullable', 'array'],
            'items.*.part_name' => ['required_with:items', 'string', 'max:255'],
            'items.*.oem_number' => ['nullable', 'string', 'max:120'],
            'items.*.sku' => ['nullable', 'string', 'max:120'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1'],
            'items.*.target_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $rfq = RfqRequest::create([
            'reference_code' => 'RFQ-' . strtoupper(substr(uniqid(), -6)),
            'company_name' => $validated['company_name'],
            'contact_name' => $validated['contact_name'],
            'phone' => $validated['phone'],
            'email' => $validated['email'] ?? null,
            'vat_number' => $validated['vat_number'] ?? null,
            'city' => $validated['city'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'status' => 'pending',
        ]);

        foreach ($validated['items'] ?? [] as $it) {
            if (empty($it['part_name'])) {
                continue;
            }
            RfqItem::create([
                'rfq_request_id' => $rfq->id,
                'part_name' => $it['part_name'],
                'oem_number' => $it['oem_number'] ?? null,
                'sku' => $it['sku'] ?? null,
                'quantity' => max(1, (int) ($it['quantity'] ?? 1)),
                'target_price' => isset($it['target_price']) && $it['target_price'] !== '' ? (float) $it['target_price'] : null,
            ]);
        }

        return $this->successResponse($rfq->load('items'), 'RFQ created successfully', 201);
    }

    public function updateRfq(int $id, Request $request)
    {
        $rfq = RfqRequest::findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:pending,reviewed,quoted,approved,rejected'],
            'admin_response' => ['nullable', 'string', 'max:3000'],
            'quoted_total' => ['nullable', 'numeric', 'min:0'],
        ]);
        $rfq->fill($validated);
        $rfq->save();

        return $this->successResponse($rfq->load('items'), translate('RFQ updated.'));
    }

    public function deleteRfq(int $id)
    {
        $rfq = RfqRequest::findOrFail($id);
        $rfq->items()->delete();
        $rfq->delete();
        return $this->successResponse(null, 'RFQ deleted');
    }
}
