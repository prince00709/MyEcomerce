<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class PreorderSampleOrder extends Model
{
    protected $guarded = ['id'];
    use HasFactory,PreventDemoModeChanges;
}
