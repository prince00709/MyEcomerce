<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MarketingSuiteTest extends TestCase
{
    use DatabaseTransactions;
    private function actingAsAdmin(): User
    {
        $admin = User::where('user_type', 'admin')->first();
        $this->assertNotNull($admin, 'Admin user must exist in DB');
        Sanctum::actingAs($admin);
        return $admin;
    }

    public function test_flash_deal_coupon_subscriber_affiliate_club_points_and_blog_crud(): void
    {
        $this->actingAsAdmin();

        // 1. Flash Deal CRUD
        $fdCreate = $this->postJson('/api/v1/admin/flash-deals', [
            'title' => 'Test Flash Campaign',
            'start_date' => date('Y-m-d'),
            'end_date' => date('Y-m-d', strtotime('+7 days')),
            'background_color' => '#111827',
            'text_color' => 'white',
            'featured' => true,
            'status' => true,
        ]);
        $fdCreate->assertStatus(201);
        $dealId = (int) $fdCreate->json('data.id');

        $this->postJson("/api/v1/admin/flash-deals/{$dealId}/toggle")->assertOk();
        $this->postJson("/api/v1/admin/flash-deals/{$dealId}/featured")->assertOk();
        $this->deleteJson("/api/v1/admin/flash-deals/{$dealId}")->assertOk();

        // 2. Coupon CRUD (including welcome_base New User scope + custom banner)
        $code = 'TEST' . strtoupper(substr(md5((string) microtime(true)), 0, 5));
        $cpCreate = $this->postJson('/api/v1/admin/coupons', [
            'code' => $code,
            'type' => 'welcome_base',
            'discount' => 15,
            'discount_type' => 'percent',
            'min_buy' => 100,
            'max_discount' => 50,
            'banner' => '/uploads/marketing/coupon-new-user-welcome.jpg',
            'start_date' => date('Y-m-d'),
            'end_date' => date('Y-m-d', strtotime('+30 days')),
        ]);
        $cpCreate->assertStatus(201);
        $couponId = (int) $cpCreate->json('data.id');

        $this->putJson("/api/v1/admin/coupons/{$couponId}", [
            'code' => $code,
            'type' => 'cart_base',
            'discount' => 20,
            'discount_type' => 'percent',
            'banner' => '/uploads/marketing/coupon-mega-voucher.jpg',
        ])->assertOk();
        $this->postJson("/api/v1/admin/coupons/{$couponId}/toggle")->assertOk();
        $this->deleteJson("/api/v1/admin/coupons/{$couponId}")->assertOk();

        // 3. Subscriber CRUD (Create + Edit + Delete)
        $subEmail = 'marketing_test_' . time() . '@example.com';
        $subCreate = $this->postJson('/api/v1/admin/subscribers', ['email' => $subEmail]);
        $subCreate->assertStatus(201);
        $subId = (int) $subCreate->json('data.id');
        $updatedEmail = 'marketing_updated_' . time() . '@example.com';
        $this->putJson("/api/v1/admin/subscribers/{$subId}", ['email' => $updatedEmail])
            ->assertOk()
            ->assertJsonPath('data.email', $updatedEmail);
        $this->deleteJson("/api/v1/admin/subscribers/{$subId}")->assertOk();

        // 4. Affiliate & Club Point Config + Redeem Toggle
        $this->getJson('/api/v1/admin/marketing/affiliate')->assertOk()->assertJsonPath('success', true);
        $this->putJson('/api/v1/admin/marketing/affiliate/config', [
            'affiliate_signup_enabled' => true,
            'affiliate_auto_approve' => false,
            'affiliate_commission_rate' => 5,
            'affiliate_min_withdraw' => 500,
            'affiliate_cookie_days' => 30,
        ])->assertOk();

        $cpRes = $this->getJson('/api/v1/admin/marketing/club-points')->assertOk()->assertJsonPath('success', true);
        $this->putJson('/api/v1/admin/marketing/club-points/config', [
            'club_point_enabled' => true,
            'club_point_per_currency' => 1,
            'club_point_convert_rate' => 10,
            'club_point_min_convert' => 100,
        ])->assertOk();

        $pointsList = $cpRes->json('data.points') ?? [];
        if (!empty($pointsList)) {
            $firstId = (int) $pointsList[0]['id'];
            $this->postJson("/api/v1/admin/marketing/club-points/{$firstId}/redeem")->assertOk();
            // Restore original status
            $this->postJson("/api/v1/admin/marketing/club-points/{$firstId}/redeem")->assertOk();
        }

        // 5. Blog Category & Post CRUD
        $catCreate = $this->postJson('/api/v1/admin/blog-categories', ['category_name' => 'Test Editorial Cat']);
        $catCreate->assertStatus(201);
        $catId = (int) $catCreate->json('data.id');

        $postCreate = $this->postJson('/api/v1/admin/blogs', [
            'title' => 'Test Editorial Post',
            'category_id' => $catId,
            'short_description' => 'Summary',
            'description' => 'Full body content',
        ]);
        $postCreate->assertStatus(201);
        $postId = (int) $postCreate->json('data.id');

        $this->postJson("/api/v1/admin/blogs/{$postId}/toggle")->assertOk();
        $this->postJson('/api/v1/admin/marketing/bulk-action', [
            'entity' => 'blogs',
            'action' => 'activate',
            'ids' => [$postId],
        ])->assertOk()->assertJsonPath('data.affected', 1);
        $this->deleteJson("/api/v1/admin/blogs/{$postId}")->assertOk();
        $this->deleteJson("/api/v1/admin/blog-categories/{$catId}")->assertOk();
    }
}
