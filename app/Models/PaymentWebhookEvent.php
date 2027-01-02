<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentWebhookEvent extends Model
{
    protected $table = 'payment_webhook_events';

    protected $fillable = [
        'provider',
        'event_id',
        'transaction_ref',
        'combined_order_id',
        'order_id',
        'event_type',
        'verification_status',
        'processing_status',
        'amount',
        'currency',
        'payload_hash',
        'error_message',
        'processed_at',
    ];

    protected $casts = [
        'combined_order_id' => 'integer',
        'order_id' => 'integer',
        'amount' => 'decimal:4',
        'processed_at' => 'datetime',
    ];
}
