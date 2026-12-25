<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('homepage_sections')) {
            Schema::create('homepage_sections', function (Blueprint $table) {
                $table->id();
                $table->string('key', 64)->unique();
                $table->string('title_en', 180)->nullable();
                $table->string('title_ar', 180)->nullable();
                $table->string('subtitle_en', 300)->nullable();
                $table->string('subtitle_ar', 300)->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('is_enabled')->default(true);
                $table->json('config')->nullable();
                $table->timestamps();
                $table->index(['is_enabled', 'sort_order']);
            });
        }

        if (Schema::hasTable('top_banners')) {
            Schema::table('top_banners', function (Blueprint $table) {
                if (!Schema::hasColumn('top_banners', 'content_ar')) {
                    $table->text('content_ar')->nullable()->after('content');
                }
                if (!Schema::hasColumn('top_banners', 'link')) {
                    $table->string('link', 255)->nullable()->after('content_ar');
                }
                if (!Schema::hasColumn('top_banners', 'badge_en')) {
                    $table->string('badge_en', 60)->nullable()->after('link');
                }
                if (!Schema::hasColumn('top_banners', 'badge_ar')) {
                    $table->string('badge_ar', 60)->nullable()->after('badge_en');
                }
            });
        }

        if (!Schema::hasTable('testimonials')) {
            Schema::create('testimonials', function (Blueprint $table) {
                $table->id();
                $table->string('author_name_en', 120);
                $table->string('author_name_ar', 120)->nullable();
                $table->string('company_en', 160)->nullable();
                $table->string('company_ar', 160)->nullable();
                $table->string('role_en', 120)->nullable();
                $table->string('role_ar', 120)->nullable();
                $table->text('quote_en');
                $table->text('quote_ar')->nullable();
                $table->unsignedTinyInteger('rating')->default(5);
                $table->string('avatar', 255)->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('partners')) {
            Schema::create('partners', function (Blueprint $table) {
                $table->id();
                $table->string('name_en', 140);
                $table->string('name_ar', 140)->nullable();
                $table->string('logo', 255)->nullable();
                $table->string('url', 255)->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('partners');
        Schema::dropIfExists('testimonials');
        Schema::dropIfExists('homepage_sections');
    }
};
