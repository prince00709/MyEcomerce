<?php

namespace App\Mail\Concerns;

use App\Services\BackendMessages;

trait LocalizedMail
{
    protected ?string $capturedMailLocale = null;

    protected function captureMailLocale(): void
    {
        $this->capturedMailLocale = BackendMessages::locale(
            is_array($this->array) && !empty($this->array['lang']) && is_string($this->array['lang'])
                ? $this->array['lang']
                : null
        );
    }

    public function send($mailer)
    {
        return $this->withMailLocale(fn () => parent::send($mailer));
    }

    public function render()
    {
        return $this->withMailLocale(fn () => parent::render());
    }

    protected function withMailLocale(\Closure $callback)
    {
        $lang = BackendMessages::locale($this->locale ?: $this->capturedMailLocale ?: app()->getLocale());
        $previous = app()->getLocale();
        app()->setLocale($lang);
        try {
            return $callback();
        } finally {
            app()->setLocale($previous);
        }
    }

    protected function localizeMailSubject(): void
    {
        if (!is_array($this->array) || !isset($this->array['subject']) || !is_string($this->array['subject'])) {
            return;
        }

        // Contact submissions and newsletters contain user-authored subjects.
        if ($this instanceof \App\Mail\ContactMailManager) {
            return;
        }
        if (($this->array['view'] ?? null) === 'emails.newsletter'
            && $this->array['subject'] !== 'SMTP Test') {
            return;
        }

        $this->array['subject'] = BackendMessages::translate($this->array['subject']);
    }
}
