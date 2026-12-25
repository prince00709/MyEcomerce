<?php

namespace App\Models\AI;

use App\Models\Garage;
use App\Models\Product;
use App\Models\SellerProduct;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiRecommendationRecord extends Model
{
    protected $table = 'ai_recommendation_records';

    public $timestamps = false;

    protected $fillable = [
        'conversation_id',
        'message_id',
        'user_id',
        'entity_type',
        'product_id',
        'seller_product_id',
        'garage_id',
        'fitment_status',
        'price_hidden',
        'reason',
        'metadata',
        'clicked_at',
        'created_at',
    ];

    protected $casts = [
        'price_hidden' => 'boolean',
        'metadata' => 'array',
        'clicked_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function sellerProduct(): BelongsTo
    {
        return $this->belongsTo(SellerProduct::class, 'seller_product_id');
    }

    public function garage(): BelongsTo
    {
        return $this->belongsTo(Garage::class, 'garage_id');
    }
}
