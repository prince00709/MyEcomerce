<?php

namespace App\Http\Controllers;

use App\Models\Language;
use App\Models\Order;
use App\Services\InvoiceAccessService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Session;

class InvoiceController extends Controller
{
    public function __construct(protected InvoiceAccessService $invoiceAccess)
    {
    }

    /**
     * Download PDF invoice using a verified temporary signed URL bound to the order.
     * Protected by Laravel's `signed` middleware plus controller-level signature and
     * order-code binding checks (no browser session required once validly signed).
     */
    public function invoice_download(Request $request, string $order_id): Response
    {
        if (!$request->hasValidSignature()) {
            abort(403, 'Invalid or expired invoice link.');
        }

        if (!ctype_digit($order_id) || (int) $order_id <= 0) {
            abort(404, 'Invoice not available.');
        }

        $order = Order::find((int) $order_id);
        if (!$order) {
            Log::warning('Signed invoice download requested for missing order', [
                'order_id' => (int) $order_id,
            ]);
            abort(404, 'Invoice not available.');
        }

        if (!$this->invoiceAccess->hasValidSignedOrderBinding($request, $order)) {
            Log::warning('Invoice download signature order-code binding mismatch', [
                'order_id' => $order->id,
            ]);
            abort(403, 'Invalid or expired invoice link.');
        }

        Log::info('Invoice PDF downloaded via signed URL', [
            'order_id' => $order->id,
        ]);

        return $this->invoiceAccess->buildDownloadResponse($order);
    }

    public function invoice_print(Request $request, string $id)
    {
        if (!ctype_digit($id) || (int) $id <= 0) {
            abort(404, 'Invoice not available.');
        }

        $order = Order::findOrFail((int) $id);
        if (!$this->invoiceAccess->canAccess($request->user(), $order)) {
            abort(403, 'You do not have permission to access this invoice.');
        }

        $language_code = \App\Services\Localization::normalize((string) (app()->getLocale() ?: Session::get('locale', Config::get('app.locale')))) ?: \App\Services\Localization::defaultLanguage();
        $lang = Language::where('code', $language_code)->first();
        $direction = ($lang && (int) $lang->rtl === 1) ? 'rtl' : 'ltr';
        $text_align = $direction === 'rtl' ? 'right' : 'left';
        $not_text_align = $direction === 'rtl' ? 'left' : 'right';

        return view('backend.invoices.invoice', [
            'order' => $order,
            'font_family' => "'Roboto', sans-serif",
            'direction' => $direction,
            'text_align' => $text_align,
            'not_text_align' => $not_text_align,
        ]);
    }
}
