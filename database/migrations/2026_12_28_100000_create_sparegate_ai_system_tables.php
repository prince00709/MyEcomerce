<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('ai_settings')) {
            Schema::create('ai_settings', function (Blueprint $table) {
                $table->id();
                $table->string('key', 120)->unique();
                $table->text('value')->nullable();
                $table->string('value_type', 20)->default('string'); // string|boolean|integer|float|json
                $table->string('group', 60)->default('general')->index();
                $table->string('description', 500)->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('ai_providers')) {
            Schema::create('ai_providers', function (Blueprint $table) {
                $table->id();
                $table->string('slug', 80)->unique();
                $table->string('driver', 60)->index(); // openai|gemini|google_ai_studio|deepseek|anthropic|custom_openai
                $table->string('display_name', 191);
                $table->text('api_key_encrypted')->nullable();
                $table->string('api_key_last4', 16)->nullable();
                $table->string('api_base_url', 500)->nullable();
                $table->string('auth_type', 30)->default('bearer'); // bearer|x_goog_api_key|query_key|x_api_key|custom_header
                $table->text('extra_headers_encrypted')->nullable();
                $table->string('classification', 20)->default('paid')->index(); // free|paid|custom
                $table->boolean('is_active')->default(false)->index();
                $table->boolean('is_default')->default(false)->index();
                $table->unsignedSmallInteger('priority')->default(100)->index();
                $table->decimal('default_temperature', 3, 2)->default(0.30);
                $table->unsignedInteger('max_output_tokens')->default(2048);
                $table->unsignedSmallInteger('timeout_seconds')->default(30);
                $table->unsignedInteger('daily_request_limit')->nullable();
                $table->unsignedInteger('monthly_request_limit')->nullable();
                $table->decimal('monthly_spending_limit_usd', 12, 4)->nullable();
                $table->string('connection_status', 30)->default('untested'); // untested|connected|failed
                $table->timestamp('last_tested_at')->nullable();
                $table->unsignedInteger('last_test_latency_ms')->nullable();
                $table->text('last_test_error')->nullable();
                $table->json('metadata')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
                $table->softDeletes();
            });
        }

        if (!Schema::hasTable('ai_models')) {
            Schema::create('ai_models', function (Blueprint $table) {
                $table->id();
                $table->foreignId('ai_provider_id')->constrained('ai_providers')->cascadeOnDelete();
                $table->string('model_identifier', 191);
                $table->string('display_name', 191);
                $table->string('classification', 20)->default('paid')->index(); // free|paid|custom
                $table->json('capabilities')->nullable(); // ["chat","vision","streaming","json_mode","audio"]
                $table->unsignedInteger('context_window')->nullable();
                $table->unsignedInteger('max_output_tokens')->default(2048);
                $table->decimal('default_temperature', 3, 2)->default(0.30);
                $table->unsignedSmallInteger('timeout_seconds')->nullable();
                $table->unsignedSmallInteger('priority')->default(100)->index();
                $table->boolean('is_active')->default(true)->index();
                $table->boolean('is_default')->default(false)->index();
                $table->string('source', 20)->default('manual'); // manual|discovered
                $table->unsignedInteger('daily_request_limit')->nullable();
                $table->unsignedInteger('monthly_request_limit')->nullable();
                $table->json('metadata')->nullable();
                $table->timestamps();

                $table->unique(['ai_provider_id', 'model_identifier'], 'ai_models_provider_identifier_unique');
            });
        }

        if (!Schema::hasTable('ai_model_pricing')) {
            Schema::create('ai_model_pricing', function (Blueprint $table) {
                $table->id();
                $table->foreignId('ai_model_id')->constrained('ai_models')->cascadeOnDelete();
                $table->decimal('input_cost_per_1m_usd', 12, 6)->default(0);
                $table->decimal('output_cost_per_1m_usd', 12, 6)->default(0);
                $table->decimal('image_cost_usd', 12, 6)->default(0);
                $table->string('currency_code', 10)->default('USD');
                $table->decimal('sar_rate', 8, 4)->default(3.7500);
                $table->timestamp('effective_from')->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->string('notes', 255)->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('ai_prompt_templates')) {
            Schema::create('ai_prompt_templates', function (Blueprint $table) {
                $table->id();
                $table->string('key', 100)->unique();
                $table->string('feature_key', 80)->index();
                $table->string('name', 191);
                $table->string('description', 500)->nullable();
                $table->unsignedBigInteger('active_version_id')->nullable()->index();
                $table->boolean('is_system_locked')->default(true);
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('ai_prompt_versions')) {
            Schema::create('ai_prompt_versions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('prompt_template_id')->constrained('ai_prompt_templates')->cascadeOnDelete();
                $table->unsignedInteger('version_number');
                $table->string('status', 20)->default('draft')->index(); // draft|published|archived
                $table->longText('system_prompt');
                $table->text('assistant_instructions')->nullable();
                $table->text('automotive_instructions')->nullable();
                $table->text('language_instructions')->nullable();
                $table->text('response_style')->nullable();
                $table->text('recommendation_instructions')->nullable();
                $table->text('compatibility_instructions')->nullable();
                $table->text('garage_instructions')->nullable();
                $table->string('change_notes', 500)->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('published_by')->nullable();
                $table->timestamp('published_at')->nullable();
                $table->timestamps();

                $table->unique(['prompt_template_id', 'version_number'], 'ai_prompt_versions_tpl_ver_unique');
            });
        }

        if (!Schema::hasTable('ai_feature_settings')) {
            Schema::create('ai_feature_settings', function (Blueprint $table) {
                $table->id();
                $table->string('feature_key', 80)->unique();
                $table->string('name_en', 191);
                $table->string('name_ar', 191);
                $table->string('description_en', 500)->nullable();
                $table->string('description_ar', 500)->nullable();
                $table->boolean('is_enabled')->default(true)->index();
                $table->foreignId('primary_provider_id')->nullable()->constrained('ai_providers')->nullOnDelete();
                $table->foreignId('primary_model_id')->nullable()->constrained('ai_models')->nullOnDelete();
                $table->foreignId('secondary_provider_id')->nullable()->constrained('ai_providers')->nullOnDelete();
                $table->foreignId('secondary_model_id')->nullable()->constrained('ai_models')->nullOnDelete();
                $table->string('routing_strategy', 30)->default('priority'); // manual|default|priority|cost_aware|capability_aware
                $table->boolean('fallback_enabled')->default(true);
                $table->unsignedTinyInteger('max_retries')->default(2);
                $table->unsignedSmallInteger('timeout_seconds')->default(30);
                $table->foreignId('prompt_template_id')->nullable()->constrained('ai_prompt_templates')->nullOnDelete();
                $table->unsignedInteger('daily_request_limit')->nullable();
                $table->unsignedInteger('monthly_request_limit')->nullable();
                $table->unsignedInteger('per_customer_daily_limit')->nullable();
                $table->unsignedInteger('max_tokens')->default(2048);
                $table->decimal('temperature', 3, 2)->default(0.30);
                $table->json('required_capabilities')->nullable();
                $table->json('config')->nullable();
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('ai_conversations')) {
            Schema::create('ai_conversations', function (Blueprint $table) {
                $table->id();
                $table->char('uuid', 36)->unique();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('guest_token_hash', 64)->nullable()->index();
                $table->string('title', 255)->nullable();
                $table->string('language', 10)->default('en'); // en|ar|bn
                $table->string('entry_source', 50)->default('assistant_page');
                $table->json('context_json')->nullable(); // vehicle, city, oem, current_product_id, problem_summary
                $table->unsignedInteger('message_count')->default(0);
                $table->timestamp('last_message_at')->nullable()->index();
                $table->timestamp('expires_at')->nullable()->index();
                $table->timestamps();
                $table->softDeletes();
            });
        }

        if (!Schema::hasTable('ai_conversation_messages')) {
            Schema::create('ai_conversation_messages', function (Blueprint $table) {
                $table->id();
                $table->foreignId('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
                $table->string('role', 20)->index(); // user|assistant|system
                $table->longText('content');
                $table->string('language', 10)->default('en');
                $table->json('attachments_json')->nullable();
                $table->json('structured_payload_json')->nullable(); // products, garages, comparison, identification, follow_ups
                $table->json('safety_payload_json')->nullable();
                $table->string('provider_slug', 80)->nullable();
                $table->string('model_identifier', 191)->nullable();
                $table->unsignedInteger('input_tokens')->default(0);
                $table->unsignedInteger('output_tokens')->default(0);
                $table->unsignedInteger('latency_ms')->default(0);
                $table->string('status', 20)->default('completed'); // completed|failed|streaming
                $table->timestamps();

                $table->index(['conversation_id', 'created_at'], 'ai_conv_msgs_conv_created_idx');
            });
        }

        if (!Schema::hasTable('ai_request_logs')) {
            Schema::create('ai_request_logs', function (Blueprint $table) {
                $table->id();
                $table->char('request_uuid', 36)->index();
                $table->foreignId('conversation_id')->nullable()->constrained('ai_conversations')->nullOnDelete();
                $table->unsignedBigInteger('message_id')->nullable();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('guest_token_hash', 64)->nullable();
                $table->string('feature_key', 80)->index();
                $table->foreignId('provider_id')->nullable()->constrained('ai_providers')->nullOnDelete();
                $table->foreignId('model_id')->nullable()->constrained('ai_models')->nullOnDelete();
                $table->string('provider_slug', 80)->index();
                $table->string('model_identifier', 191)->index();
                $table->string('routing_strategy', 30)->nullable();
                $table->unsignedTinyInteger('attempt_number')->default(1);
                $table->boolean('was_fallback')->default(false)->index();
                $table->string('status', 30)->index(); // success|failed|timeout|blocked_quota|blocked_safety
                $table->unsignedSmallInteger('http_status')->nullable();
                $table->string('error_category', 60)->nullable()->index();
                $table->text('error_message')->nullable();
                $table->unsignedInteger('input_tokens')->default(0);
                $table->unsignedInteger('output_tokens')->default(0);
                $table->unsignedInteger('total_tokens')->default(0);
                $table->decimal('estimated_cost_usd', 12, 6)->default(0);
                $table->decimal('estimated_cost_sar', 12, 6)->default(0);
                $table->unsignedInteger('duration_ms')->default(0);
                $table->string('ip_hash', 64)->nullable();
                $table->json('metadata')->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        if (!Schema::hasTable('ai_usage_records')) {
            Schema::create('ai_usage_records', function (Blueprint $table) {
                $table->id();
                $table->date('usage_date')->index();
                $table->string('feature_key', 80)->index();
                $table->unsignedBigInteger('provider_id')->nullable()->index();
                $table->unsignedBigInteger('model_id')->nullable()->index();
                $table->string('provider_slug', 80)->index();
                $table->string('model_identifier', 191);
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->unsignedInteger('requests_count')->default(0);
                $table->unsignedInteger('success_count')->default(0);
                $table->unsignedInteger('failed_count')->default(0);
                $table->unsignedInteger('fallback_count')->default(0);
                $table->unsignedBigInteger('input_tokens')->default(0);
                $table->unsignedBigInteger('output_tokens')->default(0);
                $table->unsignedBigInteger('total_tokens')->default(0);
                $table->decimal('estimated_cost_usd', 14, 6)->default(0);
                $table->decimal('estimated_cost_sar', 14, 6)->default(0);
                $table->unsignedBigInteger('total_duration_ms')->default(0);
                $table->timestamps();

                $table->index(['usage_date', 'feature_key', 'provider_slug'], 'ai_usage_date_feat_prov_idx');
            });
        }

        if (!Schema::hasTable('ai_safety_events')) {
            Schema::create('ai_safety_events', function (Blueprint $table) {
                $table->id();
                $table->foreignId('conversation_id')->nullable()->constrained('ai_conversations')->nullOnDelete();
                $table->unsignedBigInteger('message_id')->nullable();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('severity', 20)->index(); // critical|high|warning
                $table->string('category', 60)->index(); // brakes|steering|tires|airbags|fuel_leak|overheating|electrical_smoke|suspension
                $table->string('language', 10)->default('en');
                $table->json('matched_signals')->nullable();
                $table->string('action_taken', 100);
                $table->text('warning_shown');
                $table->string('input_excerpt', 500)->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        if (!Schema::hasTable('ai_recommendation_records')) {
            Schema::create('ai_recommendation_records', function (Blueprint $table) {
                $table->id();
                $table->foreignId('conversation_id')->nullable()->constrained('ai_conversations')->nullOnDelete();
                $table->unsignedBigInteger('message_id')->nullable();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('entity_type', 30)->index(); // product|garage|comparison|alternative
                $table->unsignedBigInteger('product_id')->nullable()->index();
                $table->unsignedBigInteger('seller_product_id')->nullable();
                $table->unsignedBigInteger('garage_id')->nullable()->index();
                $table->string('fitment_status', 30)->nullable(); // verified_fit|potential_fit|not_compatible|unknown
                $table->boolean('price_hidden')->default(false);
                $table->string('reason', 500)->nullable();
                $table->json('metadata')->nullable();
                $table->timestamp('clicked_at')->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        // Register master AI feature in existing marketplace feature_settings table
        if (Schema::hasTable('feature_settings')) {
            $exists = DB::table('feature_settings')->where('key', 'ai_assistant')->exists();
            $payload = [
                'name_en' => 'AI Spare Parts Assistant & Multi-Provider AI',
                'name_ar' => 'مساعد قطع الغيار بالذكاء الاصطناعي متعدد المزودين',
                'description_en' => 'Enable the multi-provider AI Automotive Assistant, part image identification, compatibility helper, garage matcher, and smart comparison explainer.',
                'description_ar' => 'تفعيل مساعد السيارات بالذكاء الاصطناعي وتحديد القطع بالصور ومساعد التوافق وترشيح الورش وشرح المقارنة الذكية.',
                'category' => 'intelligence',
                'mode_scope' => 'both',
                'is_enabled' => true,
                'depends_on' => null,
                'unavailable_message_en' => 'The AI Automotive Assistant is currently disabled by the platform administrator.',
                'unavailable_message_ar' => 'مساعد الذكاء الاصطناعي للسيارات غير مفعل حالياً من قبل إدارة المنصة.',
                'sort_order' => 25,
                'updated_at' => now(),
            ];
            if ($exists) {
                DB::table('feature_settings')->where('key', 'ai_assistant')->update($payload);
            } else {
                DB::table('feature_settings')->insert(array_merge(['key' => 'ai_assistant', 'created_at' => now()], $payload));
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('feature_settings')) {
            DB::table('feature_settings')->where('key', 'ai_assistant')->delete();
        }

        Schema::dropIfExists('ai_recommendation_records');
        Schema::dropIfExists('ai_safety_events');
        Schema::dropIfExists('ai_usage_records');
        Schema::dropIfExists('ai_request_logs');
        Schema::dropIfExists('ai_conversation_messages');
        Schema::dropIfExists('ai_conversations');
        Schema::dropIfExists('ai_feature_settings');
        Schema::dropIfExists('ai_prompt_versions');
        Schema::dropIfExists('ai_prompt_templates');
        Schema::dropIfExists('ai_model_pricing');
        Schema::dropIfExists('ai_models');
        Schema::dropIfExists('ai_providers');
        Schema::dropIfExists('ai_settings');
    }
};
