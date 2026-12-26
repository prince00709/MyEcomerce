<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Testimonial extends Model
{
    protected $fillable = [
        'author_name_en',
        'author_name_ar',
        'company_en',
        'company_ar',
        'role_en',
        'role_ar',
        'quote_en',
        'quote_ar',
        'author_name_bd',
        'company_bd',
        'role_bd',
        'quote_bd',
        'rating',
        'avatar',
        'sort_order',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'rating' => 'integer',
    ];

    public function getLocalized(string $field): string
    {
        if (app()->getLocale() === 'bd') {
            $bangla = $this->{$field . '_bd'};
            return (string) ($bangla ?: \App\Services\ContentTranslations::localizedText($this->{$field . '_en'}, 'bd'));
        }
        $isAr = app()->getLocale() === 'sa' || str_starts_with(app()->getLocale(), 'ar');
        $primary = $field . ($isAr ? '_ar' : '_en');
        $fallback = $field . ($isAr ? '_en' : '_ar');
        return (string) ($this->{$primary} ?: $this->{$fallback} ?: '');
    }
}
