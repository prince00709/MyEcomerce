<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Product;
use App\Models\ProductStock;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminStockController extends Controller
{
    use ApiResponseTrait;

    public function __construct(private StockService $stock)
    {
    }

    /** Admin users always pass. Other staff need the named permission. */
    private function allow(Request $request, string $permission): ?\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Authentication required.', 401);
        }
        if ($user->user_type === 'admin' || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin')) || $user->can($permission)) {
            return null;
        }

        return $this->errorResponse('You do not have permission for this action.', 403);
    }

    /** Product stock list with filters, reserved/available breakdown, summary counts and paging. */
    public function index(Request $request)
    {
        if ($denied = $this->allow($request, 'view_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'in:all,out,low,ok,untracked'],
            'wholesale' => ['nullable', 'in:all,wholesale,retail'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $stockCols = ['id', 'product_id', 'variant', 'sku', 'qty'];
        foreach (['reserved_qty', 'low_stock_threshold', 'low_stock_alerted_at'] as $col) {
            if (Schema::hasColumn('product_stocks', $col)) {
                $stockCols[] = $col;
            }
        }

        $query = Product::query()->select([
            'id', 'name', 'part_number', 'oem_number', 'current_stock', 'low_stock_quantity', 'stock_tracking', 'published', 'wholesale_product',
        ])->with(['stocks' => fn ($q) => $q->select($stockCols)->with(['wholesalePrices:id,product_stock_id,min_qty,max_qty,price'])]);

        if (Schema::hasColumn('products', 'archived_at')) {
            $query->whereNull('archived_at');
        }

        $wholesale = $validated['wholesale'] ?? 'all';
        if ($wholesale === 'wholesale') {
            $query->where('wholesale_product', 1);
        } elseif ($wholesale === 'retail') {
            $query->where('wholesale_product', 0);
        }

        if (!empty($validated['search'])) {
            $term = '%' . $validated['search'] . '%';
            $query->where(function ($q) use ($term) {
                $q->where('name', 'like', $term)
                    ->orWhere('part_number', 'like', $term)
                    ->orWhere('oem_number', 'like', $term)
                    ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', $term)->orWhere('variant', 'like', $term));
            });
        }

        $status = $validated['status'] ?? 'all';
        if ($status === 'out') {
            $query->where('stock_tracking', true)->where('current_stock', '<=', 0);
        } elseif ($status === 'low') {
            $query->where('stock_tracking', true)->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'low_stock_quantity');
        } elseif ($status === 'ok') {
            $query->where('stock_tracking', true)->whereColumn('current_stock', '>', 'low_stock_quantity');
        } elseif ($status === 'untracked') {
            $query->where('stock_tracking', false);
        }

        $paged = $query->orderBy('current_stock')->orderBy('id', 'desc')
            ->paginate((int) ($validated['per_page'] ?? 20));

        $items = collect($paged->items())->map(function (Product $p) {
            $reservedSum = (int) $p->stocks->sum(fn ($s) => (int) ($s->reserved_qty ?? 0));
            $onHandSum = $p->stocks->isNotEmpty() ? (int) $p->stocks->sum('qty') : (int) $p->current_stock;
            return [
                'id' => $p->id,
                'name' => $p->name,
                'part_number' => $p->part_number,
                'oem_number' => $p->oem_number,
                'current_stock' => $onHandSum,
                'reserved_qty' => $reservedSum,
                'available_qty' => max(0, $onHandSum - $reservedSum),
                'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 1),
                'stock_tracking' => (bool) $p->stock_tracking,
                'published' => (bool) $p->published,
                'wholesale_product' => (bool) $p->wholesale_product,
                'variants' => $p->stocks->map(function ($s) use ($p) {
                    $qty = (int) $s->qty;
                    $reserved = (int) ($s->reserved_qty ?? 0);
                    return [
                        'id' => $s->id,
                        'variant' => $s->variant ?: 'Default',
                        'sku' => $s->sku,
                        'qty' => $qty,
                        'reserved_qty' => $reserved,
                        'available_qty' => max(0, $qty - $reserved),
                        'low_stock_threshold' => $s->low_stock_threshold !== null ? (int) $s->low_stock_threshold : null,
                        'effective_threshold' => $this->stock->effectiveThreshold($p, $s),
                        'low_stock_alerted_at' => $s->low_stock_alerted_at ?? null,
                        'tiers' => $s->wholesalePrices->map(fn ($t) => [
                            'min_qty' => (int) $t->min_qty,
                            'max_qty' => ($t->max_qty !== null && (int) $t->max_qty > 0) ? (int) $t->max_qty : null,
                            'price' => (float) $t->price,
                        ])->values(),
                    ];
                })->values(),
            ];
        });

        $baseQuery = Product::query();
        if (Schema::hasColumn('products', 'archived_at')) {
            $baseQuery->whereNull('archived_at');
        }
        $reservedTotal = Schema::hasColumn('product_stocks', 'reserved_qty')
            ? (int) DB::table('product_stocks')->sum('reserved_qty')
            : 0;

        $summary = [
            'total' => (clone $baseQuery)->count(),
            'tracked' => (clone $baseQuery)->where('stock_tracking', true)->count(),
            'out' => (clone $baseQuery)->where('stock_tracking', true)->where('current_stock', '<=', 0)->count(),
            'low' => (clone $baseQuery)->where('stock_tracking', true)->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'low_stock_quantity')->count(),
            'untracked' => (clone $baseQuery)->where('stock_tracking', false)->count(),
            'reserved_total' => $reservedTotal,
        ];

        return $this->paginatedResponse($paged, $items, 'Stock list loaded', ['summary' => $summary]);
    }

    /** Add or remove stock, or set an exact total. */
    public function adjust(Request $request, int $id)
    {
        if ($denied = $this->allow($request, 'adjust_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'mode' => ['required', 'in:adjust,set'],
            'quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
            'direction' => ['required_if:mode,adjust', 'in:in,out'],
            'reason' => ['required', 'string', 'min:3', 'max:255'],
            'reference' => ['nullable', 'string', 'max:120'],
            'variant_id' => ['nullable', 'integer'],
            'expected_qty' => ['nullable', 'integer', 'min:0'],
        ]);

        $product = Product::findOrFail($id);
        if (!$product->stock_tracking) {
            return $this->errorResponse('Stock tracking is off for this product. Turn it on first.', 422);
        }

        $variantCount = $product->stocks()->count();
        if ($variantCount > 1 && empty($validated['variant_id'])) {
            return $this->errorResponse('This product has several variants. Choose one variant.', 422);
        }
        if (!empty($validated['variant_id']) && !$product->stocks()->whereKey($validated['variant_id'])->exists()) {
            return $this->errorResponse('That variant does not belong to this product.', 422);
        }

        $qty = (int) $validated['quantity'];
        if ($validated['mode'] === 'adjust') {
            $change = $validated['direction'] === 'out' ? -$qty : $qty;
            $type = $validated['direction'] === 'out' ? 'adjust_out' : 'adjust_in';
        } else {
            $change = $qty;
            $type = 'set';
        }

        $movement = $this->stock->applyVariant(
            $product,
            !empty($validated['variant_id']) ? (int) $validated['variant_id'] : null,
            $validated['mode'] === 'set' ? 'set' : 'adjust',
            $change,
            $type,
            $validated['reason'],
            $validated['reference'] ?? null,
            $request->user(),
            'admin',
            $validated['mode'] === 'set' && array_key_exists('expected_qty', $validated) ? (int) $validated['expected_qty'] : null,
        );

        return $this->successResponse($movement, 'Stock updated');
    }

    /** Update per-variant or product-level low-stock threshold. */
    public function updateThreshold(Request $request, int $id)
    {
        if ($denied = $this->allow($request, 'adjust_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'variant_id' => ['nullable', 'integer'],
            'low_stock_threshold' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ]);

        $product = Product::findOrFail($id);
        if (!empty($validated['variant_id'])) {
            $stock = ProductStock::where('product_id', $product->id)->whereKey($validated['variant_id'])->firstOrFail();
            if (Schema::hasColumn('product_stocks', 'low_stock_threshold')) {
                $stock->low_stock_threshold = $validated['low_stock_threshold'];
                $stock->save();
                $this->stock->evaluateLowStockAlert($product, $stock);
            }
            return $this->successResponse([
                'variant_id' => $stock->id,
                'low_stock_threshold' => $stock->low_stock_threshold,
            ], 'Variant low-stock threshold updated');
        }

        $product->low_stock_quantity = (int) ($validated['low_stock_threshold'] ?? 1);
        $product->save();
        return $this->successResponse([
            'product_id' => $product->id,
            'low_stock_quantity' => (int) $product->low_stock_quantity,
        ], 'Product low-stock threshold updated');
    }

    /** Turn stock tracking on or off for one product. */
    public function toggleTracking(Request $request, int $id)
    {
        if ($denied = $this->allow($request, 'adjust_stock')) {
            return $denied;
        }

        $validated = $request->validate(['target' => ['required', 'boolean']]);
        $product = Product::findOrFail($id);
        $result = $this->stock->setTracking($product, (bool) $validated['target'], $request->user());

        return $this->successResponse($result, $result['warning'] ?: 'Stock tracking updated');
    }

    /** Audit history for one product, or all products. */
    public function history(Request $request)
    {
        if ($denied = $this->allow($request, 'view_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'product_id' => ['nullable', 'integer'],
            'variant_id' => ['nullable', 'integer'],
            'type' => ['nullable', 'string', 'max:30'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        if (!Schema::hasTable('stock_movements')) {
            return $this->successResponse([], 'No history yet');
        }

        $query = DB::table('stock_movements as m')
            ->leftJoin('products as p', 'p.id', '=', 'm.product_id')
            ->leftJoin('product_stocks as ps', 'ps.id', '=', 'm.product_stock_id')
            ->select(
                'm.*',
                'p.name as product_name',
                'p.part_number',
                DB::raw("COALESCE(NULLIF(m.variant_name, ''), NULLIF(ps.variant, ''), 'Default') as resolved_variant_name")
            );

        if (!empty($validated['product_id'])) {
            $query->where('m.product_id', $validated['product_id']);
        }
        if (!empty($validated['variant_id'])) {
            $query->where('m.product_stock_id', $validated['variant_id']);
        }
        if (!empty($validated['type'])) {
            $query->where('m.type', $validated['type']);
        }

        $paged = $query->orderByDesc('m.id')->paginate((int) ($validated['per_page'] ?? 20));

        return $this->paginatedResponse($paged, $paged->items(), 'Stock history loaded');
    }
}
