<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HomepageSection extends Model
{
    protected $fillable = [
        'key',
        'title_en',
        'title_ar',
        'title_bd',
        'subtitle_en',
        'subtitle_ar',
        'subtitle_bd',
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
        if (\App\Services\Localization::normalize($locale) === 'bd') {
            return $this->title_bd ?: \App\Services\ContentTranslations::localizedText($this->title_en, 'bd');
        }
        if ($locale === 'sa' || str_starts_with($locale, 'ar')) {
            return $this->title_ar ?: ($this->title_en ?: '');
        }
        return $this->title_en ?: ($this->title_ar ?: '');
    }

    public function localizedSubtitle(?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        if (\App\Services\Localization::normalize($locale) === 'bd') {
            return $this->subtitle_bd ?: \App\Services\ContentTranslations::localizedText($this->subtitle_en, 'bd');
        }
        if ($locale === 'sa' || str_starts_with($locale, 'ar')) {
            return $this->subtitle_ar ?: ($this->subtitle_en ?: '');
        }
        return $this->subtitle_en ?: ($this->subtitle_ar ?: '');
    }
}
