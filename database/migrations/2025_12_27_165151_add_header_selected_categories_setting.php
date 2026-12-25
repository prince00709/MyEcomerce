<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Insert header_selected_categories setting if it doesn't exist
        $existing = DB::table('business_settings')
            ->where('type', 'header_selected_categories')
            ->first();

        if (!$existing) {
            DB::table('business_settings')->insert([
                'type' => 'header_selected_categories',
                'value' => '[]',
                'lang' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Remove the setting
        DB::table('business_settings')
            ->where('type', 'header_selected_categories')
            ->delete();
    }
};
