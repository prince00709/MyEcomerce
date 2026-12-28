<?php

namespace App\Console\Commands;

use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Order;
use App\Services\PaymentGatewayService;
use Illuminate\Console\Command;

class CancelUnpaidOrders extends Command
{
    protected $signature = 'orders:cancel-unpaid';

    protected $description = 'Cancel unpaid online gateway orders older than the configured auto cancel hours';

    public function handle(): int
    {
        if (!\App\Services\ModuleManager::isEnabled('orders.auto_cancel')) {
            $this->info('Module orders.auto_cancel is disabled; skipping.');
            return self::SUCCESS;
        }

        $hours = (int) get_setting('auto_cancel_unpaid_hours', 0);
        if ($hours <= 0) {
            $this->info('Auto cancel unpaid orders is disabled.');
            return self::SUCCESS;
        }

        $cutoff = now()->subHours($hours)->timestamp;
        // Only unpaid online gateway orders are auto-cancelled. COD, bank transfer and offline payments are never cancelled here.
        $orders = Order::with('orderDetails.product')
            ->where('payment_status', 'unpaid')
            ->where('delivery_status', 'pending')
            ->whereIn('payment_type', PaymentGatewayService::ONLINE_GATEWAYS)
            ->where('date', '<', $cutoff)
            ->get();

        $count = 0;
        foreach ($orders as $order) {
            $order->delivery_status = 'cancelled';
            $order->save();
            foreach ($order->orderDetails as $detail) {
                $detail->delivery_status = 'cancelled';
                $detail->save();
                if ($detail->product) {
                    $stock = $detail->product->stocks()->where('variant', $detail->variation)->first()
                        ?: $detail->product->stocks()->first();
                    if ($stock) {
                        $stock->increment('qty', (int) $detail->quantity);
                    }
                    $detail->product->current_stock = (int) $detail->product->current_stock + (int) $detail->quantity;
                    $detail->product->num_of_sale = max(0, (int) $detail->product->num_of_sale - (int) $detail->quantity);
                    $detail->product->save();
                }
            }

            // Return the coupon usage so the customer can use it again.
            $couponCode = trim((string) ($order->coupon_code ?? ''));
            if ($couponCode !== '' && $order->user_id) {
                $coupon = Coupon::where('code', $couponCode)->first();
                if ($coupon) {
                    CouponUsage::where('user_id', $order->user_id)->where('coupon_id', $coupon->id)->delete();
                }
            }
            $count++;
        }

        $this->info("Cancelled {$count} unpaid online order(s).");
        return self::SUCCESS;
    }
}
