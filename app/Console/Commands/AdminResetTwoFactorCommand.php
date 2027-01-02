<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\TwoFactorAuthService;
use Illuminate\Console\Command;

class AdminResetTwoFactorCommand extends Command
{
    protected $signature = 'admin:2fa-reset
                            {email : The email address of the admin or staff account}
                            {--reason= : Audit reason for the administrative 2FA reset}';

    protected $description = 'Reset two-factor authentication for an Admin or Staff account after explicit confirmation.';

    public function handle(TwoFactorAuthService $twoFactor): int
    {
        $rawEmail = strtolower(trim((string) $this->argument('email')));
        if ($rawEmail === '' || !filter_var($rawEmail, FILTER_VALIDATE_EMAIL)) {
            $this->error('Please provide a valid email address.');
            return self::FAILURE;
        }

        $matches = User::whereRaw('LOWER(email) = ?', [$rawEmail])->get();

        if ($matches->isEmpty()) {
            $this->error("No account found matching email [{$rawEmail}].");
            return self::FAILURE;
        }

        if ($matches->count() > 1) {
            $this->error("Multiple accounts ({$matches->count()}) matched email [{$rawEmail}]. Aborting for safety.");
            return self::FAILURE;
        }

        /** @var User $user */
        $user = $matches->first();

        if (!$twoFactor->isEligibleUser($user)) {
            $this->error("Account [{$user->email}] has user_type [{$user->user_type}]. This recovery command is restricted to admin and staff accounts only.");
            return self::FAILURE;
        }

        $status = $twoFactor->isEnabled($user)
            ? 'Enabled'
            : ($twoFactor->hasPendingSetup($user) ? 'Pending setup' : 'Not enabled');

        $this->line('');
        $this->info('Target Account Summary (secrets are never displayed):');
        $this->line("  User ID   : {$user->id}");
        $this->line("  Name      : {$user->name}");
        $this->line("  Email     : {$user->email}");
        $this->line("  User Type : {$user->user_type}");
        $this->line("  Banned    : " . (!empty($user->banned) ? 'Yes' : 'No'));
        $this->line("  2FA State : {$status}");
        $this->line('');

        if (!$this->confirm("Are you sure you want to reset two-factor authentication and revoke API tokens for {$user->email}?", false)) {
            $this->warn('2FA reset cancelled. No changes were made.');
            return self::FAILURE;
        }

        $reason = trim((string) ($this->option('reason') ?? ''));
        $twoFactor->resetTwoFactor(
            $user,
            'artisan:admin:2fa-reset',
            $reason !== '' ? $reason : 'Administrative CLI lockout recovery',
            true
        );

        $this->info("Two-factor authentication has been reset for {$user->email} (ID {$user->id}). Active API tokens were revoked and the reset was audited.");
        return self::SUCCESS;
    }
}
