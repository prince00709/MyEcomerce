<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('stock_movements')) {
            return;
        }

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('product_id')->index();
            $table->unsignedBigInteger('product_stock_id')->nullable()->index();
            $table->string('type', 30)->index();          // adjust_in, adjust_out, set, sale, restock, return, system
            $table->integer('quantity_change');            // signed delta applied to stock
            $table->integer('stock_before')->default(0);
            $table->integer('stock_after')->default(0);
            $table->string('reason', 255)->nullable();
            $table->string('reference', 120)->nullable();  // order number, PO number, etc.
            $table->unsignedBigInteger('actor_id')->nullable()->index();
            $table->string('actor_name', 120)->nullable();
            $table->string('source', 30)->default('admin'); // admin, order, system
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
