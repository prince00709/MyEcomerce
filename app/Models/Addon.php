<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class Addon extends Model
{
    protected $guarded = ['id'];
    use PreventDemoModeChanges;

    //
}
