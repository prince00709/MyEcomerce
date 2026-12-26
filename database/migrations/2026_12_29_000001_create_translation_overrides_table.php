<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('translation_overrides')) {
            Schema::create('translation_overrides', function (Blueprint $table) {
                $table->id();
                $table->char('key_hash', 64)->unique();
                $table->text('translation_key');
                $table->string('section', 64)->default('general');
                $table->boolean('is_custom')->default(false);
                $table->longText('en')->nullable();
                $table->longText('bd')->nullable();
                $table->longText('sa')->nullable();
                $table->timestamps();
                $table->charset = 'utf8mb4';
                $table->collation = 'utf8mb4_unicode_ci';
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('translation_overrides');
    }
};
