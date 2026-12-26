<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TopBanner extends Model
{
    use HasFactory;

    protected $fillable = [
        'content',
        'content_ar',
        'content_bd',
        'link',
        'badge_en',
        'badge_ar',
        'badge_bd',
        'sort_order',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function localizedContent(): string
    {
        $isAr = app()->getLocale() === 'sa' || str_starts_with(app()->getLocale(), 'ar');
        if (app()->getLocale() === 'bd') {
            return (string) ($this->content_bd ?: \App\Services\ContentTranslations::localizedText($this->content ?: $this->text, 'bd'));
        }
        return (string) ($isAr ? ($this->content_ar ?: $this->content) : ($this->content ?: $this->content_ar));
    }

    public function localizedBadge(): string
    {
        $isAr = app()->getLocale() === 'sa' || str_starts_with(app()->getLocale(), 'ar');
        if (app()->getLocale() === 'bd') {
            return (string) ($this->badge_bd ?: \App\Services\ContentTranslations::localizedText($this->badge_en, 'bd'));
        }
        return (string) ($isAr ? ($this->badge_ar ?: $this->badge_en) : ($this->badge_en ?: $this->badge_ar));
    }
}
