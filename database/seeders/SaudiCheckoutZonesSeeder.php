<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use App\Models\Zone;
use App\Models\Carrier;
use App\Models\CarrierRange;
use App\Models\CarrierRangePrice;
use App\Models\Country;
use App\Models\BusinessSetting;

class SaudiCheckoutZonesSeeder extends Seeder
{
    public function run()
    {
        // 1. Ensure Saudi Arabia country is active
        $saudi = Country::where('code', 'SA')->orWhere('name', 'Saudi Arabia')->first();
        if ($saudi) {
            $saudi->status = 1;
            $saudi->save();
        }

        // 2. Ensure Saudi Express Carrier exists
        $carrier = Carrier::firstOrCreate(
            ['name' => 'Saudi Express Delivery (SMSA / Aramex)'],
            [
                'logo' => null,
                'transit_time' => '1-3 Business Days',
                'free_shipping' => 0,
                'status' => 1,
            ]
        );

        // 3. Ensure default price-based CarrierRange exists
        $range = CarrierRange::firstOrCreate(
            ['carrier_id' => $carrier->id, 'billing_type' => 'price_based'],
            [
                'delimiter1' => 0,
                'delimiter2' => 999999,
            ]
        );

        // 4. Seed 5 Saudi Arabia Delivery Zones with SAR shipping rates
        $saudiZones = [
            [
                'name' => 'Central Region (Riyadh)',
                'price' => 25.00,
            ],
            [
                'name' => 'Western Region (Jeddah & Makkah)',
                'price' => 30.00,
            ],
            [
                'name' => 'Eastern Province (Dammam & Khobar)',
                'price' => 30.00,
            ],
            [
                'name' => 'Southern Region (Asir, Jazan & Najran)',
                'price' => 40.00,
            ],
            [
                'name' => 'Northern Region (Tabuk, Hail & Al-Jouf)',
                'price' => 40.00,
            ],
        ];

        foreach ($saudiZones as $zData) {
            $zone = Zone::updateOrCreate(
                ['name' => $zData['name']],
                [
                    'status' => 1,
                    'advanced_payment' => 0,
                    'parent_zone_id' => null,
                ]
            );

            CarrierRangePrice::updateOrCreate(
                [
                    'carrier_id' => $carrier->id,
                    'carrier_range_id' => $range->id,
                    'zone_id' => $zone->id,
                ],
                [
                    'price' => $zData['price'],
                ]
            );
        }

        // 5. Ensure KSA payment settings & guest checkout are enabled
        $settings = [
            'guest_checkout_activation' => '1',
            'cash_payment' => '1',
            'myfatoorah' => '1',
            'myfatoorah_sandbox' => '1',
            'tap_payment' => '1',
            'shipping_provider_smsa_active' => '1',
            'shipping_provider_smsa_sandbox' => '1',
            'shipping_provider_aramex_active' => '1',
            'shipping_provider_aramex_sandbox' => '1',
            'shipping_provider_local_ksa_active' => '1',
        ];

        foreach ($settings as $type => $value) {
            BusinessSetting::updateOrCreate(
                ['type' => $type],
                ['value' => $value]
            );
        }

        // 6. Register KSA payment methods in payment_methods table so they appear in /admin/payment-method
        foreach (['myfatoorah', 'tap', 'bank_transfer'] as $pmName) {
            \App\Models\PaymentMethod::updateOrCreate(
                ['name' => $pmName],
                [
                    'active' => 1,
                    'addon_identifier' => null,
                ]
            );
        }

        // Clear cached business settings if any
        if (function_exists('artisan')) {
            // noop
        }
    }
}
