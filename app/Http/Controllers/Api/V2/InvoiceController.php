<?php

namespace App\Http\Controllers\Api\V2;

use App\Models\Order;
use App\Services\InvoiceAccessService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class InvoiceController extends Controller
{
    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    /**
     * Legacy V2 mobile invoice download endpoint (auth:sanctum).
     * Hardened with centralized InvoiceAccessService authorization to prevent IDOR.
     */
    public function invoice_download(Request $request, string $id)
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'result' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        if (!empty($user->banned)) {
            return response()->json([
                'result' => false,
                'message' => 'Your account has been suspended.',
            ], 403);
        }

        if (!ctype_digit($id) || (int) $id <= 0) {
            return response()->json([
                'result' => false,
                'message' => 'Order not found.',
            ], 404);
        }

        $order = Order::find((int) $id);
        if (!$order || !$this->invoiceAccess->canAccess($user, $order)) {
            Log::warning('V2 invoice download denied', [
                'user_id' => $user->id,
                'user_type' => $user->user_type,
                'order_id' => (int) $id,
            ]);

            // Uniform 403 for non-global staff regardless of whether order exists (no existence oracle).
            if ($user->user_type === 'staff' && !$this->invoiceAccess->staffHasGlobalOrderPermission($user)) {
                return response()->json([
                    'result' => false,
                    'message' => 'Unauthorized.',
                ], 403);
            }

            return response()->json([
                'result' => false,
                'message' => 'Order not found.',
            ], 404);
        }

        $currencyCode = $request->header('Currency-Code') ?: null;
        $languageCode = $request->header('X-App-Language')
            ?: $request->header('App-Language')
            ?: $request->query('lang')
            ?: app()->getLocale();

        return $this->invoiceAccess->buildDownloadResponse($order, $currencyCode, (string) $languageCode);
    }
}
