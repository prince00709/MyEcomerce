<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add secondary indexes safely without failing if an index already exists.
     */
    private function addIndexIfMissing(string $table, string $indexName, string $columnSql): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }
        $existing = DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName]);
        if (!empty($existing)) {
            return;
        }
        DB::statement("ALTER TABLE `{$table}` ADD INDEX `{$indexName}` ({$columnSql})");
    }

    private function dropIndexIfExists(string $table, string $indexName): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }
        $existing = DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName]);
        if (empty($existing)) {
            return;
        }
        DB::statement("ALTER TABLE `{$table}` DROP INDEX `{$indexName}`");
    }

    public function up(): void
    {
        // 1. Create missing manual_payment_methods table (fixes Offline / Manual Payments CRUD)
        if (!Schema::hasTable('manual_payment_methods')) {
            Schema::create('manual_payment_methods', function (Blueprint $table) {
                $table->id();
                $table->string('type', 60)->default('custom_payment');
                $table->string('heading', 191);
                $table->text('description')->nullable();
                $table->text('bank_info')->nullable();
                $table->string('photo', 255)->nullable();
                $table->timestamps();
                $table->index('type', 'idx_mpm_type');
            });
        }

        // 2. Translations (40,559+ rows)
        $this->addIndexIfMissing('translations', 'idx_translations_lang_key', '`lang`, `lang_key`(191)');
        $this->addIndexIfMissing('translations', 'idx_translations_lang', '`lang`');

        // 3. Locations hierarchy (cities: 47,940+ rows, states: 4,091+ rows, areas, countries)
        $this->addIndexIfMissing('cities', 'idx_cities_state_status', '`state_id`, `status`');
        $this->addIndexIfMissing('cities', 'idx_cities_country_status', '`country_id`, `status`');
        $this->addIndexIfMissing('cities', 'idx_cities_status_name', '`status`, `name`(100)');

        $this->addIndexIfMissing('states', 'idx_states_country_status', '`country_id`, `status`');
        $this->addIndexIfMissing('states', 'idx_states_status_name', '`status`, `name`(100)');

        $this->addIndexIfMissing('areas', 'idx_areas_city_status', '`city_id`, `status`');
        $this->addIndexIfMissing('areas', 'idx_areas_status_name', '`status`, `name`(100)');

        $this->addIndexIfMissing('countries', 'idx_countries_status_name', '`status`, `name`');
        $this->addIndexIfMissing('countries', 'idx_countries_code', '`code`');
        $this->addIndexIfMissing('countries', 'idx_countries_zone_id', '`zone_id`');

        // 4. Core Settings tables
        $this->addIndexIfMissing('languages', 'idx_languages_code_status', '`code`, `status`');
        $this->addIndexIfMissing('currencies', 'idx_currencies_code_status', '`code`, `status`');
        $this->addIndexIfMissing('taxes', 'idx_taxes_status', '`tax_status`');

        // 5. Website Pages & translations
        $this->addIndexIfMissing('pages', 'idx_pages_slug', '`slug`(191)');
        $this->addIndexIfMissing('pages', 'idx_pages_type', '`type`');
        $this->addIndexIfMissing('page_translations', 'idx_page_trans_page_lang', '`page_id`, `lang`');

        // 6. Payments & Shipping carriers/pickup
        $this->addIndexIfMissing('payment_methods', 'idx_pm_name', '`name`(100)');
        $this->addIndexIfMissing('payment_methods', 'idx_pm_active', '`active`');

        $this->addIndexIfMissing('carriers', 'idx_carriers_status', '`status`');
        $this->addIndexIfMissing('carrier_ranges', 'idx_cr_carrier_id', '`carrier_id`');
        $this->addIndexIfMissing('carrier_range_prices', 'idx_crp_carrier_range_zone', '`carrier_id`, `carrier_range_id`, `zone_id`');
        $this->addIndexIfMissing('carrier_range_prices', 'idx_crp_zone_id', '`zone_id`');

        $this->addIndexIfMissing('pickup_points', 'idx_pickup_status', '`pick_up_status`');
        $this->addIndexIfMissing('pickup_point_translations', 'idx_pickup_trans_point_lang', '`pickup_point_id`, `lang`');

        // 7. Uploads, Homepage widgets & Staff
        $this->addIndexIfMissing('uploads', 'idx_uploads_type_created', '`type`, `created_at`');
        $this->addIndexIfMissing('top_banners', 'idx_top_banners_active_sort', '`is_active`, `sort_order`');
        $this->addIndexIfMissing('testimonials', 'idx_testimonials_active_sort', '`is_active`, `sort_order`');
        $this->addIndexIfMissing('partners', 'idx_partners_active_sort', '`is_active`, `sort_order`');
        $this->addIndexIfMissing('staff', 'idx_staff_user_id', '`user_id`');
        $this->addIndexIfMissing('staff', 'idx_staff_role_id', '`role_id`');
    }

    public function down(): void
    {
        $drops = [
            ['translations', 'idx_translations_lang_key'],
            ['translations', 'idx_translations_lang'],
            ['cities', 'idx_cities_state_status'],
            ['cities', 'idx_cities_country_status'],
            ['cities', 'idx_cities_status_name'],
            ['states', 'idx_states_country_status'],
            ['states', 'idx_states_status_name'],
            ['areas', 'idx_areas_city_status'],
            ['areas', 'idx_areas_status_name'],
            ['countries', 'idx_countries_status_name'],
            ['countries', 'idx_countries_code'],
            ['countries', 'idx_countries_zone_id'],
            ['languages', 'idx_languages_code_status'],
            ['currencies', 'idx_currencies_code_status'],
            ['taxes', 'idx_taxes_status'],
            ['pages', 'idx_pages_slug'],
            ['pages', 'idx_pages_type'],
            ['page_translations', 'idx_page_trans_page_lang'],
            ['payment_methods', 'idx_pm_name'],
            ['payment_methods', 'idx_pm_active'],
            ['carriers', 'idx_carriers_status'],
            ['carrier_ranges', 'idx_cr_carrier_id'],
            ['carrier_range_prices', 'idx_crp_carrier_range_zone'],
            ['carrier_range_prices', 'idx_crp_zone_id'],
            ['pickup_points', 'idx_pickup_status'],
            ['pickup_point_translations', 'idx_pickup_trans_point_lang'],
            ['uploads', 'idx_uploads_type_created'],
            ['top_banners', 'idx_top_banners_active_sort'],
            ['testimonials', 'idx_testimonials_active_sort'],
            ['partners', 'idx_partners_active_sort'],
            ['staff', 'idx_staff_user_id'],
            ['staff', 'idx_staff_role_id'],
        ];

        foreach ($drops as [$table, $index]) {
            $this->dropIndexIfExists($table, $index);
        }
    }
};
