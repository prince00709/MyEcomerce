<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class ProductTax extends Model
{
    use PreventDemoModeChanges;

    protected $fillable = ['product_id', 'tax_id', 'tax', 'tax_type'];
}
