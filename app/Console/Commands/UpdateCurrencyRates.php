<?php

namespace App\Console\Commands;

use App\Services\CurrencyRateService;
use Illuminate\Console\Command;
use Throwable;

class UpdateCurrencyRates extends Command
{
    protected $signature = 'currency:update-rates {--force : Run even when the daily auto update setting is off}';

    protected $description = 'Fetch the latest currency exchange rates and apply them to unlocked currencies';

    public function handle(CurrencyRateService $rates): int
    {
        if (!\App\Services\ModuleManager::isEnabled('shipping.currency_rates')) {
            $this->info('Module shipping.currency_rates is disabled; skipping.');
            return self::SUCCESS;
        }

        if (!$this->option('force') && (string) get_setting('currency_auto_update', '0') !== '1') {
            $this->info('Currency auto update is disabled.');
            return self::SUCCESS;
        }
        try {
            $result = $rates->apply();
            $this->info('Updated ' . count($result['applied']) . ' currency rate(s), skipped ' . count($result['skipped']) . '.');
            return self::SUCCESS;
        } catch (Throwable $e) {
            $this->error('Currency rate update failed: ' . $e->getMessage());
            return self::FAILURE;
        }
    }
}
