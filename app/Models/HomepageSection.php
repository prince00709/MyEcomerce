<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HomepageSection extends Model
{
    protected $fillable = [
        'key',
        'title_en',
        'title_ar',
        'subtitle_en',
        'subtitle_ar',
        'sort_order',
        'is_enabled',
        'config',
    ];

    protected $casts = [
        'is_enabled' => 'boolean',
        'config' => 'array',
    ];

    public function localizedTitle(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        if ($locale === 'sa' || str_starts_with($locale, 'ar')) {
            return $this->title_ar ?: ($this->title_en ?: '');
        }
        return $this->title_en ?: ($this->title_ar ?: '');
    }

    public function localizedSubtitle(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        if ($locale === 'sa' || str_starts_with($locale, 'ar')) {
            return $this->subtitle_ar ?: ($this->subtitle_en ?: '');
        }
        return $this->subtitle_en ?: ($this->subtitle_ar ?: '');
    }
}
