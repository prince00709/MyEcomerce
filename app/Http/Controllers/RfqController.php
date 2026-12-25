<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\RfqItem;
use App\Models\RfqRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RfqController extends Controller
{
    public function index(Request $request)
    {
        $prefillProduct = null;
        if ($request->filled('product_id')) {
            $prefillProduct = Product::with(['stocks', 'product_translations'])->find($request->product_id);
        }
        return view('frontend.ecomercenext.rfq', compact('prefillProduct'));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'company_name' => ['required', 'string', 'max:180'],
            'contact_name' => ['required', 'string', 'max:140'],
            'phone' => ['required', 'string', 'max:30'],
            'email' => ['required', 'email', 'max:160'],
            'vat_number' => ['nullable', 'string', 'max:60'],
            'city' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.part_name' => ['required', 'string', 'max:220'],
            'items.*.sku' => ['nullable', 'string', 'max:120'],
            'items.*.oem_number' => ['nullable', 'string', 'max:120'],
            'items.*.product_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.target_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $rfq = RfqRequest::create([
            'reference_code' => 'RFQ-' . date('Ymd') . '-' . strtoupper(Str::random(4)),
            'user_id' => auth()->id(),
            'company_name' => $validated['company_name'],
            'contact_name' => $validated['contact_name'],
            'phone' => $validated['phone'],
            'email' => $validated['email'],
            'vat_number' => $validated['vat_number'] ?? null,
            'city' => $validated['city'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'status' => 'pending',
        ]);

        foreach ($validated['items'] as $item) {
            RfqItem::create([
                'rfq_request_id' => $rfq->id,
                'product_id' => $item['product_id'] ?? null,
                'sku' => $item['sku'] ?? null,
                'oem_number' => $item['oem_number'] ?? null,
                'part_name' => $item['part_name'],
                'quantity' => (int) $item['quantity'],
                'target_price' => isset($item['target_price']) && $item['target_price'] !== '' ? (float) $item['target_price'] : null,
            ]);
        }

        flash(translate('Your quotation request') . ' (' . $rfq->reference_code . ') ' . translate('has been submitted successfully.'))->success();

        if (auth()->check()) {
            return redirect()->route('rfq.history');
        }
        return redirect()->route('rfq.index');
    }

    public function history()
    {
        $rfqs = RfqRequest::with('items')
            ->where('user_id', auth()->id())
            ->latest()
            ->paginate(10);

        return view('frontend.ecomercenext.rfq_history', compact('rfqs'));
    }
}
