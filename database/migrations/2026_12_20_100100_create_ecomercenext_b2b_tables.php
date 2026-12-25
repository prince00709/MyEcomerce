<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('customer_groups')) {
            Schema::create('customer_groups', function (Blueprint $table) {
                $table->id();
                $table->string('name_en', 120);
                $table->string('name_ar', 120)->nullable();
                $table->string('slug', 120)->unique();
                $table->decimal('discount_percent', 5, 2)->default(0);
                $table->decimal('min_order_amount', 12, 2)->default(0);
                $table->boolean('is_default')->default(false);
                $table->boolean('status')->default(true);
                $table->timestamps();
            });
        }

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'account_type')) {
                    $table->string('account_type', 20)->default('retail')->after('user_type');
                }
                if (!Schema::hasColumn('users', 'company_name')) {
                    $table->string('company_name', 180)->nullable()->after('account_type');
                }
                if (!Schema::hasColumn('users', 'commercial_registration_no')) {
                    $table->string('commercial_registration_no', 60)->nullable()->after('company_name');
                }
                if (!Schema::hasColumn('users', 'vat_number')) {
                    $table->string('vat_number', 60)->nullable()->after('commercial_registration_no');
                }
                if (!Schema::hasColumn('users', 'business_type')) {
                    $table->string('business_type', 60)->nullable()->after('vat_number');
                }
                if (!Schema::hasColumn('users', 'b2b_status')) {
                    $table->string('b2b_status', 20)->default('none')->after('business_type');
                }
                if (!Schema::hasColumn('users', 'customer_group_id')) {
                    $table->unsignedBigInteger('customer_group_id')->nullable()->after('b2b_status');
                    $table->index('customer_group_id');
                }
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                if (!Schema::hasColumn('orders', 'purchase_order_number')) {
                    $table->string('purchase_order_number', 80)->nullable()->after('code');
                }
            });
        }

        if (!Schema::hasTable('rfq_requests')) {
            Schema::create('rfq_requests', function (Blueprint $table) {
                $table->id();
                $table->string('reference_code', 40)->unique();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('company_name', 180);
                $table->string('contact_name', 140);
                $table->string('phone', 40);
                $table->string('email', 160);
                $table->string('vat_number', 60)->nullable();
                $table->string('city', 100)->nullable();
                $table->text('notes')->nullable();
                $table->string('status', 30)->default('pending'); // pending, quoted, approved, closed
                $table->text('admin_response')->nullable();
                $table->decimal('quoted_total', 12, 2)->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('rfq_items')) {
            Schema::create('rfq_items', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('rfq_request_id')->index();
                $table->unsignedBigInteger('product_id')->nullable()->index();
                $table->string('sku', 120)->nullable();
                $table->string('oem_number', 120)->nullable();
                $table->string('part_name', 220);
                $table->unsignedInteger('quantity')->default(1);
                $table->decimal('target_price', 12, 2)->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('rfq_items');
        Schema::dropIfExists('rfq_requests');
        Schema::dropIfExists('customer_groups');
    }
};
