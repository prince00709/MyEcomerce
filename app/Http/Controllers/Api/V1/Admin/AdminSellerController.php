<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\Payment;
use App\Models\Product;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use App\Models\Order;
use App\Http\Resources\Api\V1\UserResource;
use Carbon\Carbon;

class AdminSellerController extends Controller
{
    use ApiResponseTrait, ChecksAdminPermissions;

    /**
     * All Sellers & Applied Sellers listing.
     */
    public function index(Request $request)
    {
        $tab = (string) $request->input('tab', 'all');
        $search = trim((string) $request->input('search', ''));
        $verified = (string) $request->input('verified', '');
        $banned = (string) $request->input('banned', '');

        $query = Shop::with('user');

        if ($tab === 'applied') {
            $query->where(function ($q) {
                $q->where('registration_approval', 0)
                    ->orWhere('verification_status', 0);
            });
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($u) => $u
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%"));
            });
        }

        if ($verified === '1') {
            $query->where('verification_status', 1);
        } elseif ($verified === '0') {
            $query->where('verification_status', 0);
        }

        if ($banned === '1') {
            $query->whereHas('user', fn ($u) => $u->where('banned', 1));
        } elseif ($banned === '0') {
            $query->whereHas('user', fn ($u) => $u->where('banned', 0));
        }

        $statusFilter = (string) $request->input('status_filter', '');
        if ($statusFilter === 'suspicious') {
            $query->whereHas('user', fn ($u) => $u->where('is_suspicious', 1));
        } elseif ($statusFilter === 'banned') {
            $query->whereHas('user', fn ($u) => $u->where('banned', 1));
        } elseif ($statusFilter === 'regular') {
            $query->whereHas('user', fn ($u) => $u->where('banned', 0)->where('is_suspicious', 0));
        }

        $sellerType = (string) $request->input('seller_type', '');
        if ($sellerType !== '' && Schema::hasColumn('shops', 'seller_type')) {
            $query->where('seller_type', $sellerType);
        }

        $shops = $query->latest()->paginate(50);

        $shopIds = $shops->getCollection()->pluck('id')->all();
        $userIds = $shops->getCollection()->pluck('user_id')->filter()->all();

        $productCounts = !empty($userIds)
            ? Product::whereIn('user_id', $userIds)
                ->select('user_id', DB::raw('COUNT(*) as total'))
                ->groupBy('user_id')
                ->pluck('total', 'user_id')
            : collect();

        $followerCounts = (!empty($shopIds) && Schema::hasTable('follow_sellers'))
            ? DB::table('follow_sellers')
                ->whereIn('shop_id', $shopIds)
                ->select('shop_id', DB::raw('COUNT(*) as total'))
                ->groupBy('shop_id')
                ->pluck('total', 'shop_id')
            : collect();

        $items = $shops->getCollection()->map(function ($s) use ($productCounts, $followerCounts) {
            $realFollowers = (int) ($followerCounts[$s->id] ?? 0);
            $customFollowers = (int) ($s->custom_followers ?? 0);
            $verificationInfo = null;
            if (!empty($s->verification_info)) {
                $decoded = json_decode((string) $s->verification_info, true);
                $verificationInfo = is_array($decoded) ? $decoded : null;
            }

            return [
                'id' => $s->id,
                'user_id' => $s->user_id,
                'name' => $s->name,
                'seller_type' => $s->seller_type ?: 'retail_shop',
                'slug' => $s->slug,
                'owner_name' => $s->user?->name,
                'email' => $s->user?->email,
                'phone' => $s->phone ?: $s->user?->phone,
                'address' => $s->address,
                'logo' => $s->logo ? uploaded_asset($s->logo) : null,
                'registration_approval' => (bool) ($s->registration_approval ?? true),
                'verification_status' => (bool) $s->verification_status,
                'verification_info' => $verificationInfo,
                'rating' => round((float) ($s->rating ?? 0), 2),
                'num_of_reviews' => (int) ($s->num_of_reviews ?? 0),
                'num_of_sale' => (int) ($s->num_of_sale ?? 0),
                'followers_count' => $realFollowers,
                'custom_followers' => $customFollowers,
                'total_followers' => $realFollowers + $customFollowers,
                'commission_percentage' => $s->commission_percentage !== null ? (float) $s->commission_percentage : null,
                'admin_to_pay' => (float) ($s->admin_to_pay ?? 0),
                'admin_to_pay_formatted' => single_price((float) ($s->admin_to_pay ?? 0)),
                'products_count' => (int) ($productCounts[$s->user_id] ?? 0),
                'banned' => (bool) ($s->user?->banned ?? false),
                'is_suspicious' => (bool) ($s->user?->is_suspicious ?? false),
                'email_verified' => !empty($s->user?->email_verified_at),
                'bank_name' => $s->bank_name,
                'bank_acc_name' => $s->bank_acc_name,
                'bank_acc_no' => $s->bank_acc_no,
                'created_at_formatted' => optional($s->created_at)->format('d M Y'),
            ];
        })->values();

        return $this->paginatedResponse($shops, $items);
    }

    /**
     * Create a new Seller & Shop.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:190'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'phone' => ['nullable', 'string', 'max:40'],
            'shop_name' => ['required', 'string', 'max:190'],
            'seller_type' => ['nullable', 'in:oem_distributor,wholesaler,retail_shop,aftermarket,workshop_supplier'],
            'address' => ['nullable', 'string', 'max:255'],
            'commission_percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);

        $user = new User();
        $user->name = $validated['name'];
        $user->email = strtolower(trim($validated['email']));
        $user->phone = $validated['phone'] ?? null;
        $user->password = Hash::make($validated['password']);
        $user->user_type = 'seller';
        $user->email_verified_at = now();
        $user->banned = 0;
        $user->save();

        $shop = new Shop();
        $shop->user_id = $user->id;
        $shop->name = $validated['shop_name'];
        if (Schema::hasColumn('shops', 'seller_type')) {
            $shop->seller_type = $validated['seller_type'] ?? 'retail_shop';
        }
        $shop->slug = Str::slug($validated['shop_name']) . '-' . $user->id;
        $shop->phone = $validated['phone'] ?? null;
        $shop->address = $validated['address'] ?? null;
        $shop->registration_approval = 1;
        $shop->verification_status = 1;
        if (isset($validated['commission_percentage'])) {
            $shop->commission_percentage = (float) $validated['commission_percentage'];
        }
        $shop->save();

        return $this->successResponse(['id' => $shop->id], 'Seller created successfully', 201);
    }

    protected function ensureSellerShopTarget(Shop $shop): ?\Illuminate\Http\JsonResponse
    {
        if (!$shop->user || $shop->user->user_type !== 'seller') {
            return $this->errorResponse('This operation can only target seller accounts.', 403);
        }

        return null;
    }

    /**
     * Update Seller & Shop details.
     */
    public function update(int $id, Request $request)
    {
        $shop = Shop::with('user')->findOrFail($id);
        if ($denied = $this->ensureSellerShopTarget($shop)) {
            return $denied;
        }
        $user = $shop->user;

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:190'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email,' . ($user?->id ?? 0)],
            'password' => ['nullable', 'string', 'min:6'],
            'phone' => ['nullable', 'string', 'max:40'],
            'shop_name' => ['required', 'string', 'max:190'],
            'seller_type' => ['nullable', 'in:oem_distributor,wholesaler,retail_shop,aftermarket,workshop_supplier'],
            'address' => ['nullable', 'string', 'max:255'],
            'commission_percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);

        if ($user) {
            $user->name = $validated['name'];
            $user->email = strtolower(trim($validated['email']));
            $user->phone = $validated['phone'] ?? $user->phone;
            if (!empty($validated['password'])) {
                $user->password = Hash::make($validated['password']);
            }
            $user->save();
        }

        $shop->name = $validated['shop_name'];
        if (Schema::hasColumn('shops', 'seller_type') && !empty($validated['seller_type'])) {
            $shop->seller_type = $validated['seller_type'];
        }
        $shop->phone = $validated['phone'] ?? $shop->phone;
        $shop->address = $validated['address'] ?? $shop->address;
        if (array_key_exists('commission_percentage', $validated)) {
            $shop->commission_percentage = $validated['commission_percentage'] !== null
                ? (float) $validated['commission_percentage']
                : null;
        }
        $shop->save();

        return $this->successResponse(['id' => $shop->id], 'Seller updated successfully');
    }

    /**
     * Delete Seller & Shop.
     */
    public function destroy(int $id)
    {
        $shop = Shop::with('user')->findOrFail($id);
        if ($denied = $this->ensureSellerShopTarget($shop)) {
            return $denied;
        }
        $user = $shop->user;
        $shop->delete();
        if ($user && $user->user_type === 'seller') {
            $user->delete();
        }
        return $this->successResponse(null, 'Seller deleted successfully');
    }

    /**
     * Approve or reject Applied Seller registration.
     */
    public function approveRegistration(int $id, Request $request)
    {
        $shop = Shop::findOrFail($id);
        $approve = $request->has('approved') ? $request->boolean('approved') : !$shop->registration_approval;
        $shop->registration_approval = $approve ? 1 : 0;
        if ($approve) {
            $shop->verification_status = 1;
        }
        $shop->save();

        return $this->successResponse([
            'id' => $shop->id,
            'registration_approval' => (bool) $shop->registration_approval,
            'verification_status' => (bool) $shop->verification_status,
        ], $approve ? 'Seller application approved' : 'Seller approval revoked');
    }

    /**
     * Ban / Unban a seller user account.
     */
    public function toggleBan(int $id)
    {
        $shop = Shop::with('user')->findOrFail($id);
        if ($denied = $this->ensureSellerShopTarget($shop)) {
            return $denied;
        }
        $shop->user->banned = $shop->user->banned ? 0 : 1;
        $shop->user->save();

        return $this->successResponse([
            'id' => $shop->id,
            'banned' => (bool) $shop->user->banned,
        ], $shop->user->banned ? 'Seller banned' : 'Seller unbanned');
    }

    /**
     * Update Seller Rating & Custom Followers.
     */
    public function updateRatingFollowers(int $id, Request $request)
    {
        $shop = Shop::findOrFail($id);
        $validated = $request->validate([
            'rating' => ['required', 'numeric', 'min:0', 'max:5'],
            'custom_followers' => ['required', 'integer', 'min:0', 'max:10000000'],
        ]);

        $shop->rating = round((float) $validated['rating'], 2);
        $shop->custom_followers = (int) $validated['custom_followers'];
        $shop->save();

        return $this->successResponse([
            'id' => $shop->id,
            'rating' => (float) $shop->rating,
            'custom_followers' => (int) $shop->custom_followers,
        ], 'Seller rating & followers updated');
    }

    /**
     * Record a direct payout to a seller.
     */
    public function paySeller(int $id, Request $request)
    {
        $shop = Shop::with('user')->findOrFail($id);
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'payment_method' => ['required', 'string', 'max:60'],
            'txn_code' => ['nullable', 'string', 'max:120'],
            'payment_details' => ['nullable', 'string', 'max:500'],
        ]);

        $amount = (float) $validated['amount'];
        $shop->admin_to_pay = max(0, (float) $shop->admin_to_pay - $amount);
        $shop->save();

        $payment = Payment::create([
            'seller_id' => $shop->user_id,
            'amount' => $amount,
            'payment_method' => $validated['payment_method'],
            'txn_code' => $validated['txn_code'] ?? null,
            'payment_details' => $validated['payment_details'] ?? ('Admin payout to ' . $shop->name),
        ]);

        return $this->successResponse($payment, 'Payout recorded successfully', 201);
    }

    /**
     * Completed Seller Payouts History.
     */
    public function payouts(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $sellerId = $request->integer('seller_id', 0);
        $query = Payment::with(['user.shop'])->latest();

        if ($sellerId > 0) {
            $query->where('seller_id', $sellerId);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('txn_code', 'like', "%{$search}%")
                    ->orWhere('payment_method', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"))
                    ->orWhereHas('user.shop', fn ($s) => $s->where('name', 'like', "%{$search}%"));
            });
        }

        $list = $query->paginate(30);
        $items = $list->getCollection()->map(fn ($p) => [
            'id' => $p->id,
            'seller_id' => $p->seller_id,
            'seller_name' => $p->user?->name ?? 'Seller #' . $p->seller_id,
            'shop_name' => $p->user?->shop?->name ?? '—',
            'amount' => (float) $p->amount,
            'amount_formatted' => single_price((float) $p->amount),
            'payment_method' => $p->payment_method ?: 'bank_transfer',
            'txn_code' => $p->txn_code,
            'payment_details' => $p->payment_details,
            'created_at_formatted' => optional($p->created_at)->format('d M Y, h:i A'),
        ])->values();

        return $this->paginatedResponse($list, $items);
    }

    /**
     * Global Seller Commission Configuration.
     */
    public function commissionSettings()
    {
        return $this->successResponse([
            'vendor_commission_activation' => (bool) ((int) get_setting('vendor_commission_activation', 1)),
            'seller_commission_type' => (string) get_setting('seller_commission_type', 'fixed_rate'),
            'vendor_commission' => (float) get_setting('vendor_commission', 20),
            'category_wise_commission' => (bool) ((int) get_setting('category_wise_commission', 0)),
            'seller_min_withdraw_amount' => (float) get_setting('seller_min_withdraw_amount', 0),
        ]);
    }

    public function updateCommissionSettings(Request $request)
    {
        $validated = $request->validate([
            'vendor_commission_activation' => ['required', 'boolean'],
            'seller_commission_type' => ['required', 'in:fixed_rate,seller_based,seller_type_based,category_based'],
            'vendor_commission' => ['required', 'numeric', 'min:0', 'max:100'],
            'seller_min_withdraw_amount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $this->saveSetting('vendor_commission_activation', $validated['vendor_commission_activation'] ? '1' : '0');
        $this->saveSetting('seller_commission_type', $validated['seller_commission_type']);
        $this->saveSetting('vendor_commission', (string) $validated['vendor_commission']);
        $this->saveSetting('category_wise_commission', $validated['seller_commission_type'] === 'category_based' ? '1' : '0');
        if (array_key_exists('seller_min_withdraw_amount', $validated)) {
            $this->saveSetting('seller_min_withdraw_amount', (string) ($validated['seller_min_withdraw_amount'] ?? 0));
        }

        try {
            Artisan::call('cache:clear');
        } catch (\Throwable $e) {
            // ignore
        }

        return $this->successResponse($validated, 'Seller commission settings saved');
    }

    /**
     * Seller Based Commission update.
     */
    public function updateSellerCommission(int $id, Request $request)
    {
        $shop = Shop::findOrFail($id);
        $validated = $request->validate([
            'commission_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
        ]);
        $shop->commission_percentage = (float) $validated['commission_percentage'];
        $shop->save();

        return $this->successResponse([
            'id' => $shop->id,
            'commission_percentage' => (float) $shop->commission_percentage,
        ], 'Seller commission updated');
    }

    /**
     * Seller Type Based Commission list & update.
     */
    public function sellerTypeCommissions()
    {
        $raw = get_setting('seller_type_commissions', '{}');
        $stored = is_string($raw) ? json_decode($raw, true) : (is_array($raw) ? $raw : []);
        if (!is_array($stored)) {
            $stored = [];
        }

        $defaultRate = (float) get_setting('vendor_commission', 20);
        $hasSellerTypeCol = Schema::hasColumn('shops', 'seller_type');

        $counts = [];
        if ($hasSellerTypeCol) {
            $rows = Shop::selectRaw("COALESCE(NULLIF(seller_type, ''), 'retail_shop') as st, COUNT(*) as cnt")
                ->groupBy('st')
                ->pluck('cnt', 'st');
            $counts = $rows->toArray();
        } else {
            $counts['retail_shop'] = Shop::count();
        }

        $definitions = [
            ['key' => 'oem_distributor', 'label' => 'OEM Distributor', 'description' => 'Authorized original equipment & genuine brand distributors'],
            ['key' => 'wholesaler', 'label' => 'Wholesaler', 'description' => 'High-volume B2B bulk spare parts suppliers'],
            ['key' => 'retail_shop', 'label' => 'Retail Shop', 'description' => 'Standard automotive spare parts retail stores'],
            ['key' => 'aftermarket', 'label' => 'Aftermarket', 'description' => 'Aftermarket & replacement parts vendors'],
            ['key' => 'workshop_supplier', 'label' => 'Workshop / Fleet', 'description' => 'Dedicated workshop & fleet maintenance parts suppliers'],
        ];

        $items = array_map(function ($def) use ($stored, $defaultRate, $counts) {
            $key = $def['key'];
            $rate = array_key_exists($key, $stored) ? (float) $stored[$key] : $defaultRate;
            return [
                'key' => $key,
                'label' => $def['label'],
                'description' => $def['description'],
                'commission_rate' => $rate,
                'sellers_count' => (int) ($counts[$key] ?? 0),
            ];
        }, $definitions);

        return $this->successResponse([
            'is_active_mode' => (string) get_setting('seller_commission_type', 'fixed_rate') === 'seller_type_based',
            'default_rate' => $defaultRate,
            'items' => $items,
        ]);
    }

    public function updateSellerTypeCommissions(Request $request)
    {
        $validated = $request->validate([
            'rates' => ['required', 'array'],
            'rates.oem_distributor' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'rates.wholesaler' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'rates.retail_shop' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'rates.aftermarket' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'rates.workshop_supplier' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'sync_to_shops' => ['nullable', 'boolean'],
        ]);

        $raw = get_setting('seller_type_commissions', '{}');
        $stored = is_string($raw) ? json_decode($raw, true) : (is_array($raw) ? $raw : []);
        if (!is_array($stored)) {
            $stored = [];
        }

        $allowedKeys = ['oem_distributor', 'wholesaler', 'retail_shop', 'aftermarket', 'workshop_supplier'];
        $syncedShops = 0;
        $syncToShops = !empty($validated['sync_to_shops']);
        $hasSellerTypeCol = Schema::hasColumn('shops', 'seller_type');

        foreach ($allowedKeys as $key) {
            if (array_key_exists($key, $validated['rates']) && $validated['rates'][$key] !== null) {
                $rate = (float) $validated['rates'][$key];
                $stored[$key] = $rate;

                if ($syncToShops && $hasSellerTypeCol) {
                    $q = Shop::query();
                    if ($key === 'retail_shop') {
                        $q->where(function ($sub) {
                            $sub->where('seller_type', 'retail_shop')
                                ->orWhereNull('seller_type')
                                ->orWhere('seller_type', '');
                        });
                    } else {
                        $q->where('seller_type', $key);
                    }
                    $syncedShops += $q->update(['commission_percentage' => $rate]);
                }
            }
        }

        $this->saveSetting('seller_type_commissions', json_encode($stored));

        try {
            Artisan::call('cache:clear');
        } catch (\Throwable $e) {
            // ignore
        }

        $msg = $syncToShops
            ? "Seller type commissions saved and synced to {$syncedShops} seller(s)"
            : 'Seller type commissions saved';

        return $this->successResponse([
            'rates' => $stored,
            'synced_shops' => $syncedShops,
        ], $msg);
    }

    /**
     * Category Based Commission list & update.
     */
    public function categoryCommissions(Request $request)
    {
        $search = trim((string) $request->input('search', ''));
        $query = Category::orderBy('order_level', 'desc')->orderBy('name');
        if ($search !== '') {
            $query->where('name', 'like', "%{$search}%");
        }
        $categories = $query->paginate(50);
        $items = $categories->getCollection()->map(fn ($c) => [
            'id' => $c->id,
            'name' => $c->getTranslation('name'),
            'level' => (int) ($c->level ?? 0),
            'commision_rate' => (float) ($c->commision_rate ?? 0),
        ])->values();

        return $this->paginatedResponse($categories, $items);
    }

    public function updateCategoryCommission(int $categoryId, Request $request)
    {
        $cat = Category::findOrFail($categoryId);
        $validated = $request->validate([
            'commision_rate' => ['required', 'numeric', 'min:0', 'max:100'],
        ]);
        $cat->commision_rate = (float) $validated['commision_rate'];
        $cat->save();

        return $this->successResponse([
            'id' => $cat->id,
            'commision_rate' => (float) $cat->commision_rate,
        ], 'Category commission rate updated');
    }

    /**
     * Seller Verification Form builder get & save.
     */
    public function getVerificationForm()
    {
        $raw = get_setting('verification_form');
        $fields = json_decode((string) $raw, true);
        if (!is_array($fields)) {
            $fields = [];
        }
        return $this->successResponse($fields);
    }

    public function saveVerificationForm(Request $request)
    {
        $validated = $request->validate([
            'fields' => ['required', 'array'],
            'fields.*.type' => ['required', 'in:text,textarea,select,multi_select,radio,file'],
            'fields.*.label' => ['required', 'string', 'max:190'],
            'fields.*.placeholder' => ['nullable', 'string', 'max:255'],
            'fields.*.required' => ['nullable', 'boolean'],
            'fields.*.options' => ['nullable', 'array'],
        ]);

        $normalized = collect($validated['fields'])->map(function ($f) {
            $item = [
                'type' => $f['type'],
                'label' => trim((string) $f['label']),
                'placeholder' => trim((string) ($f['placeholder'] ?? '')),
                'required' => (bool) ($f['required'] ?? false),
            ];
            if (in_array($f['type'], ['select', 'multi_select', 'radio'], true)) {
                $opts = array_values(array_filter(array_map('trim', (array) ($f['options'] ?? []))));
                $item['options'] = json_encode($opts);
            }
            return $item;
        })->values()->all();

        $this->saveSetting('verification_form', json_encode($normalized));

        try {
            Artisan::call('cache:clear');
        } catch (\Throwable $e) {
            // ignore
        }

        return $this->successResponse($normalized, 'Seller verification form saved');
    }

    private function saveSetting(string $type, string $value): void
    {
        $setting = BusinessSetting::where('type', $type)->first();
        if ($setting) {
            $setting->value = $value;
            $setting->save();
        } else {
            BusinessSetting::create(['type' => $type, 'value' => $value]);
        }
    }

    /**
     * Full Seller Profile Details + Dynamic Lifecycle & History.
     */
    public function show(int $id)
    {
        $shop = Shop::with('user')->findOrFail($id);
        $user = $shop->user;
        $userId = (int) $shop->user_id;

        $products = Product::where('user_id', $userId)->latest()->limit(12)->get();
        $productsCount = Product::where('user_id', $userId)->count();
        $publishedProductsCount = Product::where('user_id', $userId)->where('published', 1)->count();

        $orders = Order::where('seller_id', $userId)->withCount('orderDetails')->latest()->limit(15)->get();
        $ordersCount = Order::where('seller_id', $userId)->count();
        $deliveredOrdersCount = Order::where('seller_id', $userId)->where('delivery_status', 'delivered')->count();
        $cancelledOrdersCount = Order::where('seller_id', $userId)->where('delivery_status', 'cancelled')->count();
        $totalSales = (float) Order::where('seller_id', $userId)->where('delivery_status', '!=', 'cancelled')->sum('grand_total');

        $payments = Payment::where('seller_id', $userId)->latest()->limit(15)->get();
        $totalPaidOut = (float) Payment::where('seller_id', $userId)->sum('amount');

        $withdrawals = SellerWithdrawRequest::where('user_id', $userId)->latest()->limit(10)->get();
        $realFollowers = Schema::hasTable('follow_sellers')
            ? (int) DB::table('follow_sellers')->where('shop_id', $shop->id)->count()
            : 0;

        $isBanned = (bool) ($user?->banned ?? false);
        $isSuspicious = (bool) ($user?->is_suspicious ?? false);
        $emailVerified = !empty($user?->email_verified_at);
        $isVerified = (bool) $shop->verification_status;
        $isApproved = (bool) ($shop->registration_approval ?? true);

        // Compute dynamic seller lifecycle stage
        if ($isBanned) {
            $stage = ['code' => 'banned', 'label' => 'Banned / Suspended', 'tone' => 'rose'];
        } elseif ($isSuspicious) {
            $stage = ['code' => 'suspicious', 'label' => 'Suspicious / Watchlist', 'tone' => 'amber'];
        } elseif (!$isVerified || !$isApproved) {
            $stage = ['code' => 'pending', 'label' => 'Pending Verification', 'tone' => 'amber'];
        } elseif ($ordersCount >= 5 || $totalSales >= 5000) {
            $stage = ['code' => 'top_seller', 'label' => 'Top Performing Seller', 'tone' => 'violet'];
        } elseif ($productsCount > 0) {
            $stage = ['code' => 'active_store', 'label' => 'Active Storefront', 'tone' => 'emerald'];
        } else {
            $stage = ['code' => 'onboarding', 'label' => 'Onboarding (No Products)', 'tone' => 'sky'];
        }

        $createdAt = $shop->created_at ? Carbon::parse($shop->created_at) : ($user?->created_at ? Carbon::parse($user->created_at) : null);
        $ageDays = $createdAt ? max(0, (int) $createdAt->diffInDays(now())) : 0;

        $steps = [
            ['key' => 'registered', 'label' => 'Registered', 'completed' => true, 'date' => $createdAt?->format('d M Y')],
            ['key' => 'email_verified', 'label' => 'Email Verified', 'completed' => $emailVerified, 'date' => $user?->email_verified_at ? Carbon::parse($user->email_verified_at)->format('d M Y') : null],
            ['key' => 'shop_verified', 'label' => 'Shop Verified', 'completed' => $isVerified && $isApproved, 'date' => $isVerified ? optional($shop->updated_at)->format('d M Y') : null],
            ['key' => 'products_listed', 'label' => 'Products Listed', 'completed' => $productsCount > 0, 'date' => $productsCount > 0 ? "{$productsCount} items" : null],
            ['key' => 'sales_active', 'label' => 'Active Sales', 'completed' => $ordersCount > 0, 'date' => $ordersCount > 0 ? "{$ordersCount} orders" : null],
        ];

        $timeline = [];
        if ($createdAt) {
            $timeline[] = [
                'id' => 'shop-created-' . $shop->id,
                'type' => 'shop_created',
                'tone' => 'slate',
                'title' => 'Seller Shop Registered',
                'description' => "{$shop->name} created by " . ($user?->name ?? 'Seller'),
                'timestamp' => $createdAt->timestamp,
                'date_formatted' => $createdAt->format('d M Y, h:i A'),
                'order_encrypted_id' => null,
            ];
        }
        if ($emailVerified) {
            $vAt = Carbon::parse($user->email_verified_at);
            $timeline[] = [
                'id' => 'email-verified-' . $shop->id,
                'type' => 'verified',
                'tone' => 'emerald',
                'title' => 'Email Address Verified',
                'description' => "Verified {$user->email}",
                'timestamp' => $vAt->timestamp,
                'date_formatted' => $vAt->format('d M Y, h:i A'),
                'order_encrypted_id' => null,
            ];
        }
        foreach ($products->take(6) as $prod) {
            $ts = $prod->created_at ? Carbon::parse($prod->created_at)->timestamp : time();
            $timeline[] = [
                'id' => 'prod-' . $prod->id,
                'type' => 'product',
                'tone' => 'sky',
                'title' => 'Product Listed: ' . $prod->name,
                'description' => single_price((float) $prod->unit_price) . ' · ' . ($prod->published ? 'Published' : 'Draft'),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }
        foreach ($orders->take(10) as $o) {
            $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));
            $status = $o->delivery_status ?: 'pending';
            $timeline[] = [
                'id' => 'order-' . $o->id,
                'type' => $status === 'cancelled' ? 'order_cancelled' : ($status === 'delivered' ? 'order_delivered' : 'order_placed'),
                'tone' => $status === 'delivered' ? 'emerald' : ($status === 'cancelled' ? 'rose' : 'amber'),
                'title' => "Store Order #{$o->code} — " . ucfirst(str_replace('_', ' ', $status)),
                'description' => single_price((float) $o->grand_total) . ' · ' . ($o->payment_status === 'paid' ? 'Paid' : 'Unpaid'),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => encrypt((string) $o->id),
            ];
        }
        foreach ($payments->take(8) as $p) {
            $ts = $p->created_at ? Carbon::parse($p->created_at)->timestamp : time();
            $timeline[] = [
                'id' => 'payout-' . $p->id,
                'type' => 'payout',
                'tone' => 'violet',
                'title' => 'Payout Sent — ' . single_price((float) $p->amount),
                'description' => strtoupper(str_replace('_', ' ', (string) ($p->payment_method ?: 'bank_transfer'))) . ($p->txn_code ? " · TXN {$p->txn_code}" : ''),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }
        foreach ($withdrawals->take(6) as $w) {
            $ts = $w->created_at ? Carbon::parse($w->created_at)->timestamp : time();
            $timeline[] = [
                'id' => 'withdraw-' . $w->id,
                'type' => 'withdrawal',
                'tone' => (int) $w->status === 1 ? 'emerald' : 'amber',
                'title' => 'Withdrawal Request — ' . single_price((float) $w->amount),
                'description' => ((int) $w->status === 1 ? 'Paid' : 'Pending Approval') . ($w->message ? " · {$w->message}" : ''),
                'timestamp' => $ts,
                'date_formatted' => date('d M Y, h:i A', $ts),
                'order_encrypted_id' => null,
            ];
        }
        if ($isSuspicious) {
            $timeline[] = [
                'id' => 'suspicious-' . $shop->id,
                'type' => 'suspicious',
                'tone' => 'amber',
                'title' => 'Marked as Suspicious',
                'description' => 'Flagged by an administrator for closer monitoring.',
                'timestamp' => ($user?->updated_at ? Carbon::parse($user->updated_at)->timestamp : time()) + 1,
                'date_formatted' => optional($user?->updated_at)->format('d M Y, h:i A') ?? 'Active',
                'order_encrypted_id' => null,
            ];
        }
        if ($isBanned) {
            $timeline[] = [
                'id' => 'banned-' . $shop->id,
                'type' => 'banned',
                'tone' => 'rose',
                'title' => 'Seller Account Banned',
                'description' => 'Storefront and seller login access are currently restricted.',
                'timestamp' => ($user?->updated_at ? Carbon::parse($user->updated_at)->timestamp : time()) + 2,
                'date_formatted' => optional($user?->updated_at)->format('d M Y, h:i A') ?? 'Active',
                'order_encrypted_id' => null,
            ];
        }
        usort($timeline, fn ($a, $b) => $b['timestamp'] <=> $a['timestamp']);

        return $this->successResponse([
            'id' => $shop->id,
            'user_id' => $userId,
            'name' => $shop->name,
            'slug' => $shop->slug,
            'owner_name' => $user?->name,
            'email' => $user?->email,
            'phone' => $shop->phone ?: $user?->phone,
            'address' => $shop->address,
            'logo' => $shop->logo ? uploaded_asset($shop->logo) : null,
            'registration_approval' => $isApproved,
            'verification_status' => $isVerified,
            'email_verified' => $emailVerified,
            'banned' => $isBanned,
            'is_suspicious' => $isSuspicious,
            'rating' => round((float) ($shop->rating ?? 0), 2),
            'num_of_reviews' => (int) ($shop->num_of_reviews ?? 0),
            'followers_count' => $realFollowers,
            'custom_followers' => (int) ($shop->custom_followers ?? 0),
            'total_followers' => $realFollowers + (int) ($shop->custom_followers ?? 0),
            'commission_percentage' => $shop->commission_percentage !== null ? (float) $shop->commission_percentage : null,
            'admin_to_pay' => (float) ($shop->admin_to_pay ?? 0),
            'admin_to_pay_formatted' => single_price((float) ($shop->admin_to_pay ?? 0)),
            'total_sales' => $totalSales,
            'total_sales_formatted' => single_price($totalSales),
            'total_paid_out' => $totalPaidOut,
            'total_paid_out_formatted' => single_price($totalPaidOut),
            'products_count' => $productsCount,
            'published_products_count' => $publishedProductsCount,
            'orders_count' => $ordersCount,
            'delivered_orders_count' => $deliveredOrdersCount,
            'cancelled_orders_count' => $cancelledOrdersCount,
            'bank_name' => $shop->bank_name,
            'bank_acc_name' => $shop->bank_acc_name,
            'bank_acc_no' => $shop->bank_acc_no,
            'bank_routing_no' => $shop->bank_routing_no,
            'created_at_formatted' => $createdAt?->format('d M Y, h:i A'),
            'lifecycle' => [
                'stage' => $stage,
                'steps' => $steps,
                'metrics' => [
                    'account_age_days' => $ageDays,
                    'fulfillment_rate' => $ordersCount > 0 ? round(($deliveredOrdersCount / $ordersCount) * 100, 1) : 0,
                    'cancellation_rate' => $ordersCount > 0 ? round(($cancelledOrdersCount / $ordersCount) * 100, 1) : 0,
                    'payouts_count' => $payments->count(),
                    'withdrawals_count' => $withdrawals->count(),
                ],
                'timeline' => array_slice($timeline, 0, 30),
            ],
            'recent_products' => $products->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->name,
                'unit_price_formatted' => single_price((float) $p->unit_price),
                'published' => (bool) $p->published,
                'current_stock' => (int) ($p->current_stock ?? 0),
                'created_at_formatted' => optional($p->created_at)->format('d M Y'),
            ])->values(),
            'recent_orders' => $orders->map(function ($o) {
                $ts = (int) ($o->date ?: ($o->created_at?->timestamp ?? time()));
                return [
                    'id' => $o->id,
                    'encrypted_id' => encrypt((string) $o->id),
                    'code' => $o->code,
                    'date' => date('d M Y', $ts),
                    'items_count' => (int) $o->order_details_count,
                    'grand_total_formatted' => single_price((float) $o->grand_total),
                    'delivery_status' => $o->delivery_status ?: 'pending',
                    'payment_status' => $o->payment_status ?: 'unpaid',
                ];
            })->values(),
            'payments' => $payments->map(fn ($p) => [
                'id' => $p->id,
                'amount_formatted' => single_price((float) $p->amount),
                'payment_method' => $p->payment_method ?: 'bank_transfer',
                'txn_code' => $p->txn_code,
                'payment_details' => $p->payment_details,
                'created_at_formatted' => optional($p->created_at)->format('d M Y, h:i A'),
            ])->values(),
        ]);
    }

    /**
     * Toggle Suspicious Flag on Seller User.
     */
    public function toggleSuspicious(int $id)
    {
        $shop = Shop::with('user')->findOrFail($id);
        if ($denied = $this->ensureSellerShopTarget($shop)) {
            return $denied;
        }
        $shop->user->is_suspicious = $shop->user->is_suspicious ? 0 : 1;
        $shop->user->save();

        return $this->successResponse([
            'id' => $shop->id,
            'is_suspicious' => (bool) $shop->user->is_suspicious,
        ], $shop->user->is_suspicious ? 'Seller marked as suspicious' : 'Seller unmarked as suspicious');
    }

    /**
     * Bulk Actions on Selected Sellers.
     */
    public function bulkAction(Request $request)
    {
        $validated = $request->validate([
            'action' => ['required', 'in:verify,unverify,ban,unban,suspicious,delete'],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $requiredPerms = match ($validated['action']) {
            'verify', 'unverify' => ['approve_sellers', 'manage_seller_verification', 'approve_seller'],
            'ban', 'unban' => ['approve_sellers', 'ban_seller'],
            'suspicious' => ['approve_sellers', 'mark_seller_suspected'],
            'delete' => ['approve_sellers', 'delete_seller'],
        };

        if ($denied = $this->denyIfCannot($request, $requiredPerms)) {
            return $denied;
        }

        // Only operate on shops owned by actual seller accounts (never ban/modify admin or staff accounts)
        $shops = Shop::with('user')
            ->whereIn('id', $validated['ids'])
            ->whereHas('user', fn ($q) => $q->where('user_type', 'seller'))
            ->get();

        foreach ($shops as $shop) {
            match ($validated['action']) {
                'verify' => $shop->update(['verification_status' => 1, 'registration_approval' => 1]),
                'unverify' => $shop->update(['verification_status' => 0]),
                'ban' => $shop->user?->update(['banned' => 1]),
                'unban' => $shop->user?->update(['banned' => 0]),
                'suspicious' => $shop->user?->update(['is_suspicious' => 1]),
                'delete' => (function () use ($shop) {
                    $u = $shop->user;
                    $shop->delete();
                    if ($u && $u->user_type === 'seller') {
                        $u->delete();
                    }
                })(),
            };
        }

        return $this->successResponse(['count' => $shops->count()], 'Bulk action applied to ' . $shops->count() . ' seller(s)');
    }

    /**
     * Super Admin Impersonation: Log in as Seller.
     */
    public function impersonate(int $id, Request $request)
    {
        $admin = $request->user();
        if (!$admin || !in_array($admin->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse('Only administrators can login as a seller.', 403);
        }

        $shop = Shop::with('user')->findOrFail($id);
        $seller = $shop->user;
        if (!$seller) {
            return $this->errorResponse('Seller user account not found.', 404);
        }
        if ($seller->user_type !== 'seller') {
            return $this->errorResponse('Only seller accounts can be impersonated.', 403);
        }
        if ($seller->banned) {
            return $this->errorResponse('Cannot login as a banned seller. Unban the account first.', 422);
        }

        $guard = Auth::guard('web');
        $recallerName = $guard->getRecallerName();

        if (!$request->session()->has('impersonator_admin_id')) {
            $request->session()->put('impersonator_admin_id', (int) $admin->id);
            $request->session()->put('impersonator_admin_name', (string) $admin->name);
            $request->session()->put('impersonator_admin_remember', $request->cookies->has($recallerName));
        }
        $request->session()->put('impersonator_return_url', '/admin/sellers');

        Cookie::queue(Cookie::forget($recallerName));
        $guard->login($seller, false);
        $request->session()->save();

        return $this->successResponse([
            'user' => (new UserResource($seller->load(['shop', 'customerGroup'])))->resolve(),
            'impersonation' => [
                'active' => true,
                'admin_id' => (int) $request->session()->get('impersonator_admin_id'),
                'admin_name' => (string) $request->session()->get('impersonator_admin_name', 'Admin'),
            ],
            'redirect' => '/seller/dashboard',
        ], 'Logged in as ' . $shop->name);
    }
}
