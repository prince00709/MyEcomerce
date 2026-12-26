<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

class MailConfig
{
    /**
     * Apply the SMTP settings saved in Setup & Configurations to Laravel's mail config.
     */
    public static function apply(): void
    {
        try {
            if (!Schema::hasTable('business_settings')) {
                return;
            }
            $keys = [
                'mail_driver', 'mail_host', 'mail_port', 'mail_username', 'mail_password',
                'mail_encryption', 'mail_from_address', 'mail_from_name',
            ];
            $settings = DB::table('business_settings')->whereIn('type', $keys)->pluck('value', 'type');
            if ($settings->isEmpty()) {
                return;
            }

            $driver = strtolower(trim((string) ($settings['mail_driver'] ?? '')));
            $allowed = ['smtp', 'sendmail', 'mailgun', 'mandrill', 'ses', 'postmark', 'log', 'array', 'failover', 'roundrobin'];
            $mailer = in_array($driver, $allowed, true) ? $driver : (string) config('mail.default', 'smtp');
            if ($driver !== '' && in_array($driver, $allowed, true)) {
                config(['mail.default' => $mailer]);
            }

            $mailerConfig = (array) config('mail.mailers.' . $mailer, []);
            $host = trim((string) ($settings['mail_host'] ?? ''));
            if ($host !== '') {
                $mailerConfig['host'] = $host;
            }
            $port = trim((string) ($settings['mail_port'] ?? ''));
            if ($port !== '' && ctype_digit($port)) {
                $mailerConfig['port'] = (int) $port;
            }
            if ($settings->has('mail_username')) {
                $mailerConfig['username'] = trim((string) $settings['mail_username']) ?: null;
            }
            if ($settings->has('mail_password')) {
                $mailerConfig['password'] = (string) $settings['mail_password'] ?: null;
            }
            $encryption = strtolower(trim((string) ($settings['mail_encryption'] ?? '')));
            if ($encryption !== '') {
                if ($encryption === 'ssl') {
                    $mailerConfig['scheme'] = 'smtps';
                } elseif ($encryption === 'tls') {
                    $mailerConfig['scheme'] = 'smtp';
                } elseif (in_array($encryption, ['none', 'null', 'off'], true)) {
                    $mailerConfig['scheme'] = null;
                }
            }
            config(['mail.mailers.' . $mailer => $mailerConfig]);

            $fromAddress = trim((string) ($settings['mail_from_address'] ?? ''));
            if ($fromAddress !== '') {
                config(['mail.from.address' => $fromAddress]);
            }
            $fromName = trim((string) ($settings['mail_from_name'] ?? ''));
            if ($fromName !== '') {
                config(['mail.from.name' => $fromName]);
            }
        } catch (Throwable $e) {
            // Keep the .env mail configuration when the settings table is not ready.
        }
    }
}
