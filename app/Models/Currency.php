<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class Currency extends Model
{
    use PreventDemoModeChanges;

    protected $fillable = [
        'name',
        'symbol',
        'exchange_rate',
        'status',
        'code',
        'rate_locked',
        'rate_updated_at',
    ];

    protected $casts = [
        'rate_locked' => 'boolean',
        'rate_updated_at' => 'datetime',
    ];
}
