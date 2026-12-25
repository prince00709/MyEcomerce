<?php

namespace App\Http\Controllers;

use App\Models\Cart;
use App\Models\Product;
use App\Models\ProductStock;
use Illuminate\Http\Request;

class QuickOrderController extends Controller
{
    public function index()
    {
        $sampleParts = Product::with(['product_translations', 'stocks'])
            ->where('published', 1)
            ->where('approved', 1)
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get();

        return view('frontend.ecomercenext.quick_order', compact('sampleParts'));
    }

    public function lookup(Request $request)
    {
        $code = trim((string) $request->query('code', ''));
        $qty = max(1, (int) $request->query('qty', 1));
        if ($code === '') {
            return response()->json(['found' => false]);
        }

        $stock = ProductStock::with(['product.product_translations', 'product.brand.brand_translations', 'product.taxes', 'wholesalePrices'])
            ->where('sku', $code)
            ->orWhereHas('product', function ($q) use ($code) {
                $q->where('oem_number', $code)->orWhere('part_number', $code);
            })
            ->first();

        if (!$stock || !$stock->product || !$stock->product->published) {
            return response()->json(['found' => false, 'message' => translate('Part not found')]);
        }

        $product = $stock->product;
        $minQty = max(1, (int) ($product->min_qty ?: 1));
        $effectiveQty = max($minQty, $qty);
        $unitPrice = (float) $stock->price;

        if ($product->wholesale_product) {
            $tier = $stock->wholesalePrices
                ->where('min_qty', '<=', $effectiveQty)
                ->where('max_qty', '>=', $effectiveQty)
                ->first();
            if ($tier) {
                $unitPrice = (float) $tier->price;
            }
        }
        if (auth()->check() && method_exists(auth()->user(), 'b2bDiscountPercent')) {
            $pct = auth()->user()->b2bDiscountPercent();
            if ($pct > 0) {
                $unitPrice -= ($unitPrice * $pct) / 100;
            }
        }

        return response()->json([
            'found' => true,
            'product_id' => $product->id,
            'sku' => $stock->sku,
            'oem_number' => $product->oem_number,
            'name' => $product->getTranslation('name'),
            'brand' => $product->brand?->getTranslation('name'),
            'stock_qty' => (int) $stock->qty,
            'min_qty' => $minQty,
            'unit_price' => round($unitPrice, 2),
            'unit_price_formatted' => single_price($unitPrice),
            'line_total_formatted' => single_price($unitPrice * $effectiveQty),
            'url' => route('product', $product->slug),
            'image' => uploaded_asset($product->thumbnail_img),
        ]);
    }

    public function addBulk(Request $request)
    {
        $items = $request->input('items', []);
        if (!is_array($items) || empty($items)) {
            flash(translate('Please enter at least one SKU or OEM number.'))->warning();
            return back();
        }

        $authUser = auth()->user();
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

        foreach ($items as $row) {
            $code = trim((string) ($row['code'] ?? ''));
            $qty = max(1, (int) ($row['qty'] ?? 1));
            if ($code === '') continue;

            $stock = ProductStock::with(['product.taxes', 'wholesalePrices'])
                ->where('sku', $code)
                ->orWhereHas('product', function ($q) use ($code) {
                    $q->where('oem_number', $code)->orWhere('part_number', $code);
                })
                ->first();

            if (!$stock || !$stock->product || !$stock->product->published || $stock->qty < 1) {
                $skipped[] = $code;
                continue;
            }

            $product = $stock->product;
            $qty = max((int) ($product->min_qty ?: 1), min($qty, (int) $stock->qty));

            $price = (float) $stock->price;
            if ($product->wholesale_product) {
                $tier = $stock->wholesalePrices
                    ->where('min_qty', '<=', $qty)
                    ->where('max_qty', '>=', $qty)
                    ->first();
                if ($tier) {
                    $price = (float) $tier->price;
                }
            }
            if ($authUser && method_exists($authUser, 'b2bDiscountPercent')) {
                $pct = $authUser->b2bDiscountPercent();
                if ($pct > 0) {
                    $price -= ($price * $pct) / 100;
                }
            }

            $tax = 0;
            foreach ($product->taxes as $product_tax) {
                if ($product_tax->tax_type === 'percent') {
                    $tax += ($price * $product_tax->tax) / 100;
                } elseif ($product_tax->tax_type === 'amount') {
                    $tax += $product_tax->tax;
                }
            }

            $cartQuery = Cart::where('product_id', $product->id)
                ->where('variation', $stock->variant ?? '');
            if ($userId) {
                $cartQuery->where('user_id', $userId);
            } else {
                $cartQuery->where('temp_user_id', $tempUserId);
            }

            $cart = $cartQuery->first();
            if ($cart) {
                $cart->quantity = min((int) $stock->qty, $cart->quantity + $qty);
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
                    'shipping_cost' => 0,
                    'quantity' => $qty,
                ]);
            }
            $added++;
        }

        if ($added > 0) {
            flash(translate('Added') . ' ' . $added . ' ' . translate('part(s) to your cart.'))->success();
        }
        if (!empty($skipped)) {
            flash(translate('Could not add out-of-stock or unknown codes:') . ' ' . implode(', ', $skipped))->warning();
        }

        return redirect()->route('cart');
    }
}
