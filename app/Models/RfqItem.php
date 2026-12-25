<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RfqItem extends Model
{
    protected $fillable = [
        'rfq_request_id',
        'product_id',
        'sku',
        'oem_number',
        'part_name',
        'quantity',
        'target_price',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'target_price' => 'float',
    ];

    public function request()
    {
        return $this->belongsTo(RfqRequest::class, 'rfq_request_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
