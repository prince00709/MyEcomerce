<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class PaymentMethod extends Model
{
    protected $guarded = ['id'];
    use HasFactory,PreventDemoModeChanges;

}
