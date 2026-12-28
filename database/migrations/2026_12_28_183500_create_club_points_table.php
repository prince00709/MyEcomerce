<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('club_points')) {
            Schema::create('club_points', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('user_id')->index();
                $table->double('points', 18, 2)->default(0);
                $table->unsignedBigInteger('order_id')->default(0)->index();
                $table->tinyInteger('convert_status')->default(0);
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        // Non-destructive: preserve customer loyalty points
    }
};
