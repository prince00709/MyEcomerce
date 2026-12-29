<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StockMovement extends Model
{
    protected $table = 'stock_movements';

    protected $fillable = [
        'product_id',
        'product_stock_id',
        'variant_name',
        'unit_snapshot_scope',
        'type',
        'quantity_change',
        'stock_before',
        'stock_after',
        'reason',
        'reference',
        'actor_id',
        'actor_name',
        'source',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function stock()
    {
        return $this->belongsTo(ProductStock::class, 'product_stock_id');
    }
}
