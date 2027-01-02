<?php

namespace Database\Seeders;

use App\Models\CustomerGroup;
use App\Models\Tax;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * General multi-vendor eCommerce demo seeder (international / Bangladesh + EN/BN/AR).
 * Replaces the legacy Saudi automotive demo seeder removed in Phase 2.
 */
class EcomerceNextDemoSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Ensure EN / BN / AR languages are active
        DB::table('languages')->where('code', 'en')->update(['status' => 1, 'rtl' => 0, 'name' => 'English']);
        DB::table('languages')->where('code', 'bd')->update(['status' => 1, 'rtl' => 0, 'name' => 'বাংলা']);
        DB::table('languages')->where('code', 'sa')->update(['status' => 1, 'rtl' => 1, 'name' => 'العربية']);

        // 2. Ensure generic VAT/Tax entry exists
        Tax::firstOrCreate(
            ['name' => 'Standard VAT'],
            ['tax_status' => 1]
        );

        // 3. Seed general multi-vendor B2B customer groups
        $groupsData = [
            ['slug' => 'retail', 'name_en' => 'Retail Buyer', 'name_ar' => 'مشتري أفراد', 'discount_percent' => 0, 'min_order_amount' => 0, 'is_default' => true],
            ['slug' => 'corporate', 'name_en' => 'Corporate Buyer', 'name_ar' => 'عميل شركات', 'discount_percent' => 8, 'min_order_amount' => 500, 'is_default' => false],
            ['slug' => 'retailer', 'name_en' => 'Trade Retailer', 'name_ar' => 'تاجر تجزئة', 'discount_percent' => 12, 'min_order_amount' => 1500, 'is_default' => false],
            ['slug' => 'wholesaler', 'name_en' => 'Wholesaler', 'name_ar' => 'تاجر جملة', 'discount_percent' => 16, 'min_order_amount' => 5000, 'is_default' => false],
            ['slug' => 'distributor', 'name_en' => 'Authorized Distributor', 'name_ar' => 'موزع معتمد', 'discount_percent' => 22, 'min_order_amount' => 15000, 'is_default' => false],
        ];

        $groups = [];
        foreach ($groupsData as $g) {
            $groups[$g['slug']] = CustomerGroup::updateOrCreate(
                ['slug' => $g['slug']],
                array_merge($g, ['status' => true])
            );
        }

        // 4. Demo approved international B2B buyer account (idempotent)
        User::updateOrCreate(
            ['email' => 'b2b@ecomercenext.com'],
            [
                'name' => 'Demo Wholesale Buyer',
                'password' => Hash::make('password123'),
                'user_type' => 'customer',
                'email_verified_at' => now(),
                'phone' => '+8801711000000',
                'country' => 'Bangladesh',
                'city' => 'Dhaka',
                'account_type' => 'business',
                'company_name' => 'Global Trade Supply Ltd.',
                'commercial_registration_no' => 'TRD-2026-0001',
                'vat_number' => 'TAX-2026-0001',
                'business_type' => 'wholesaler',
                'b2b_status' => 'approved',
                'customer_group_id' => $groups['wholesaler']->id,
            ]
        );

        // 5. Delegate general marketplace & AI seeding to modular seeders
        $this->call([
            GeneralMarketplaceRefreshSeeder::class,
            AiSystemSeeder::class,
        ]);

        Cache::forget('business_settings');
    }
}
