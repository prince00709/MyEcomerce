<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SocialConfig
{
    /**
     * Apply the social login credentials saved in Setup & Configurations to Laravel's services config.
     */
    public static function apply(): void
    {
        try {
            if (!Schema::hasTable('business_settings')) {
                return;
            }
            $providers = [
                'google' => ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
                'facebook' => ['FACEBOOK_CLIENT_ID', 'FACEBOOK_CLIENT_SECRET'],
                'twitter' => ['TWITTER_CLIENT_ID', 'TWITTER_CLIENT_SECRET'],
            ];
            $keys = [];
            foreach ($providers as [$idKey, $secretKey]) {
                $keys[] = $idKey;
                $keys[] = $secretKey;
            }
            $settings = DB::table('business_settings')->whereIn('type', $keys)->pluck('value', 'type');
            foreach ($providers as $provider => [$idKey, $secretKey]) {
                $clientId = trim((string) ($settings[$idKey] ?? ''));
                $clientSecret = trim((string) ($settings[$secretKey] ?? ''));
                if ($clientId !== '') {
                    config(['services.' . $provider . '.client_id' => $clientId]);
                }
                if ($clientSecret !== '') {
                    config(['services.' . $provider . '.client_secret' => $clientSecret]);
                }
            }
        } catch (Throwable $e) {
            // Keep the .env services configuration when the settings table is not ready.
        }
    }
}
