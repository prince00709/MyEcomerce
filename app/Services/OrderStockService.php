<?php

namespace App\Services;

use App\Models\OrderDetail;
use App\Models\User;

class OrderStockService
{
    public function __construct(private readonly StockService $stockService)
    {
    }

    /**
     * Delegate order-line cancellation restock to the unified StockService.
     */
    public function restockCancelledDetail(OrderDetail $detail, ?string $previousStatus, ?User $actor = null): bool
    {
        return $this->stockService->restockForCancellation($detail, $previousStatus, $actor);
    }
}
