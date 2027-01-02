<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('payment_webhook_events')) {
            return;
        }

        Schema::create('payment_webhook_events', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 32);
            $table->string('event_id', 191);
            $table->string('transaction_ref', 191)->nullable()->index();
            $table->unsignedBigInteger('combined_order_id')->nullable()->index();
            $table->unsignedBigInteger('order_id')->nullable()->index();
            $table->string('event_type', 32)->default('callback'); // callback, webhook, ipn
            $table->string('verification_status', 32)->default('pending'); // verified, rejected, failed
            $table->string('processing_status', 32)->default('received'); // received, processing, processed, duplicate, ignored, failed
            $table->decimal('amount', 20, 4)->nullable();
            $table->string('currency', 16)->nullable();
            $table->string('payload_hash', 64);
            $table->string('error_message', 500)->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->unique(['provider', 'event_id'], 'pwe_provider_event_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_webhook_events');
    }
};
