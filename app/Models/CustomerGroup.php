<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CustomerGroup extends Model
{
    protected $fillable = [
        'name_en',
        'name_ar',
        'slug',
        'discount_percent',
        'min_order_amount',
        'is_default',
        'status',
    ];

    protected $casts = [
        'discount_percent' => 'float',
        'min_order_amount' => 'float',
        'is_default' => 'boolean',
        'status' => 'boolean',
    ];

    public function users()
    {
        return $this->hasMany(User::class, 'customer_group_id');
    }

    public function getNameAttribute(): string
    {
        return $this->localizedName();
    }

    public function localizedName(): string
    {
        $isAr = app()->getLocale() === 'sa' || str_starts_with(app()->getLocale(), 'ar');
        return (string) ($isAr ? ($this->name_ar ?: $this->name_en) : ($this->name_en ?: $this->name_ar));
    }
}
