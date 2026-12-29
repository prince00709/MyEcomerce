<?php

namespace Tests\Feature\Api\V1;

use App\Models\CombinedOrder;
use App\Models\Order;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Models\User;
use App\Services\InvoiceAccessService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class SecurityIdorTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function admin(): User
    {
        return User::where('user_type', 'admin')->firstOrFail();
    }

    private function createUser(string $userType = 'customer', bool $banned = false): User
    {
        $u = new User();
        $u->name = ucfirst($userType) . ' ' . Str::random(5);
        $u->email = $userType . '_' . Str::lower(Str::random(10)) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = $userType;
        $u->email_verified_at = now();
        $u->banned = $banned ? 1 : 0;
        $u->balance = 0;
        $u->save();

        return $u->fresh();
    }

    private function createStaffWithPermissions(array $permissionNames): User
    {
        $staff = $this->createUser('staff');
        $role = Role::create([
            'name' => 'AuditStaff_' . Str::random(6),
            'guard_name' => 'web',
        ]);

        $perms = [];
        foreach ($permissionNames as $permName) {
            $perms[] = Permission::firstOrCreate(['name' => $permName, 'guard_name' => 'web']);
        }
        $role->syncPermissions($perms);
        $staff->assignRole($role);

        return $staff->fresh();
    }

    private function createOrderFor(User $customer, ?User $seller = null, ?string $code = null): Order
    {
        $sellerUser = $seller ?: $this->admin();

        $combined = new CombinedOrder();
        $combined->user_id = $customer->id;
        $combined->shipping_address = json_encode([
            'name' => $customer->name,
            'email' => $customer->email,
            'address' => '123 Test Ave',
            'city' => 'Dhaka',
            'country' => 'Bangladesh',
            'phone' => '01700000000',
        ]);
        $combined->grand_total = 250.00;
        $combined->save();

        $order = new Order();
        $order->combined_order_id = $combined->id;
        $order->user_id = $customer->id;
        $order->seller_id = $sellerUser->id;
        $order->shipping_address = $combined->shipping_address;
        $order->shipping_type = 'home_delivery';
        $order->delivery_status = 'pending';
        $order->payment_type = 'cash_on_delivery';
        $order->payment_status = 'unpaid';
        $order->grand_total = 250.00;
        $order->coupon_discount = 0;
        $order->code = $code ?? ('INVTEST-' . strtoupper(Str::random(8)));
        $order->date = time();
        $order->save();

        $product = Product::first();
        if ($product) {
            $detail = new OrderDetail();
            $detail->order_id = $order->id;
            $detail->seller_id = $sellerUser->id;
            $detail->product_id = $product->id;
            $detail->price = 250.00;
            $detail->tax = 0;
            $detail->shipping_cost = 0;
            $detail->quantity = 1;
            $detail->payment_status = 'unpaid';
            $detail->delivery_status = 'pending';
            $detail->save();
        }

        return $order->fresh();
    }

    // ------------------------------------------------------------------
    // 1. Authentication
    // ------------------------------------------------------------------

    public function test_unauthenticated_user_cannot_request_invoice_url_or_download_unsigned_invoice(): void
    {
        $owner = $this->createUser('customer');
        $order = $this->createOrderFor($owner);

        $this->getJson("/api/v1/orders/{$order->id}/invoice-url")
            ->assertStatus(401);

        // Unsigned direct download must be rejected with 403
        $this->get("/invoice/{$order->id}")
            ->assertStatus(403);
    }

    public function test_banned_user_cannot_request_invoice_url(): void
    {
        $bannedOwner = $this->createUser('customer', banned: true);
        $order = $this->createOrderFor($bannedOwner);

        $this->actingAs($bannedOwner, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}/invoice-url")
            ->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 2. Ownership & IDOR Prevention
    // ------------------------------------------------------------------

    public function test_order_owner_can_generate_signed_url_and_download_pdf_without_session(): void
    {
        $owner = $this->createUser('customer');
        $order = $this->createOrderFor($owner);

        $res = $this->actingAs($owner, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}/invoice-url")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.order_id', $order->id)
            ->assertJsonPath('data.order_code', $order->code)
            ->assertJsonPath('data.expires_in', 900);

        $signedUrl = (string) $res->json('data.invoice_url');
        $this->assertStringContainsString("/invoice/{$order->id}", $signedUrl);
        $this->assertStringContainsString('signature=', $signedUrl);
        $this->assertStringContainsString('expires=', $signedUrl);
        $this->assertStringContainsString('code=' . urlencode($order->code), $signedUrl);

        // Must never leak internal filesystem or storage paths
        $rawBody = $res->getContent();
        $this->assertStringNotContainsString(storage_path(), $rawBody);
        $this->assertStringNotContainsString(base_path(), $rawBody);
        $this->assertStringNotContainsString('.blade.php', $rawBody);

        // Reset auth to prove signed URL works without requiring browser session auth
        auth()->forgetGuards();

        $download = $this->get($signedUrl);
        $download->assertOk();
        $download->assertHeader('Content-Type', 'application/pdf');
        $download->assertHeader('X-Content-Type-Options', 'nosniff');
        $download->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertStringContainsString('no-store', (string) $download->headers->get('Cache-Control'));
        $this->assertStringContainsString('order-' . $order->code . '.pdf', (string) $download->headers->get('Content-Disposition'));
        $this->assertStringStartsWith('%PDF-', (string) $download->getContent());
    }

    public function test_another_customer_cannot_generate_invoice_url_or_enumerate_order_existence(): void
    {
        $owner = $this->createUser('customer');
        $attacker = $this->createUser('customer');
        $order = $this->createOrderFor($owner);

        $otherOrderRes = $this->actingAs($attacker, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}/invoice-url")
            ->assertStatus(404)
            ->assertJsonPath('success', false);

        $missingOrderRes = $this->actingAs($attacker, 'sanctum')
            ->getJson('/api/v1/orders/99999999/invoice-url')
            ->assertStatus(404)
            ->assertJsonPath('success', false);

        // Uniform response prevents order existence enumeration
        $this->assertSame($otherOrderRes->json('message'), $missingOrderRes->json('message'));

        // Direct unsigned download attempt also fails
        $this->actingAs($attacker, 'web')
            ->get("/invoice/{$order->id}")
            ->assertStatus(403);
    }

    public function test_seller_can_access_own_sold_order_invoice_but_not_another_sellers_order(): void
    {
        $buyer = $this->createUser('customer');
        $sellerA = $this->createUser('seller');
        $sellerB = $this->createUser('seller');
        $orderA = $this->createOrderFor($buyer, $sellerA);

        $this->actingAs($sellerA, 'sanctum')
            ->getJson("/api/v1/orders/{$orderA->id}/invoice-url")
            ->assertOk()
            ->assertJsonPath('data.order_id', $orderA->id);

        $this->actingAs($sellerB, 'sanctum')
            ->getJson("/api/v1/orders/{$orderA->id}/invoice-url")
            ->assertStatus(404);
    }

    // ------------------------------------------------------------------
    // 3. Signed URL Tampering, Reuse & Expiry Security
    // ------------------------------------------------------------------

    public function test_tampered_modified_reused_missing_and_expired_signed_urls_are_rejected(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00'));

        $ownerA = $this->createUser('customer');
        $ownerB = $this->createUser('customer');
        $orderA = $this->createOrderFor($ownerA);
        $orderB = $this->createOrderFor($ownerB);

        $signedUrlA = (string) $this->actingAs($ownerA, 'sanctum')
            ->getJson("/api/v1/orders/{$orderA->id}/invoice-url")
            ->assertOk()
            ->json('data.invoice_url');

        auth()->forgetGuards();

        // 1. Missing signature
        $withoutSig = preg_replace('/&?signature=[^&]+/', '', $signedUrlA);
        $this->get($withoutSig)->assertStatus(403);

        // 2. Invalid signature
        $invalidSig = preg_replace('/signature=[^&]+/', 'signature=invalidhexvalue0000', $signedUrlA);
        $this->get($invalidSig)->assertStatus(403);

        // 3. Tampered signature (last character flipped)
        $lastChar = substr($signedUrlA, -1);
        $flipped = $lastChar === 'a' ? 'b' : 'a';
        $tamperedSig = substr($signedUrlA, 0, -1) . $flipped;
        $this->get($tamperedSig)->assertStatus(403);

        // 4. Modified order ID (reusing Order A's signed query string against Order B)
        $reusedForOrderB = str_replace("/invoice/{$orderA->id}", "/invoice/{$orderB->id}", $signedUrlA);
        $this->get($reusedForOrderB)->assertStatus(403);

        // 5. Modified invoice-related query parameter (code)
        $modifiedCode = str_replace('code=' . urlencode($orderA->code), 'code=' . urlencode($orderB->code), $signedUrlA);
        $this->get($modifiedCode)->assertStatus(403);

        // 6. Extra injected parameter (e.g. path traversal parameter)
        $withExtraParam = $signedUrlA . '&file=../../.env';
        $this->get($withExtraParam)->assertStatus(403);

        // 7. Modified expires timestamp
        $extendedExpiry = preg_replace('/expires=\d+/', 'expires=' . now()->addHours(24)->timestamp, $signedUrlA);
        $this->get($extendedExpiry)->assertStatus(403);

        // 8. Expired URL (> 15 minutes)
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:15:01'));
        $this->get($signedUrlA)->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 4. Admin & Staff Authorization
    // ------------------------------------------------------------------

    public function test_admin_and_authorized_staff_can_access_invoices_while_unauthorized_staff_cannot(): void
    {
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');
        $inhouseOrder = $this->createOrderFor($buyer, $this->admin());
        $sellerOrder = $this->createOrderFor($buyer, $seller);

        // Super Admin / Admin -> allowed for any order
        $adminUrl = (string) $this->actingAs($this->admin(), 'sanctum')
            ->getJson("/api/v1/orders/{$sellerOrder->id}/invoice-url")
            ->assertOk()
            ->json('data.invoice_url');
        $this->assertStringContainsString('signature=', $adminUrl);

        // Staff with view_all_orders -> allowed for any order
        $ordersStaff = $this->createStaffWithPermissions(['view_all_orders']);
        $this->actingAs($ordersStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$sellerOrder->id}/invoice-url")
            ->assertOk();

        // Staff WITHOUT order permissions (only view_dashboard) -> denied (403)
        $noOrderStaff = $this->createStaffWithPermissions(['view_dashboard']);
        $this->actingAs($noOrderStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$inhouseOrder->id}/invoice-url")
            ->assertStatus(403);

        // Same 403 for non-existent order ID (no existence oracle for unauthorized staff)
        $this->actingAs($noOrderStaff, 'sanctum')
            ->getJson('/api/v1/orders/99999999/invoice-url')
            ->assertStatus(403);

        // Scoped staff (view_inhouse_orders only) -> allowed on in-house order, denied uniformly (403) on seller & nonexistent orders
        $inhouseStaff = $this->createStaffWithPermissions(['view_inhouse_orders']);
        $this->actingAs($inhouseStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$inhouseOrder->id}/invoice-url")
            ->assertOk();

        $outOfScopeRes = $this->actingAs($inhouseStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$sellerOrder->id}/invoice-url")
            ->assertStatus(403)
            ->assertJsonPath('success', false);

        $scopedMissingRes = $this->actingAs($inhouseStaff, 'sanctum')
            ->getJson('/api/v1/orders/99999999/invoice-url')
            ->assertStatus(403)
            ->assertJsonPath('success', false);

        // Uniform 403 status and message eliminate scoped-staff existence oracle
        $this->assertSame($outOfScopeRes->json('message'), $scopedMissingRes->json('message'));
    }

    // ------------------------------------------------------------------
    // 5. File Security, Path Traversal & Legacy V2 Endpoint Hardening
    // ------------------------------------------------------------------

    public function test_path_traversal_missing_order_and_template_errors_are_handled_safely(): void
    {
        $owner = $this->createUser('customer');

        // Unauthenticated malformed single-segment -> 401; multi-segment does NOT match invoice-url route
        $this->getJson('/api/v1/orders/not-a-number/invoice-url')
            ->assertStatus(401);
        $unauthMulti = $this->getJson('/api/v1/orders/a/b/invoice-url');
        $this->assertNotSame(401, $unauthMulti->getStatusCode(), 'Multi-segment path must not match single-segment invoice-url route');

        // Authenticated single-segment malformed & encoded traversal -> 404 JSON
        $this->actingAs($owner, 'sanctum')
            ->getJson('/api/v1/orders/not-a-number/invoice-url')
            ->assertStatus(404);
        $this->actingAs($owner, 'sanctum')
            ->getJson('/api/v1/orders/..%5C..%5C.env/invoice-url')
            ->assertStatus(404);
        $this->actingAs($owner, 'sanctum')
            ->getJson('/api/v1/orders/..%252F..%252F.env/invoice-url')
            ->assertStatus(404);

        // Multi-segment traversal must never match invoice-url or expose an invoice link / file
        $multiTraversal = $this->actingAs($owner, 'sanctum')
            ->getJson('/api/v1/orders/..%2F..%2F.env/invoice-url');
        $this->assertNull($multiTraversal->json('data.invoice_url'));
        $this->assertStringNotContainsString('signature=', (string) $multiTraversal->getContent());
        $this->assertStringNotContainsString(base_path(), (string) $multiTraversal->getContent());

        $this->get('/invoice/..%2F..%2F.env')->assertStatus(404);
        $this->get('/invoice/not-a-number')->assertStatus(404);

        // Deleted order after signed URL was issued -> safe 404 without path leakage
        $order = $this->createOrderFor($owner);
        $signedUrl = (string) $this->actingAs($owner, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}/invoice-url")
            ->assertOk()
            ->json('data.invoice_url');
        $order->orderDetails()->delete();
        $order->delete();

        $missingResp = $this->get($signedUrl);
        $missingResp->assertStatus(404);
        $this->assertStringNotContainsString(storage_path(), (string) $missingResp->getContent());

        // Filename sanitization against traversal characters
        $service = app(InvoiceAccessService::class);
        $sanitized = $service->sanitizeFilenameSegment('../../etc/passwd');
        $this->assertStringNotContainsString('/', $sanitized);
        $this->assertStringNotContainsString('..', $sanitized);

        // Arbitrary template path is blocked with safe 404
        $order2 = $this->createOrderFor($owner);
        $this->expectException(HttpException::class);
        try {
            $service->buildDownloadResponse($order2, null, null, '../../.env');
        } catch (HttpException $e) {
            $this->assertSame(404, $e->getStatusCode());
            throw $e;
        }
    }

    public function test_legacy_v2_invoice_download_enforces_ownership_and_prevents_idor(): void
    {
        $owner = $this->createUser('customer');
        $attacker = $this->createUser('customer');
        $order = $this->createOrderFor($owner);

        $systemKey = (string) config('app.system_key');

        // Attacker cannot download owner's invoice via V2 mobile route
        $this->actingAs($attacker, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get("/api/v2/invoice/download/{$order->id}")
            ->assertStatus(404);

        // Owner CAN still download via V2 mobile route (backward compatibility preserved)
        $res = $this->actingAs($owner, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get("/api/v2/invoice/download/{$order->id}");
        $res->assertOk();
        $res->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', (string) $res->getContent());

        // V2 staff existence-oracle parity: unprivileged and scoped staff get identical 403 on existing vs nonexistent orders
        $noOrderStaff = $this->createStaffWithPermissions(['view_dashboard']);
        $v2Existing = $this->actingAs($noOrderStaff, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get("/api/v2/invoice/download/{$order->id}")
            ->assertStatus(403);
        $v2Missing = $this->actingAs($noOrderStaff, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get('/api/v2/invoice/download/99999999')
            ->assertStatus(403);
        $this->assertSame($v2Existing->json('message'), $v2Missing->json('message'));

        $seller = $this->createUser('seller');
        $sellerOrder = $this->createOrderFor($owner, $seller);
        $inhouseStaff = $this->createStaffWithPermissions(['view_inhouse_orders']);
        $v2ScopedOut = $this->actingAs($inhouseStaff, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get("/api/v2/invoice/download/{$sellerOrder->id}")
            ->assertStatus(403);
        $v2ScopedMissing = $this->actingAs($inhouseStaff, 'sanctum')
            ->withHeader('System-Key', $systemKey)
            ->get('/api/v2/invoice/download/99999999')
            ->assertStatus(403);
        $this->assertSame($v2ScopedOut->json('message'), $v2ScopedMissing->json('message'));
    }

    // ------------------------------------------------------------------
    // 6. Additional Remediation Edge Cases (Binding, TTL Clamp, Offline Staff, Nullable Code)
    // ------------------------------------------------------------------

    public function test_signed_url_missing_code_param_is_rejected_and_ttl_is_clamped_to_15_minutes(): void
    {
        $owner = $this->createUser('customer');
        $order = $this->createOrderFor($owner);
        $service = app(InvoiceAccessService::class);

        // Valid Laravel signature created WITHOUT the required `code` binding parameter must be rejected (403)
        $signedWithoutCode = URL::temporarySignedRoute(
            'invoice.download',
            now()->addMinutes(5),
            ['order_id' => $order->id]
        );
        $this->get($signedWithoutCode)->assertStatus(403);

        // TTL clamping: requesting 9999 minutes must never exceed 900 seconds (15 minutes)
        $clampedMax = $service->createSignedDownloadUrl($order, 9999);
        $this->assertSame(900, $clampedMax['expires_in']);

        // TTL clamping lower bound: 0 or negative clamps to 60 seconds (1 minute)
        $clampedMin = $service->createSignedDownloadUrl($order, 0);
        $this->assertSame(60, $clampedMin['expires_in']);
    }

    public function test_offline_payment_staff_permission_and_nullable_order_code_handling(): void
    {
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');

        // Offline payment orders (verified CheckoutController payment_type values)
        $offlineOrder = $this->createOrderFor($buyer, $seller);
        $offlineOrder->payment_type = 'offline_payment';
        $offlineOrder->save();

        $bankOrder = $this->createOrderFor($buyer, $seller);
        $bankOrder->payment_type = 'bank_transfer';
        $bankOrder->save();

        $codOrder = $this->createOrderFor($buyer, $seller);
        $codOrder->payment_type = 'cash_on_delivery';
        $codOrder->save();

        $offlineStaff = $this->createStaffWithPermissions(['view_all_offline_payment_orders']);

        $this->actingAs($offlineStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$offlineOrder->id}/invoice-url")
            ->assertOk();

        $this->actingAs($offlineStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$bankOrder->id}/invoice-url")
            ->assertOk();

        $codDeny = $this->actingAs($offlineStaff, 'sanctum')
            ->getJson("/api/v1/orders/{$codOrder->id}/invoice-url")
            ->assertStatus(403);
        $missingDeny = $this->actingAs($offlineStaff, 'sanctum')
            ->getJson('/api/v1/orders/99999999/invoice-url')
            ->assertStatus(403);
        $this->assertSame($codDeny->json('message'), $missingDeny->json('message'));

        // Nullable / empty order code handling (deterministic fallback binding token)
        $nullCodeOrder = $this->createOrderFor($buyer, $seller);
        $nullCodeOrder->code = null;
        $nullCodeOrder->save();

        $nullRes = $this->actingAs($buyer, 'sanctum')
            ->getJson("/api/v1/orders/{$nullCodeOrder->id}/invoice-url")
            ->assertOk();

        $signedUrl = (string) $nullRes->json('data.invoice_url');
        $this->assertStringContainsString('code=order-id-' . $nullCodeOrder->id, $signedUrl);

        auth()->forgetGuards();

        $pdfResp = $this->get($signedUrl);
        $pdfResp->assertOk();
        $pdfResp->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', (string) $pdfResp->getContent());

        // Signed URL for null-code order without code param still rejected
        $signedNoCode = URL::temporarySignedRoute(
            'invoice.download',
            now()->addMinutes(5),
            ['order_id' => $nullCodeOrder->id]
        );
        $this->get($signedNoCode)->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // 6. Four V1 Controllers Return Temporary Signed URLs (Never Permanent)
    // ------------------------------------------------------------------

    public function test_four_v1_controllers_emit_signed_invoice_urls_and_respect_authorization(): void
    {
        $buyer = $this->createUser('customer');
        $seller = $this->createUser('seller');
        $order = $this->createOrderFor($buyer, $seller);

        // 1. CustomerController (orders list + detail)
        $custDetail = $this->actingAs($buyer, 'sanctum')
            ->getJson("/api/v1/customer/orders/{$order->id}")
            ->assertOk();
        $custUrl = (string) $custDetail->json('data.invoice_url');
        $this->assertStringContainsString('signature=', $custUrl);
        $this->assertStringContainsString('expires=', $custUrl);

        // 2. SellerController (orders list + detail)
        $sellerDetail = $this->actingAs($seller, 'sanctum')
            ->getJson("/api/v1/seller/orders/{$order->id}")
            ->assertOk();
        $sellerUrl = (string) $sellerDetail->json('data.invoice_url');
        $this->assertStringContainsString('signature=', $sellerUrl);
        $this->assertStringContainsString('expires=', $sellerUrl);

        // 3. AdminOperationsController (admin & authorized staff get signed URL; unauthorized staff denied 403 by Task 1.4 RBAC)
        $adminDetail = $this->actingAs($this->admin(), 'sanctum')
            ->getJson("/api/v1/admin/orders/{$order->id}")
            ->assertOk();
        $adminUrl = (string) $adminDetail->json('data.invoice_url');
        $this->assertStringContainsString('signature=', $adminUrl);

        $orderStaff = $this->createStaffWithPermissions(['view_all_orders']);
        $orderStaffDetail = $this->actingAs($orderStaff, 'sanctum')
            ->getJson("/api/v1/admin/orders/{$order->id}")
            ->assertOk();
        $this->assertStringContainsString('signature=', (string) $orderStaffDetail->json('data.invoice_url'));

        $noOrderStaff = $this->createStaffWithPermissions(['view_dashboard']);
        $staffDetail = $this->actingAs($noOrderStaff, 'sanctum')
            ->getJson("/api/v1/admin/orders/{$order->id}")
            ->assertStatus(403);
        $this->assertNull($staffDetail->json('data.invoice_url'));

        // 4. CheckoutController::confirmation (unauthenticated -> null; owner -> signed URL)
        auth()->forgetGuards();
        $guestConf = $this->getJson("/api/v1/checkout/confirmation/{$order->code}")
            ->assertOk();
        $this->assertNull($guestConf->json('data.invoice_url'));

        $ownerConf = $this->actingAs($buyer, 'sanctum')
            ->getJson("/api/v1/checkout/confirmation/{$order->code}")
            ->assertOk();
        $ownerConfUrl = (string) $ownerConf->json('data.invoice_url');
        $this->assertStringContainsString('signature=', $ownerConfUrl);
    }
}
