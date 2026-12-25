<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class AffiliatePayment extends Model
{
    protected $guarded = ['id'];
    use PreventDemoModeChanges;

    //
}
