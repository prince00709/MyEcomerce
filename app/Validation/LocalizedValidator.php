<?php

namespace App\Validation;

use App\Services\BackendMessages;
use Illuminate\Support\Str;
use Illuminate\Validation\Validator;

class LocalizedValidator extends Validator
{
    public function getDisplayableAttribute($attribute)
    {
        $display = parent::getDisplayableAttribute($attribute);
        $lang = BackendMessages::locale($this->translator->getLocale());

        if (!in_array($lang, ['bd', 'sa'], true)) {
            return $display;
        }

        $primary = $this->getPrimaryAttribute($attribute);
        if ($this->getAttributeFromLocalArray($attribute) || $this->getAttributeFromLocalArray($primary)) {
            return $display;
        }
        if ($this->getAttributeFromTranslations($attribute) || $this->getAttributeFromTranslations($primary)) {
            return $display;
        }
        if (isset($this->implicitAttributes[$primary]) && $this->implicitAttributesFormatter) {
            return $display;
        }

        $attributes = $this->translator->get('validation.attributes');
        $attributes = is_array($attributes) ? $attributes : [];
        $segments = explode('.', (string) $attribute);
        $translated = [];
        $found = false;

        foreach ($segments as $segment) {
            $snake = Str::snake($segment);
            if ($segment === '*' || $segment === '') {
                continue;
            }
            if (ctype_digit($segment)) {
                $translated[] = (string) ((int) $segment + 1);
            } elseif (isset($attributes[$snake]) && is_string($attributes[$snake])) {
                $translated[] = $attributes[$snake];
                $found = true;
            } else {
                $label = str_replace('_', ' ', $snake);
                $value = BackendMessages::lookup($label, $lang);
                if ($value !== null) {
                    $translated[] = $value;
                    $found = true;
                } else {
                    $translated[] = $label;
                }
            }
        }

        return $found ? implode(' / ', $translated) : $display;
    }
}
