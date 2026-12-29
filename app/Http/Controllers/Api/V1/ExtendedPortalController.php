<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\ProductCardResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\City;
use App\Models\CommissionHistory;
use App\Models\Conversation;
use App\Models\Country;
use App\Models\Coupon;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\Shop;
use App\Models\State;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class ExtendedPortalController extends Controller
{
    use ApiResponseTrait;

    /* =====================================================================
     * PUBLIC GEO, STOREFRONT & SELLER REGISTRATION
     * ===================================================================== */

    public function countries()
    {
        $countries = Country::where('status', 1)
            ->orderByRaw("CASE WHEN code = 'SA' THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get(['id', 'code', 'name']);

        return $this->successResponse($countries);
    }

    public function states(int $countryId)
    {
        $states = State::where('country_id', $countryId)
            ->where('status', 1)
            ->orderBy('name')
            ->get(['id', 'name', 'country_id']);

        return $this->successResponse($states);
    }

    public function cities(int $stateId)
    {
        $cities = City::where('state_id', $stateId)
            ->where('status', 1)
            ->orderBy('name')
            ->get(['id', 'name', 'state_id', 'cost']);

        return $this->successResponse($cities);
    }

    public function trackOrderGet(Request $request)
    {
        $code = trim((string) $request->query('order_code', $request->query('code', '')));
        if ($code === '') {
            return $this->errorResponse(translate('Please enter an order code.'), 422);
        }

        $order = Order::with(['orderDetails.product.product_translations', 'orderDetails.product.thumbnail'])
            ->where('code', $code)
            ->first();

        if (!$order) {
            return $this->errorResponse(translate('Order not found with that code.'), 404);
        }

        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'delivery_status' => $order->delivery_status ?: 'pending',
            'payment_status' => $order->payment_status ?: 'unpaid',
            'payment_type' => $order->payment_type,
            'tracking_code' => $order->tracking_code,
            'grand_total' => (float) $order->grand_total,
            'grand_total_formatted' => single_price((float) $order->grand_total),
            'shipping_address' => json_decode((string) $order->shipping_address, true),
            'items' => $order->orderDetails->map(fn ($d) => [
                'id' => $d->id,
                'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                'thumbnail' => $d->product?->thumbnail_img ? uploaded_asset($d->product->thumbnail_img) : null,
                'quantity' => (int) $d->quantity,
                'price_formatted' => single_price((float) $d->price),
                'delivery_status' => $d->delivery_status,
            ])->values(),
        ]);
    }

    public function compareByIds(Request $request)
    {
        $raw = (string) $request->query('ids', '');
        $ids = collect(explode(',', $raw))
            ->map(fn ($v) => (int) trim($v))
            ->filter(fn ($v) => $v > 0)
            ->unique()
            ->take(6)
            ->values();

        if ($ids->isEmpty() && $request->hasSession()) {
            $ids = collect($request->session()->get('compare', []))->map(fn ($v) => (int) $v)->filter()->values();
        }

        if ($ids->isEmpty()) {
            return $this->successResponse([]);
        }

        $products = Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'main_category.category_translations', 'stocks'])
            ->whereIn('id', $ids)
            ->get();

        return $this->successResponse(ProductCardResource::collection($products)->resolve());
    }

    public function todaysDeal()
    {
        $products = Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'main_category.category_translations', 'stocks'])
            ->where('published', 1)
            ->where('approved', 1)
            ->where('todays_deal', 1)
            ->latest()
            ->limit(24)
            ->get();

        if ($products->isEmpty()) {
            $products = Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'main_category.category_translations', 'stocks'])
                ->where('published', 1)
                ->where('approved', 1)
                ->where('discount', '>', 0)
                ->latest()
                ->limit(24)
                ->get();
        }

        return $this->successResponse(ProductCardResource::collection($products)->resolve());
    }

    public function publicCoupons()
    {
        $now = time();
        $coupons = Coupon::where('status', 1)
            ->where(function ($q) use ($now) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $now);
            })
            ->latest()
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'code' => $c->code,
                'type' => $c->type,
                'discount' => (float) $c->discount,
                'discount_type' => $c->discount_type,
                'start_date' => $c->start_date ? date('Y-m-d', (int) $c->start_date) : null,
                'end_date' => $c->end_date ? date('Y-m-d', (int) $c->end_date) : null,
                'details' => json_decode((string) $c->details, true),
            ])
            ->values();

        return $this->successResponse($coupons);
    }

    public function registerSeller(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'email' => ['required', 'email', 'max:191', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'shop_name' => ['required', 'string', 'max:200'],
            'address' => ['required', 'string', 'max:500'],
        ]);

        $shop = DB::transaction(function () use ($validated) {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'] ?? null,
                'password' => Hash::make($validated['password']),
                'user_type' => 'seller',
                'email_verified_at' => now(),
            ]);

            $shop = new Shop();
            $shop->user_id = $user->id;
            $shop->name = $validated['shop_name'];
            $shop->slug = Str::slug($validated['shop_name']) . '-' . $user->id;
            $shop->address = $validated['address'];
            $shop->verification_status = 0;
            $shop->save();

            return $shop;
        });

        return $this->successResponse([
            'shop_id' => $shop->id,
            'slug' => $shop->slug,
        ], translate('Seller registration submitted! You can now sign in to your Seller Center.'), 201);
    }

    /* =====================================================================
     * CUSTOMER EXTENDED PORTAL (REFUNDS, FOLLOWED SELLERS, AFFILIATE, THREADS)
     * ===================================================================== */

    public function customerRefunds(Request $request)
    {
        $userId = $request->user()->id;
        $refunds = Schema::hasTable('refund_requests')
            ? DB::table('refund_requests')
                ->leftJoin('orders', 'orders.id', '=', 'refund_requests.order_id')
                ->where('refund_requests.user_id', $userId)
                ->orderByDesc('refund_requests.id')
                ->select('refund_requests.*', 'orders.code as order_code')
                ->get()
                ->map(fn ($r) => [
                    'id' => $r->id,
                    'order_id' => $r->order_id,
                    'order_code' => $r->order_code ?? ('#' . $r->order_id),
                    'order_detail_id' => $r->order_detail_id,
                    'refund_amount' => (float) $r->refund_amount,
                    'refund_amount_formatted' => single_price((float) $r->refund_amount),
                    'reason' => $r->reason,
                    'refund_status' => (int) $r->refund_status,
                    'admin_approval' => (int) $r->admin_approval,
                    'seller_approval' => (int) $r->seller_approval,
                    'reject_reason' => $r->reject_reason,
                    'created_at' => $r->created_at,
                ])
                ->values()
            : collect();

        $eligibleOrders = Order::with(['orderDetails.product.product_translations'])
            ->where('user_id', $userId)
            ->whereIn('delivery_status', ['delivered', 'confirmed', 'on_the_way'])
            ->latest()
            ->limit(25)
            ->get()
            ->map(fn ($o) => [
                'id' => $o->id,
                'code' => $o->code,
                'items' => $o->orderDetails->map(fn ($d) => [
                    'id' => $d->id,
                    'product_name' => $d->product?->getTranslation('name') ?? 'Product',
                    'price' => (float) $d->price,
                    'price_formatted' => single_price((float) $d->price),
                ])->values(),
            ])->values();

        return $this->successResponse([
            'refunds' => $refunds,
            'eligible_orders' => $eligibleOrders,
        ]);
    }

    public function storeCustomerRefund(Request $request)
    {
        if (!Schema::hasTable('refund_requests')) {
            return $this->errorResponse(translate('Refund requests table is not enabled.'), 400);
        }

        $validated = $request->validate([
            'order_detail_id' => ['required', 'integer', 'exists:order_details,id'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $detail = OrderDetail::with('order')->findOrFail($validated['order_detail_id']);
        if ((int) $detail->order?->user_id !== (int) $request->user()->id) {
            return $this->errorResponse(translate('Unauthorized order item.'), 403);
        }

        $id = DB::table('refund_requests')->insertGetId([
            'user_id' => $request->user()->id,
            'order_id' => $detail->order_id,
            'order_detail_id' => $detail->id,
            'seller_id' => $detail->seller_id ?? 0,
            'seller_approval' => 0,
            'admin_approval' => 0,
            'refund_amount' => (float) $detail->price + (float) ($detail->tax ?? 0),
            'reason' => $validated['reason'],
            'admin_seen' => 0,
            'refund_status' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->successResponse(['id' => $id], translate('Refund request submitted successfully.'), 201);
    }

    public function followedSellers(Request $request)
    {
        $shopIds = Schema::hasTable('follow_sellers')
            ? DB::table('follow_sellers')->where('user_id', $request->user()->id)->pluck('shop_id')
            : collect();

        $shops = Shop::whereIn('id', $shopIds)->get()->map(fn ($s) => [
            'id' => $s->id,
            'user_id' => $s->user_id,
            'name' => $s->name,
            'slug' => $s->slug,
            'logo' => $s->logo ? uploaded_asset($s->logo) : null,
            'rating' => (float) ($s->rating ?? 0),
            'address' => $s->address,
            'verification_status' => (bool) ($s->verification_status ?? false),
            'products_count' => $s->user_id
                ? (int) Product::where('user_id', $s->user_id)->where('published', 1)->count()
                : 0,
        ])->values();

        return $this->successResponse($shops);
    }

    public function toggleFollowSeller(int $shopId, Request $request)
    {
        if (!Schema::hasTable('follow_sellers')) {
            return $this->errorResponse(translate('Follow sellers is unavailable.'), 400);
        }

        $exists = DB::table('follow_sellers')
            ->where('user_id', $request->user()->id)
            ->where('shop_id', $shopId)
            ->exists();

        if ($exists) {
            DB::table('follow_sellers')
                ->where('user_id', $request->user()->id)
                ->where('shop_id', $shopId)
                ->delete();
            return $this->successResponse(['followed' => false], translate('Seller unfollowed.'));
        }

        DB::table('follow_sellers')->insert([
            'user_id' => $request->user()->id,
            'shop_id' => $shopId,
        ]);

        return $this->successResponse(['followed' => true], translate('Seller followed.'));
    }

    public function customerAffiliate(Request $request)
    {
        $user = $request->user();
        $affiliate = Schema::hasTable('affiliate_users')
            ? DB::table('affiliate_users')->where('user_id', $user->id)->first()
            : null;

        $withdrawals = Schema::hasTable('affiliate_withdraw_requests')
            ? DB::table('affiliate_withdraw_requests')
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->get()
                ->map(fn ($w) => [
                    'id' => $w->id,
                    'amount' => (float) $w->amount,
                    'amount_formatted' => single_price((float) $w->amount),
                    'status' => (int) $w->status,
                    'created_at' => $w->created_at,
                ])->values()
            : collect();

        $referralCode = $user->referral_code ?: ('SG-' . strtoupper(substr(md5((string) $user->id), 0, 8)));

        return $this->successResponse([
            'is_affiliate' => (bool) $affiliate,
            'status' => $affiliate ? (int) $affiliate->status : null,
            'balance' => $affiliate ? (float) $affiliate->balance : 0.0,
            'balance_formatted' => single_price($affiliate ? (float) $affiliate->balance : 0.0),
            'paypal_email' => $affiliate->paypal_email ?? null,
            'bank_information' => $affiliate->bank_information ?? null,
            'referral_code' => $referralCode,
            'withdrawals' => $withdrawals,
        ]);
    }

    public function applyAffiliate(Request $request)
    {
        if (!Schema::hasTable('affiliate_users')) {
            return $this->errorResponse(translate('Affiliate system is not enabled.'), 400);
        }

        $validated = $request->validate([
            'paypal_email' => ['nullable', 'email', 'max:191'],
            'bank_information' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $user = $request->user();
        DB::table('affiliate_users')->updateOrInsert(
            ['user_id' => $user->id],
            [
                'paypal_email' => $validated['paypal_email'] ?? $user->email,
                'bank_information' => $validated['bank_information'] ?? '',
                'informations' => json_encode(['notes' => $validated['notes'] ?? '']),
                'status' => 0,
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );

        return $this->successResponse(null, translate('Affiliate partner application submitted for review.'), 201);
    }

    public function withdrawAffiliate(Request $request)
    {
        if (!Schema::hasTable('affiliate_users') || !Schema::hasTable('affiliate_withdraw_requests')) {
            return $this->errorResponse(translate('Affiliate withdrawals are not enabled.'), 400);
        }

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:1'],
        ]);

        $affiliate = DB::table('affiliate_users')->where('user_id', $request->user()->id)->first();
        if (!$affiliate || (float) $affiliate->balance < (float) $validated['amount']) {
            return $this->errorResponse(translate('Insufficient affiliate balance.'), 422);
        }

        DB::table('affiliate_withdraw_requests')->insert([
            'user_id' => $request->user()->id,
            'amount' => $validated['amount'],
            'status' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->successResponse(null, translate('Affiliate withdrawal request submitted.'), 201);
    }

    public function customerTicketDetail(int $id, Request $request)
    {
        $ticket = Ticket::with(['ticketreplies.user'])->findOrFail($id);
        if ((int) $ticket->user_id !== (int) $request->user()->id && !in_array($request->user()->user_type, ['admin', 'staff'], true)) {
            return $this->errorResponse(translate('Unauthorized ticket access.'), 403);
        }

        return $this->successResponse([
            'id' => $ticket->id,
            'code' => $ticket->code,
            'subject' => $ticket->subject,
            'details' => $ticket->details,
            'status' => $ticket->status,
            'created_at' => optional($ticket->created_at)->format('Y-m-d H:i'),
            'replies' => $ticket->ticketreplies->map(fn ($r) => [
                'id' => $r->id,
                'user_id' => $r->user_id,
                'user_name' => $r->user?->name ?? 'Support',
                'reply' => $r->reply,
                'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
            ])->values(),
        ]);
    }

    /* =====================================================================
     * SELLER EXTENDED PORTAL
     * ===================================================================== */

    public function toggleSellerProductPublished(int $id, Request $request)
    {
        $product = Product::where('user_id', $request->user()->id)->findOrFail($id);
        $product->published = $product->published ? 0 : 1;
        $product->save();

        return $this->successResponse(['id' => $product->id, 'published' => (bool) $product->published], translate('Product visibility updated.'));
    }

    public function duplicateSellerProduct(int $id, Request $request)
    {
        $product = Product::where('user_id', $request->user()->id)->findOrFail($id);
        $copy = app(\App\Services\ProductCoreService::class)->duplicate($product, true);

        return $this->successResponse(['id' => $copy->id, 'name' => $copy->name], translate('Product duplicated as draft.'), 201);
    }

    public function sellerConversations(Request $request)
    {
        $uid = $request->user()->id;
        $convs = Conversation::with(['sender', 'receiver', 'messages'])
            ->where(fn ($q) => $q->where('sender_id', $uid)->orWhere('receiver_id', $uid))
            ->latest()
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'title' => $c->title,
                'counterpart' => $c->sender_id === $uid ? ($c->receiver?->name ?? 'Customer') : ($c->sender?->name ?? 'Customer'),
                'messages_count' => $c->messages->count(),
                'last_message' => $c->messages->last()?->message,
                'updated_at' => optional($c->updated_at)->format('Y-m-d H:i'),
            ])->values();

        return $this->successResponse($convs);
    }

    public function sellerConversationMessages(int $id, Request $request)
    {
        $uid = $request->user()->id;
        $conv = Conversation::with(['messages.user'])
            ->where(fn ($q) => $q->where('sender_id', $uid)->orWhere('receiver_id', $uid))
            ->findOrFail($id);

        return $this->successResponse([
            'id' => $conv->id,
            'title' => $conv->title,
            'messages' => $conv->messages->map(fn ($m) => [
                'id' => $m->id,
                'user_id' => $m->user_id,
                'user_name' => $m->user?->name ?? 'User',
                'message' => $m->message,
                'created_at' => optional($m->created_at)->format('Y-m-d H:i'),
            ])->values(),
        ]);
    }

    public function replySellerConversation(int $id, Request $request)
    {
        $validated = $request->validate(['message' => ['required', 'string', 'max:2000']]);
        $uid = $request->user()->id;
        $conv = Conversation::where(fn ($q) => $q->where('sender_id', $uid)->orWhere('receiver_id', $uid))->findOrFail($id);

        $msg = Message::create([
            'conversation_id' => $conv->id,
            'user_id' => $uid,
            'message' => $validated['message'],
        ]);

        return $this->successResponse($msg, translate('Message sent.'), 201);
    }

    public function sellerTickets(Request $request)
    {
        $tickets = Ticket::withCount('ticketreplies')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->get()
            ->map(fn ($t) => [
                'id' => $t->id,
                'code' => $t->code,
                'subject' => $t->subject,
                'details' => $t->details,
                'status' => $t->status,
                'replies_count' => (int) $t->ticketreplies_count,
                'created_at' => optional($t->created_at)->format('Y-m-d H:i'),
            ])->values();

        return $this->successResponse($tickets);
    }

    public function storeSellerTicket(Request $request)
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:255'],
            'details' => ['required', 'string', 'max:3000'],
        ]);

        $ticket = Ticket::create([
            'code' => (string) random_int(1000000, 9999999),
            'user_id' => $request->user()->id,
            'subject' => $validated['subject'],
            'details' => $validated['details'],
            'status' => 'pending',
            'viewed' => 0,
            'client_viewed' => 1,
        ]);

        return $this->successResponse($ticket, translate('Support ticket created.'), 201);
    }

    public function sellerTicketDetail(int $id, Request $request)
    {
        $ticket = Ticket::with(['ticketreplies.user'])
            ->where('user_id', $request->user()->id)
            ->findOrFail($id);

        return $this->successResponse([
            'id' => $ticket->id,
            'code' => $ticket->code,
            'subject' => $ticket->subject,
            'details' => $ticket->details,
            'status' => $ticket->status,
            'created_at' => optional($ticket->created_at)->format('Y-m-d H:i'),
            'replies' => $ticket->ticketreplies->map(fn ($r) => [
                'id' => $r->id,
                'user_id' => $r->user_id,
                'user_name' => $r->user?->name ?? 'Support',
                'user_type' => $r->user?->user_type ?? 'admin',
                'reply' => $r->reply,
                'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
            ])->values(),
        ]);
    }

    public function replySellerTicket(int $id, Request $request)
    {
        $validated = $request->validate(['reply' => ['required', 'string', 'max:3000']]);
        $ticket = Ticket::where('user_id', $request->user()->id)->findOrFail($id);

        $reply = TicketReply::create([
            'ticket_id' => $ticket->id,
            'user_id' => $request->user()->id,
            'reply' => $validated['reply'],
        ]);

        return $this->successResponse($reply, translate('Reply sent.'), 201);
    }

    public function sellerNotifications(Request $request)
    {
        $notifications = $request->user()->notifications()->latest()->limit(40)->get()->map(function ($n) {
            $localized = \App\Services\BackendMessages::notification($n);
            return [
                'id' => $n->id,
                'type' => class_basename($n->type),
                'data' => $localized['data'],
                'title' => $localized['title'],
                'notification_text' => $localized['notification_text'],
                'read_at' => optional($n->read_at)->format('Y-m-d H:i'),
                'created_at' => optional($n->created_at)->format('Y-m-d H:i'),
            ];
        })->values();

        return $this->successResponse($notifications);
    }

    public function markSellerNotificationsRead(Request $request)
    {
        $request->user()->unreadNotifications->markAsRead();
        return $this->successResponse(null, translate('All notifications marked as read.'));
    }

    public function sellerVerification(Request $request)
    {
        $shop = Shop::where('user_id', $request->user()->id)->first();
        $schemaRaw = get_setting('verification_form');
        $formSchema = $schemaRaw ? json_decode((string) $schemaRaw, true) : [];

        return $this->successResponse([
            'verification_status' => (bool) ($shop?->verification_status ?? false),
            'verification_info' => $shop?->verification_info ? json_decode((string) $shop->verification_info, true) : [],
            'form_schema' => is_array($formSchema) ? $formSchema : [],
            'shop_name' => $shop?->name,
            'shop_phone' => $shop?->phone,
            'shop_address' => $shop?->address,
            'updated_at' => optional($shop?->updated_at)->format('Y-m-d H:i'),
        ]);
    }

    public function submitSellerVerification(Request $request)
    {
        $validated = $request->validate([
            'company_name' => ['required', 'string', 'max:200'],
            'business_type' => ['nullable', 'string', 'max:100'],
            'cr_number' => ['required', 'string', 'max:100'],
            'vat_number' => ['nullable', 'string', 'max:100'],
            'business_email' => ['nullable', 'email', 'max:191'],
            'phone' => ['required', 'string', 'max:40'],
            'address' => ['required', 'string', 'max:500'],
            'trade_license_doc' => ['nullable', 'string', 'max:500'],
            'tax_certificate_doc' => ['nullable', 'string', 'max:500'],
            'id_document' => ['nullable', 'string', 'max:500'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $shop = Shop::where('user_id', $request->user()->id)->firstOrFail();
        $entries = [
            ['type' => 'text', 'key' => 'company_name', 'label' => 'Legal Business / Shop Name', 'value' => $validated['company_name']],
            ['type' => 'text', 'key' => 'business_type', 'label' => 'Business Type', 'value' => $validated['business_type'] ?? 'Retail / E-Commerce'],
            ['type' => 'text', 'key' => 'cr_number', 'label' => 'Trade License / Reg #', 'value' => $validated['cr_number']],
            ['type' => 'text', 'key' => 'vat_number', 'label' => 'Tax / VAT / BIN Number', 'value' => $validated['vat_number'] ?? ''],
            ['type' => 'text', 'key' => 'business_email', 'label' => 'Business Email', 'value' => $validated['business_email'] ?? $request->user()->email],
            ['type' => 'text', 'key' => 'phone', 'label' => 'Official Phone', 'value' => $validated['phone']],
            ['type' => 'text', 'key' => 'address', 'label' => 'Registered Business Address', 'value' => $validated['address']],
            ['type' => 'file', 'key' => 'trade_license_doc', 'label' => 'Trade License Document', 'value' => $validated['trade_license_doc'] ?? ''],
            ['type' => 'file', 'key' => 'tax_certificate_doc', 'label' => 'Tax / VAT Certificate', 'value' => $validated['tax_certificate_doc'] ?? ''],
            ['type' => 'file', 'key' => 'id_document', 'label' => 'Owner National ID / Passport', 'value' => $validated['id_document'] ?? ''],
            ['type' => 'text', 'key' => 'notes', 'label' => 'Additional Notes', 'value' => $validated['notes'] ?? ''],
        ];

        $shop->verification_info = json_encode($entries);
        $shop->save();

        return $this->successResponse($entries, translate('Shop verification submitted for admin review.'));
    }

    public function sellerProfile(Request $request)
    {
        $u = $request->user();
        $shop = $u->shop;
        return $this->successResponse([
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone ?? '',
            'address' => $u->address ?? ($shop?->address ?? ''),
            'city' => $u->city ?? '',
            'country' => $u->country ?? '',
            'avatar_original' => $u->avatar_original ? (string) $u->avatar_original : '',
            'avatar' => $u->avatar_original ? uploaded_asset($u->avatar_original) : null,
            'shop_name' => $shop?->name ?? '',
            'shop_slug' => $shop?->slug ?? '',
            'verification_status' => (bool) ($shop?->verification_status ?? false),
            'rating' => round((float) ($shop?->rating ?? 0), 1),
            'bank_name' => $shop?->bank_name ?? '',
            'bank_acc_name' => $shop?->bank_acc_name ?? '',
            'bank_acc_no' => $shop?->bank_acc_no ?? '',
            'bank_routing_no' => $shop?->bank_routing_no !== null ? (string) $shop->bank_routing_no : '',
            'cash_on_delivery_status' => (bool) ($shop?->cash_on_delivery_status ?? false),
            'bank_payment_status' => (bool) ($shop?->bank_payment_status ?? false),
            'created_at_formatted' => optional($u->created_at)->format('Y-m-d'),
        ]);
    }

    public function updateSellerProfile(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:300'],
            'city' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'avatar_original' => ['nullable'],
            'bank_name' => ['nullable', 'string', 'max:191'],
            'bank_acc_name' => ['nullable', 'string', 'max:191'],
            'bank_acc_no' => ['nullable', 'string', 'max:191'],
            'bank_routing_no' => ['nullable', 'string', 'max:60'],
            'cash_on_delivery_status' => ['nullable', 'boolean'],
            'bank_payment_status' => ['nullable', 'boolean'],
        ]);

        $user = $request->user();
        $user->name = $validated['name'];
        $user->phone = $validated['phone'] ?? $user->phone;
        if (array_key_exists('address', $validated)) {
            $user->address = $validated['address'];
        }
        if (array_key_exists('city', $validated)) {
            $user->city = $validated['city'];
        }
        if (array_key_exists('country', $validated)) {
            $user->country = $validated['country'];
        }
        if (array_key_exists('avatar_original', $validated)) {
            $user->avatar_original = $validated['avatar_original'] ? (int) $validated['avatar_original'] : null;
        }
        $user->save();

        if ($user->shop) {
            if (array_key_exists('bank_name', $validated)) {
                $user->shop->bank_name = $validated['bank_name'];
            }
            if (array_key_exists('bank_acc_name', $validated)) {
                $user->shop->bank_acc_name = $validated['bank_acc_name'];
            }
            if (array_key_exists('bank_acc_no', $validated)) {
                $user->shop->bank_acc_no = $validated['bank_acc_no'];
            }
            if (array_key_exists('bank_routing_no', $validated)) {
                $rawRouting = trim((string) ($validated['bank_routing_no'] ?? ''));
                $user->shop->bank_routing_no = $rawRouting !== '' && is_numeric($rawRouting) ? (int) $rawRouting : null;
            }
            if (array_key_exists('cash_on_delivery_status', $validated)) {
                $user->shop->cash_on_delivery_status = $validated['cash_on_delivery_status'] ? 1 : 0;
            }
            if (array_key_exists('bank_payment_status', $validated)) {
                $user->shop->bank_payment_status = $validated['bank_payment_status'] ? 1 : 0;
            }
            $user->shop->save();
        }

        return $this->successResponse(null, translate('Seller profile updated successfully.'));
    }

    public function changeSellerPassword(Request $request)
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

        return $this->successResponse(null, translate('Password updated successfully.'));
    }

    public function sellerFinancialHistory(Request $request)
    {
        $uid = $request->user()->id;
        $commissions = CommissionHistory::where('seller_id', $uid)->latest()->limit(50)->get();
        $payments = Payment::where('seller_id', $uid)->latest()->limit(50)->get();

        return $this->successResponse([
            'commissions' => $commissions,
            'payments' => $payments,
        ]);
    }

    public function sellerPosProducts(Request $request)
    {
        $posActive = (bool) DB::table('addons')->where('unique_identifier', 'pos_system')->value('activated');
        $query = Product::with(['product_translations', 'thumbnail', 'stocks', 'main_category.category_translations'])
            ->where('user_id', $request->user()->id)
            ->where('published', 1);

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q
                ->where('name', 'like', "%{$s}%")
                ->orWhere('barcode', 'like', "%{$s}%")
                ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', "%{$s}%")));
        }

        $products = $query->with('stocks.wholesalePrices')->latest()->limit(60)->get()->map(function ($p) {
            $firstStock = $p->stocks->first();
            $pricing = \App\Services\PricingService::resolve($p, $firstStock, 1, null);
            return [
                'id' => $p->id,
                'name' => $p->getTranslation('name'),
                'sku' => $firstStock?->sku ?: ($p->barcode ?: null),
                'category_id' => $p->category_id,
                'category_name' => $p->main_category?->getTranslation('name') ?? 'General',
                'unit_price' => $pricing['unit_price'],
                'unit_price_formatted' => single_price($pricing['unit_price']),
                'retail_base_price' => $pricing['retail_base_price'],
                'discount_source' => $pricing['discount_source'],
                'stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
                'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            ];
        })->values();

        return $this->successResponse([
            'addon_activated' => $posActive,
            'products' => $products,
        ]);
    }

    public function sellerPosPlaceOrder(Request $request)
    {
        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:191'],
            'customer_phone' => ['nullable', 'string', 'max:40'],
            'customer_email' => ['nullable', 'email', 'max:191'],
            'payment_type' => ['required', 'string', 'max:60'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'shipping' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'items.*.variant' => ['nullable', 'string', 'max:255'],
            'items.*.qty' => ['required', 'integer', 'min:1'],
        ]);

        $receiptItems = [];
        $subtotal = 0.0;
        $taxPayableTotal = 0.0;
        $discount = (float) ($validated['discount'] ?? 0);
        $shipping = (float) ($validated['shipping'] ?? 0);

        $order = DB::transaction(function () use ($validated, $request, &$receiptItems, &$subtotal, &$taxPayableTotal, $discount, $shipping) {
            $order = new Order();
            $order->user_id = $request->user()->id;
            $order->seller_id = $request->user()->id;
            $order->shipping_address = json_encode([
                'name' => $validated['customer_name'],
                'phone' => $validated['customer_phone'] ?? '',
                'email' => $validated['customer_email'] ?? '',
                'address' => 'POS Counter Sale',
                'notes' => $validated['notes'] ?? '',
            ]);
            $order->payment_type = $validated['payment_type'];
            $order->payment_status = 'paid';
            $order->delivery_status = 'delivered';
            $order->coupon_discount = $discount;
            $order->code = 'POS-' . date('Ymd-His') . '-' . strtoupper(Str::random(4));
            $order->date = time();
            $order->grand_total = 0;
            $order->save();

            foreach ($validated['items'] as $row) {
                $product = Product::with(['stocks.wholesalePrices', 'taxes'])->where('user_id', $request->user()->id)->lockForUpdate()->findOrFail($row['product_id']);
                $qty = (int) $row['qty'];
                $variant = isset($row['variant']) ? (string) $row['variant'] : '';
                $stock = $variant !== ''
                    ? $product->stocks->where('variant', $variant)->first()
                    : $product->stocks->first();

                $pricing = \App\Services\PricingService::resolve($product, $stock, $qty, null);
                $unitPrice = $pricing['unit_price'];
                $lineTotal = round($unitPrice * $qty, 2);
                $taxInfo = \App\Services\TaxCalculator::unitTax($product, $unitPrice);
                $lineTax = round($taxInfo['tax'] * $qty, 2);
                $lineTaxPayable = round(($taxInfo['tax_payable'] ?? ($taxInfo['included'] ? 0.0 : $taxInfo['tax'])) * $qty, 2);
                $subtotal += $lineTotal;
                $taxPayableTotal += $lineTaxPayable;

                OrderDetail::create([
                    'order_id' => $order->id,
                    'seller_id' => $request->user()->id,
                    'product_id' => $product->id,
                    'variation' => $stock?->variant ?? '',
                    'price' => $lineTotal,
                    'tax' => $lineTax,
                    'quantity' => $qty,
                    'shipping_cost' => 0,
                    'payment_status' => 'paid',
                    'delivery_status' => 'delivered',
                ]);

                // Safely decrement stock (variant row and product total, one lock)
                if ($stock && $stock->qty < $qty && $product->stock_tracking) {
                    throw new \RuntimeException(translate('Insufficient stock for') . ' ' . $product->getTranslation('name'));
                }
                $stockBefore = (int) $product->current_stock;
                $applied = 0;
                if ($stock) {
                    $applied = min($qty, (int) $stock->qty);
                    $stock->decrement('qty', $applied);
                }
                $product->current_stock = (int) ProductStock::where('product_id', $product->id)->sum('qty');
                $product->num_of_sale = (int) $product->num_of_sale + $qty;
                $product->save();
                if ($applied > 0 && \Illuminate\Support\Facades\Schema::hasTable('stock_movements')) {
                    DB::table('stock_movements')->insert([
                        'product_id' => $product->id,
                        'product_stock_id' => $stock ? $stock->id : null,
                        'type' => 'sale',
                        'quantity_change' => -$applied,
                        'stock_before' => $stockBefore,
                        'stock_after' => (int) $product->current_stock,
                        'reason' => 'Seller portal POS sale',
                        'reference' => 'order:' . $order->code . ' portal_order:' . $order->id . ':' . $product->id,
                        'actor_id' => $request->user()->id,
                        'actor_name' => $request->user()->name,
                        'source' => 'order',
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }

                $receiptItems[] = [
                    'product_name' => $product->getTranslation('name'),
                    'qty' => $qty,
                    'unit_price' => $unitPrice,
                    'unit_price_formatted' => single_price($unitPrice),
                    'line_total' => $lineTotal,
                    'line_total_formatted' => single_price($lineTotal),
                    'discount_source' => $pricing['discount_source'],
                ];
            }

            $grandTotal = round(max(0, $subtotal - $discount + $taxPayableTotal + $shipping), 2);
            $order->grand_total = $grandTotal;
            $order->save();
            return $order;
        });

        return $this->successResponse([
            'id' => $order->id,
            'code' => $order->code,
            'date' => date('Y-m-d H:i', (int) $order->date),
            'customer_name' => $validated['customer_name'],
            'customer_phone' => $validated['customer_phone'] ?? '',
            'payment_type' => $validated['payment_type'],
            'subtotal_formatted' => single_price($subtotal),
            'discount_formatted' => single_price($discount),
            'shipping_formatted' => single_price($shipping),
            'grand_total_formatted' => single_price((float) $order->grand_total),
            'items' => $receiptItems,
        ], translate('POS order completed successfully.'), 201);
    }

    public function sellerPackages(Request $request)
    {
        $activated = (bool) DB::table('addons')->where('unique_identifier', 'seller_subscription')->value('activated');
        $packages = Schema::hasTable('seller_packages')
            ? DB::table('seller_packages')->orderBy('amount')->get()
            : collect();
        $shop = Shop::where('user_id', $request->user()->id)->first();
        $productsCount = Product::where('user_id', $request->user()->id)->count();

        return $this->successResponse([
            'addon_activated' => $activated,
            'packages' => $packages,
            'current_package_id' => $shop?->seller_package_id,
            'product_upload_limit' => (int) ($shop?->product_upload_limit ?? 0),
            'current_products_count' => $productsCount,
            'package_invalid_at' => $shop?->package_invalid_at,
            'commission_percentage' => (float) ($shop?->commission_percentage ?? 0),
        ]);
    }
}
