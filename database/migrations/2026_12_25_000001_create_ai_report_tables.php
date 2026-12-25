<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('ai_report_schema_catalogs')) {
            Schema::create('ai_report_schema_catalogs', function (Blueprint $table) {
                $table->id();
                $table->string('entity_key', 64)->unique();
                $table->string('table_name', 80);
                $table->string('display_name', 120);
                $table->string('category', 60)->index();
                $table->json('columns');
                $table->json('relationships')->nullable();
                $table->string('primary_key', 40)->default('id');
                $table->string('date_column', 60)->nullable();
                $table->json('search_keywords')->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('ai_generated_reports')) {
            Schema::create('ai_generated_reports', function (Blueprint $table) {
                $table->id();
                $table->uuid('uuid')->unique();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->unsignedBigInteger('parent_report_id')->nullable()->index();
                $table->string('title', 200)->nullable();
                $table->string('category', 80)->nullable()->index();
                $table->text('original_prompt');
                $table->json('interpreted_request')->nullable();
                $table->json('query_plan')->nullable();
                $table->json('applied_filters')->nullable();
                $table->string('date_range_label', 120)->nullable();
                $table->date('date_from')->nullable();
                $table->date('date_to')->nullable();
                $table->json('summary_cards')->nullable();
                $table->json('columns')->nullable();
                $table->longText('data_rows')->nullable();
                $table->unsignedInteger('row_count')->default(0);
                $table->json('chart_config')->nullable();
                $table->json('ai_insights')->nullable();
                $table->json('follow_up_conversation')->nullable();
                $table->string('provider_slug', 64)->nullable();
                $table->string('model_identifier', 120)->nullable();
                $table->unsignedInteger('execution_duration_ms')->default(0);
                $table->json('token_usage')->nullable();
                $table->json('limitation_warning')->nullable();
                $table->string('ai_mode', 30)->default('ai'); // ai | fallback | out_of_scope
                $table->boolean('is_relevant')->default(true)->index();
                $table->json('out_of_scope_payload')->nullable();
                $table->string('status', 30)->default('pending')->index(); // pending | running | completed | out_of_scope | failed | cancelled
                $table->boolean('is_saved')->default(false)->index();
                $table->timestamps();

                $table->foreign('parent_report_id')
                    ->references('id')
                    ->on('ai_generated_reports')
                    ->nullOnDelete();
            });
        }

        if (!Schema::hasTable('ai_report_generation_steps')) {
            Schema::create('ai_report_generation_steps', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('report_id')->index();
                $table->unsignedTinyInteger('step_index');
                $table->string('step_key', 64);
                $table->string('step_name', 120);
                $table->string('status', 24)->default('pending'); // pending | running | completed | skipped | failed
                $table->string('message', 255)->nullable();
                $table->timestamp('started_at')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->unsignedInteger('duration_ms')->default(0);
                $table->string('error_category', 64)->nullable();
                $table->text('error_message')->nullable();
                $table->timestamps();

                $table->unique(['report_id', 'step_index']);
                $table->foreign('report_id')
                    ->references('id')
                    ->on('ai_generated_reports')
                    ->cascadeOnDelete();
            });
        }

        if (!Schema::hasTable('ai_report_saved_templates')) {
            Schema::create('ai_report_saved_templates', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->unsignedBigInteger('report_id')->nullable()->index();
                $table->string('name', 160);
                $table->text('description')->nullable();
                $table->string('category', 80)->default('General')->index();
                $table->text('prompt');
                $table->json('filters')->nullable();
                $table->string('icon', 40)->nullable();
                $table->boolean('is_public')->default(true)->index();
                $table->unsignedInteger('usage_count')->default(0);
                $table->timestamps();

                $table->foreign('report_id')
                    ->references('id')
                    ->on('ai_generated_reports')
                    ->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_report_saved_templates');
        Schema::dropIfExists('ai_report_generation_steps');
        Schema::dropIfExists('ai_generated_reports');
        Schema::dropIfExists('ai_report_schema_catalogs');
    }
};
