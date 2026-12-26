<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App;

class NotificationType extends Model
{
    protected $guarded = ['id'];
    public function getTranslation($field = '', $lang = false)
    {
        $lang = \App\Services\Localization::normalize((string) ($lang == false ? App::getLocale() : $lang));
        $aliases = match ($lang) {
            'bd' => ['bd', 'bn'],
            'sa' => ['sa', 'ar'],
            default => [$lang],
        };

        foreach ($aliases as $alias) {
            $notificationTypeTtranslation = $this->notificationTypeTranslations->where('lang', $alias)->first();
            if ($notificationTypeTtranslation != null && $notificationTypeTtranslation->$field !== null && $notificationTypeTtranslation->$field !== '') {
                $stored = $notificationTypeTtranslation->$field;
                if (is_string($stored) && in_array($field, ['name', 'default_text'], true)) {
                    $key = trim((string) preg_replace('/\s+/u', ' ', $stored));
                    return \App\Services\BackendMessages::lookup($key, $lang) ?? $stored;
                }
                return $stored;
            }
        }

        $value = $this->$field;
        if (is_string($value) && in_array($field, ['name', 'default_text'], true) && $this->type !== 'custom') {
            $key = trim((string) preg_replace('/\s+/u', ' ', $value));
            return \App\Services\BackendMessages::lookup($key, $lang) ?? $value;
        }
        return $value;
    }

    public function notificationTypeTranslations()
    {
        return $this->hasMany(NotificationTypeTranslation::class);
    }
}
