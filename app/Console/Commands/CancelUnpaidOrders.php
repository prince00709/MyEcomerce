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
                $previousStatus = $detail->delivery_status;
                $detail->delivery_status = 'cancelled';
                $detail->save();
                product_restock($detail, $previousStatus);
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
