<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class CouponUsage extends Model
{
    protected $guarded = ['id'];
    use PreventDemoModeChanges;

    //
}
