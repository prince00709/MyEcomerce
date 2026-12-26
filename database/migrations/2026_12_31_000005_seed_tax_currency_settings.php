<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('business_settings')) {
            return;
        }
        $now = now();
        $defaults = [
            'tax_enabled' => '1',
            'tax_label' => 'VAT',
            'tax_bin' => '',
            'tax_shipping' => '0',
            'currency_auto_update' => '0',
        ];
        foreach ($defaults as $type => $value) {
            $exists = DB::table('business_settings')->where('type', $type)->exists();
            if (!$exists) {
                DB::table('business_settings')->insert([
                    'type' => $type,
                    'value' => $value,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        // Settings are kept on rollback to avoid losing admin values.
    }
};
