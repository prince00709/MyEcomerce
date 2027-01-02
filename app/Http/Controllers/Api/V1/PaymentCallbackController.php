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
     * Handle dedicated server-to-server payment webhook endpoints (Stripe, PayPal, SSLCommerz IPN, etc.).
     */
    public function webhook(Request $request, string $gateway)
    {
        if (!$this->gateways->isOnlineGateway($gateway)) {
            return response()->json(['success' => false, 'message' => 'Unsupported payment gateway.'], 404);
        }

        try {
            $result = $this->gateways->verifyWebhook($gateway, $request);
            $status = (int) ($result['http_status'] ?? ($result['paid'] ? 200 : 400));

            return response()->json([
                'success' => $status >= 200 && $status < 300,
                'paid' => (bool) ($result['paid'] ?? false),
                'duplicate' => (bool) ($result['duplicate'] ?? false),
                'message' => (string) ($result['message'] ?? ''),
            ], $status);
        } catch (\Throwable $e) {
            Log::warning('Payment webhook error', ['gateway' => $gateway, 'error' => $e->getMessage()]);
            return response()->json([
                'success' => false,
                'paid' => false,
                'message' => 'Webhook verification error.',
            ], 500);
        }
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

        $outcome = strtolower((string) $request->query('outcome', ''));
        $isServerCallback = $outcome === 'ipn'
            || $request->hasHeader('Stripe-Signature')
            || $request->hasHeader('PAYPAL-TRANSMISSION-SIG');

        if ($isServerCallback) {
            return $this->webhook($request, $gateway);
        }

        $combinedId = $this->gateways->extractCombinedId($request);
        $paid = false;

        try {
            $result = $this->gateways->verifyCallback($gateway, $request);
            $paid = (bool) ($result['paid'] ?? false);
            $combinedId = $result['combined_order_id'] ?? $combinedId;
        } catch (\Throwable $e) {
            Log::warning('Payment callback error', ['gateway' => $gateway, 'error' => $e->getMessage()]);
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
