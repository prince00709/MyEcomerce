<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Partner extends Model
{
    protected $fillable = [
        'name_en',
        'name_ar',
        'logo',
        'url',
        'sort_order',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function localizedName(): string
    {
        $isAr = app()->getLocale() === 'sa' || str_starts_with(app()->getLocale(), 'ar');
        return (string) ($isAr ? ($this->name_ar ?: $this->name_en) : ($this->name_en ?: $this->name_ar));
    }
}
