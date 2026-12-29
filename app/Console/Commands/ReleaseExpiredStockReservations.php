<?php

namespace App\Console\Commands;

use App\Services\StockService;
use Illuminate\Console\Command;

class ReleaseExpiredStockReservations extends Command
{
    protected $signature = 'orders:release-expired-reservations';

    protected $description = 'Release expired online-payment stock reservations and cancel their stale unpaid orders';

    public function handle(StockService $stockService): int
    {
        $result = $stockService->releaseExpiredReservations();

        $this->info(sprintf(
            'Released %d expired reservation(s) across %d order(s).',
            $result['released_reservations'],
            $result['cancelled_orders']
        ));

        return self::SUCCESS;
    }
}
