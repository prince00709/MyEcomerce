<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RfqRequest extends Model
{
    protected $fillable = [
        'reference_code',
        'user_id',
        'company_name',
        'contact_name',
        'phone',
        'email',
        'vat_number',
        'city',
        'notes',
        'status',
        'admin_response',
        'quoted_total',
    ];

    protected $casts = [
        'quoted_total' => 'float',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function items()
    {
        return $this->hasMany(RfqItem::class);
    }
}
