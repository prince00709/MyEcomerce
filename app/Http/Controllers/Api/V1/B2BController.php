<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\CustomerGroup;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\RfqItem;
use App\Models\RfqRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class B2BController extends Controller
{
    use ApiResponseTrait;

    public function customerGroups()
    {
        $groups = CustomerGroup::where('status', true)
            ->orderBy('discount_percent')
            ->get(['id', 'name_en', 'name_ar', 'slug', 'discount_percent', 'min_order_amount', 'is_default'])
            ->map(fn (CustomerGroup $g) => [
                'id' => $g->id,
                'name' => $g->localizedName(),
                'name_en' => $g->name_en,
                'name_ar' => $g->name_ar,
                'slug' => $g->slug,
                'discount_percent' => (float) $g->discount_percent,
                'min_order_amount' => (float) $g->min_order_amount,
                'is_default' => (bool) $g->is_default,
                'description' => null,
            ])
            ->values();

        return $this->successResponse($groups, 'Customer groups retrieved');
    }

    public function quickOrderSamples(Request $request)
    {
        $samples = filter_products(
            Product::with(['product_translations', 'stocks.wholesalePrices', 'brand.brand_translations'])
        )
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get()
            ->map(function ($p) use ($request) {
                $stock = $p->stocks->first();
                $pricing = \App\Services\PricingService::resolve($p, $stock, max(1, (int) ($p->min_qty ?: 1)), $request->user());
                return [
                    'product_id' => $p->id,
                    'name' => $p->getTranslation('name'),
                    'slug' => $p->slug,
                    'sku' => $stock?->sku ?: $p->part_number,
                    'oem_number' => $p->oem_number,
                    'brand' => $p->brand?->getTranslation('name'),
                    'unit_price' => $pricing['unit_price'],
                    'price_formatted' => single_price($pricing['unit_price']),
                    'stock_qty' => (int) ($stock?->qty ?? $p->current_stock ?? 0),
                ];
            });

        return $this->successResponse($samples, 'Sample parts retrieved');
    }

    public function quickOrderLookup(Request $request)
    {
        $code = trim((string) $request->query('code', ''));
        $qty = max(1, (int) $request->query('qty', 1));
        if ($code === '') {
            return $this->successResponse(['found' => false]);
        }

        $stock = ProductStock::with(['product.product_translations', 'product.brand.brand_translations', 'product.taxes', 'wholesalePrices'])
            ->where('sku', $code)
            ->orWhereHas('product', fn ($q) => $q->where('oem_number', $code)->orWhere('part_number', $code))
            ->first();

        if (!$stock || !$stock->product || !$stock->product->published || !$stock->product->approved || $stock->product->archived_at) {
            return $this->successResponse(['found' => false, 'message' => translate('Part not found')]);
        }

        $product = $stock->product;
        $minQty = max(1, (int) ($product->min_qty ?: 1));
        $effectiveQty = max($minQty, $qty);
        $pricing = \App\Services\PricingService::resolve($product, $stock, $effectiveQty, $request->user());
        $unitPrice = $pricing['unit_price'];

        return $this->successResponse([
            'found' => true,
            'product_id' => $product->id,
            'slug' => $product->slug,
            'sku' => $stock->sku,
            'oem_number' => $product->oem_number,
            'name' => $product->getTranslation('name'),
            'brand' => $product->brand?->getTranslation('name'),
            'stock_qty' => (int) $stock->qty,
            'min_qty' => $minQty,
            'unit_price' => $unitPrice,
            'unit_price_formatted' => single_price($unitPrice),
            'discount_source' => $pricing['discount_source'],
            'is_wholesale_tier' => $pricing['is_wholesale_tier'],
            'line_total' => round($unitPrice * $effectiveQty, 2),
            'line_total_formatted' => single_price($unitPrice * $effectiveQty),
            'image' => $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
        ]);
    }

    public function quickOrderAddBulk(Request $request)
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.code' => ['required', 'string', 'max:120'],
            'items.*.qty' => ['required', 'integer', 'min:1'],
        ]);

        $authUser = $request->user();
        $userId = $authUser?->id;
        $tempUserId = null;
        if (!$userId) {
            $tempUserId = $request->session()->get('temp_user_id');
            if (!$tempUserId) {
                $tempUserId = bin2hex(random_bytes(10));
                $request->session()->put('temp_user_id', $tempUserId);
            }
        }

        $added = 0;
        $skipped = [];

        DB::transaction(function () use ($validated, $authUser, $userId, $tempUserId, &$added, &$skipped) {
            foreach ($validated['items'] as $row) {
                $code = trim((string) $row['code']);
                $qty = max(1, (int) $row['qty']);

                $stock = ProductStock::with(['product.taxes', 'wholesalePrices'])
                    ->where('sku', $code)
                    ->orWhereHas('product', fn ($q) => $q->where('oem_number', $code)->orWhere('part_number', $code))
                    ->first();

                if (!$stock || !$stock->product || !$stock->product->published || !$stock->product->approved || $stock->product->archived_at) {
                    $skipped[] = $code;
                    continue;
                }

                $product = $stock->product;
                $tracked = (bool) ($product->stock_tracking ?? true);
                if ($tracked && (int) $stock->qty < 1) {
                    $skipped[] = $code;
                    continue;
                }

                $minQty = max(1, (int) ($product->min_qty ?: 1));
                $qty = $tracked ? max($minQty, min($qty, (int) $stock->qty)) : max($minQty, $qty);

                $cartQuery = Cart::where('product_id', $product->id)
                    ->where('variation', $stock->variant ?? '')
                    ->whereNull('group_product_id');
                $userId ? $cartQuery->where('user_id', $userId) : $cartQuery->where('temp_user_id', $tempUserId);
                $cart = $cartQuery->first();

                $finalQty = $cart
                    ? ($tracked ? min((int) $stock->qty, $cart->quantity + $qty) : ($cart->quantity + $qty))
                    : $qty;

                $price = \App\Services\PricingService::resolve($product, $stock, $finalQty, $authUser)['unit_price'];
                $tax = \App\Services\TaxCalculator::unitTax($product, $price)['tax'];

                if ($cart) {
                    $cart->quantity = $finalQty;
                    $cart->price = $price;
                    $cart->tax = $tax;
                    $cart->save();
                } else {
                    Cart::create([
                        'owner_id' => $product->user_id,
                        'user_id' => $userId,
                        'temp_user_id' => $tempUserId,
                        'product_id' => $product->id,
                        'variation' => $stock->variant ?? '',
                        'price' => $price,
                        'tax' => $tax,
                        'shipping_cost' => ($product->shipping_type ?? '') === 'free' ? 0 : (float) ($product->shipping_cost ?? 0),
                        'quantity' => $finalQty,
                    ]);
                }
                $added++;
            }
        });

        return $this->successResponse([
            'added' => $added,
            'skipped' => $skipped,
        ], $added > 0
            ? translate('Added') . ' ' . $added . ' ' . translate('part(s) to your cart.')
            : translate('No valid in-stock parts were found.'));
    }

    public function storeRfq(Request $request)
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

        $rfq = DB::transaction(function () use ($validated, $request) {
            $rfq = RfqRequest::create([
                'reference_code' => 'RFQ-' . date('Ymd') . '-' . strtoupper(Str::random(4)),
                'user_id' => $request->user()?->id,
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

            return $rfq->load('items');
        });

        return $this->successResponse(
            $rfq,
            translate('Your quotation request') . ' (' . $rfq->reference_code . ') ' . translate('has been submitted successfully.'),
            201
        );
    }
}
