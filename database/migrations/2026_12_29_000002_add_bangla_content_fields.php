<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $columns = [
        'homepage_sections' => ['title_bd', 'subtitle_bd'],
        'top_banners' => ['content_bd', 'badge_bd'],
        'testimonials' => ['author_name_bd', 'company_bd', 'role_bd', 'quote_bd'],
    ];

    public function up(): void
    {
        foreach ($this->columns as $table => $columns) {
            if (!Schema::hasTable($table)) {
                continue;
            }
            Schema::table($table, function (Blueprint $blueprint) use ($table, $columns) {
                foreach ($columns as $column) {
                    if (!Schema::hasColumn($table, $column)) {
                        $blueprint->text($column)->nullable();
                    }
                }
            });
        }

        $widen = [
            'product_translations' => ['name', 'unit'],
            'category_translations' => ['name'],
            'flash_deal_translations' => ['title'],
        ];
        foreach ($widen as $table => $columns) {
            if (Schema::hasTable($table)) {
                Schema::table($table, function (Blueprint $blueprint) use ($table, $columns) {
                    foreach ($columns as $column) {
                        $definition = $blueprint->string($column, 500);
                        if ($table === 'product_translations') {
                            $definition->nullable();
                        }
                        $definition->change();
                    }
                });
            }
        }

        if (!Schema::hasTable('content_translation_extras')) {
            Schema::create('content_translation_extras', function (Blueprint $table) {
                $table->id();
                $table->string('entity', 40);
                $table->unsignedBigInteger('entity_id');
                $table->string('field', 80);
                $table->string('lang', 10);
                $table->longText('value')->nullable();
                $table->timestamps();
                $table->unique(['entity', 'entity_id', 'field', 'lang'], 'content_translation_extra_unique');
                $table->charset = 'utf8mb4';
                $table->collation = 'utf8mb4_unicode_ci';
            });
        }
    }

    public function down(): void
    {
        foreach ($this->columns as $table => $columns) {
            if (Schema::hasTable($table)) {
                Schema::table($table, function (Blueprint $blueprint) use ($table, $columns) {
                    foreach ($columns as $column) {
                        if (Schema::hasColumn($table, $column)) {
                            $blueprint->dropColumn($column);
                        }
                    }
                });
            }
        }
        Schema::dropIfExists('content_translation_extras');
    }
};
