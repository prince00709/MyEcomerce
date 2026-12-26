<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CombinedOrder;
use App\Services\PaymentGatewayService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class PaymentCallbackController extends Controller
{
    public function __construct(protected PaymentGatewayService $gateways)
    {
    }

    /**
     * Handle browser return / server callback from an online payment gateway
     * and send the customer back to the Next.js storefront.
     */
    public function handle(Request $request, string $gateway)
    {
        if (!$this->gateways->isOnlineGateway($gateway)) {
            abort(404);
        }

        $outcome = (string) $request->query('outcome', '');
        $combinedId = $this->gateways->extractCombinedId($request);
        $paid = false;
        $message = translate('Payment failed.');

        try {
            $result = $this->gateways->verifyCallback($gateway, $request);
            $paid = (bool) $result['paid'];
            $combinedId = $result['combined_order_id'] ?? $combinedId;
            $message = (string) $result['message'];
        } catch (\Throwable $e) {
            Log::warning('Payment callback error', ['gateway' => $gateway, 'error' => $e->getMessage()]);
            $message = $e->getMessage();
        }

        if ($outcome === 'ipn') {
            return response('OK', 200);
        }

        $frontend = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/');

        if ($combinedId) {
            $combined = CombinedOrder::with('orders')->find($combinedId);
            if ($combined) {
                $codes = $combined->orders->pluck('code')->implode(',');
                $query = http_build_query([
                    'id' => $combined->id,
                    'codes' => $codes,
                    'total' => single_price((float) $combined->grand_total),
                    'payment' => $paid ? 'paid' : 'failed',
                    'gateway' => $gateway,
                ]);
                return redirect($frontend . '/checkout/order-confirmed?' . $query);
            }
        }

        return redirect($frontend . '/checkout?payment=failed');
    }
}
