<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        if (!Schema::hasTable('header_menu_items')) {
            Schema::create('header_menu_items', function (Blueprint $table) {
                $table->id();
                $table->string('label', 120)->nullable();
                $table->string('type', 20)->default('custom');
                $table->string('link', 255)->nullable();
                $table->unsignedBigInteger('category_id')->nullable();
                $table->unsignedBigInteger('parent_id')->default(0);
                $table->unsignedInteger('sort_order')->default(0);
                $table->tinyInteger('is_active')->default(1);
                $table->tinyInteger('show_children')->default(1);
                $table->string('target', 10)->default('_self');
                $table->timestamps();

                $table->index(['parent_id', 'sort_order']);
                $table->index('is_active');
            });
        }

        if (DB::table('header_menu_items')->count() > 0) {
            return;
        }

        $categoryId = function ($slug) {
            return DB::table('categories')->where('slug', $slug)->value('id');
        };

        $items = [
            ['label' => 'Home', 'type' => 'custom', 'link' => '/', 'category_id' => null],
            ['label' => null, 'type' => 'category', 'link' => null, 'category_id' => $categoryId('baby-clothing')],
            ['label' => null, 'type' => 'category', 'link' => null, 'category_id' => $categoryId('kids-clothing')],
            ['label' => 'Shop', 'type' => 'custom', 'link' => '/categories', 'category_id' => null],
            ['label' => 'Blog', 'type' => 'custom', 'link' => '/blogs', 'category_id' => null],
            ['label' => 'Contact', 'type' => 'custom', 'link' => '/contact', 'category_id' => null],
        ];

        $order = 1;
        foreach ($items as $item) {
            if ($item['type'] === 'category' && !$item['category_id']) {
                continue;
            }

            DB::table('header_menu_items')->insert([
                'label' => $item['label'],
                'type' => $item['type'],
                'link' => $item['link'],
                'category_id' => $item['category_id'],
                'parent_id' => 0,
                'sort_order' => $order++,
                'is_active' => 1,
                'show_children' => 1,
                'target' => '_self',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down()
    {
        Schema::dropIfExists('header_menu_items');
    }
};
