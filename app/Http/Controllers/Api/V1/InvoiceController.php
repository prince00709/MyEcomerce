<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Order;
use App\Services\InvoiceAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class InvoiceController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    /**
     * GET /api/v1/orders/{order}/invoice-url
     *
     * Issues a short-lived (15-minute max) Laravel signed download URL after verifying
     * authentication and centralized order/invoice authorization.
     */
    public function signedUrl(Request $request, string $order): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated. Please sign in to continue.', 401);
        }

        if (!empty($user->banned)) {
            return $this->errorResponse('Your account has been suspended. Please contact support.', 403);
        }

        // Reject path traversal / non-numeric order identifiers safely
        if (!ctype_digit($order) || (int) $order <= 0) {
            return $this->errorResponse('Order not found.', 404);
        }

        $orderId = (int) $order;

        // Fetch order once and apply centralized authorization without leaking
        // existence of existing vs nonexistent orders for any non-global actor.
        $orderModel = Order::find($orderId);

        if (!$orderModel || !$this->invoiceAccess->canAccess($user, $orderModel)) {
            Log::warning('Invoice URL request denied', [
                'user_id' => $user->id,
                'user_type' => $user->user_type,
                'order_id' => $orderId,
            ]);

            // Uniform 403 for any non-global staff (unprivileged or scoped) regardless of
            // whether the order ID exists — eliminates staff order-existence oracles.
            if ($user->user_type === 'staff' && !$this->invoiceAccess->staffHasGlobalOrderPermission($user)) {
                return $this->errorResponse('You do not have permission to access this invoice.', 403);
            }

            // Uniform 404 for customers, sellers, and global-permission admins/staff on missing orders.
            return $this->errorResponse('Order not found.', 404);
        }

        $signed = $this->invoiceAccess->createSignedDownloadUrl($orderModel);

        Log::info('Signed invoice download URL issued', [
            'user_id' => $user->id,
            'user_type' => $user->user_type,
            'order_id' => $orderModel->id,
            'expires_in' => $signed['expires_in'],
        ]);

        return $this->successResponse([
            'order_id' => $orderModel->id,
            'order_code' => $orderModel->code,
            'invoice_url' => $signed['url'],
            'expires_in' => $signed['expires_in'],
            'expires_at' => $signed['expires_at'],
        ], 'Invoice download URL generated.');
    }
}
